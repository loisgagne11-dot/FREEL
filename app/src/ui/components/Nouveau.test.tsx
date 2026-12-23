/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Nouveau } from './Nouveau';
import { EVENEMENT_RACCOURCI } from '../raccourcis.evenement';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/**
 * CHAQUE ENTRÉE OUVRE LA SAISIE, PAS L'ÉCRAN.
 *
 * « Nouvelle facture » qui déposerait sur la liste obligerait à chercher le
 * bouton une seconde fois — le reproche fait à l'ancienne version.
 */
describe('« + Nouveau »', () => {
  it('ouvre un menu dont chaque entrée vise la saisie', async () => {
    render(<Nouveau />);
    await userEvent.click(screen.getByRole('button', { name: /Nouveau/ }));
    const menu = screen.getByRole('menu', { name: 'Créer' });
    const cible = (nom: string) => within(menu).getByRole('menuitem', { name: nom }).getAttribute('href');
    expect(cible('Facture')).toBe('#/facture/nouvelle');
    expect(cible('Dépense')).toBe('#/achats/depense');
    expect(cible('Relevé bancaire')).toBe('#/tresorerie/releve');
    expect(cible('Encaissement')).toBe('#/pilote/encaissements');
    expect(cible('Mission')).toBe('#/activite/nouvelle-mission');
    expect(cible('Congés')).toBe('#/activite/conges');
  });

  // Leur bandeau sous le chiffre du Pilote poussait la page au-delà d'un écran (décision 43).
  it('porte les gestes fréquents en tête, au téléphone seulement', async () => {
    const noms = async (): Promise<readonly (string | null)[]> => {
      render(<Nouveau />);
      await userEvent.click(screen.getByRole('button', { name: /Nouveau/ }));
      return screen.getAllByRole('menuitem').map((x) => x.textContent);
    };
    expect(await noms()).toHaveLength(7);
    cleanup();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const telephone = await noms();
    expect(telephone).toHaveLength(10);
    expect(telephone.slice(0, 3)).toEqual(['Achat en photo', 'Ma journée', 'Compte rendu']);
  });

  it('se referme sur Échap et rend le focus au bouton', async () => {
    render(<Nouveau />);
    const bouton = screen.getByRole('button', { name: /Nouveau/ });
    await userEvent.click(bouton);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(bouton);
  });

  it('s’ouvre sur la demande du raccourci « n », puis l’initiale mène à l’entrée', async () => {
    render(<Nouveau />);
    act(() => { window.dispatchEvent(new CustomEvent(EVENEMENT_RACCOURCI, { detail: { type: 'nouveau' } })); });
    const menu = screen.getByRole('menu', { name: 'Créer' });
    await userEvent.keyboard('d');
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Dépense' }));
    // « e » trouve Encaissement : l'accent de « Dépense » ne compte pas pour un « e ».
    await userEvent.keyboard('e');
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Encaissement' }));
  });
});
