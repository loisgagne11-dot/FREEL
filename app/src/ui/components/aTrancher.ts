/** Les jours affichés qui sont à trancher (décision 35) : l'en-tête du planning les compte. */
export function nombreATrancher(
  jours: readonly { readonly date: string }[], aTrancher: ReadonlySet<string> | null
): number {
  return aTrancher === null ? 0 : jours.filter((j) => aTrancher.has(j.date)).length;
}
