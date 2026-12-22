/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { completerFaitsCourants } from '../../state/schema';
import { useFaits } from '../../state/store';
import { mois } from '../../domain/types';
import { OngletAnalyse } from './Activite.analyse';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
  window.location.hash = '#/activite/analyse';
  // Le jeu d'essai porte 2025 et 2026 : l'horloge des captures `essai/`.
  useFaits.setState({ faits: completerFaitsCourants(JSON.parse(readFileSync('src/test/jeu-d-essai.json', 'utf8'))) });
});

/*
 * Le disponible de l'année choisie en tête : 2026, puis 2025. Le contrôleur ne
 * pouvait pas le voir sur une image figée ; ce test le constate.
 */
describe('l’Analyse sur deux années', () => {
  it('passe de 2026 à 2025 par « Période précédente »', async () => {
    window.location.hash = '#/activite/analyse/versements';
    render(<OngletAnalyse mois={mois('2026-12')} />);
    const lire = async (annee: string): Promise<void> => {
      await userEvent.click(await screen.findByRole('button', { name: /^À toi sur ton compte/u }, { timeout: 3000 }));
      const v = await screen.findByRole('dialog', { name: 'À toi sur ton compte, mois par mois' }, { timeout: 3000 });
      expect(await within(v).findByRole('heading', { name: `Ton disponible en ${annee}` }, { timeout: 3000 })).toBeTruthy();
      await userEvent.keyboard('{Escape}');
    };
    await lire('2026');
    await userEvent.click(screen.getByRole('button', { name: 'Période précédente' }));
    await lire('2025');
  });
});

/*
 * Lot 70 (J5) : le barème de l'impôt 2026 est repris de 2025 (`hypothese`).
 * Le résultat net de l'exercice s'affichait pourtant exact, sans un signe.
 */
describe('le résultat net d’un exercice estimé', () => {
  it('se dit estimé à côté du grand nombre', async () => {
    render(<OngletAnalyse mois={mois('2026-12')} />);
    expect(await screen.findByText('◇ estimé')).toBeTruthy();
  });
});
