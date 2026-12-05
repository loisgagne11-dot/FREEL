/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LienPiece } from './LienPiece';

afterEach(cleanup);

describe('LienPiece', () => {
  it('enregistre une adresse https collée', async () => {
    const onEnregistrer = vi.fn();
    render(<LienPiece lien={null} onEnregistrer={onEnregistrer} />);
    await userEvent.type(screen.getByLabelText('Adresse de partage'), 'https://1drv.ms/b/s!Abc');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le lien' }));
    expect(onEnregistrer).toHaveBeenCalledWith('https://1drv.ms/b/s!Abc');
  });

  it('avertit, avant le collage, que le lien ouvre le fichier à qui le détient', () => {
    render(<LienPiece lien={null} onEnregistrer={vi.fn()} />);
    expect(screen.getByText(/ouvre le fichier à qui le détient/)).toBeTruthy();
  });

  it('ne répète pas l’avertissement une fois le lien posé', () => {
    render(<LienPiece lien="https://1drv.ms/b/s!Abc" onEnregistrer={vi.fn()} />);
    expect(screen.queryByText(/ouvre le fichier à qui le détient/)).toBeNull();
  });

  it('refuse javascript: en disant pourquoi, sans rien enregistrer', async () => {
    const onEnregistrer = vi.fn();
    render(<LienPiece lien={null} onEnregistrer={onEnregistrer} />);
    await userEvent.type(screen.getByLabelText('Adresse de partage'), 'javascript:alert(1)');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le lien' }));
    expect(onEnregistrer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('https://');
  });

  it('un lien posé s’ouvre sans transmettre la page d’origine, et montre l’hôte réel', () => {
    render(<LienPiece lien="https://1drv.ms/b/s!Abc" onEnregistrer={vi.fn()} />);
    const a = screen.getByRole('link', { name: 'Ouvrir la facture' });
    expect(a.getAttribute('href')).toBe('https://1drv.ms/b/s!Abc');
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(screen.getByText('(1drv.ms)')).toBeTruthy();
  });

  it('un lien devenu illisible n’est jamais rendu en lien cliquable', () => {
    render(<LienPiece lien="javascript:alert(1)" onEnregistrer={vi.fn()} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/n’est plus lisible/)).toBeTruthy();
  });

  it('retire le lien d’un clic', async () => {
    const onEnregistrer = vi.fn();
    render(<LienPiece lien="https://1drv.ms/x" onEnregistrer={onEnregistrer} />);
    await userEvent.click(screen.getByRole('button', { name: 'Retirer le lien' }));
    expect(onEnregistrer).toHaveBeenCalledWith(null);
  });

  it('« Annuler » referme la saisie sans effacer le lien posé', async () => {
    const onEnregistrer = vi.fn();
    render(<LienPiece lien="https://1drv.ms/x" onEnregistrer={onEnregistrer} />);
    await userEvent.click(screen.getByRole('button', { name: 'Changer le lien' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onEnregistrer).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Ouvrir la facture' })).toBeTruthy();
  });
});
