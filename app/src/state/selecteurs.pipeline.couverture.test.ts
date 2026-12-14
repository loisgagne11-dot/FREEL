import { describe, expect, it } from 'vitest';
import { type DateISO, type Mois, dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from './schema';
import { encaissementsAttendusDetailles } from './selecteurs.pipeline';

/*
 * Lot 70 : la facture émise REMPLACE le planning du mois qu'elle couvre
 * (décision du propriétaire, 14/12). Noms et montants fictifs.
 *
 * Décembre 2026 : vingt-trois jours de semaine, moins le 25, férié — vingt-deux
 * journées à 500 €, 11 000 € planifiés.
 */
const aujourdhui = new Date('2026-12-14T10:00:00');
const horizon: readonly Mois[] = ['2026-12', '2027-01', '2027-02', '2027-03'].map((m) => mois(m));

const mission = (rythmes: Mission['entites'][number]['rythmes'], facturation?: Mission['facturation']): Mission => ({
  id: 'm1', clientId: null, clientNom: 'Client Démo', description: 'Mission fictive',
  tjm: euros(500), debut: dateISO('2026-12-01'), fin: dateISO('2026-12-31'), statut: 'active',
  ...(facturation === undefined ? {} : { facturation }),
  entites: [{
    id: 'm1-co', nom: 'Client Démo', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes, ajustements: {}
  }]
});

const semaine = { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 } as const;
const toutDecembre = mission([{ du: dateISO('2026-12-01'), au: dateISO('2026-12-31'), parJour: semaine, tjm: euros(500) }]);

const facture = (clientNom: string, montant: number, emiseLe: DateISO, moisFacture?: Mois): Recette => ({
  id: `r-${clientNom}-${emiseLe}`, clientNom, libelle: 'Mission fictive', montant: euros(montant),
  emiseLe, encaisseeLe: null, modeReglement: null, numero: '2026-901',
  ...(moisFacture === undefined ? {} : { moisFacture })
});

/** Tout ce qui est attendu sur l'horizon, factures et planning confondus. */
function attendu(faits: Faits): number {
  const { factures, planning } = encaissementsAttendusDetailles(faits, horizon, aujourdhui);
  let total = 0;
  for (const m of horizon) total += (factures.get(m) ?? 0) + (planning.get(m) ?? 0);
  return total;
}

describe('la facture émise remplace le planning du mois qu’elle couvre', () => {
  /* Sans la règle, le mois facturé était attendu deux fois — la facture, puis
     le planning entier : 20 500 € au lieu de 9 500 €. La projection, la
     provision d'impôt et le versement tenable en étaient gonflés d'autant. */
  it('une facture émise pour le mois : seul son montant est attendu', () => {
    const faits: Faits = {
      ...faitsVides(), missions: [toutDecembre],
      recettes: [facture('Client Démo', 9500, dateISO('2026-12-14'))]
    };
    expect(attendu({ ...faits, recettes: [] })).toBe(11_000);
    expect(attendu(faits)).toBe(9_500);
  });

  /* Retirer le planning sur la facture de n'importe quel payeur effacerait la
     part qu'un autre client doit encore : l'argent attendu disparaîtrait de la
     projection sans avoir été facturé à personne. */
  it('la facture d’un autre payeur ne couvre pas le mois', () => {
    const faits: Faits = {
      ...faitsVides(), missions: [toutDecembre],
      recettes: [facture('Autre Client Démo', 9500, dateISO('2026-12-14'))]
    };
    expect(attendu(faits)).toBe(20_500);
  });

  /* Facturée client par client : la plage du 1er au 15 décembre part à une
     agence (onze journées, 5 500 €), le reste au client (onze journées,
     5 500 €). La facture de l'agence ne retire que sa part. */
  it('facturée client par client, seule la part du payeur facturé est retirée', () => {
    const faits: Faits = {
      ...faitsVides(),
      missions: [mission([
        { du: dateISO('2026-12-01'), au: dateISO('2026-12-15'), parJour: semaine, tjm: euros(500), facturerA: 'Agence Démo' },
        { du: dateISO('2026-12-16'), au: dateISO('2026-12-31'), parJour: semaine, tjm: euros(500) }
      ], 'par_client')],
      recettes: [facture('Agence Démo', 5000, dateISO('2026-12-14'))]
    };
    expect(attendu(faits)).toBe(5_000 + 5_500);
  });

  /* La facture de novembre envoyée en décembre couvre novembre : lue à sa date
     d'émission, elle effacerait le planning de décembre, que personne n'a
     encore facturé. */
  it('la facture de novembre émise en décembre laisse décembre au planning', () => {
    const faits: Faits = {
      ...faitsVides(), missions: [toutDecembre],
      recettes: [facture('Client Démo', 9500, dateISO('2026-12-03'), mois('2026-11'))]
    };
    expect(attendu(faits)).toBe(9_500 + 11_000);
  });
});
