import { useEffect } from 'react';

/**
 * Les raccourcis clavier, posés par le Shell — mais chargés au repos.
 *
 * La table et l'écouteur pèsent 1,8 Ko ; dans le paquet d'entrée, ils le
 * faisaient passer à 80,4 Ko pour un budget de 80. Personne ne tape « g f »
 * dans la première seconde : l'écouteur arrive après le premier rendu, comme
 * les écrans préchargés, et le budget ne bouge pas.
 */
export function useRaccourcis(): void {
  useEffect(() => {
    let retirer: (() => void) | undefined;
    let demonte = false;
    void import('./raccourcis.ecoute').then((m) => {
      if (!demonte) retirer = m.installerRaccourcis();
    });
    return () => {
      demonte = true;
      retirer?.();
    };
  }, []);
}
