import { fireEvent, screen } from '@testing-library/react';
import { ouvrirLEtat } from './unEtat';

/**
 * Déplie le détail de chaque facture de l'état montré (lots 55 et 95), ou de
 * celui qu'on nomme : la liste n'en montre qu'un à la fois (décision 61).
 *
 * Une ligne ne montre qu'une action ; revoir, corriger la date, l'avoir et la
 * pièce sont au clic. Les tests qui visent ces gestes ouvrent d'abord les
 * détails ; la liste repliée est, elle, testée à part.
 */
export function ouvrirLesDetails(etat?: string): void {
  if (etat !== undefined) ouvrirLEtat(etat);
  for (const bouton of screen.queryAllByRole('button', { name: /^Voir le détail de la facture/ })) {
    fireEvent.click(bouton);
  }
}
