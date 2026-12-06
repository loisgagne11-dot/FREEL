import { useCallback, useEffect, useState, type ComponentType } from 'react';

export interface ProprietesAide {
  readonly onFermer: () => void;
}

/**
 * Les raccourcis clavier, posés par le Shell — mais chargés au repos.
 *
 * La table et l'écouteur pèsent 1,8 Ko ; dans le paquet d'entrée, ils le
 * faisaient passer à 80,4 Ko pour un budget de 80. Personne ne tape « g f »
 * dans la première seconde : l'écouteur arrive après le premier rendu, comme
 * les écrans préchargés, et le budget ne bouge pas.
 *
 * Rend le panneau d'aide quand « ? » l'a demandé, `null` sinon. Le panneau
 * (la table, `Sheet`) n'est chargé qu'à ce moment : l'écouteur, lui, doit être
 * posé avant — un composant chargé au premier « ? » ne l'aurait pas entendu.
 */
export function useRaccourcis(): { readonly Aide: ComponentType<ProprietesAide> | null; readonly fermerAide: () => void } {
  const [Aide, setAide] = useState<ComponentType<ProprietesAide> | null>(null);

  useEffect(() => {
    let retirer: (() => void) | undefined;
    let demonte = false;
    const ouvrirAide = (): void => {
      void import('./components/AideRaccourcis').then((m) => {
        if (!demonte) setAide(() => m.AideRaccourcis);
      });
    };
    void import('./raccourcis.ecoute').then((m) => {
      if (!demonte) retirer = m.installerRaccourcis(ouvrirAide);
    });
    return () => {
      demonte = true;
      retirer?.();
    };
  }, []);

  const fermerAide = useCallback(() => setAide(null), []);
  return { Aide, fermerAide };
}
