/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois, ratio } from '../../domain/types';
import { type Depense, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { reglerLargeur } from '../../test/largeur';
import { Achats } from './Achats';

afterEach(cleanup);

// Le bureau : à la largeur de jsdom, la page montre la liste de la tablette.
beforeEach(() => { reglerLargeur(1440); });

const depense = (m: Partial<Depense> = {}): Depense => ({
  id: 'd1', libelle: 'Abonnement', fournisseur: 'Fournisseur Démo', provenance: 'france', montantTtc: euros(120),
  tauxTva: ratio(0.2), payeeLe: dateISO('2026-09-10'), justificatifId: null, rapprochement: 'en_attente', ...m
});

const rendre = () => render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);

beforeEach(() => {
  const base = faitsVides();
  useFaits.setState({ faits: { ...base, entreprise: { ...base.entreprise, tvaDepuis: mois('2026-01') }, depenses: [depense({ categorie: 'Logiciels' })] } });
});

describe('la catégorie d’une dépense', () => {
  it('se lit et se change sur la ligne, le libellé sous le fournisseur', () => {
    rendre();
    expect((screen.getByRole('combobox', { name: 'Catégorie, Fournisseur Démo' }) as HTMLSelectElement).value).toBe('Logiciels');
    expect(screen.getByText('Abonnement', { selector: 'small' })).toBeTruthy();
  });

  // « Autre » dirait « j'ai regardé » : une dépense jamais classée reste « non classée ».
  /** Lot 102 : la TVA dépend de la réponse, la page la demande au lieu de choisir. */
  it('un « Déplacement » d’avant demande si c’est un billet, et la réponse le classe', async () => {
    const base = faitsVides();
    useFaits.setState({ faits: { ...base, entreprise: { ...base.entreprise, tvaDepuis: mois('2026-01') },
      depenses: [depense({ categorie: 'Déplacement', justificatifId: 'p', tauxTva: ratio(0.1) })] } });
    rendre();
    expect(screen.getByRole('tabpanel', { name: 'À vérifier' })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Oui, un billet' }));
    expect(useFaits.getState().faits.depenses[0]?.categorie).toBe('Billet de transport');
    expect(screen.queryByRole('button', { name: 'Oui, un billet' })).toBeNull();
    expect(screen.getByRole('tabpanel', { name: 'C’est en ordre' })).toBeTruthy();
  });

  it('une dépense sans catégorie ne reçoit pas « Autre »', () => {
    const base = faitsVides();
    useFaits.setState({ faits: { ...base, entreprise: { ...base.entreprise, tvaDepuis: mois('2026-01') }, depenses: [depense({ categorie: null })] } });
    rendre();
    expect(screen.queryByText(/Autre/)).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Catégorie, Fournisseur Démo' }).textContent).toMatch(/^À classer/);
    expect(screen.getByText('Abonnement')).toBeTruthy();
  });

  it('se choisit à la saisie et s’enregistre', async () => {
    rendre();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Ajouter un achat' }));
    await u.selectOptions(await screen.findByLabelText('Catégorie'), 'Télécom');
    await u.type(screen.getByRole('textbox', { name: 'Libellé' }), 'Forfait');
    await u.type(screen.getByRole('textbox', { name: 'Fournisseur' }), 'Opérateur Démo');
    await u.type(screen.getByLabelText(/Montant TTC/i), '30');
    await u.click(screen.getByRole('button', { name: /Ajouter, puis déposer la pièce/ }));
    await waitFor(() => expect(useFaits.getState().faits.depenses.some((d) => d.categorie === 'Télécom')).toBe(true));
  });
});

describe('l’achat en photo', () => {
  it('le détail offre l’appareil photo d’un geste, en plus du dépôt de fichier', async () => {
    rendre();
    const u = userEvent.setup();
    await u.click(screen.getByText('Fournisseur Démo'));
    await u.click(screen.getByRole('button', { name: 'Tout le détail' }));
    const photo = await screen.findByLabelText('Photographier la pièce');
    expect(photo.getAttribute('capture')).toBe('environment');
    expect(photo.getAttribute('accept')).toBe('image/*');
    // Le dépôt classique reste : une photo seule interdirait le PDF et la galerie.
    expect(screen.getByLabelText('Déposer une pièce').getAttribute('capture')).toBeNull();
  });
});

describe('la ligne grise du registre', () => {
  // Relevé sur la capture : « Coworking · Coworking » disait un mot deux fois.
  it('ne répète pas la catégorie quand le libellé est la catégorie', () => {
    const base = faitsVides();
    useFaits.setState({ faits: { ...base, entreprise: { ...base.entreprise, tvaDepuis: mois('2026-01') },
      depenses: [depense({ libelle: 'Coworking', categorie: 'Coworking' })] } });
    rendre();
    expect(screen.queryByText('Coworking', { selector: 'small' })).toBeNull();
  });
});
