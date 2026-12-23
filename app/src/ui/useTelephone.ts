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
 * La seule écriture de la règle : Obligations en portait une copie (lot 53),
 * réunie ici au lot 71 — deux seuils finissent par ne plus tomber d'accord.
 */
export const TELEPHONE = '(max-width: 760px)';

/**
 * La tablette, rail de 212 px compris : la largeur sous laquelle un écran
 * reprend la forme du téléphone, parce que celle du bureau n'y tient pas.
 *
 * Deux seuils et non un : le tableau des achats demande 860 px, et à 1 024 sa
 * colonne « Achat » tombait à 28 px, une lettre par ligne. Les Réglages, eux,
 * tiennent dès 961 : en dessous, la liste laissait 190 px au panneau.
 */
const ETROIT = { achats: '(max-width: 1149px)', reglages: '(max-width: 960px)' };

function useMedia(regle: string): boolean {
  return useSyncExternalStore(
    (rappel) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const requete = window.matchMedia(regle);
      requete.addEventListener('change', rappel);
      return () => requete.removeEventListener('change', rappel);
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(regle).matches
  );
}

export const useTelephone = (): boolean => useMedia(TELEPHONE);
export const useEtroit = (ecran: keyof typeof ETROIT): boolean => useMedia(ETROIT[ecran]);
