/*
 * TROIS GRADUATIONS, UN AXE VERTICAL (règle des graphiques, `DIRECTION-VISUELLE`).
 * La courbe n'en avait aucun : « 15k / 10k / 5k » de la maquette
 * `pilote-telephone` manquaient à toutes les largeurs (contrôle du lot 30). Des
 * pas ronds — 1, 2, 2,5 ou 5 fois une puissance de dix — pour qu'une
 * graduation se lise d'un coup d'œil ; au plus trois, du haut vers le bas.
 */
export function graduationsDe(bas: number, haut: number): number[] {
  const ecart = haut - bas;
  if (!(ecart > 0)) return [];
  const brut = ecart / 3;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = ([1, 2, 2.5, 5, 10].map((k) => k * puissance).find((p) => p >= brut)) ?? 10 * puissance;
  const valeurs: number[] = [];
  for (let v = Math.floor(haut / pas) * pas; v >= bas && valeurs.length < 3; v -= pas) {
    if (v > bas) valeurs.push(v);
  }
  return valeurs;
}

/** « 15k », « 2,5k », « 800 » : l'étiquette d'une graduation, en Mono. */
export function enK(v: number): string {
  if (Math.abs(v) < 1000) return String(Math.round(v));
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(v / 1000)}k`;
}

