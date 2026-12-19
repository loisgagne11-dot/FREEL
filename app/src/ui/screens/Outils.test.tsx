/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { euros, mois } from '../../domain/types';
import { comparerRegimes } from '../../domain/calculs/comparateurVl';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { FOYER_SANS_ALLEGEMENT } from '../../test/foyer';
import { Outils } from './Outils';

afterEach(cleanup);
beforeEach(() => {
  useFaits.setState({ faits: faitsVides() });
  window.location.hash = '#/simulateurs';
});

/*
 * SIMULATEURS : L'IMPÔT, LE RÉGIME, LA CFE — ET RIEN D'AUTRE (lot 51).
 *
 * Le compte rendu d'activité était le second onglet de cet écran ; il est
 * parti dans Activité, avec le planning dont il découle (ses tests y sont).
 * Un onglet unique se lirait comme un choix qui n'en est pas un : l'écran n'a
 * plus d'onglets du tout.
 */
describe('l’écran Simulateurs', () => {
  it('porte son nom, et les simulateurs sans onglets', () => {
    render(<Outils annee={2026} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Simulateurs' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('heading', { name: /Impôt sur le revenu/ })).toBeTruthy();
  });

  it('ne porte plus le compte rendu d’activité', () => {
    render(<Outils annee={2026} />);
    expect(screen.queryByRole('heading', { name: /compte-rendu/i })).toBeNull();
  });
});

describe('la carte de l’impôt part des faits (lot 30 bis)', () => {
  it('préremplit le chiffre d’affaires encaissé de l’année, comme le comparateur', () => {
    useFaits.setState({ faits: { ...faitsVides(), recettes: [{
      id: 'r1', numero: '2026-001', clientId: null, clientNom: 'Client', montant: 12000,
      emiseLe: '2026-03-01', encaisseeLe: '2026-03-20', tvaCollectee: null, lignes: null
    } as never] } });
    render(<Outils annee={2026} />);
    expect(screen.getByLabelText<HTMLInputElement>(/^Chiffre d’affaires encaissé sur l’année/).value).toBe('12000');
  });
});

describe('la carte de l’impôt suit l’année choisie (lot 30 bis)', () => {
  it('passe à l’encaissé de 2025 quand on passe à 2025', () => {
    useFaits.setState({ faits: { ...faitsVides(), recettes: [
      { id: 'a', numero: '2025-001', clientId: null, clientNom: 'C', montant: 8000, emiseLe: '2025-03-01', encaisseeLe: '2025-03-20', tvaCollectee: null, lignes: null },
      { id: 'b', numero: '2026-001', clientId: null, clientNom: 'C', montant: 12000, emiseLe: '2026-03-01', encaisseeLe: '2026-03-20', tvaCollectee: null, lignes: null }
    ] as never } });
    const { rerender } = render(<Outils annee={2026} />);
    expect(screen.getByLabelText<HTMLInputElement>(/^Chiffre d’affaires encaissé sur l’année/).value).toBe('12000');
    rerender(<Outils annee={2025} />);
    expect(screen.getByLabelText<HTMLInputElement>(/^Chiffre d’affaires encaissé sur l’année/).value).toBe('8000');
  });
});

/*
 * LOT 70 (J4) : la carte appliquait le barème nu — « Impôt estimé 373 € » —
 * quand le comparateur, juste au-dessus, disait « 0 € » pour le même revenu :
 * la décote manquait. Un même impôt, un seul calcul (`impotDuFoyer`).
 */
describe('la carte de l’impôt applique la décote', () => {
  it('22 720 € encaissés : la décote efface l’impôt d’une personne seule', () => {
    useFaits.setState({ faits: { ...faitsVides(), recettes: [{
      id: 'r1', numero: '2026-001', clientId: null, clientNom: 'Client', montant: 22720,
      emiseLe: '2026-03-01', encaisseeLe: '2026-03-20', tvaCollectee: null, lignes: null
    } as never] } });
    render(<Outils annee={2026} />);
    expect(screen.getByText('Décote, pour une personne seule')).toBeTruthy();
    const total = screen.getAllByText('Impôt estimé').map((e) => e.parentElement?.textContent ?? '');
    expect(total.some((t) => /Impôt estimé0\s?€/u.test(t.replace(/[  ]/gu, ' ')))).toBe(true);
  });
});

/*
 * LOT 73 (audit du 19/12) : la carte comptait une personne seule sans autre
 * revenu — 7 455 € sous les 9 859 € du comparateur, pour le même chiffre
 * d'affaires. Avec un foyer saisi, elle en lit les parts et les revenus, par
 * la règle du comparateur : un même impôt, un seul calcul.
 */
describe('la carte de l’impôt lit le foyer saisi', () => {
  const recette = {
    id: 'r1', numero: '2026-001', clientId: null, clientNom: 'Client', montant: 60000,
    emiseLe: '2026-03-01', encaisseeLe: '2026-03-20', tvaCollectee: null, lignes: null
  } as never;

  it('rend l’impôt de l’activité du comparateur, et dit le foyer', () => {
    useFaits.setState({ faits: {
      ...faitsVides(), recettes: [recette],
      partsFiscales: 2, autresRevenusFoyer: euros(30000), ...FOYER_SANS_ALLEGEMENT, impositionCommune: true
    } });
    render(<Outils annee={2026} />);
    const attendu = comparerRegimes(euros(60000), mois('2026-12'), 'BNC', {
      parts: 2, autresRevenus: euros(30000), impositionCommune: true, deductions: 0, reductions: 0, credits: 0
    });
    if (attendu.statut === 'refuse') throw new Error(attendu.motif);
    const montant = attendu.valeur.bareme.toLocaleString('fr-FR', { maximumFractionDigits: 0 }).replace(/\s/gu, ' ');
    const totaux = screen.getAllByText('Impôt de ton activité').map((e) => (e.parentElement?.textContent ?? '').replace(/\s/gu, ' '));
    expect(totaux.some((t) => t.includes(`${montant} €`))).toBe(true);
    expect(screen.getByText('Ton foyer').parentElement?.textContent).toMatch(/2 parts · 30\s000\s€ d’autres revenus/u);
    // Les tranches de l'activité seule ne disent plus l'impôt d'un foyer.
    expect(screen.queryByRole('button', { name: 'Voir le détail par tranche' })).toBeNull();
    expect(screen.queryByText(/ton foyer n’est\s+pas renseigné/u)).toBeNull();
  });

  it('sans foyer, compte une personne seule, et le dit', () => {
    useFaits.setState({ faits: { ...faitsVides(), recettes: [recette] } });
    render(<Outils annee={2026} />);
    expect(screen.getAllByRole('status').some((e) => /Pour une personne seule, sans autre revenu\s?: ton foyer n’est\s+pas renseigné/u.test(e.textContent ?? ''))).toBe(true);
    expect(screen.getByRole('link', { name: 'Le renseigner' }).getAttribute('href')).toBe('#/reglages/impot');
    expect(screen.getByRole('button', { name: 'Voir le détail par tranche' })).toBeTruthy();
  });
});
