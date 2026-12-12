/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Faits } from '../../state/schema';
import { completerFaits } from '../../state/schema.migrations';
import { useFaits } from '../../state/store';
import { congesTravailles } from '../../state/selecteurs.activite';
import { Activite } from './Activite';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00'));
  window.location.hash = '#/activite';
});

/** La démonstration porte le jeudi 11 juin posé en congé ET corrigé en journée. */
const demonstration = (): Faits =>
  completerFaits(JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')));

describe('trancher un congé travaillé au planning (décision 35)', () => {
  it('le bandeau nomme le jour ; « Garder le travail » retire le congé et le bandeau', async () => {
    useFaits.setState({ faits: demonstration() });
    render(<Activite />);
    const u = userEvent.setup();
    await screen.findByText(/Jeudi 11 juin : congé posé et journée travaillée/);
    await u.click(screen.getByRole('button', { name: 'Trancher' }));
    await u.click(screen.getByRole('button', { name: 'Garder le travail' }));
    expect(congesTravailles(useFaits.getState().faits)).toEqual([]);
    expect(useFaits.getState().faits.conges.some((c) => c.date === '2026-06-11')).toBe(false);
    expect(screen.queryByText(/congé posé et journée travaillée/)).toBeNull();
    // Lot 30 bis : trancher se défait.
    await u.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(congesTravailles(useFaits.getState().faits)).toHaveLength(1);
    expect(await screen.findByText(/Jeudi 11 juin : congé posé et journée travaillée/)).toBeTruthy();
  });

  it('« Garder le congé » retire la journée corrigée, le congé reste', async () => {
    useFaits.setState({ faits: demonstration() });
    render(<Activite />);
    const u = userEvent.setup();
    await screen.findByText(/Jeudi 11 juin : congé posé et journée travaillée/);
    await u.click(screen.getByRole('button', { name: 'Trancher' }));
    await u.click(screen.getByRole('button', { name: 'Garder le congé' }));
    const f = useFaits.getState().faits;
    expect(congesTravailles(f)).toEqual([]);
    expect(f.conges.some((c) => c.date === '2026-06-11')).toBe(true);
  });
});
