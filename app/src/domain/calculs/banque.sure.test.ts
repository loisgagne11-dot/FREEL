import { describe, expect, it } from 'vitest';
import { dateISO, euros, ratio } from '../types';
import type { EcritureRapprochable, MouvementBancaire } from './banque';
import { type RegleClassement, cleDeLibelle, estPrelevementPublic, regleDe, regleLisible } from './banque.regles';
import { classementsSurs } from './banque.sure';

const ligne = (id: string, date: string, montant: number, libelle = 'PRLV DEMO'): MouvementBancaire => ({
  id, date: dateISO(date), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false
});
const ech = (id: string, date: string, montant: number, m: Partial<EcritureRapprochable> = {}): EcritureRapprochable => ({
  id, libelle: 'Impôt', montant: euros(montant), date: dateISO(date), nature: 'echeance', aPayer: true, dejaRapprochee: false, ...m
});
const regle = (cle: string, montant: number): RegleClassement => ({
  id: 'r1', cle, montant: euros(montant), poseeLe: dateISO('2026-11-03'),
  suite: { type: 'depense', categorie: 'Assurance RC Pro', libelle: 'RC', fournisseur: 'Demo', tauxTva: ratio(0), provenance: 'france' }
});
const surs = (ms: MouvementBancaire[], es: EcritureRapprochable[], rs: RegleClassement[] = [], ids = ms.map((m) => m.id)) =>
  classementsSurs(new Set(ids), ms, es, rs).map((c) => [c.mouvementId, c.type === 'ecriture' ? c.ecriture.id : c.type === 'regle' ? c.regle.id : c.recurrente.id]);

describe('« sûre » : deux signes à la fois', () => {
  it('le montant au centime et la date de l’échéance classent la ligne', () => {
    expect(surs([ligne('a', '2026-11-16', -150)], [ech('e', '2026-11-15', 150)])).toEqual([['a', 'e']]);
  });
  it('un centime d’écart, et FREEL demande', () => {
    expect(surs([ligne('a', '2026-11-16', -150.01)], [ech('e', '2026-11-15', 150)])).toEqual([]);
  });
  it('sept jours passent, huit non : une échéance réglée en retard n’a qu’un signe', () => {
    expect(surs([ligne('a', '2026-11-22', -150)], [ech('e', '2026-11-15', 150)])).toHaveLength(1);
    expect(surs([ligne('a', '2026-11-23', -150)], [ech('e', '2026-11-15', 150)])).toEqual([]);
  });
  it('trois acomptes de 150 € d’affilée trouvent chacun leur mois', () => {
    expect(surs(
      [ligne('o', '2026-10-15', -150), ligne('n', '2026-11-16', -150)],
      [ech('eo', '2026-10-15', 150), ech('en', '2026-11-15', 150), ech('ed', '2026-12-15', 150)]
    )).toEqual([['o', 'eo'], ['n', 'en']]);
  });
  it('deux échéances possibles, ou deux lignes pour une échéance : rien ne se classe', () => {
    expect(surs([ligne('a', '2026-11-16', -150)], [ech('e', '2026-11-15', 150), ech('f', '2026-11-18', 150)])).toEqual([]);
    expect(surs([ligne('a', '2026-11-16', -150), ligne('b', '2026-11-17', -150)], [ech('e', '2026-11-15', 150)])).toEqual([]);
    // La rivale est une ligne d'un import passé : elle compte quand même.
    expect(surs([ligne('a', '2026-11-16', -150), ligne('b', '2026-11-17', -150)], [ech('e', '2026-11-15', 150)], [], ['a'])).toEqual([]);
  });
  /* Décision 63 : « que le rapprochement se fasse lorsque j'ajouterai un relevé
     à jour ». La décision 41 la proposait seulement, et chaque achat noté à la
     main redemandait un clic à l'import. */
  it('une dépense déjà notée se rapproche seule, au même montant et à une semaine', () => {
    const notee = (id: string, date: string, plus: Partial<EcritureRapprochable> = {}) =>
      ech(id, date, 150, { nature: 'depense', aPayer: false, ...plus });
    expect(surs([ligne('a', '2026-11-16', -150)], [notee('d', '2026-11-12')])).toEqual([['a', 'd']]);
    // Deux repas au même prix la même semaine : rien ne dit lequel.
    expect(surs([ligne('a', '2026-11-16', -150)], [notee('d', '2026-11-12'), notee('e', '2026-11-14')])).toEqual([]);
    // Payée sur le compte perso : ce débit est autre chose.
    expect(surs([ligne('a', '2026-11-16', -150)], [notee('d', '2026-11-12', { horsBanque: true })])).toEqual([]);
    expect(surs([ligne('a', '2026-11-30', -150)], [notee('d', '2026-11-12')])).toEqual([]);
  });
  it('un encaissement déjà au livre se rattache', () => {
    expect(surs([ligne('a', '2026-11-26', 8640)], [ech('r', '2026-11-26', 8640, { nature: 'recette', aPayer: false })])).toEqual([['a', 'r']]);
  });
});

describe('une règle posée est un second signe', () => {
  const assurance = (id: string, montant: number) => ligne(id, '2026-12-03', montant, 'PRLV ASSURANCE DEMO 0312');
  it('classe le même libellé au même montant', () => {
    expect(surs([assurance('a', -42)], [], [regle('prlv assurance demo', -42)])).toEqual([['a', 'r1']]);
  });
  it('redemande quand le montant a changé, ou le sens', () => {
    expect(surs([assurance('a', -58)], [], [regle('prlv assurance demo', -42)])).toEqual([]);
    expect(surs([assurance('a', 42)], [], [regle('prlv assurance demo', -42)])).toEqual([]);
  });
  it('s’efface devant une écriture de même montant : la dépense compterait deux fois', () => {
    const saisie = ech('d', '2026-12-02', 42, { nature: 'depense', aPayer: false });
    expect(surs([assurance('a', -42)], [saisie], [regle('prlv assurance demo', -42)])).toEqual([['a', 'd']]);
    // Même lointaine : une échéance de septembre encore impayée explique peut-être ce débit.
    expect(surs([assurance('a', -42)], [ech('e', '2026-09-15', 42)], [regle('prlv assurance demo', -42)])).toEqual([]);
  });
});

describe('ce qu’un libellé a de stable', () => {
  it('perd ses dates et ses références, garde son nom', () => {
    expect(cleDeLibelle('PRLV  ASSURANCE Démo 03/11 REF4521')).toBe('prlv assurance demo ref4521'.replace(' ref4521', ''));
  });
  it('ne nomme personne : pas de clé, donc pas de règle', () => {
    expect(cleDeLibelle('VIR SEPA 0042')).toBeNull();
    expect(cleDeLibelle('')).toBeNull();
  });
  it('un prélèvement public ne suit jamais une règle', () => {
    expect(estPrelevementPublic('PRLV URSSAF ILE DE FRANCE')).toBe(true);
    expect(regleDe({ libelle: 'PRLV URSSAF DEMO', montant: euros(-10) }, [regle('prlv urssaf demo', -10)])).toBeNull();
  });
  it('une règle fabriquée ne passe pas', () => {
    const bonne = regle('prlv assurance demo', -42);
    expect(regleLisible(bonne)).toBe(true);
    for (const [quoi, r] of Object.entries({
      cleTropLarge: { ...bonne, cle: 'vir' }, montantNul: { ...bonne, montant: 0 }, infini: { ...bonne, montant: Infinity },
      controle: { ...bonne, cle: 'a\u0000bcd' }, suite: { ...bonne, suite: { type: 'effacer' } }, credit: { ...bonne, montant: 42 },
      repas: { ...bonne, suite: { ...bonne.suite, categorie: 'Repas' } }, taux: { ...bonne, suite: { ...bonne.suite, tauxTva: 1.2 } }, rien: null
    })) expect(regleLisible(r), quoi).toBe(false);
  });
});
