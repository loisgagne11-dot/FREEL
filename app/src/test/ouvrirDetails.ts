import { fireEvent, screen } from '@testing-library/react';

/**
 * Ouvre le détail de chaque facture de la liste (lot 55).
 *
 * Une ligne ne montre plus qu'une action ; revoir, corriger la date, l'avoir
 * et la pièce sont au clic. Les tests qui visent ces gestes ouvrent d'abord les
 * détails, comme le ferait la personne — la liste reste, elle, testée à part
 * dans son état replié.
 */
export function ouvrirLesDetails(): void {
  for (const bouton of screen.queryAllByRole('button', { name: /^Voir les autres gestes/ })) {
    fireEvent.click(bouton);
  }
}
