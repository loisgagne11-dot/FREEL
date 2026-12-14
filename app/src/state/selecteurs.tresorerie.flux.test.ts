import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { type Faits, completerFaitsCourants, faitsVides } from './schema';
import { etatProjection } from './selecteurs.argent';
import { tresorerieDeLAnnee, tresorerieDouzeMois } from './selecteurs.tresorerie';

/**
 * LES GRAPHES DES FLUX (lot 70, T1) : les charges de l'activité, l'arrivé et
 * l'attendu — sans toucher à la projection.
 */

const JUIN = new Date(2026, 5, 10, 12);
const DECEMBRE = new Date(2026, 11, 14, 12);

const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);

function poser(m: Partial<Faits> = {}): Faits {
  return {
    ...faitsVides(),
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01'), urssafPeriodicite: 'trimestriel' },
    soldeInitial: euros(10_000),
    soldeInitialAu: dateISO('2026-01-01'),
    reserve: euros(2_000),
    ...m
  } as Faits;
}

const depense = (id: string, montant: number, payee: string) => ({
  id, libelle: 'Matériel', fournisseur: 'Fournisseur d’essai', provenance: 'france',
  montantTtc: euros(montant), tauxTva: 0.2, payeeLe: dateISO(payee), justificatifId: null, rapprochement: 'en_attente'
});

const versementASoi = (id: string, montant: number, le: string) => ({
  id, date: dateISO(le), montant: euros(-montant), nature: 'versementASoi' as const, libelle: ''
});

const recette = (id: string, montant: number, emise: string, echeance: string, encaissee: string | null) => ({
  id, clientNom: 'Client d’essai', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(emise), encaisseeLe: encaissee === null ? null : dateISO(encaissee),
  modeReglement: encaissee === null ? null : 'virement' as const, numero: id, echeanceLe: dateISO(echeance)
});

/**
 * LE DISPONIBLE, LE TENABLE ET `sorties` NE BOUGENT PAS.
 *
 * Valeurs relevées sur la démonstration AVANT le lot, sans aucune
 * modification du code : le graphe change de lecture, pas la projection. Si
 * l'une bougeait, le titre de la Trésorerie, la balance du rapport et le
 * tableau changeraient sans qu'aucune décision ne l'ait voulu.
 */
describe('ce que le graphe des flux ne touche pas', () => {
  it('démonstration au 10 juin : tenable 1 921 €, disponibles et sorties inchangés', () => {
    const t = tresorerieDouzeMois(DEMO, JUIN);
    expect(t.versementTenable).toBe(1_921);
    expect(t.mois.map((m) => (m.disponible === null ? null : Math.round(m.disponible)))).toEqual([
      4_796, 6_742, 7_045, 9_018, 16_902, 20_435, 18_439, 16_443, 14_447, 12_451, 10_455, 8_459, 6_463, 4_467, 2_471
    ]);
    expect(t.mois.map((m) => Math.round(m.sorties * 100) / 100)).toEqual([
      2_300, 3_947.52, 2_735.98, 2_025, 4_148, 1_996, 1_996, 4_758, 1_996, 1_996, 1_996, 1_996, 1_996, 1_996, 1_996
    ]);
  });

  it('démonstration au 14 décembre : tenable 890 €, disponibles et sorties inchangés', () => {
    const t = tresorerieDouzeMois(DEMO, DECEMBRE);
    expect(t.versementTenable).toBe(890);
    expect(t.mois.slice(3).map((m) => Math.round(m.disponible ?? Number.NaN))).toEqual([
      13_337, 12_350, 11_363, 10_376, 9_389, 8_402, 7_415, 6_428, 5_441, 4_454, 3_467, 2_480
    ]);
    expect(tresorerieDeLAnnee(DEMO, 2026, DECEMBRE).map((m) => Math.round(m.sorties * 100) / 100)).toEqual([
      840.84, 0, 2_300, 3_947.52, 2_735.98, 560.96, 0, 0, 0, 0, 0, 2_957
    ]);
  });
});

/**
 * Le versé (ou le versement tenable) comptait comme une charge : chaque mois
 * portait « d'énormes dépenses » qui n'étaient que le salaire qu'on se verse.
 */
describe('les charges de l’activité ne contiennent jamais « pour toi »', () => {
  it('mois constaté : le versé reste dans `sorties`, pas dans les charges de l’activité', () => {
    const base = {
      depenses: [depense('d1', 500, '2026-02-10')] as never,
      echeances: [{
        id: 'e1', nature: 'urssaf' as const, montant: euros(800), montantPaye: euros(800),
        echeanceLe: dateISO('2026-02-05'), payeeLe: dateISO('2026-02-05')
      }]
    };
    const fevrier = (f: Faits) => tresorerieDeLAnnee(f, 2026, JUIN).find((m) => m.mois === '2026-02');
    const sans = fevrier(poser(base));
    const avec = fevrier(poser({ ...base, mouvementsDuCompte: [versementASoi('v1', 2_000, '2026-02-20')] as never }));
    expect(avec?.pourToi).toBe(2_000);
    expect(avec?.sorties).toBe(3_300);
    expect(avec?.chargesActivite).toBe(1_300);
    expect(sans?.chargesActivite).toBe(1_300);
  });

  it('mois constaté : l’impôt mis de côté est une charge de l’activité, nommée impôt', () => {
    const mars = tresorerieDeLAnnee(poser({
      mouvementsBancaires: [
        { id: 'b1', date: dateISO('2026-03-12'), montant: euros(-400), libelle: 'VIR', sansContrepartie: 'impot', ignoree: false },
        { id: 'b2', date: dateISO('2026-03-15'), montant: euros(-100), libelle: 'VIR', sansContrepartie: 'autre', ignoree: false }
      ] as never
    }), 2026, JUIN).find((m) => m.mois === '2026-03');
    expect(mars?.arrive?.impotMisDeCote).toBe(400);
    expect(mars?.arrive?.autresSorties).toBe(100);
    expect(mars?.chargesActivite).toBe(500);
  });

  it('mois prévus : charges du dû et dépenses, sans le versement tenable', () => {
    const t = tresorerieDouzeMois(DEMO, JUIN);
    const futurs = t.mois.filter((m) => m.nature === 'prevu' && m.mois !== '2026-06');
    expect(futurs.every((m) => m.pourToi === 1_921)).toBe(true);
    for (const m of futurs) {
      expect(m.arrive).toBeNull();
      expect(m.chargesActivite).toBeCloseTo(m.sorties - m.pourToi, 6);
    }
    // Juillet : 4 148 € de sorties, dont 1 921 € pour toi — 2 227 € de charges.
    expect(Math.round(futurs[0]?.chargesActivite ?? 0)).toBe(2_227);
  });
});

/**
 * LE MOIS COURANT : CE QUI EST ARRIVÉ, PUIS CE QUI EST ATTENDU.
 *
 * Le 10 juin, 300 € de dépenses par mois ordinaire, 250 € déjà payés le 5 :
 * le mois en attend encore 50 €. La projection prenait 300 € en plus des
 * 250 € : 550 € de dépenses pour un mois qui en coûte 300.
 */
describe('le mois courant', () => {
  // Douze mois entiers à 300 € : la moyenne d'un mois ordinaire (`moisDUnMoisOrdinaire`).
  const historique = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(2025, 5 + i, 15);
    return depense(`h${i}`, 300, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`);
  });

  it('n’attend des dépenses que le reste de la moyenne, sans compter deux fois le déjà payé', () => {
    const faits = poser({ depenses: [...historique, depense('j1', 250, '2026-06-05')] as never });
    const moyenne = etatProjection(faits, JUIN).depensesMensuelles;
    expect(moyenne).toBe(300);
    const juin = tresorerieDouzeMois(faits, JUIN).mois.find((m) => m.mois === '2026-06');
    expect(juin?.arrive?.depenses).toBe(250);
    expect(juin?.attendu?.depenses).toBe(50);
    expect(juin?.chargesActivite).toBe(300 + (juin?.attendu?.charges ?? []).reduce((t, c) => t + c.montant, 0));
    // `sorties` garde la moyenne entière : la projection, qu'on ne touche pas, la prend.
    expect(juin?.depenses).toBe(300);
  });

  it('n’attend plus aucune dépense quand le mois a déjà payé plus que la moyenne', () => {
    const faits = poser({ depenses: [...historique, depense('j1', 450, '2026-06-05')] as never });
    const juin = tresorerieDouzeMois(faits, JUIN).mois.find((m) => m.mois === '2026-06');
    expect(juin?.arrive?.depenses).toBe(450);
    expect(juin?.attendu?.depenses).toBe(0);
  });

  it('montre l’encaissé du mois comme arrivé, et la facture échue comme en retard', () => {
    const faits = poser({
      recettes: [
        recette('r1', 3_000, '2026-05-20', '2026-06-04', '2026-06-04'),
        recette('r2', 2_000, '2026-03-01', '2026-04-01', null)
      ] as never
    });
    const juin = tresorerieDouzeMois(faits, JUIN).mois.find((m) => m.mois === '2026-06');
    expect(juin?.arrive?.entrees).toBe(3_000);
    expect(juin?.attendu?.entrees).toBe(2_000);
    expect(juin?.attendu?.enRetard).toBe(2_000);
    // Un mois clos ne porte pas d'attendu ; un mois à venir, pas d'arrivé.
    const t = tresorerieDouzeMois(faits, JUIN).mois;
    expect(t[0]?.attendu).toBeNull();
    expect(t[4]?.arrive).toBeNull();
  });
});
