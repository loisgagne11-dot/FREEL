/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { type Faits, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Obligations } from './Obligations';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-09-30T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

function recette(m: Partial<Recette> = {}): Recette {
  return {
    id: 'r1', clientNom: 'ClientA', libelle: 'Mission A', montant: euros(4000),
    emiseLe: dateISO('2026-06-30'), encaisseeLe: dateISO('2026-07-15'),
    modeReglement: 'virement', numero: '2026-001', ...m
  };
}

function semer(modifications: Partial<Faits> = {}): void {
  useFaits.setState({ faits: { ...faitsVides(), ...modifications } });
}

/**
 * Le livre n'est plus un onglet mais un registre ouvert en panneau — la
 * référence ne lui donne pas le même rang qu'à la trésorerie (voir l'en-tête
 * de `Section` dans `Argent.tsx`). Il reste chargé à la demande : on attend son
 * arrivée avant d'interroger le contenu, sinon la première assertion tombe sur
 * le « Chargement… » du Suspense.
 */
async function ouvrirLivre() {
  render(<Obligations />);
  await userEvent.setup().click(screen.getByRole('button', { name: /^Registres, en cas de contrôle/u }));
  await userEvent.setup().click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Livre des recettes/u }));
  await screen.findByRole('heading', { name: /^Écritures/ });
}

describe('conformité du registre', () => {
  it('ne signale aucun écart sur un registre complet', async () => {
    semer({ recettes: [recette()] });
    await ouvrirLivre();
    expect(screen.getByText('Écarts de conformité').nextSibling?.textContent).toBe('0');
    expect(screen.queryByText('À corriger')).toBeNull();
  });

  // L'ancienne application ne portait pas le mode de règlement, et rien ne le
  // disait.
  it('nomme la mention manquante, au lieu de dire « non conforme »', async () => {
    semer({ recettes: [recette({ modeReglement: null })] });
    await ouvrirLivre();
    expect(screen.getAllByText(/Mode de règlement absent/).length).toBeGreaterThan(0);
  });

  it('signale un trou dans la numérotation', async () => {
    semer({
      recettes: [
        recette({ id: 'a', numero: '2026-001' }),
        recette({ id: 'b', numero: '2026-003' })
      ]
    });
    await ouvrirLivre();
    expect(screen.getByText(/numéro\(s\) manquant\(s\)/)).toBeTruthy();
  });

  // « 0 » seul se lisait comme une suite vérifiée, quand le 12 manquait.
  it('dit combien de numéros il n’a pas contrôlés, sans les compter en écarts', async () => {
    semer({
      recettes: [
        recette({ id: 'a', numero: 'FA-2026/11', emisePar: 'externe' }),
        recette({ id: 'b', numero: 'FA-2026/13', emisePar: 'externe' })
      ]
    });
    await ouvrirLivre();
    expect(screen.getByText('Écarts de conformité').nextSibling?.textContent).toBe('0');
    expect(screen.getByText(/^2 numéros non contrôlés\s: forme non reconnue/)).toBeTruthy();
  });

  it('se tait quand tous les numéros se lisent', async () => {
    semer({ recettes: [recette()] });
    await ouvrirLivre();
    expect(screen.queryByText(/non contrôlé/)).toBeNull();
  });

  it('rattache l’écart à sa ligne, pas seulement au récapitulatif', async () => {
    semer({ recettes: [recette({ clientNom: '' })] });
    await ouvrirLivre();
    const liste = screen.getAllByRole('list').at(-1) as HTMLElement;
    expect(within(liste).getByText(/Identité du client absente/)).toBeTruthy();
  });
});

describe('ajout seul', () => {
  it('annule par une écriture inverse, sans rien effacer', async () => {
    semer({ recettes: [recette()] });
    await ouvrirLivre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: /Annuler par écriture inverse/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Inscrire l’écriture inverse' }));

    expect(useFaits.getState().faits.recettes).toHaveLength(2);
    expect(screen.getByText('Écritures au livre').nextSibling?.textContent).toBe('2');
    expect(screen.getByText('Total encaissé').nextSibling?.textContent).toMatch(/^0\s€$/u);
  });

  /**
   * L'écriture inverse est un remboursement daté du jour : elle fait baisser
   * le chiffre d'affaires à déclarer. Un clic l'inscrivait, et rien ne la
   * défait.
   */
  it('dit ce que l’écriture inverse change avant de l’inscrire, et n’inscrit rien si l’on garde', async () => {
    semer({ recettes: [recette()] });
    await ouvrirLivre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: /Annuler par écriture inverse/ }));
    const confirmation = screen.getByRole('group', { name: /remboursement.*chiffre d’affaires à déclarer baisse/ });
    expect(confirmation.textContent).toMatch(/ne se défait pas/);
    expect(useFaits.getState().faits.recettes).toHaveLength(1);

    await utilisateur.click(screen.getByRole('button', { name: 'Garder l’écriture' }));
    expect(useFaits.getState().faits.recettes).toHaveLength(1);
    expect(document.activeElement?.textContent).toMatch(/^Annuler par écriture inverse/);
  });

  /**
   * Proposer d'annuler une annulation empilerait des écritures sans fin ; et
   * l'écriture d'origine, une fois annulée, gardait son bouton — dont le
   * second clic était refusé en silence.
   */
  it('n’offre plus rien à annuler une fois l’écriture inverse inscrite', async () => {
    semer({ recettes: [recette()] });
    await ouvrirLivre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: /Annuler par écriture inverse/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Inscrire l’écriture inverse' }));

    expect(screen.queryAllByRole('button', { name: /Annuler par écriture inverse/ })).toHaveLength(0);
  });
});

describe('factures non encaissées', () => {
  // L'y inscrire reviendrait à déclarer une recette qui n'a pas eu lieu, et à
  // payer des cotisations dessus.
  it('les tient hors du livre, mais visibles', async () => {
    semer({ recettes: [recette({ encaisseeLe: null, modeReglement: null })] });
    await ouvrirLivre();

    expect(screen.getByText('Écritures au livre').nextSibling?.textContent).toBe('0');
    expect(screen.getByText('Émises, pas encore encaissées')).toBeTruthy();
    expect(screen.getByText(/Émise le 30 juin 2026/)).toBeTruthy();
  });

  // Lui réclamer un mode de règlement serait un faux positif permanent.
  it('ne leur reproche aucune mention manquante', async () => {
    semer({ recettes: [recette({ encaisseeLe: null, modeReglement: null, clientNom: '' })] });
    await ouvrirLivre();
    expect(screen.getByText('Écarts de conformité').nextSibling?.textContent).toBe('0');
  });
});

describe('livre vide', () => {
  it('le dit au lieu d’afficher une liste vide', async () => {
    await ouvrirLivre();
    expect(screen.getByText(/Aucun encaissement enregistré/)).toBeTruthy();
    // L'état vide donne aussi la sortie : sans elle, il constate sans dire
    // par où commencer — et c'est le premier écran que voit un débutant.
    expect(screen.getByRole('link', { name: 'Émettre une facture' })).toBeTruthy();
  });
});

/**
 * L'ADRESSE DU LIVRE.
 *
 * `#/obligations/livre` ouvre le registre directement : le chercher sous une
 * rangée de boutons demandait de savoir qu'il y était. L'adresse
 * redevient ensuite celle de l'écran — recharger après avoir fermé le panneau
 * ne doit pas le rouvrir.
 */
describe('l’adresse du livre', () => {
  afterEach(() => { window.location.hash = ''; });

  it('ouvre le registre sur `#/obligations/livre`, puis rend l’adresse de l’écran', async () => {
    semer({ recettes: [recette()] });
    window.location.hash = '#/obligations/livre';
    render(<Obligations />);
    expect(await screen.findByRole('heading', { name: /^Écritures/ })).toBeTruthy();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/obligations'));
  });

  /* L'ancienne porte du pied du rail survit dans les favoris : elle doit
     toujours ouvrir le registre, et non l'écran nu. */
  it('ouvre encore le registre depuis l’ancienne adresse `#/argent/livre`', async () => {
    semer({ recettes: [recette()] });
    window.location.hash = '#/argent/livre';
    render(<Obligations />);
    expect(await screen.findByRole('heading', { name: /^Écritures/ })).toBeTruthy();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/obligations'));
  });

  // Le registre des achats renvoie ici : sans ce geste, le lien « Suivi &
  // déclaration TVA » atterrirait sur l'écran sans rien ouvrir.
  it('ouvre le dossier de TVA sur `#/obligations/tva`, puis rend l’adresse de l’écran', async () => {
    semer({ recettes: [recette()] });
    window.location.hash = '#/obligations/tva';
    render(<Obligations />);
    expect(await screen.findByRole('dialog', { name: 'Déclaration de TVA' })).toBeTruthy();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/obligations'));
  });
});
