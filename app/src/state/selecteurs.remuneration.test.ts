import { beforeEach, describe, expect, it } from 'vitest';
import { type Faits, faitsVides } from './schema';
import { useFaits } from './store';
import { remunerationDuMois } from './selecteurs.flux';
import {
  debitsATrancherDuMois, releveCouvreLeMois, saisieEnDoublon, verseConnuAuMois, versementsDuMois
} from './selecteurs.remuneration';
import { remplacerSaisieParLeReleve } from './ecritures.compte';
import { type Mois, type Resolution, dateISO, euros, mois } from '../domain/types';
import type { MouvementBancaire } from '../domain/calculs/banque';
import type { MouvementDuCompte } from '../domain/calculs/mouvementsCompte';
import type { CapaciteDuMois } from '../domain/calculs/capaciteVersement';
import { moyennesDeRemuneration } from '../domain/calculs/capaciteVersement.moyennes';

const ligne = (id: string, date: string, montant: number, m: Partial<MouvementBancaire> = {}): MouvementBancaire => ({
  id, date: dateISO(date), libelle: 'LIBELLE FACTICE', montant: euros(montant),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...m
});
const saisie = (id: string, date: string, montant: number): MouvementDuCompte => ({
  id, date: dateISO(date), montant: euros(-montant), nature: 'versementASoi', libelle: ''
});
const faits = (m: Partial<Faits>): Faits => ({ ...faitsVides(), ...m });

/*
 * LE DÉTAIL LISTE CE QUE LA BARRE ADDITIONNE (invariant 4). Un détail qui
 * divergerait du versé dessiné ferait chercher une différence qui n'existe pas.
 */
describe('le détail d’un mois de rémunération', () => {
  it('liste, avec leur origine, exactement les versements que la barre additionne', () => {
    const f = faits({
      mouvementsBancaires: [
        ligne('r1', '2026-03-31', -2_300, { sansContrepartie: 'remuneration' }),
        ligne('r2', '2026-03-12', -40),
        ligne('r3', '2026-04-01', -900, { sansContrepartie: 'remuneration' })
      ],
      mouvementsDuCompte: [saisie('s1', '2026-03-05', 500)]
    });
    const liste = versementsDuMois(f, mois('2026-03'));
    expect(liste.map((v) => [v.id, v.origine])).toEqual([['s1', 'saisie'], ['r1', 'releve']]);
    expect(liste.reduce((s, v) => s + v.montant, 0)).toBe(remunerationDuMois(f, mois('2026-03')));
  });

  /*
   * Un libellé est choisi par un tiers (règle de sécurité 2) : trier dessus
   * aurait tu la ligne mal libellée. Seul le montant ordonne — un débit qui
   * vaut une échéance à payer est plus probablement elle qu'un versement.
   */
  it('liste tous les débits non tranchés du mois, ceux du montant d’une échéance ou d’une dépense ouverte en dernier', () => {
    const f = faits({
      mouvementsBancaires: [
        ligne('echeance', '2026-03-02', -1_200),
        ligne('depense', '2026-03-03', -59.9),
        ligne('quelconque', '2026-03-20', -2_000, { libelle: 'PRLV SANS RAPPORT' }),
        ligne('credit', '2026-03-10', 3_000),
        ligne('deja', '2026-03-11', -700, { sansContrepartie: 'autre' }),
        ligne('ignoree', '2026-03-12', -800, { ignoree: true }),
        ligne('autreMois', '2026-04-01', -300)
      ],
      echeances: [{ id: 'e1', nature: 'urssaf', montant: euros(1_200), echeanceLe: dateISO('2026-03-31'), payeeLe: null }] as unknown as Faits['echeances'],
      depenses: [{ id: 'd1', montantTtc: euros(59.9) }] as unknown as Faits['depenses']
    });
    const debits = debitsATrancherDuMois(f, mois('2026-03'));
    expect(debits.map((d) => [d.mouvement.id, d.ressembleA])).toEqual([
      ['quelconque', null], ['echeance', 'echeance'], ['depense', 'depense']
    ]);
  });
});

/*
 * LA GARDE CONTRE LE DOUBLE COMPTAGE. `remunerationDuMois` et le solde
 * additionnent la saisie et la ligne du relevé : sans garde, un versement de
 * 2 300 € saisi puis retrouvé au relevé se lisait 4 600 € versés, et le solde
 * calculé descendait de 2 300 € qui n'étaient jamais sortis.
 */
describe('la garde contre le double comptage d’un versement', () => {
  it('ne tient pour couvert par le relevé qu’un mois entre sa première et sa dernière ligne', () => {
    const f = faits({ mouvementsBancaires: [ligne('a', '2026-03-31', -10), ligne('b', '2026-06-04', 10)] });
    expect(releveCouvreLeMois(f, mois('2026-02'))).toBe(false);
    expect(releveCouvreLeMois(f, mois('2026-03'))).toBe(true);
    // Un mois creux au milieu du relevé est couvert : son versé y vaut vraiment zéro.
    expect(releveCouvreLeMois(f, mois('2026-05'))).toBe(true);
    expect(releveCouvreLeMois(f, mois('2026-07'))).toBe(false);
    expect(releveCouvreLeMois(faits({}), mois('2026-03'))).toBe(false);
  });

  it('retrouve une saisie de même montant à cinq jours au plus, par-dessus un changement de mois', () => {
    const f = faits({
      mouvementsBancaires: [ligne('l', '2026-04-02', -2_300)],
      mouvementsDuCompte: [saisie('loin', '2026-03-20', 2_300), saisie('proche', '2026-03-29', 2_300), saisie('autre', '2026-04-01', 2_299)]
    });
    expect(saisieEnDoublon(f, 'l')?.id).toBe('proche');
    expect(saisieEnDoublon({ ...f, mouvementsDuCompte: [saisie('six', '2026-03-27', 2_300)] }, 'l')).toBeNull();
  });

  describe('remplacer la saisie par la ligne du relevé', () => {
    beforeEach(() => {
      useFaits.setState({
        faits: faits({
          mouvementsBancaires: [ligne('l', '2026-04-02', -2_300), ligne('x', '2026-04-03', -2_300, { rapprocheAvec: 's' })],
          mouvementsDuCompte: [saisie('s', '2026-03-30', 2_300)]
        })
      });
    });

    it('compte le versement une fois : la saisie part, la ligne est nommée rémunération, en une écriture', () => {
      const avant = remunerationDuMois(useFaits.getState().faits, mois('2026-03'));
      expect(avant).toBe(2_300);
      remplacerSaisieParLeReleve('s', 'l');
      const apres = useFaits.getState().faits;
      expect(apres.mouvementsDuCompte).toEqual([]);
      expect(apres.mouvementsBancaires.find((m) => m.id === 'l')?.sansContrepartie).toBe('remuneration');
      expect(remunerationDuMois(apres, mois('2026-03')) + remunerationDuMois(apres, mois('2026-04'))).toBe(2_300);
      // Rien ne reste rapproché à la saisie disparue.
      expect(apres.mouvementsBancaires.find((m) => m.id === 'x')?.rapprocheAvec).toBeNull();
    });
  });
});

const col = (m: string, capacite: number, verse: number | null, nature: 'constate' | 'projete' = 'constate') => ({
  mois: mois(m),
  c: {
    statut: 'publie', source: 'essai', verifieLe: dateISO('2026-01-01'),
    valeur: { mois: mois(m), nature, encaisse: euros(0), charges: euros(0), depenses: euros(0), capacite: euros(capacite), verse: verse === null ? null : euros(verse) }
  } as Resolution<CapaciteDuMois>
});

/*
 * « IL N'Y A PAS LA MOYENNE » (propriétaire, 14/12). Une moyenne qui compte le
 * mois en cours, un mois projeté ou un mois qui s'abstient mélange un attendu à
 * un constat ; un versé divisé par des mois inconnus fait lire 460 € au lieu de
 * 2 300 € à qui n'a importé qu'un relevé.
 */
describe('les moyennes de la rémunération', () => {
  const colonnes = [
    col('2026-01', 1_000, 0),
    { mois: mois('2026-02'), c: { statut: 'refuse', motif: 'taux inconnu' } as Resolution<CapaciteDuMois> },
    col('2026-03', 3_000, 2_300),
    col('2026-04', 5_000, 2_200),
    col('2026-06', 100, 0),
    col('2026-07', 9_000, null, 'projete')
  ];
  const connus = new Set<Mois>([mois('2026-03'), mois('2026-04'), mois('2026-06')]);

  it('moyenne la capacité des seuls mois terminés et calculés : ni le mois en cours, ni un projeté, ni un refusé', () => {
    const r = moyennesDeRemuneration(colonnes, mois('2026-06'), (m) => connus.has(m));
    expect(r.capacite).toEqual({ valeur: 3_000, mois: 3 });
  });

  it('divise le versé par les seuls mois dont le versé est connu', () => {
    const r = moyennesDeRemuneration(colonnes, mois('2026-06'), (m) => connus.has(m));
    expect(r.verse).toEqual({ valeur: 2_250, mois: 2 });
  });

  it('s’abstient, motif à l’appui, quand aucun mois n’a de versé connu — jamais zéro', () => {
    const r = moyennesDeRemuneration(colonnes, mois('2026-06'), () => false);
    expect(r.verse.valeur).toBeNull();
  });

  it('tient pour connu un mois couvert par le relevé ou porteur d’une saisie, et pas un autre', () => {
    const f = faits({
      mouvementsBancaires: [ligne('a', '2026-03-31', -10)],
      mouvementsDuCompte: [saisie('s', '2026-01-15', 400)]
    });
    expect([verseConnuAuMois(f, mois('2026-01')), verseConnuAuMois(f, mois('2026-02')), verseConnuAuMois(f, mois('2026-03'))])
      .toEqual([true, false, true]);
  });
});
