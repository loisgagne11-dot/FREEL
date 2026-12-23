import { revenuApresAbattement } from '../domain/bareme/abattement';
import { tauxPrelevementsSociaux } from '../domain/bareme/prelevementsSociaux';
import { provisionImpotRevenu } from '../domain/calculs/provisionImpotRevenu';
import { type DateISO, type Euros, type Mois, estUtilisable, euros } from '../domain/types';
import type { AvisImpot, Faits } from './schema';
import { caEncaisseAnnee, encaisseAuBareme } from './selecteurs';
import { foyerDe } from './selecteurs.foyer';

/**
 * L'avis d'impôt comparé à ce que FREEL sait (décision 68).
 *
 * Contre-exemple : la case 5HY remplie du bénéfice, sur une déclaration de
 * micro-entrepreneur. L'avis réclamait une seconde fois des contributions déjà
 * payées à l'URSSAF, l'impôt lui-même était juste, et rien ne le disait.
 */

const auCentime = (n: number): number => Math.round(n * 100) / 100;

/** Le bénéfice que l'administration retient, et ce que la case 5HY remplie à tort en ferait payer. */
export interface ErreurCase5HY {
  readonly benefice: Euros;
  readonly taux: number;
  readonly cout: Euros;
}

/** `null` : aucune recette cette année-là, ou un taux que FREEL ne connaît pas. */
export function erreurCase5HY(faits: Faits, annee: number): ErreurCase5HY | null {
  const recettes = caEncaisseAnnee(faits, annee);
  if (recettes <= 0) return null;
  const benefice = revenuApresAbattement(recettes, `${annee}-12` as Mois, faits.entreprise.typeActivite);
  const taux = tauxPrelevementsSociaux(annee);
  if (!estUtilisable(benefice) || !estUtilisable(taux)) return null;
  return { benefice: benefice.valeur, taux: taux.valeur, cout: euros(Math.round(benefice.valeur * taux.valeur)) };
}

/**
 * Ce que l'avis réclame de prélèvements sociaux, et d'où ils viennent.
 *
 *  · `aucun` : ce qu'on attend d'une activité soumise à l'URSSAF ;
 *  · `case_5hy` : à 2 % près, le taux appliqué au bénéfice de l'activité ;
 *  · `dont_case_5hy` : davantage — la même erreur, plus des loyers ou des placements ;
 *  · `autre` : moins que cela. Des loyers ou des placements en portent
 *    légitimement : FREEL ne les connaît pas, il n'accuse donc pas.
 */
export type OrigineDesPrelevements = 'aucun' | 'case_5hy' | 'dont_case_5hy' | 'autre';

const TOLERANCE = 0.02;

export function origineDesPrelevements(montant: number, erreur: ErreurCase5HY | null): OrigineDesPrelevements {
  if (montant < 1) return 'aucun';
  if (erreur === null || erreur.cout <= 0) return 'autre';
  if (Math.abs(montant - erreur.cout) <= Math.max(5, erreur.cout * TOLERANCE)) return 'case_5hy';
  return montant > erreur.cout ? 'dont_case_5hy' : 'autre';
}

export interface ComparaisonAvis {
  readonly annee: number;
  /** Ce qui est recopié de l'avis ; `null` tant que rien ne l'est. */
  readonly avis: AvisImpot | null;
  /** L'impôt du FOYER, comme l'avis le porte ; `null` quand FREEL ne sait pas le calculer. */
  readonly impotCalcule: Euros | null;
  readonly erreur: ErreurCase5HY | null;
  readonly origine: OrigineDesPrelevements | null;
  /** La réclamation est recevable jusqu'à la fin de la deuxième année qui suit l'avis (LPF, art. R*. 196-1). */
  readonly reclamerJusquEn: number;
}

/**
 * L'impôt calculé est celui du foyer entier : l'avis n'en connaît pas d'autre.
 * La part de l'activité seule, celle de la provision, se lirait comme une
 * erreur de l'administration chez qui a aussi un salaire.
 */
function impotDuFoyer(faits: Faits, annee: number): Euros | null {
  const assiette = encaisseAuBareme(faits, annee);
  if (assiette === null || assiette <= 0) return null;
  const p = provisionImpotRevenu({
    annee, moisCourant: `${annee}-12` as Mois, typeActivite: faits.entreprise.typeActivite,
    caEncaisseConstate: assiette, caAttendu: euros(0), anneeClose: true, foyer: foyerDe(faits, annee), acomptesPasSaisis: euros(0)
  });
  return p.statut === 'refuse' ? null : euros(Math.round(p.valeur.impotFoyer));
}

export function comparaisonAvis(faits: Faits, annee: number): ComparaisonAvis {
  const avis = faits.avisImpot?.find((a) => a.annee === annee) ?? null;
  const erreur = erreurCase5HY(faits, annee);
  return {
    annee, avis, erreur, impotCalcule: impotDuFoyer(faits, annee),
    origine: avis === null ? null : origineDesPrelevements(avis.prelevementsSociaux, erreur),
    reclamerJusquEn: annee + 3
  };
}

/** Au-delà, l'écart entre l'impôt prélevé et l'impôt prévu mérite qu'on relise l'avis. */
const RAPPORT_ANORMAL = 1.5;
const ECART_ANORMAL = 100;

/** 1 595 € prélevés pour 367 € prévus : payer sans regarder l'avis, c'est laisser passer l'erreur. */
export const prelevementAnormal = (preleve: number, prevu: number): boolean =>
  prevu > 0 && preleve > prevu * RAPPORT_ANORMAL && auCentime(preleve - prevu) > ECART_ANORMAL;

/**
 * L'année dont l'avis est arrivé et n'a pas été comparé — `null` sinon.
 *
 * D'août à décembre : les avis se publient de fin juillet à fin août, et les
 * prélèvements du solde s'arrêtent fin décembre. Sans ce rappel, il fallait
 * penser à chercher une erreur dont on ignore l'existence.
 */
export function avisAComparer(faits: Faits, aujourdhui: DateISO): number | null {
  const annee = Number(aujourdhui.slice(0, 4)) - 1;
  return aujourdhui.slice(5, 7) >= '08' && erreurCase5HY(faits, annee) !== null
    && faits.avisImpot?.some((a) => a.annee === annee) !== true ? annee : null;
}
