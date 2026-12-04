/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { solde } from '../../state/selecteurs';
import { dateISO, euros } from '../../domain/types';
import { MouvementsDuCompte } from './MouvementsDuCompte';

beforeEach(() => {
  useFaits.setState({
    faits: { ...faitsVides(), soldeInitial: euros(5000), soldeInitialAu: dateISO('2026-03-01') }
  });
});
afterEach(cleanup);

describe('le volet des mouvements du compte', () => {
  it('ajoute des frais saisis en positif : le solde baisse', async () => {
    const u = userEvent.setup();
    render(<MouvementsDuCompte ouvert onFermer={() => undefined} />);
    await u.clear(screen.getByLabelText('Date'));
    await u.type(screen.getByLabelText('Date'), '2026-04-05');
    await u.type(screen.getByLabelText('Montant'), '12');
    await u.type(screen.getByLabelText('Libellé'), 'Tenue de compte');
    await u.click(screen.getByRole('button', { name: 'Ajouter ce mouvement' }));

    const liste = screen.getByRole('list', { name: 'Mouvements saisis' });
    expect(within(liste).getByText('Tenue de compte')).toBeTruthy();
    expect(solde(useFaits.getState().faits)).toBe(4988);
  });

  it('refuse un montant nul', async () => {
    render(<MouvementsDuCompte ouvert onFermer={() => undefined} />);
    expect((screen.getByRole('button', { name: 'Ajouter ce mouvement' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('retire un mouvement, et le solde revient', async () => {
    const u = userEvent.setup();
    render(<MouvementsDuCompte ouvert onFermer={() => undefined} />);
    await u.clear(screen.getByLabelText('Date'));
    await u.type(screen.getByLabelText('Date'), '2026-04-05');
    await u.type(screen.getByLabelText('Montant'), '12');
    await u.click(screen.getByRole('button', { name: 'Ajouter ce mouvement' }));
    await u.click(screen.getByRole('button', { name: /Retirer le mouvement/ }));
    expect(solde(useFaits.getState().faits)).toBe(5000);
    expect(screen.getByText('Aucun mouvement saisi.')).toBeTruthy();
  });

  it('dit que sans date du solde, rien n’est compté', () => {
    useFaits.setState({ faits: { ...faitsVides(), soldeInitial: euros(5000) } });
    render(<MouvementsDuCompte ouvert onFermer={() => undefined} />);
    expect(screen.getByRole('status').textContent).toMatch(/pas comptés/);
  });
});
