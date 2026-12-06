import { useSyncExternalStore } from 'react';

/**
 * Le téléphone, au sens de la feuille de style : en dessous de 761 px. Hors
 * navigateur (tests), le bureau.
 *
 * Pour ce que la feuille de style ne sait pas faire seule : changer la FORME
 * d'un élément — un volet à droite devient un panneau qui monte du bas, un
 * tableau une liste. Deux rendus cachés tour à tour par une media query
 * mettraient les deux dans le document, et un lecteur d'écran lirait chaque
 * montant deux fois.
 *
 * Obligations porte la même règle en propre (`useTelephone`, lot 53) ; la
 * réunir ici toucherait cet écran hors du lot de l'Analyse — signalé.
 */
export const TELEPHONE = '(max-width: 760px)';

export function useTelephone(): boolean {
  return useSyncExternalStore(
    (rappel) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const requete = window.matchMedia(TELEPHONE);
      requete.addEventListener('change', rappel);
      return () => requete.removeEventListener('change', rappel);
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(TELEPHONE).matches
  );
}
