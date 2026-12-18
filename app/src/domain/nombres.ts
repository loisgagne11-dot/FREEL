/**
 * Les nombres à la française, tels qu'ils s'affichent.
 *
 * `Intl` sépare les milliers par l'espace fine insécable (U+202F). À la graisse
 * 650 d'un titre, elle mesure moins de trois pixels : « 1 927 € » se lisait
 * « 1927 € ». Décision du propriétaire du 18/12 : l'espace insécable (U+00A0),
 * de pleine chasse, la remplace — c'est déjà elle qu'`Intl` met avant « € ».
 *
 * Dans le domaine et non dans `ui/format.ts` : les libellés d'« À traiter » et
 * les cases de déclaration formatent ici des montants affichés, et une
 * normalisation par couche finirait par diverger.
 */

/** Le texte d'`Intl`, ses séparateurs de milliers rendus visibles. */
export const separateursVisibles = (texte: string): string => texte.replace(/\u202f/gu, '\u00a0');

/** Un formateur `fr-FR` dont la sortie passe par `separateursVisibles`. */
export function nombreFr(options: Intl.NumberFormatOptions = {}): (n: number) => string {
  const format = new Intl.NumberFormat('fr-FR', options);
  return (n) => separateursVisibles(format.format(n));
}
