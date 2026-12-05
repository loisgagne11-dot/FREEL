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

describe('l’achat en photo', () => {
  async function remplir(u: ReturnType<typeof userEvent.setup>) {
    await u.click(screen.getByRole('button', { name: 'Ajouter une dépense' }));
    await u.type(await screen.findByLabelText('Libellé'), 'Matériel');
    await u.type(screen.getByLabelText('Montant TTC (€)'), '50');
  }
  const bouton = () => screen.getByRole('button', { name: /Ajouter l’achat|Ajouter, puis déposer la pièce/ });

  it('dépose la photo une fois la dépense enregistrée, et la lui attache', async () => {
    const stockage = stockageMemoireJustificatifs();
    render(<Achats stockage={stockage} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await remplir(u);
    await u.upload(screen.getByLabelText('Photo de la pièce'), new File(['x'], 'ticket.jpg', { type: 'image/jpeg' }));
    await u.click(bouton());
    await waitFor(() => expect(useFaits.getState().faits.depenses[0]?.justificatifId ?? null).not.toBeNull());
    const metas = await stockage.lister();
    expect(metas).toHaveLength(1);
    expect(metas[0]?.fait).toEqual({ nature: 'depense', id: useFaits.getState().faits.depenses[0]?.id });
  });

  // Une photo prise puis un ajout abandonné ne doivent rien laisser : sinon un
  // fichier sans fait, à conservation légale, que l'on ne peut plus retirer.
  it('un ajout abandonné ne dépose aucune pièce', async () => {
    const stockage = stockageMemoireJustificatifs();
    render(<Achats stockage={stockage} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await remplir(u);
    await u.upload(screen.getByLabelText('Photo de la pièce'), new File(['x'], 'ticket.jpg', { type: 'image/jpeg' }));
    await u.keyboard('{Escape}');
    expect(await stockage.lister()).toHaveLength(0);
    expect(useFaits.getState().faits.depenses).toHaveLength(0);
  });

  // Le refus se connaît dès le choix : le dire après l'enregistrement le laisserait
  // derrière la feuille du détail, invisible au téléphone.
  it('un type de fichier refusé le dit dans le formulaire, avant tout enregistrement', async () => {
    const stockage = stockageMemoireJustificatifs();
    render(<Achats stockage={stockage} mois={mois('2026-09')} />);
    const u = userEvent.setup({ applyAccept: false });
    await remplir(u);
    await u.upload(screen.getByLabelText('Photo de la pièce'), new File(['x'], 'macro.exe', { type: 'application/x-msdownload' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/type|format|accept/i);
    await u.click(bouton());
    await waitFor(() => expect(useFaits.getState().faits.depenses).toHaveLength(1));
    expect(await stockage.lister()).toHaveLength(0);
  });

  it('une fois la photo choisie, le bouton dit « Ajouter l’achat »', async () => {
    render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await remplir(u);
    expect(screen.queryByRole('button', { name: 'Ajouter l’achat' })).toBeNull();
    await u.upload(screen.getByLabelText('Photo de la pièce'), new File(['x'], 'ticket.jpg', { type: 'image/jpeg' }));
    expect(screen.getByRole('button', { name: 'Ajouter l’achat' })).toBeTruthy();
  });
});
