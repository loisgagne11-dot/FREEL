import type { IdEcran } from './navigation';

/**
 * Le seul morceau des raccourcis que le paquet d'entrée porte : le nom de
 * l'événement et la forme de ce qu'il transporte. La palette et le menu
 * Nouveau l'écoutent ; la table et l'écouteur, eux, arrivent au repos
 * (`useRaccourcis`). Importer `raccourcis.ts` ici les aurait fait entrer dans
 * l'entrée — 1,8 Ko mesurés, au-delà du budget.
 */
export type ActionRaccourci =
  | { readonly type: 'chercher' }
  | { readonly type: 'nouveau' }
  | { readonly type: 'aide' }
  | { readonly type: 'aller'; readonly ecran: IdEcran };

export const EVENEMENT_RACCOURCI = 'freel:raccourci';

/**
 * ⌘ sur Mac, Ctrl ailleurs : afficher ⌘K à qui n'a pas cette touche est faux.
 * Ici, et non dans la recherche, parce que l'aide des raccourcis le lit aussi :
 * deux détections finiraient par ne pas dire la même touche.
 */
export const surMac = (): boolean =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
