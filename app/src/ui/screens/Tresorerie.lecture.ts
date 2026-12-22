import type { DateISO, Mois } from '../../domain/types';
import type { ProvenanceSolde } from '../../domain/calculs/solde';
import { MOIS_LONGS, jourEtMoisLong, rangDuMois } from './Activite.missions.titre';

/**
 * Ce que la Trésorerie DIT — dates, phrases, libellés —, sans React. Les
 * nombres viennent des sélecteurs ; ici, seulement leur mise en
 * mots, testée à part de l'écran.
 */

export { jourEtMoisLong };

/** « juillet » */
export const moisSeul = (m: Mois | DateISO): string => MOIS_LONGS[rangDuMois(m)] ?? '';

/** « mai 2027 » : le mois qui limite se dit avec son année, il est souvent l'an prochain. */
export const moisEtAnnee = (m: Mois): string => `${moisSeul(m)} ${m.slice(0, 4)}`;

/** « 20 septembre 2026 », « 1ᵉʳ janvier 2027 ». */
export const jourMoisAnnee = (d: string): string => {
  const j = Number(d.slice(8, 10));
  return `${j === 1 ? '1ᵉʳ' : String(j)} ${moisEtAnnee(d.slice(0, 7) as Mois)}`;
};

/**
 * L'indication du haut de la cascade : d'où vient le solde, et de quand.
 *
 * `sansDate` passe en premier et c'est une invitation : sans date de départ,
 * l'application ne dérive rien, et le dire évite de lire « saisi » comme « à
 * jour de tout ce qui a été enregistré depuis ».
 */
export function provenanceDuSolde(
  provenance: ProvenanceSolde, soldeInitialAu: DateISO | null, dernierReleve: DateISO | null, aujourdhui: DateISO
): string {
  switch (provenance) {
    case 'rapproche':
      return dernierReleve === null ? 'lu sur le relevé' : `relevé du ${jourEtMoisLong(dernierReleve, aujourdhui)}`;
    case 'derive':
      return `dérivé des faits depuis le ${jourEtMoisLong(soldeInitialAu as DateISO, aujourdhui)}`;
    case 'saisi':
      return `solde saisi le ${jourEtMoisLong(soldeInitialAu as DateISO, aujourdhui)}`;
    case 'sansDate':
      return 'date-le dans Réglages pour qu’il suive tes entrées et tes sorties';
  }
}
