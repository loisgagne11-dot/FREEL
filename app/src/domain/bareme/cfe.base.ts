import type { Euros } from '../types';
import { euros } from '../types';

/**
 * La fourchette nationale de la base minimum de CFE (CGI art. 1647 D).
 *
 * Le chiffre d'affaires de référence désigne une tranche ; dans cette tranche,
 * la commune choisit un montant. L'écran s'en sert pour dire « hors de la
 * fourchette » à qui recopie la mauvaise ligne de son avis — la base du local
 * au lieu de la base minimum. Il n'en tire jamais un montant à payer : la base
 * votée par la commune, quand elle est publiée, vient de `communeCfe.ts`.
 *
 * Une année absente rend `null` : reconduire la grille de l'an passé
 * accuserait à tort une base juste.
 */
export interface FourchetteCfe {
  readonly min: Euros;
  readonly max: Euros;
}

interface GrilleCfe {
  readonly min: number;
  /** La base la plus haute de chaque tranche de `BORNES`. */
  readonly max: readonly number[];
  /** Ce dont les bases déjà votées sont relevées d'office par rapport à l'année d'avant. */
  readonly revalorisation: number | null;
  readonly source: string;
  readonly verifieLe: string;
}

/** Les tranches de chiffre d'affaires de référence, borne comprise : elles sont dans la loi, seuls les montants bougent. */
const BORNES: readonly number[] = [10_000, 32_600, 100_000, 250_000, 500_000, Infinity];

/** Le rang de la tranche, de 0 à 5 : le même que dans les bases votées par les communes. */
export const trancheBaseCfe = (caDeReference: number): number => BORNES.findIndex((b) => caDeReference <= b);

const GRILLES: Readonly<Record<number, GrilleCfe>> = {
  2026: {
    min: 250,
    max: [597, 1_194, 2_509, 4_183, 5_974, 7_769],
    revalorisation: null,
    source: 'CGI art. 1647 D, service-public.gouv.fr F23999',
    verifieLe: '2026-12-22'
  },
  2027: {
    min: 254,
    max: [607, 1_214, 2_552, 4_254, 6_076, 7_901],
    revalorisation: 0.017,
    source: 'BOI-IF-CFE-20-20-40-10 du 16/12/2026',
    verifieLe: '2026-12-22'
  }
};

export function fourchetteBaseCfe(annee: number, caDeReference: Euros): FourchetteCfe | null {
  const grille = GRILLES[annee];
  const max = grille?.max[trancheBaseCfe(caDeReference)];
  return grille === undefined || max === undefined ? null : { min: euros(grille.min), max: euros(max) };
}

/** La hausse d'office des bases votées cette année-là, `null` si elle n'est pas connue. */
export function revalorisationBaseCfe(annee: number): number | null {
  return GRILLES[annee]?.revalorisation ?? null;
}
