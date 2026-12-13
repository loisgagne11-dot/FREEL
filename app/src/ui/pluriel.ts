/**
 * « 1 recette », « 3 recettes » — jamais « recette(s) ». Le contrôle visuel du
 * lot 30 a relevé « 13 recette(s), 9 dépense(s) » au Compte : une parenthèse
 * dit qu'on n'a pas pris la peine de compter, sur un écran qui compte.
 * Hors du paquet d'entrée : seuls des écrans chargés à la demande l'emploient.
 * Les mots d'ici prennent tous un « s » ; zéro et un restent au singulier.
 */
export const motPour = (n: number, mot: string): string => (n > 1 ? `${mot}s` : mot);
export const nombreDe = (n: number, mot: string): string => `${n} ${motPour(n, mot)}`;
