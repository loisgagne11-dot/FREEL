import { natureLocale } from '../../state/synchro.regle';
import type { Faits } from '../../state/schema';

/*
 * « Plus tard » vaut jusqu'à la prochaine ouverture, d'où le stockage de
 * l'onglet : retenu pour de bon, on ne serait plus jamais prévenu que rien
 * n'est sauvegardé. Une réponse par compte : celle donnée pour l'un ne vaut
 * pas pour celui qu'on ouvre ensuite.
 */
const CLE_PLUS_TARD = 'freel.premierEnvoi.plusTard';

export function remettreAPlusTard(compte: string): void {
  try { window.sessionStorage.setItem(CLE_PLUS_TARD, compte); } catch { /* la question reviendra, sans dommage */ }
}

function remisAPlusTard(compte: string): boolean {
  try { return window.sessionStorage.getItem(CLE_PLUS_TARD) === compte; } catch { return false; }
}

/**
 * Faut-il proposer le premier envoi, si le compte est vide ?
 *
 * De vraies données seulement : ni un dossier vide, ni la démonstration, que
 * « Sauvegarder maintenant » enverrait comme si c'étaient les siennes.
 */
export const premierEnvoiAProposer = (faits: Faits, compte: string): boolean =>
  natureLocale(faits) === 'donnees' && !remisAPlusTard(compte);
