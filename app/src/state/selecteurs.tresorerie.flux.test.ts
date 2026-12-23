import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { type Faits, completerFaitsCourants, faitsVides } from './schema';
import { etatProjection } from './selecteurs.argent';
import { tresorerieDeLAnnee, tresorerieDouzeMois } from './selecteurs.tresorerie';

/**
 * LES GRAPHES DES FLUX (lot 70, T1) : les charges de l'activité, l'arrivé et
 * l'attendu. Puis le mois courant (lot 70, T2) : la projection ne lui retire
 * plus que le reste de ses dépenses — elle comptait deux fois le déjà payé.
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
 * LE DISPONIBLE, LE TENABLE ET `sorties` DE LA DÉMONSTRATION, FIGÉS.
 *
 * Relevés avant le lot 70, puis déplacés DÉLIBÉRÉMENT par le correctif du
 * mois courant (T2), et seulement de ce qu'il explique. Si l'un bougeait
 * encore sans décision, le titre de la Trésorerie, la balance du rapport et
 * le tableau changeraient sans que personne ne l'ait voulu.
 *
 * Le 10 juin : la moyenne d'un mois ordinaire est de 75 €, et juin en a déjà
 * payé au moins autant. Le solde de départ les a retirés ; la projection les
 * retirait une seconde fois. L'écart vaut le déjà payé, plafonné à la
 * moyenne : 75 €. Avant → après :
 *  - tenable : 1 921 → 1 927 € (75 € de plus au disponible, rendus sur les
 *    douze mois jusqu'au point bas de mai 2027 : ⌊75 / 12⌋ = 6 €) ;
 *  - disponible sans versement : chaque mois prévu + 75 € (10 939 → 11 014 en
 *    juin, …, 25 523 → 25 598 en mai 2027) ;
 *  - disponible versement pris : + 75 − 6 × (rang du mois) — 9 018 → 9 087 en
 *    juin, 2 471 → 2 474 au point bas de mai ;
 *  - sorties de juin : 2 025 → 2 516,96 € — l'attendu seul plus la moyenne
 *    entière (29 + 1 921 + 75) devient l'arrivé (560,96, le payé du mois)
 *    plus l'attendu (29 de dû, 1 927 pour toi, 0 de dépenses restantes) ;
 *  - sorties des mois suivants : + 6 € (le tenable) ; mois clos inchangés.
 *
 * Lot 114 : 15 € de TVA passent de juin à juillet. La TVA encaissée en juin se
 * déclare en juillet ; la CA3 de mai, payée en juin, n'en prend pas la charge.
 *
 * Le 14 décembre, décembre n'a encore payé aucune dépense : le reste vaut la
 * moyenne entière, rien ne bouge — 890 €, disponibles et sorties identiques.
 */
describe('la démonstration, figée', () => {
  it('au 10 juin : tenable 1 927 €, le disponible décalé du déjà payé de juin', () => {
    const t = tresorerieDouzeMois(DEMO, JUIN);
    expect(t.versementTenable).toBe(1_927);
    // Juin : 4 160 € arrivés plus 1 200 € attendus (1 200 seuls avant le lot 70).
    expect(t.mois[3]?.entrees).toBe(4_160 + 1_200);
    expect(t.mois.map((m) => (m.disponible === null ? null : Math.round(m.disponible)))).toEqual([
      4_796, 6_742, 7_045, 9_087, 16_965, 20_492, 18_490, 16_488, 14_486, 12_484, 10_482, 8_480, 6_478, 4_476, 2_474
    ]);
    expect(t.mois.slice(3).map((m) => m.disponibleSansVersement)).toEqual([
      11_014, 20_819, 26_273, 26_198, 26_123, 26_048, 25_973, 25_898, 25_823, 25_748, 25_673, 25_598
    ]);
    expect(t.mois.map((m) => Math.round(m.sorties * 100) / 100)).toEqual([
      2_300, 3_947.52, 2_735.98, 2_501.96, 4_169, 2_002, 2_002, 4_764, 2_002, 2_002, 2_002, 2_002, 2_002, 2_002, 2_002
    ]);
  });

  it('au 14 décembre : tenable 890 €, rien ne bouge — décembre n’a encore rien payé', () => {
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
        { id: 'b1', date: dateISO('2026-03-12'), montant: euros(-400), libelle: 'VIR', sansContrepartie: 'remuneration', impot: { montant: euros(400), exercice: 2026 }, ignoree: false },
        { id: 'b2', date: dateISO('2026-03-15'), montant: euros(-100), libelle: 'VIR', sansContrepartie: 'autre', ignoree: false }
      ] as never
    }), 2026, JUIN).find((m) => m.mois === '2026-03');
    expect(mars?.arrive?.impotMisDeCote).toBe(400);
    expect(mars?.arrive?.autresSorties).toBe(100);
    expect(mars?.chargesActivite).toBe(500);
  });

  it('mois prévus, mois courant compris : charges du dû et dépenses, sans « pour toi »', () => {
    const t = tresorerieDouzeMois(DEMO, JUIN);
    const prevus = t.mois.filter((m) => m.nature === 'prevu');
    const futurs = prevus.filter((m) => m.mois !== '2026-06');
    expect(futurs.every((m) => m.pourToi === 1_927)).toBe(true);
    for (const m of futurs) expect(m.arrive).toBeNull();
    for (const m of prevus) expect(m.chargesActivite).toBeCloseTo(m.sorties - m.pourToi, 6);
    // Juillet : 4 169 € de sorties, dont 1 927 € pour toi — 2 242 € de charges.
    expect(Math.round(futurs[0]?.chargesActivite ?? 0)).toBe(2_242);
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
    // Le payé plus le reste : la moyenne, ici — pas la moyenne EN PLUS du payé.
    expect(juin?.depenses).toBe(300);
  });

  it('n’attend plus aucune dépense quand le mois a déjà payé plus que la moyenne', () => {
    const faits = poser({ depenses: [...historique, depense('j1', 450, '2026-06-05')] as never });
    const juin = tresorerieDouzeMois(faits, JUIN).mois.find((m) => m.mois === '2026-06');
    expect(juin?.arrive?.depenses).toBe(450);
    expect(juin?.attendu?.depenses).toBe(0);
    // Le mois a dépensé 450 € : c'est ce qu'il coûte, pas la moyenne.
    expect(juin?.depenses).toBe(450);
  });

  /*
   * La projection du disponible part du solde d'aujourd'hui, qui a déjà payé
   * les 250 € de juin. Lui retirer encore la moyenne entière (300 €) faisait
   * coûter 550 € à un mois de 300, et le versement tenable s'en trouvait
   * abaissé — de l'argent qu'on pouvait se verser, déclaré indisponible.
   */
  it('le disponible de fin de mois ne perd que le reste des dépenses, puis la moyenne entière', () => {
    const faits = poser({ depenses: [...historique, depense('j1', 250, '2026-06-05')] as never });
    const { projection } = etatProjection(faits, JUIN);
    const [juin, juillet] = projection.mois;
    // Aucune recette : ni charge qui naît, ni entrée — seules les dépenses bougent.
    expect(juin?.charges).toBe(0);
    expect(juin?.depenses).toBe(50);
    expect(juin?.sansVersement).toBe(projection.depart - 50);
    expect(juillet?.depenses).toBe(300);
    expect(juillet?.sansVersement).toBe((juin?.sansVersement ?? 0) - 300);
    // Le solde suit le même mouvement : le dû ne dérive pas du payé.
    expect(juin?.du).toBe(juillet?.du);
  });

  /*
   * Les barres et la courbe disent le même mois : ce que la barre hachurée
   * attend de dépenses est exactement ce que la courbe retire. Deux calculs
   * du « reste » finiraient par ne pas tomber d'accord, et la carte se
   * contredirait d'un mois sur l'autre.
   */
  it('barres et courbe se réconcilient : les dépenses attendues du mois sont celles que retire le disponible', () => {
    for (const paye of [0, 250, 450]) {
      const faits = poser({ depenses: [...historique, ...(paye > 0 ? [depense('j1', paye, '2026-06-05')] : [])] as never });
      const t = tresorerieDouzeMois(faits, JUIN);
      const juin = t.mois.find((m) => m.mois === '2026-06');
      expect(juin?.attendu?.depenses).toBe(Math.max(0, 300 - paye));
      expect(t.disponible - (juin?.disponibleSansVersement ?? Number.NaN)).toBe(juin?.attendu?.depenses);
    }
  });

  /*
   * `sorties` du mois courant, que le tableau écrit : tout ce qui quitte le
   * compte dans le mois. Il prenait l'attendu seul plus la moyenne entière —
   * l'URSSAF, le versé et les dépenses du 5 juin manquaient, et ces mêmes
   * dépenses comptaient une seconde fois dans la moyenne.
   */
  it('les sorties du mois courant : l’arrivé du mois, plus l’attendu restant, sans double compte', () => {
    const faits = poser({
      depenses: [...historique, depense('j1', 250, '2026-06-05')] as never,
      echeances: [{
        id: 'e1', nature: 'urssaf' as const, montant: euros(800), montantPaye: euros(800),
        echeanceLe: dateISO('2026-06-05'), payeeLe: dateISO('2026-06-05')
      }],
      mouvementsDuCompte: [versementASoi('v1', 1_000, '2026-06-03')] as never
    });
    const t = tresorerieDouzeMois(faits, JUIN);
    const juin = t.mois.find((m) => m.mois === '2026-06');
    const duAttendu = (juin?.attendu?.charges ?? []).reduce((s, c) => s + c.montant, 0);
    // L'URSSAF payée le 5 n'est qu'arrivée : la retrouver attendue la compterait deux fois.
    expect((juin?.attendu?.charges ?? []).some((c) => c.le === '2026-06-05')).toBe(false);
    expect(duAttendu).toBe(0);
    expect(juin?.arrive?.chargesActivite).toBe(800 + 250);
    expect(juin?.arrive?.pourToi).toBe(1_000);
    // Le versé du 3 juin est déjà une part du tenable : juin n'en attend que le
    // reste. L'ancienne attente y ajoutait le tenable entier — le double compte
    // que corrige `versementRestantDuMois`.
    expect(juin?.sorties).toBe(800 + 1_000 + 250 + duAttendu + Math.max(0, t.versementTenable - 1_000) + 50);
    expect(juin?.depenses).toBe(300);
  });

  it('montre l’encaissé du mois comme arrivé, la facture échue comme en retard, et les deux dans les entrées du mois', () => {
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
    // Le total du mois, que le tableau écrit en face des sorties : l'arrivé
    // plus l'attendu. Le découpage factures / planning reste celui de l'attendu.
    expect(juin?.entrees).toBe(3_000 + 2_000);
    expect((juin?.entreesFactures ?? 0) + (juin?.entreesPlanning ?? 0)).toBe(2_000);
    // Un mois clos ne porte pas d'attendu ; un mois à venir, pas d'arrivé.
    const t = tresorerieDouzeMois(faits, JUIN).mois;
    expect(t[0]?.attendu).toBeNull();
    expect(t[4]?.arrive).toBeNull();
  });
});
