import type { Euros } from '../types';
import { euros } from '../types';
import { revalorisationBaseCfe, trancheBaseCfe } from '../bareme/cfe.base';

/**
 * La commune du siège, dans les fichiers que l'administration publie
 * (`public/cfe`, fabriqués par `scripts/generer-cfe.mjs`).
 *
 * Demande du propriétaire (22/12) : appliquer les règles en vigueur d'après
 * l'adresse du siège et l'année de création, plutôt que de faire recopier un
 * avis. Le TAUX est publié pour toutes les communes, un an en retard ; la BASE
 * votée ne l'est que là où une délibération a été transmise — 21 675 communes
 * sur 34 874. Ailleurs on ne reconduit rien : l'écran demande la base de
 * l'avis, dans la fourchette nationale.
 */
export interface FichierCfe {
  /** L'année des taux. */
  readonly taux: number;
  /** L'année des bases. */
  readonly bases: number;
  /** Les six montants votés, par tranche de chiffre d'affaires ; 0 = pas publié. */
  readonly grilles: readonly (readonly number[])[];
  /** [nom, codes postaux, taux en %, rang de sa grille ou −1]. */
  readonly communes: readonly (readonly [string, string, number, number])[];
}

export interface CommuneCfe {
  readonly nom: string;
  readonly taux: number;
  readonly anneeTaux: number;
  readonly anneeBases: number;
  readonly grille: readonly number[] | null;
}

/**
 * La base minimum votée, pour une année et un chiffre d'affaires de référence.
 * L'année qui suit le fichier, elle est relevée d'office (BOI-IF-CFE-20-20-40-10,
 * § 160) ; au-delà, ou sans délibération publiée, `null`.
 */
export function baseVotee(c: CommuneCfe, annee: number, caDeReference: Euros): Euros | null {
  const votee = c.grille?.[trancheBaseCfe(caDeReference)] ?? 0;
  if (votee <= 0) return null;
  if (annee === c.anneeBases) return euros(votee);
  const hausse = annee === c.anneeBases + 1 ? revalorisationBaseCfe(annee) : null;
  return hausse === null ? null : euros(Math.round(votee * (1 + hausse)));
}
