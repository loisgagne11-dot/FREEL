import { useCallback, useEffect, useState } from 'react';
import { type Theme, appliquerTheme, lireTheme, themeAffiche } from './theme';

/** Annonce le changement aux autres commandes : chacune montre l'état. */
const EVENEMENT_THEME = 'freel:theme';

/**
 * Le thème, tel qu'un composant l'affiche et le change.
 *
 * Partagé par le bouton de la barre du haut, les cartes de Réglages › Affichage
 * et la ligne du menu des Réglages (« Thème Calme ») : changé depuis la barre
 * pendant qu'on regarde les Réglages, le thème y resterait sinon annoncé sous
 * son ancien nom.
 *
 * L'état suivi est l'ATTRIBUT du document : il reste juste quand le stockage
 * refuse d'écrire.
 */
export function useTheme(): readonly [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => themeAffiche() ?? lireTheme());

  useEffect(() => {
    const suivre = (): void => setTheme(themeAffiche() ?? lireTheme());
    window.addEventListener(EVENEMENT_THEME, suivre);
    return () => window.removeEventListener(EVENEMENT_THEME, suivre);
  }, []);

  return [theme, useCallback((t: Theme): void => {
    appliquerTheme(t);
    window.dispatchEvent(new Event(EVENEMENT_THEME));
  }, [])];
}
