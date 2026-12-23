/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois, ratio } from '../../domain/types';
import { type Depense, type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { reglerLargeur } from '../../test/largeur';
import { Achats } from './Achats';

afterEach(cleanup);

// Le bureau : à la largeur de jsdom, la page montre la liste de la tablette.
beforeEach(() => { reglerLargeur(1440); });

const depense = (m: Partial<Depense> = {}): Depense => ({
  id: 'd1', libelle: 'Abonnement', fournisseur: 'Fournisseur', provenance: 'france', montantTtc: euros(120),
  tauxTva: ratio(0.2), payeeLe: dateISO('2026-09-10'), justificatifId: null, rapprochement: 'en_attente', ...m
});

function semer(m: Partial<Faits> = {}): void {
  const base = faitsVides();
  useFaits.setState({ faits: { ...base, entreprise: { ...base.entreprise, tvaDepuis: mois('2026-01') }, ...m } });
}

const COMPTES = [{ id: 'cpt-a', libelle: 'Compte pro démo' }, { id: 'cpt-b', libelle: 'Compte perso démo' }];
const rendre = () => render(<Achats stockage={stockageMemoireJustificatifs()} mois={mois('2026-09')} />);

/** Le filtre de la carte, pas le champ du formulaire. */
const filtre = () => within(screen.getByRole('region', { name: 'Achats payés' })).getByRole('combobox', { name: 'Compte' });

beforeEach(() => semer());

describe('le filtre par compte', () => {
  const faits = () => semer({
    comptes: COMPTES,
    depenses: [
      depense({ id: 'd1', fournisseur: 'Fournisseur Pro', compteId: 'cpt-a' }),
      depense({ id: 'd2', fournisseur: 'Fournisseur Perso', compteId: 'cpt-b' }),
      depense({ id: 'd3', fournisseur: 'Fournisseur Libre', compteId: null })
    ]
  });

  it('restreint le registre ET les totaux au compte choisi', async () => {
    faits();
    rendre();
    expect(screen.getAllByText(/3 achats/).length).toBeGreaterThan(0);
    const u = userEvent.setup();
    await u.selectOptions(filtre(), 'Compte perso démo');
    await waitFor(() => expect(screen.queryByText('Fournisseur Pro')).toBeNull());
    expect(screen.getByText('Fournisseur Perso')).toBeTruthy();
    expect(screen.queryByText('Fournisseur Libre')).toBeNull();
    // La tuile « Dépenses » suit le registre : 1 achat, pas 3.
    expect(screen.getAllByText(/1 achat/).length).toBeGreaterThan(0);
  });

  it('une dépense rapprochée suit le compte de l’opération qui la porte, pas celui qu’elle déclare', async () => {
    semer({
      comptes: COMPTES,
      depenses: [depense({ id: 'd1', fournisseur: 'Fournisseur Pro', compteId: 'cpt-b' })],
      mouvementsBancaires: [{ id: 'm1', date: dateISO('2026-09-10'), libelle: 'CB', montant: euros(-120),
        rapprocheAvec: 'd1', sansContrepartie: null, ignoree: false, compteId: 'cpt-a' }]
    });
    rendre();
    const u = userEvent.setup();
    await u.selectOptions(filtre(), 'Compte perso démo');
    await waitFor(() => expect(screen.queryByText('Fournisseur Pro')).toBeNull());
    await u.selectOptions(filtre(), 'Compte pro démo');
    expect(await screen.findByText('Fournisseur Pro')).toBeTruthy();
  });

  it('affiche la colonne « Compte » dans le registre, et rien tant qu’aucun compte n’est déclaré', () => {
    faits();
    const { unmount } = rendre();
    expect(screen.getByRole('columnheader', { name: 'Compte' })).toBeTruthy();
    expect(screen.getAllByText('Compte pro démo').length).toBeGreaterThan(0);
    unmount();
    semer({ depenses: [depense()] });
    rendre();
    expect(screen.queryByRole('columnheader', { name: 'Compte' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Compte' })).toBeNull();
  });

  it('restreint aussi les paiements pas encore notés', async () => {
    semer({ comptes: COMPTES, mouvementsBancaires: [
      { id: 'm1', date: dateISO('2026-09-10'), libelle: 'PRLV UN', montant: euros(-10), rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId: 'cpt-a' },
      { id: 'm2', date: dateISO('2026-09-11'), libelle: 'PRLV DEUX', montant: euros(-20), rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId: 'cpt-b' }
    ] });
    rendre();
    expect(screen.getByText('2 paiements de ton relevé')).toBeTruthy();
    await userEvent.setup().selectOptions(filtre(), 'Compte perso démo');
    expect(screen.getByText('PRLV DEUX')).toBeTruthy();
    expect(screen.queryByText('PRLV UN')).toBeNull();
  });

  it('n’offre « Non précisé » que s’il reste des lignes sans compte', () => {
    semer({ comptes: COMPTES, depenses: [depense({ compteId: 'cpt-a' })] });
    rendre();
    expect(within(filtre()).queryByRole('option', { name: 'Non précisé' })).toBeNull();
  });
});

describe('le compte dans le formulaire et le détail', () => {
  it('enregistre le compte choisi à la création, et propose « Non précisé » par défaut', async () => {
    semer({ comptes: COMPTES, depenses: [depense({ id: 'existante' })] });
    rendre();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Ajouter un achat' }));
    const compte = await within(screen.getByRole('dialog')).findByRole('combobox', { name: 'Compte' });
    expect((compte as HTMLSelectElement).value).toBe('');
    await u.type(screen.getByLabelText('Libellé'), 'Matériel');
    await u.type(screen.getByLabelText('Montant TTC (€)'), '50');
    await u.selectOptions(compte, 'Compte perso démo');
    await u.click(screen.getByRole('button', { name: /Ajouter, puis déposer la pièce/ }));
    await waitFor(() => expect(useFaits.getState().faits.depenses).toHaveLength(2));
    const creee = useFaits.getState().faits.depenses.find((d) => d.id !== 'existante');
    expect(creee?.compteId).toBe('cpt-b');
  });

  it('le détail nomme le compte', async () => {
    semer({ comptes: COMPTES, depenses: [depense({ compteId: 'cpt-b', fournisseur: 'Fournisseur démo' })] });
    rendre();
    const u = userEvent.setup();
    await u.click(screen.getByText('Fournisseur démo'));
    await u.click(screen.getByRole('button', { name: 'Tout le détail' }));
    const terme = await screen.findByText('Compte', { selector: 'dt' });
    expect(terme.nextSibling?.textContent).toBe('Compte perso démo');
  });
});
