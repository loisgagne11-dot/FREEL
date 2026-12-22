import { fireEvent, screen } from '@testing-library/react';

const PARTIES = /^(Un souci|Tu attends le paiement|C’est réglé|Brouillon|Annulées)/;

/**
 * Déplie toutes les parties de la liste des factures (lot 95).
 *
 * À l'ouverture seule la première partie est dépliée : une facture réglée ou
 * annulée n'est pas à l'écran tant qu'on n'a pas touché sa partie. Un test qui
 * la cherche doit la déplier, comme la personne le ferait.
 */
export function deplierLesParties(): void {
  for (const bouton of screen.queryAllByRole('button', { name: PARTIES, expanded: false })) {
    fireEvent.click(bouton);
  }
}

/**
 * Déplie les parties, puis le détail de chaque facture (lots 55 et 95).
 *
 * Une ligne ne montre qu'une action ; revoir, corriger la date, l'avoir et la
 * pièce sont au clic. Les tests qui visent ces gestes ouvrent d'abord les
 * détails ; la liste repliée est, elle, testée à part.
 */
export function ouvrirLesDetails(): void {
  deplierLesParties();
  for (const bouton of screen.queryAllByRole('button', { name: /^Voir le détail de la facture/ })) {
    fireEvent.click(bouton);
  }
}
