/**
 * Le taux de crédit immobilier proposé au départ dans « Emprunter ».
 *
 * La version banque ne montrait aucun montant sans taux saisi : la page
 * s'ouvrait vide. Le propriétaire a validé un taux de départ (22/12), modifiable.
 * Il ne se publie jamais : un taux moyen de marché n'est pas une offre, et
 * celui-ci vieillit — l'écran le dit estimé, avec son mois de relevé.
 */
import { type DateISO, type Mois, type Resolution, dateISO, mois } from '../types';

const RELEVE_LE: DateISO = dateISO('2026-12-22');
const DEPUIS: Mois = mois('2026-12');

/** En pour cent, sur vingt-cinq ans, assurance comprise. */
export const TAUX_CREDIT_DE_DEPART: Exclude<Resolution<number>, { statut: 'refuse' | 'publie' }> = {
  statut: 'hypothese',
  valeur: 4.2,
  source: 'Moyenne de décembre 2026 sur 25 ans, 3,90 % (Meilleurtaux), et 0,30 % d’assurance',
  verifieLe: RELEVE_LE,
  depuis: DEPUIS
};
