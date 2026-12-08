/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { completerFaitsCourants } from '../../state/schema';
import { useFaits } from '../../state/store';
import { mois } from '../../domain/types';

const telecharger = vi.fn();
vi.mock('../../infra/telechargement', async (original) => ({
  ...(await original<typeof import('../../infra/telechargement')>()),
  telecharger: (...a: unknown[]) => { telecharger(...a); }
}));

const { OngletAnalyse } = await import('./Activite.analyse');

const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);

afterEach(() => { cleanup(); vi.useRealTimers(); telecharger.mockReset(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: DEMO });
});

describe('« Rapport PDF » en tête de l’Analyse (lot 66)', () => {
  // La fenêtre part de la période que l'écran montre : on demande le rapport
  // de ce qu'on regarde, pas de l'exercice par défaut.
  it('ouvre la fenêtre sur la période affichée, puis télécharge le PDF de la période choisie', async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<OngletAnalyse mois={mois('2026-06')} />);
    const groupe = screen.getByRole('group', { name: 'Période de l’analyse' });
    await u.click(groupe.querySelectorAll('button')[1] as HTMLElement);
    await u.click(await screen.findByRole('button', { name: 'Rapport PDF' }, { timeout: 3000 }));

    const choix = await screen.findByRole('combobox');
    expect((choix as HTMLSelectElement).selectedOptions[0]?.textContent).toBe('T2 2026');
    await u.selectOptions(choix, '2026-01');
    await u.click(screen.getByRole('button', { name: 'Télécharger le PDF' }));

    await waitFor(() => { expect(telecharger).toHaveBeenCalledTimes(1); }, { timeout: 5000 });
    const [nom, blob] = telecharger.mock.calls[0] as [string, Blob];
    expect(nom).toBe('Rapport-de-synthese_T1-2026.pdf');
    expect(blob.type).toBe('application/pdf');
  });
});
