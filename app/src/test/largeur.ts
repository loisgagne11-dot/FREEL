/**
 * Régler la largeur que lisent les règles de média. Celle de jsdom est figée à
 * 1 024 px, et `window.innerWidth` ne la change pas : les tests du tableau des
 * achats rendaient la forme de la tablette en croyant voir celle du bureau.
 */
export function reglerLargeur(largeur: number): void {
  window.matchMedia = ((requete: string) => {
    const max = /max-width: (\d+)px/.exec(requete);
    const min = /min-width: (\d+)px/.exec(requete);
    return {
      matches: (max === null || largeur <= Number(max[1])) && (min === null || largeur >= Number(min[1]))
        && (max !== null || min !== null),
      media: requete, addEventListener: () => undefined, removeEventListener: () => undefined
    };
  }) as unknown as typeof window.matchMedia;
}
