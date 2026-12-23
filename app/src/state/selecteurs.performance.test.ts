import { describe, expect, it } from 'vitest';
import { type Mois, type Resolution, dateISO, euros } from '../domain/types';
import { type Faits, type Recette, faitsVides } from './schema';
import { capaciteParMois } from './selecteurs.performance';
import { coutReelDeDepense, resultatParMoisEntier } from './selecteurs.analyse';
import { depensesMoyennesRecentes } from './selecteurs.depensesPrevues';
import { moyennesDeRemuneration } from '../domain/calculs/capaciteVersement.moyennes';
import { chargerJeu } from '../test/jeu-d-essai';

/*
 * Le résultat projeté, le reste à encaisser et la composition d'un mois sont
 * partis avec la carte « CA facturé vs encaissé » (lot 50, décision 27) : leurs
 * règles — cotisations au taux de chaque mois, pipeline sans prospect — sont
 * tenues par celles du bénéfice projeté (`selecteurs.analyse.test`). Reste ici
 * la capacité de versement de la vue Année.
 */

/** La valeur, hypothèse comprise : sans foyer fiscal, la capacité est avant impôt et le dit. */
function lue<T>(r: Resolution<T> | undefined): T {
  if (r === undefined || r.statut === 'refuse') throw new Error(r?.motif ?? 'mois absent');
  return r.valeur;
}

function faits(modifications: Partial<Faits> = {}): Faits {
  return { ...faitsVides(), ...modifications };
}

/**
 * Une entreprise dont l'ACRE s'éteint au 1er juillet 2026.
 *
 * Début d'activité en juillet 2025, ACRE de quatre trimestres : les mois de
 * janvier à juin 2026 sont à demi-taux (12,8 % en BNC), ceux de juillet à
 * décembre au taux plein (25,6 %).
 */
function entrepriseSousAcre(): Faits['entreprise'] {
  return {
    ...faitsVides().entreprise,
    typeActivite: 'BNC',
    acre: true,
    debutActivite: dateISO('2025-07-01')
  };
}

let compteur = 0;
function recette(o: Partial<Recette> = {}): Recette {
  compteur += 1;
  return {
    id: `r${compteur}`,
    clientNom: 'Client d’essai',
    libelle: 'Prestation',
    montant: euros(10_000),
    emiseLe: dateISO('2026-03-31'),
    encaisseeLe: null,
    modeReglement: null,
    numero: `2026-${String(compteur).padStart(3, '0')}`,
    ...o
  };
}

const LE_15_DECEMBRE = new Date('2026-12-15T10:00:00Z');

/* ─────────────────────────────────────────────────────────────────────────
   Capacité de versement
   ───────────────────────────────────────────────────────────────────────── */

describe('capacité de versement par mois', () => {
  const f = faits({
    entreprise: entrepriseSousAcre(),
    recettes: [
      recette({ encaisseeLe: dateISO('2026-03-20'), emiseLe: dateISO('2026-02-28') }),
      recette({ encaisseeLe: dateISO('2026-10-20'), emiseLe: dateISO('2026-09-30') })
    ],
    mouvementsBancaires: [{
      id: 'mv1', date: dateISO('2026-03-25'), libelle: 'Virement perso',
      montant: euros(-2500), sansContrepartie: 'remuneration', ignoree: false, rapprocheAvec: null
    }]
  });
  const parMois = capaciteParMois(f, LE_15_DECEMBRE);
  const capacite = (n: number) => parMois[n - 1];

  /**
   * L'ACRE S'ÉTEINT EN COURS D'ANNÉE, ET LA BARRE DE MARS N'EST PAS CELLE
   * D'OCTOBRE.
   *
   * Un taux unique aurait donné deux barres identiques pour deux mois qui ne
   * coûtent pas la même chose — et si c'est le demi-taux qui l'emporte, la
   * barre d'octobre inviterait à se verser 1 280 € de trop.
   */
  it('applique à chaque mois le taux de ce mois-là', () => {
    const mars = capacite(3);
    const octobre = capacite(10);
    // CFP comprise : 12,8 % + 0,2 % contre 25,6 % + 0,2 %.
    expect(lue(mars).charges).toBe(1300);
    expect(lue(octobre).charges).toBe(2580);
  });

  it('porte le versé constaté d’un mois passé', () => {
    const mars = lue(capacite(3));
    expect(mars.nature).toBe('constate');
    expect(mars.verse).toBe(2500);
  });

  /**
   * UN MOIS À VENIR N'A AUCUN VERSÉ.
   *
   * Le hachuré ne dit rien d'autre. Si cette règle sautait, l'écran
   * dessinerait un plein dans une barre projetée.
   */
  it('ne fabrique aucun versé sur un mois à venir', () => {
    // Octobre doit ATTENDRE quelque chose : sans cela il s'abstient (lot R),
    // et ce test ne vérifiait plus rien depuis — la garde le faisait sortir
    // avant sa première assertion. Une facture émise en juin, d'échéance
    // octobre, lui donne un encaissement attendu.
    const avecAttendu = faits({
      ...f,
      recettes: [...f.recettes, recette({
        emiseLe: dateISO('2026-06-10'), encaisseeLe: null, echeanceLe: dateISO('2026-10-15')
      })]
    });
    const parMoisEnJuin = capaciteParMois(avecAttendu, new Date('2026-06-15T10:00:00Z'));
    const octobre = lue(parMoisEnJuin[9]);
    expect(octobre.nature).toBe('projete');
    expect(octobre.verse).toBeNull();
  });

  it('s’abstient sur un mois dont le barème ne couvre pas la période', () => {
    const ancien = faits({ recettes: [recette({ encaisseeLe: dateISO('2023-05-20') })] });
    const parMois2023 = capaciteParMois(ancien, new Date('2023-06-15T10:00:00Z'));
    expect(parMois2023[4]?.statut).toBe('refuse');
    // Le mois reste dans la liste : le retirer décalerait les onze autres.
    expect(parMois2023).toHaveLength(12);
  });

  it('rend une capacité nulle sur un mois sans encaissement ni dépense', () => {
    const fevrier = lue(capacite(2));
    expect(fevrier.encaisse).toBe(0);
    expect(fevrier.capacite).toBe(0);
  });
});


/**
 * UN SEUL IMPÔT SUR UN MÊME ÉCRAN (propriétaire, 22/12).
 *
 * « on écrit “bénéfice après impôt”, et en dessous c'est 4 049 € par mois. Tu
 * me dis que cette valeur n'est pas après impôt ? » Elle l'était ; c'est le
 * versable du mois qui portait un autre impôt. La moyenne des mois finis doit
 * retomber sur le bénéfice par mois : oublier l'impôt, compter les dépenses au
 * TTC ou perdre la CFE fait tomber ce test.
 */
describe('le versable et le bénéfice après impôt', () => {
  it('la moyenne versable des mois finis est le bénéfice après impôt par mois', () => {
    const f = chargerJeu();
    const colonnes = capaciteParMois(f, LE_15_DECEMBRE)
      .map((c, i) => ({ mois: `2026-${String(i + 1).padStart(2, '0')}` as Mois, c }));
    const { capacite } = moyennesDeRemuneration(colonnes, '2026-12' as Mois, () => true);
    const parMois = lue(resultatParMoisEntier(f, '2026-01' as Mois, LE_15_DECEMBRE)).parMois;
    expect(capacite.valeur).not.toBeNull();
    expect(Math.abs((capacite.valeur ?? 0) - parMois)).toBeLessThan(0.02);
  });

  it('un mois à venir compte ses dépenses au coût réel, comme les mois passés', () => {
    const jeu = chargerJeu();
    // Une facture à échoir en décembre : sans rien d'attendu, le mois s'abstient.
    const f: Faits = { ...jeu, recettes: [...jeu.recettes, recette({ emiseLe: dateISO('2026-10-10'), echeanceLe: dateISO('2026-12-10') })] };
    const octobre = new Date('2026-10-15T10:00:00Z');
    const m = '2026-10' as Mois;
    const reel = depensesMoyennesRecentes(f, m, (d) => coutReelDeDepense(f, d).cout) ?? 0;
    expect(reel).toBeLessThan(depensesMoyennesRecentes(f, m) ?? 0);
    const futurs = capaciteParMois(f, octobre).slice(11).filter((c) => c.statut !== 'refuse');
    expect(futurs.length).toBeGreaterThan(0);
    const cfe = f.echeances.filter((e) => e.nature === 'cfe' && e.echeanceLe.startsWith('2026-12'))
      .reduce((s, e) => s + (e.montantPaye ?? e.montant), 0);
    for (const c of futurs) expect(lue(c).depenses).toBeCloseTo(reel + cfe, 2);
  });

  it('la CFE est retirée au mois de son échéance', () => {
    const f = chargerJeu();
    const sans = { ...f, echeances: f.echeances.filter((e) => e.nature !== 'cfe') };
    const de = (x: Faits) => lue(capaciteParMois(x, LE_15_DECEMBRE)[11]).depenses;
    const cfe = f.echeances.filter((e) => e.nature === 'cfe' && e.echeanceLe.startsWith('2026-12'))
      .reduce((t, e) => t + (e.montantPaye ?? e.montant), 0);
    expect(cfe).toBeGreaterThan(0);
    expect(de(f) - de(sans)).toBeCloseTo(cfe, 2);
  });
});
