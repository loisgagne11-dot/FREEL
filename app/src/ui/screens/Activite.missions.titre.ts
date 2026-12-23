import type { DateISO } from '../../domain/types';

/**
 * De quoi dire une date, à part du reste de la mise en mots
 * (`Activite.missions.lecture`) : plusieurs écrans n'ont besoin que de cela, et
 * n'ont pas à emporter les états et les phrases d'une mission.
 */

export const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'] as const;

/* Les mois de l'axe, comme les maquettes ; partagés par les frises
   d'Activité et les graphes de la Trésorerie (lot 49), d'où ce module neutre. */
export const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août',
  'sept.', 'oct.', 'nov.', 'déc.'] as const;
/** Les mois en une lettre : un graphe au téléphone réduit ses graduations, pas sa hauteur. */
export const MOIS_LETTRES = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] as const;

export const rangDuMois = (d: string): number => Number(d.slice(5, 7)) - 1;

/** « 1ᵉʳ » : « le 1 juillet » se lit comme une coquille. */
export const jour = (d: DateISO): string => {
  const j = Number(d.slice(8, 10));
  return j === 1 ? '1ᵉʳ' : String(j);
};

/** L'année, seulement quand ce n'est pas celle d'aujourd'hui : « 31 juillet », « 31 janvier 2027 ». */
export const annee = (d: string, aujourdhui: DateISO): string =>
  (d.slice(0, 4) === aujourdhui.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`);

export const jourEtMoisLong = (d: DateISO, aujourdhui: DateISO): string =>
  `${jour(d)} ${MOIS_LONGS[rangDuMois(d)] ?? ''}${annee(d, aujourdhui)}`;
