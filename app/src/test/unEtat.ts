import { fireEvent, screen, within } from '@testing-library/react';

const commence = (nom: string) => (_: string, e: Element): boolean => (e.textContent ?? '').startsWith(nom);

/** Le bouton d'un état (`UnEtatALaFois`), ou `null` si rien n'y est rangé. */
export const boutonDeLEtat = (nom: string, dans: HTMLElement = document.body): HTMLElement | null =>
  within(dans).queryByRole('tab', { name: commence(nom) });

/** Touche un état, comme la personne le ferait, et rend sa liste. */
export function ouvrirLEtat(nom: string, dans: HTMLElement = document.body): HTMLElement {
  fireEvent.click(within(dans).getByRole('tab', { name: commence(nom) }));
  return screen.getByRole('tabpanel', { name: nom });
}

/** Ce que l'état dit : son bouton, puis sa liste. */
export function texteDeLEtat(nom: string): string {
  const liste = ouvrirLEtat(nom);
  return `${boutonDeLEtat(nom)?.textContent ?? ''} ${liste.textContent ?? ''}`.replace(/\s+/gu, ' ');
}
