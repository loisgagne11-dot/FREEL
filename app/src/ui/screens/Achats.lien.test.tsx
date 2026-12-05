/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mois } from '../../domain/types';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { Achats } from './Achats';

afterEach(cleanup);

beforeEach(() => {
  const base = faitsVides();
  useFaits.setState({ faits: { ...base, entreprise: { ...base.entreprise, tvaDepuis: mois('2026-01') } } });
});

/**
 * Le détail relit la dépense dans les faits : le lien collé doit s'afficher
 * SANS refermer le panneau. Sinon l'écran garde la dépense du clic, le champ
 * vide réapparaît, et on croit que rien n'a été enregistré.
 */
describe('Achats — lien vers la facture', () => {
  it('s’enregistre depuis le détail et s’affiche aussitôt, panneau ouvert', async () => {
    render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Ajouter une dépense' }));
    await u.type(await screen.findByLabelText('Libellé'), 'Matériel');
    await u.type(screen.getByLabelText('Montant TTC (€)'), '50');
    await u.click(screen.getByRole('button', { name: /Ajouter l’achat|Ajouter, puis déposer la pièce/ }));

    await u.type(await screen.findByLabelText('Adresse de partage'), 'https://exemple.test/facture-demo');
    await u.click(screen.getByRole('button', { name: 'Enregistrer le lien' }));

    const lien = await screen.findByRole('link', { name: 'Ouvrir la facture' });
    expect(lien.getAttribute('href')).toBe('https://exemple.test/facture-demo');
    await waitFor(() => expect(useFaits.getState().faits.depenses[0]?.lienPiece).toBe('https://exemple.test/facture-demo'));
    // La pièce conservée n'est pas concernée : un lien ne la remplace pas.
    expect(useFaits.getState().faits.depenses[0]?.justificatifId).toBeNull();
    expect(screen.getByText('Aucune pièce conservée.')).toBeTruthy();
  });
});
