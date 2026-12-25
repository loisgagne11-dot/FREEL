import type { SujetATraiter } from './aTraiter';

/**
 * L'ordre d'« À faire » : le retard, ce qui échoit dans la semaine, le reste à
 * faire, l'information.
 *
 * La gravité seule ne suffisait pas. Le 15 décembre, « CFE 2026 · Aujourd'hui ·
 * Payer » était cinquième et repliée au Pilote, derrière « Plafond du régime
 * micro proche », qui n'a pas de date : à gravité égale, le tri gardait l'ordre
 * du code. « La plus urgente d'abord » (audit du 19/12) était donc faux le seul
 * jour où il comptait.
 *
 * Un module à part : le Pilote le lit dès l'ouverture, et `aTraiter` — toutes
 * les règles — n'arrive qu'après lui.
 */
export function rangDUrgence(s: SujetATraiter): number {
  // Une erreur probable passe devant : c'est de l'argent à réclamer, ou une majoration qui court.
  if (s.id.startsWith('ecart-')) return -1;
  if (s.gravite === 'retard') return 0;
  if (s.gravite === 'information') return 3;
  return joursAvantEcheance(s) === null ? 2 : 1;
}

/** Une semaine : le temps de faire un virement ou de réunir une pièce. */
const PROCHE = 7;

/**
 * Les jours qui restent, quand le sujet est une échéance de la semaine ;
 * `null` sinon.
 *
 * Seules les échéances comptent, pas tout sujet qui porte des jours : une fin
 * de mission se prépare pendant son préavis, elle ne se paie pas à sa date. Et
 * une obligation déjà en vigueur a des jours négatifs : elle n'échoit plus.
 */
function joursAvantEcheance(s: SujetATraiter): number | null {
  const jours = s.donnees['jours'];
  return s.id.startsWith('echeance-') && typeof jours === 'number' && jours >= 0 && jours <= PROCHE
    ? jours
    : null;
}

/** Le comparateur : le rang, puis la date la plus proche. À égalité, l'ordre donné est gardé. */
export function parUrgence(a: SujetATraiter, b: SujetATraiter): number {
  return rangDUrgence(a) - rangDUrgence(b)
    || (joursAvantEcheance(a) ?? 0) - (joursAvantEcheance(b) ?? 0);
}
