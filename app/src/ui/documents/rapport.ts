import type { Faits } from '../../state/schema';
import type { Periode } from '../../state/selecteurs.periode';
import { rapportDeSynthese } from '../../state/selecteurs.rapport';
import { nomDeFichier } from '../../infra/telechargement';
import { modeleDuRapport } from './modeleRapport';
import { pdfDuRapport } from './rapportPdf';

/**
 * Le rapport de synthèse, des faits au fichier (lot 66). Le seul point
 * d'entrée que l'Analyse importe, au clic : les sélecteurs de la Trésorerie,
 * des Obligations et du Pilote, le modèle et l'écrivain arrivent ensemble, et
 * seulement pour qui demande le PDF.
 */
export function fichierDuRapport(
  faits: Faits, periode: Periode, maintenant: Date = new Date()
): { readonly nom: string; readonly octets: Uint8Array<ArrayBuffer> } {
  const modele = modeleDuRapport(faits, rapportDeSynthese(faits, periode, maintenant));
  return { nom: `${nomDeFichier(...modele.morceauxDuNom)}.pdf`, octets: pdfDuRapport(modele, maintenant) };
}
