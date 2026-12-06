import type { DateISO, Mois } from '../domain/types';
import type { Faits } from './schema';

/**
 * Le premier mois dont on sait quelque chose : le début d'activité, sinon le
 * premier encaissement. Un mois d'avant l'activité compté pour zéro ferait
 * lire un bénéfice moyen d'un tiers trop bas à qui a commencé en octobre.
 */
export function premierMoisConnu(faits: Faits): Mois | null {
  const dates = [
    faits.entreprise.debutActivite,
    ...faits.recettes.map((r) => r.encaisseeLe)
  ].filter((d): d is DateISO => d !== null).sort();
  return (dates[0]?.slice(0, 7) as Mois | undefined) ?? null;
}
