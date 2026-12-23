/**
 * Les cotisations d'un travailleur indépendant HORS micro-entreprise, sur son
 * revenu professionnel : ce que paierait une profession libérale non
 * réglementée affiliée à la sécurité sociale des indépendants si elle quittait
 * le micro-BNC pour la déclaration contrôlée (lot 43).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN BARÈME À PART, ET PAS LE TAUX MICRO
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'option pour la déclaration contrôlée fait sortir du micro-social, qui
 * suppose le micro-fiscal (CSS L.613-7) : les cotisations ne sont plus un
 * pourcentage des recettes, mais un barème par risque sur le revenu — maladie
 * progressive, retraite de base, complémentaire, invalidité-décès,
 * allocations familiales progressives, CSG-CRDS, minima. Appliquer le taux
 * micro au bénéfice ferait passer l'arbitrage pour gagnant à tort ou à
 * travers : sur 60 000 € de recettes, l'écart entre les deux lectures dépasse
 * plusieurs milliers d'euros, et c'est lui qui décide du résultat.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'ASSIETTE DEPUIS 2025 : AVANT COTISATIONS, MOINS 26 %
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Réforme de l'assiette sociale (LFSS 2024, art. 18 ; décret 2024-688), pour
 * les périodes courant depuis le 1er janvier 2025 : une seule assiette pour
 * les cotisations ET la CSG-CRDS, le revenu professionnel « hors cotisations
 * et contributions sociales », diminué d'un abattement de 26 % borné entre
 * 1,76 % et 130 % du PASS (CSS L.136-3, D.136-5). Conséquence qui simplifie
 * tout : les cotisations ne dépendent plus d'elles-mêmes. L'ancienne assiette
 * les réintégrait et obligeait à itérer ; un calcul qui les retrancherait
 * encore de l'assiette les sous-estimerait d'environ un tiers.
 *
 * Avant 2025, l'ancienne assiette n'est pas codée : on refuse.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI EST LU SUR UN TEXTE, ET CE QUI NE L'EST PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Lu sur une source officielle, vérifié le 6/12/2026 : l'assiette et ses
 * bornes, la retraite de base (17,87 % puis 0,72 %) et la complémentaire
 * (8,1 % puis 9,1 % jusqu'à 4 PASS) — circulaire Cnav n° 2025-14 du
 * 04/04/2025 ; le PASS 2026 — circulaire Cnav n° 2026-01 ; la définition du
 * revenu — dépliant Urssaf NAT6913 (impots.gouv.fr, mars 2026).
 *
 * Lu sur une source secondaire seulement (barème Lefebvre Dalloz du
 * 15/01/2026, colonne « travailleurs indépendants », recoupé partiellement
 * avec le décret 2024-688) : la maladie progressive, les indemnités
 * journalières, l'invalidité-décès, les allocations familiales, la CSG-CRDS et
 * sa part déductible, la contribution à la formation professionnelle, les
 * minima. Urssaf.fr et Légifrance refusaient la lecture automatisée ce jour-là.
 *
 * Deux recoupements indépendants, le 6/12/2026 : le modèle de règles publié
 * par l'Urssaf (paquet `modele-social` 11.1.0, encore à l'ancienne assiette)
 * porte les mêmes indemnités journalières (0,50 % jusqu'à 5 PASS, depuis
 * 2024), invalidité-décès (1,3 % sous le PASS), allocations familiales (0 à
 * 3,1 % entre 110 % et 140 % du PASS), formation (0,25 % du PASS) et part
 * déductible de la CSG (6,8 %, CGI 154 quinquies) ; les exemples chiffrés de
 * Légifiscal (12/09/2024) retombent sur la maladie progressive et la
 * complémentaire de 2025 à l'euro près (test « recoupe »).
 * Ces lignes sont donc en hypothèse, et le total avec elles : l'écran le dit
 * (◇). À passer en `publie` après lecture des articles D.621-1, D.621-3,
 * D.613-1 du CSS, 154 quinquies du CGI et L.6331-48 du code du travail.
 *
 * La Cipav a d'autres taux de retraite (base et complémentaire par classes) :
 * on refuse plutôt que de lui prêter ceux de la sécurité sociale des
 * indépendants.
 */

import { PASS } from './pass';
import type { CaisseRetraite } from './urssaf';
import { type DateISO, type Euros, type Resolution, dateISO, euros, mois } from '../types';

/** Une ligne du barème : un taux, et la qualité de la source qui le porte. */
type Qualite = 'officielle' | 'secondaire';

export interface BaremeTns {
  readonly annee: number;
  /** Plafond annuel de la sécurité sociale. */
  readonly pass: number;
  /** Abattement forfaitaire sur le revenu, et ses bornes en fraction du PASS. */
  readonly abattement: { readonly taux: number; readonly plancherPass: number; readonly plafondPass: number };
  /**
   * Maladie-maternité : taux appliqué à TOUTE l'assiette, interpolé entre des
   * points (fraction du PASS → taux) ; au-delà du dernier, `tauxPlafonne` sur
   * la part sous `plafondPass` PASS et `tauxAuDela` au-delà.
   */
  readonly maladie: {
    readonly points: readonly (readonly [number, number])[];
    readonly plafondPass: number; readonly tauxPlafonne: number; readonly tauxAuDela: number;
  };
  readonly indemnitesJournalieres: { readonly taux: number; readonly minimumPass: number; readonly plafondPass: number };
  readonly retraiteBase: { readonly tauxPlafonne: number; readonly tauxAuDela: number; readonly assietteMinimum: number };
  readonly retraiteComplementaire: { readonly tauxPlafonne: number; readonly tauxAuDela: number; readonly plafondPass: number };
  readonly invaliditeDeces: { readonly taux: number; readonly minimumPass: number };
  /** Allocations familiales : 0 sous `debutPass`, interpolé jusqu'à `pleinPass`, `taux` au-delà — sur toute l'assiette. */
  readonly allocationsFamiliales: { readonly debutPass: number; readonly pleinPass: number; readonly taux: number };
  readonly csgCrds: { readonly taux: number; readonly partDeductible: number };
  /** Contribution à la formation professionnelle, forfaitaire : fraction du PASS. */
  readonly formationPass: number;
}

interface PeriodeTns {
  readonly bareme: BaremeTns;
  readonly qualite: Readonly<Record<
    'assiette' | 'pass' | 'maladie' | 'indemnitesJournalieres' | 'retraiteBase' | 'retraiteComplementaire'
    | 'invaliditeDeces' | 'allocationsFamiliales' | 'csgCrds' | 'formation' | 'minima', Qualite>>;
  readonly source: string;
  readonly verifieLe: DateISO;
}

const SOURCE = 'Circulaires Cnav n° 2025-14 (assiette, retraite de base et complémentaire) et 2026-01 (PASS) ; '
  + 'dépliant Urssaf NAT6913 ; barème Lefebvre Dalloz du 15/01/2026 pour les autres lignes';

/**
 * Les bandes de la maladie progressive, en fraction du PASS (décret 2024-688,
 * art. 2 ; bandes lues chez Lefebvre). Lefebvre écrit 19 924 € pour la
 * deuxième borne de 2026 : c'est 40 % du PASS, donc 19 224 € — en 2025, la
 * même borne y vaut 18 840 €, soit 40 % de 47 100 €. On retient 40 %.
 */
const POINTS_MALADIE: readonly (readonly [number, number])[] = [
  [0.2, 0], [0.4, 0.015], [0.6, 0.04], [1.1, 0.065], [2, 0.077], [3, 0.085]
];

const QUALITE: PeriodeTns['qualite'] = {
  assiette: 'officielle', pass: 'officielle', retraiteBase: 'officielle', retraiteComplementaire: 'officielle',
  maladie: 'secondaire', indemnitesJournalieres: 'secondaire', invaliditeDeces: 'secondaire',
  allocationsFamiliales: 'secondaire', csgCrds: 'secondaire', formation: 'secondaire', minima: 'secondaire'
};

function bareme(annee: number, pass: number, assietteMinimumRetraite: number): BaremeTns {
  return {
    annee,
    pass,
    abattement: { taux: 0.26, plancherPass: 0.0176, plafondPass: 1.3 },
    maladie: { points: POINTS_MALADIE, plafondPass: 3, tauxPlafonne: 0.085, tauxAuDela: 0.065 },
    indemnitesJournalieres: { taux: 0.005, minimumPass: 0.4, plafondPass: 5 },
    retraiteBase: { tauxPlafonne: 0.1787, tauxAuDela: 0.0072, assietteMinimum: assietteMinimumRetraite },
    retraiteComplementaire: { tauxPlafonne: 0.081, tauxAuDela: 0.091, plafondPass: 4 },
    invaliditeDeces: { taux: 0.013, minimumPass: 0.115 },
    allocationsFamiliales: { debutPass: 1.1, pleinPass: 1.4, taux: 0.031 },
    csgCrds: { taux: 0.097, partDeductible: 0.068 },
    formationPass: 0.0025
  };
}

/**
 * Les années couvertes. L'assiette minimum de la retraite de base vaut 450 fois
 * le SMIC horaire au 1er janvier : 5 346 € en 2025, 5 409 € en 2026.
 * Le PASS 2025 (47 100 €) est lu dans la circulaire 2025-14, celui de 2026
 * (48 060 €) dans la 2026-01.
 */
const PERIODES_TNS: readonly PeriodeTns[] = [
  { bareme: bareme(2025, PASS[2025] ?? 0, 5_346), qualite: QUALITE, source: SOURCE, verifieLe: dateISO('2026-12-06') },
  { bareme: bareme(2026, PASS[2026] ?? 0, 5_409), qualite: QUALITE, source: SOURCE, verifieLe: dateISO('2026-12-06') }
];

/**
 * Le barème d'une année civile, pour une caisse.
 *
 * Une année hors table REFUSE, y compris l'an prochain : le choix du régime
 * d'une année se fait jusqu'à la déclaration de mai suivant, quand son barème
 * est publié. Reconduire celui de l'an passé ne servirait à rien d'autre qu'à
 * afficher un chiffre faux plus tôt.
 */
export function baremeTns(annee: number, caisse: CaisseRetraite): Resolution<BaremeTns> {
  if (caisse === 'cipav') {
    return {
      statut: 'refuse',
      motif: 'La Cipav a ses propres taux de retraite (base et complémentaire par classe) : ils ne sont pas saisis.'
    };
  }
  if (annee < 2025) {
    return { statut: 'refuse', motif: `Avant 2025, l'assiette des cotisations était autre : elle n'est pas calculée ici.` };
  }
  const periode = PERIODES_TNS.find((p) => p.bareme.annee === annee);
  if (periode === undefined) {
    return { statut: 'refuse', motif: `Les taux des cotisations ${annee} des indépendants ne sont pas encore saisis.` };
  }
  const secondaire = Object.values(periode.qualite).includes('secondaire');
  return secondaire
    ? { statut: 'hypothese', valeur: periode.bareme, source: periode.source, verifieLe: periode.verifieLe, depuis: mois(`${annee}-01`) }
    : { statut: 'publie', valeur: periode.bareme, source: periode.source, verifieLe: periode.verifieLe };
}

export interface CotisationsTns {
  /** Revenu après l'abattement de 26 % : l'assiette commune. */
  readonly assiette: Euros;
  readonly maladie: Euros;
  readonly indemnitesJournalieres: Euros;
  readonly retraiteBase: Euros;
  readonly retraiteComplementaire: Euros;
  readonly invaliditeDeces: Euros;
  readonly allocationsFamiliales: Euros;
  readonly formation: Euros;
  /** Les cotisations obligatoires, déductibles du bénéfice (CGI 154 bis ; formation comprise). */
  readonly cotisations: Euros;
  readonly csgCrds: Euros;
  /** La part de la CSG qui se déduit du bénéfice imposable. */
  readonly csgDeductible: Euros;
  /** Tout ce qui part à l'Urssaf : cotisations + CSG-CRDS. */
  readonly total: Euros;
}

const centimes = (n: number): Euros => euros(Math.round(n * 100) / 100);

/** Interpolation linéaire entre des points (x croissants) ; constante aux bords. */
function interpoler(points: readonly (readonly [number, number])[], x: number): number {
  const premier = points[0];
  const dernier = points[points.length - 1];
  if (premier === undefined || dernier === undefined) return 0;
  if (x <= premier[0]) return premier[1];
  if (x >= dernier[0]) return dernier[1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i] as readonly [number, number];
    const [x0, y0] = points[i - 1] as readonly [number, number];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return dernier[1];
}

/**
 * Les cotisations d'une année sur le revenu professionnel — recettes moins
 * charges, CFE comprise, HORS cotisations et CSG.
 *
 * Les minima jouent même à revenu nul (retraite de base, invalidité-décès,
 * indemnités journalières, formation) : c'est ce qui rend la déclaration
 * contrôlée chère pour une petite activité, alors que le micro ne coûte rien
 * à recettes nulles.
 */
export function cotisationsTns(revenuProfessionnel: number, b: BaremeTns): CotisationsTns {
  const p = b.pass;
  const revenu = Math.max(0, revenuProfessionnel);
  const abattement = Math.min(Math.max(revenu * b.abattement.taux, b.abattement.plancherPass * p), b.abattement.plafondPass * p);
  const assiette = Math.max(0, revenu - abattement);
  const enPass = assiette / p;

  const m = b.maladie;
  const maladie = enPass < m.plafondPass
    ? assiette * interpoler(m.points, enPass)
    : m.plafondPass * p * m.tauxPlafonne + (assiette - m.plafondPass * p) * m.tauxAuDela;

  const ij = b.indemnitesJournalieres;
  const indemnites = ij.taux * Math.min(Math.max(assiette, ij.minimumPass * p), ij.plafondPass * p);

  const rb = b.retraiteBase;
  const retraiteBase = rb.tauxPlafonne * Math.max(Math.min(assiette, p), rb.assietteMinimum)
    + rb.tauxAuDela * Math.max(0, assiette - p);

  const rc = b.retraiteComplementaire;
  const retraiteComplementaire = rc.tauxPlafonne * Math.min(assiette, p)
    + rc.tauxAuDela * Math.min(Math.max(0, assiette - p), (rc.plafondPass - 1) * p);

  const id = b.invaliditeDeces;
  const invalidite = id.taux * Math.max(Math.min(assiette, p), id.minimumPass * p);

  const af = b.allocationsFamiliales;
  const allocations = assiette * interpoler([[af.debutPass, 0], [af.pleinPass, af.taux]], enPass);

  const formation = b.formationPass * p;

  const lignes = [maladie, indemnites, retraiteBase, retraiteComplementaire, invalidite, allocations, formation].map(centimes);
  const cotisations = centimes(lignes.reduce((s, x) => s + x, 0));
  const csgCrds = centimes(assiette * b.csgCrds.taux);
  const [l0, l1, l2, l3, l4, l5, l6] = lignes as [Euros, Euros, Euros, Euros, Euros, Euros, Euros];
  return {
    assiette: centimes(assiette),
    maladie: l0, indemnitesJournalieres: l1, retraiteBase: l2, retraiteComplementaire: l3,
    invaliditeDeces: l4, allocationsFamiliales: l5, formation: l6,
    cotisations,
    csgCrds,
    csgDeductible: centimes(assiette * b.csgCrds.partDeductible),
    total: centimes(cotisations + csgCrds)
  };
}
