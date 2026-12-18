/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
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
 * Lot 30, ligne (3), reportée au 30 bis : « Évolution du compte » s'appelle
 * désormais « Ton disponible en <année> », et l'année se choisit au
 * navigateur d'en-tête. Le contrôleur ne pouvait pas le voir sur une image
 * figée ; ce test le constate.
 */
describe('l’Analyse sur deux années', () => {
  it('passe de 2026 à 2025 par « Période précédente »', async () => {
    render(<OngletAnalyse mois={mois('2026-12')} />);
    expect(await screen.findByRole('heading', { name: 'Ton disponible en 2026' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Période précédente' }));
    expect(await screen.findByRole('heading', { name: 'Ton disponible en 2025' })).toBeTruthy();
  });
});

/*
 * Lot 70 (J5) : le barème de l'impôt 2026 est repris de 2025 (`hypothese`).
 * Le résultat net de l'exercice s'affichait pourtant exact, sans un signe.
 */
describe('le résultat net d’un exercice estimé', () => {
  it('se dit estimé à côté du grand nombre', async () => {
    render(<OngletAnalyse mois={mois('2026-12')} />);
    expect(await screen.findByText('◇ Estimé :', { exact: false })).toBeTruthy();
  });
});
