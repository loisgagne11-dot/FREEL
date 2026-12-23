/**
 * La date d'émission d'une facture payée qui n'en a pas (lot 123).
 *
 * Une reprise de l'ancienne version peut porter un paiement et aucune émission.
 * L'Analyse comptait son argent, l'écran Factures la rangeait en brouillon, et
 * `corrigerFacture` refuse un brouillon : aucun geste ne la réparait.
 */
import type { DateISO } from '../domain/types';
import { sansEmission } from '../domain/calculs/partiesDesFactures';
import { avecLaTrace, datesIncoherentes } from './ecritures.lignes';
import { dateDuJour } from './selecteurs';
import { ecrireFaits, useFaits } from './store';

/** Le motif du refus, ou `null`. */
export function daterEmission(id: string, emiseLe: DateISO, aujourdhui: DateISO = dateDuJour()): string | null {
  const actuel = useFaits.getState().faits;
  const recette = actuel.recettes.find((r) => r.id === id);
  if (recette === undefined) return 'Facture introuvable.';
  if (!sansEmission(recette)) return 'Cette facture a déjà sa date d’émission, ou n’est pas encore payée.';
  const motif = datesIncoherentes(
    emiseLe, recette.echeanceLe ?? emiseLe, recette.envoyeeLe ?? null, recette.encaisseeLe, aujourdhui);
  if (motif !== null) return motif;
  const datee = avecLaTrace(recette, { ...recette, emiseLe }, aujourdhui);
  ecrireFaits({ ...actuel, recettes: actuel.recettes.map((r) => (r.id === id ? datee : r)) });
  return null;
}
