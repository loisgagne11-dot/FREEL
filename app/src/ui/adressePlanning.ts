import type { Mois } from '../domain/types';

/**
 * L'adresse qui ouvre le planning d'Activité sur un mois : `#/activite/planning-2026-03`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UNE ADRESSE, ET UN MODULE À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Voir le planning de mars 2026 », depuis une facture qui s'écarte du
 * planning (29/11) : déposé sur la semaine en cours, on chercherait le mois de
 * la facture à coups de flèches — et c'est ce mois-là qu'on vient vérifier.
 * L'adresse porte le mois, comme `mission-<id>` porte la mission : un geste,
 * que l'écran exécute puis efface.
 *
 * Ici, et non dans `Activite.tsx` : le facturier qui écrit l'adresse aurait
 * sinon téléchargé l'écran Activité entier pour en lire une constante.
 */

const PREFIXE = 'planning-';

/** La sous-route d'Activité qui ouvre le planning sur ce mois. */
export const sousRouteDuPlanning = (m: Mois): string => `${PREFIXE}${m}`;

/** Le geste vise-t-il le planning d'un mois — lisible ou non ? */
export const viseUnPlanning = (sousRoute: string): boolean => sousRoute.startsWith(PREFIXE);

/** Le mois visé, ou `null` : une adresse se saisit, et `planning-2026-13` ne vise rien. */
export function moisDuPlanningVise(sousRoute: string): Mois | null {
  if (!viseUnPlanning(sousRoute)) return null;
  const m = sousRoute.slice(PREFIXE.length);
  return /^\d{4}-(0[1-9]|1[0-2])$/u.test(m) ? m as Mois : null;
}

const PREFIXE_CRA = 'compte-rendu-';

/**
 * La sous-route d'Activité qui ouvre l'atelier du compte rendu sur ce mois.
 * « Générer le CRA de novembre », cliqué le 2 décembre, ouvrait décembre.
 */
export const sousRouteDuCompteRendu = (m: Mois): string => `${PREFIXE_CRA}${m}`;

/** Le mois dont le compte rendu est visé, ou `null`. */
export function moisDuCompteRenduVise(sousRoute: string): Mois | null {
  if (!sousRoute.startsWith(PREFIXE_CRA)) return null;
  const m = sousRoute.slice(PREFIXE_CRA.length);
  return /^\d{4}-(0[1-9]|1[0-2])$/u.test(m) ? m as Mois : null;
}

/*
 * LA CLÔTURE D'UN MOIS (lot 74) : `#/activite/cloture-2026-11`. La carte du
 * Pilote l'annonce du 25 au 5 ; du 1ᵉʳ au 5, le mois à clôturer est le
 * précédent, et l'onglet ouvrait sur le mois en cours — on aurait clôturé
 * décembre en croyant finir novembre. Même geste que le planning : l'écran
 * pose le mois, puis l'adresse redevient celle de l'onglet.
 */
const PREFIXE_CLOTURE = 'cloture-';

/** La sous-route d'Activité qui ouvre la clôture de ce mois. */
export const sousRouteDeLaCloture = (m: Mois): string => `${PREFIXE_CLOTURE}${m}`;

/** Le mois dont la clôture est visée, ou `null`. */
export function moisDeLaClotureVisee(sousRoute: string): Mois | null {
  if (!sousRoute.startsWith(PREFIXE_CLOTURE)) return null;
  const m = sousRoute.slice(PREFIXE_CLOTURE.length);
  return /^\d{4}-(0[1-9]|1[0-2])$/u.test(m) ? m as Mois : null;
}

