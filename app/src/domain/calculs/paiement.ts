import { type DateISO, type Euros, dateISO, euros } from '../types';

/**
 * Les règles du paiement d'une échéance, en un seul endroit.
 *
 * Elles vivaient dans le formulaire ; la saisie en série (plusieurs paiements
 * passés d'un coup) les aurait recopiées, et deux copies finissent par ne plus
 * tomber d'accord — une série qui accepterait une date future alors que le
 * formulaire la refuse écrirait des paiements « à venir » dans le solde.
 *
 * La date est exigée et ne peut pas être future (un débit à venir n'est pas un
 * débit) ; le montant est strictement positif ; l'écart n'est gardé que lorsqu'il
 * existe (`montantPaye` à `null` quand il coïncide avec l'appel).
 */
export type PaiementValide =
  | { readonly ok: true; readonly payeeLe: DateISO; readonly montantPaye: Euros | null }
  | { readonly ok: false; readonly erreur: string };

export function validerPaiement(
  date: string, montantSaisi: string, montantAppele: Euros, aujourdhui: string
): PaiementValide {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, erreur: 'La date du débit est obligatoire : sans elle, on ne peut ni la '
      + 'rapprocher du relevé, ni savoir de quel mois la sortie relève.' };
  }
  if (date > aujourdhui) {
    return { ok: false, erreur: 'Cette date n’est pas encore arrivée : on pointe un débit passé, pas prévu.' };
  }
  const valeur = Number.parseFloat(montantSaisi.replace(',', '.'));
  if (!Number.isFinite(valeur) || valeur <= 0) {
    return { ok: false, erreur: 'Le montant débité doit être un nombre supérieur à zéro.' };
  }
  return { ok: true, payeeLe: dateISO(date), montantPaye: valeur === montantAppele ? null : euros(valeur) };
}
