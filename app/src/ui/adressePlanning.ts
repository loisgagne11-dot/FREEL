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
