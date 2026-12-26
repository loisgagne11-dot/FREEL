import type { DateISO } from './types';

/**
 * Le nombre de jours calendaires de `debut` à `fin`, signé : positif quand `fin`
 * est postérieure.
 *
 * Source unique. Il existait six copies, qui divergeaient : `facturier`
 * bornait à zéro et rendait 0 sur une date illisible, `banque` rendait une
 * valeur absolue, `aTraiter` passait par `new Date(iso)` (juste seulement parce
 * qu'une date seule se lit en UTC), `relance`/`des`/`activite` rendaient le
 * signe tel quel. Une borne ou une valeur absolue est l'affaire de l'appelant :
 * `Math.max(0, …)` pour un retard, `Math.abs` pour une fenêtre de rapprochement.
 *
 * Le calcul est en UTC pur : en heure locale, le jour du passage à l'heure d'été
 * fait 23 heures, et une division tronquée donnerait 0 pour un retard d'un jour.
 * Une date illisible donne NaN et non 0 : un retard inconnu ne doit pas passer
 * pour « pas de retard ».
 */
export function joursEntre(debut: DateISO, fin: DateISO): number {
  const a = Date.parse(`${debut}T00:00:00Z`);
  const b = Date.parse(`${fin}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Décale une date d'un nombre de jours.
 *
 * Exportée parce que l'échéance d'une facture se calcule aussi hors de cette
 * requête — au livre des recettes, pour marquer les retards. Deux copies de
 * cette arithmétique finiraient par diverger d'un jour, et un jour décide si
 * une facture est en retard ou non.
 */
export function ajouterJours(d: DateISO, n: number): DateISO {
  // Tout en UTC. La version précédente lisait la date en UTC, ajoutait les
  // jours en heure LOCALE, puis relisait en UTC : à Paris, au passage à
  // l'heure d'été, « 29 mars + 1 jour » rendait le 29 mars. Les tests, eux,
  // tournent en UTC, et ne pouvaient pas le voir.
  const date = new Date(`${d}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10) as DateISO;
}
