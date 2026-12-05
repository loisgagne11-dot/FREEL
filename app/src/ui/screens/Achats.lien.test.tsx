/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mois } from '../../domain/types';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { Achats } from './Achats';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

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

/**
 * Photographier puis envoyer vers OneDrive par le menu du système. Le menu ne
 * renvoie pas l'adresse : le lien se colle, et le champ le propose.
 */
describe('Achats — photo envoyée vers OneDrive', () => {
  const photo = () => new File(['x'], 'ticket.jpg', { type: 'image/jpeg' });

  async function ouvrirDetail(u: ReturnType<typeof userEvent.setup>) {
    await u.click(screen.getByRole('button', { name: 'Ajouter une dépense' }));
    await u.type(await screen.findByLabelText('Libellé'), 'Matériel');
    await u.type(screen.getByLabelText('Montant TTC (€)'), '50');
    await u.click(screen.getByRole('button', { name: /Ajouter l’achat|Ajouter, puis déposer la pièce/ }));
    await screen.findByLabelText('Adresse de partage');
  }

  it('garde une copie, envoie la photo, puis invite à coller le lien', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
    const stockage = stockageMemoireJustificatifs();
    render(<Achats stockage={stockage} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await ouvrirDetail(u);

    await u.upload(screen.getByLabelText('Photographier la pièce'), photo());
    await waitFor(() => expect(useFaits.getState().faits.depenses[0]?.justificatifId ?? null).not.toBeNull());
    await u.click(await screen.findByRole('button', { name: /Partager la photo/ }));

    expect(share).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Copier le lien, puis colle-le ici/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Adresse de partage'));
    // Aucun lien n'est inventé : tant que rien n'est collé, il n'y en a pas.
    expect(useFaits.getState().faits.depenses[0]?.lienPiece ?? null).toBeNull();
  });

  it('case décochée : rien n’est conservé dans FREEL, et le texte dit ce que ça coûte', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
    const stockage = stockageMemoireJustificatifs();
    render(<Achats stockage={stockage} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await ouvrirDetail(u);

    await u.click(screen.getByLabelText('Pour la photo : garder aussi une copie dans FREEL'));
    expect(screen.getByText(/ni empreinte ni preuve/)).toBeTruthy();
    await u.upload(screen.getByLabelText('Photographier la pièce'), photo());
    await u.click(await screen.findByRole('button', { name: /Partager la photo/ }));

    expect(share).toHaveBeenCalledTimes(1);
    expect(await stockage.lister()).toHaveLength(0);
    expect(useFaits.getState().faits.depenses[0]?.justificatifId ?? null).toBeNull();
  });

  it('menu fermé : aucune invitation, aucun message d’erreur', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('fermé', 'AbortError'));
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
    render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await ouvrirDetail(u);
    await u.upload(screen.getByLabelText('Photographier la pièce'), photo());
    await u.click(await screen.findByRole('button', { name: /Partager la photo/ }));
    expect(screen.queryByText(/Copier le lien, puis colle-le ici/)).toBeNull();
  });

  it('sans partage possible, aucun bouton n’est proposé', async () => {
    vi.stubGlobal('navigator', { ...navigator, canShare: undefined, share: undefined });
    render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await ouvrirDetail(u);
    await u.upload(screen.getByLabelText('Photographier la pièce'), photo());
    expect(screen.queryByRole('button', { name: /Partager la photo/ })).toBeNull();
  });

  // Le raccourci « photo d'abord » : la photo est prise à l'ajout, et c'est le détail
  // qui s'ouvre ensuite — le partage doit s'y offrir, pas seulement après une
  // seconde photo.
  it('une photo prise à l’ajout peut être partagée depuis le détail qui s’ouvre ensuite', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
    render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Ajouter une dépense' }));
    await u.type(await screen.findByLabelText('Libellé'), 'Matériel');
    await u.type(screen.getByLabelText('Montant TTC (€)'), '50');
    await u.upload(screen.getByLabelText('Photo de la pièce'), photo());
    await u.click(screen.getByRole('button', { name: /Ajouter l’achat/ }));

    await u.click(await screen.findByRole('button', { name: /Partager la photo/ }));
    expect(share).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Copier le lien, puis colle-le ici/)).toBeTruthy();
  });

  it('la case de copie précède le champ photo : on la décoche avant de photographier', async () => {
    vi.stubGlobal('navigator', { ...navigator, canShare: undefined, share: undefined });
    render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);
    const u = userEvent.setup();
    await ouvrirDetail(u);
    const case_ = screen.getByLabelText('Pour la photo : garder aussi une copie dans FREEL');
    const champ = screen.getByLabelText('Photographier la pièce');
    expect(case_.compareDocumentPosition(champ) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
