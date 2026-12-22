/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, ratio } from '../../domain/types';
import { type Depense, type Faits, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { ComparateurReel } from './ComparateurReel';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const recette: Recette = {
  id: 'r1', clientNom: 'Client', libelle: 'Prestation', montant: euros(60000),
  emiseLe: dateISO('2026-03-01'), encaisseeLe: dateISO('2026-03-15'),
  modeReglement: 'virement', numero: '2026-001'
};
const achat: Depense = {
  id: 'd1', libelle: 'Matériel', fournisseur: 'Fournisseur', provenance: 'france', montantTtc: euros(6000),
  tauxTva: ratio(0.2), payeeLe: dateISO('2026-04-10'), justificatifId: 'p', rapprochement: 'en_attente', compteId: null
};

/** Le foyer de la planche : 1 part, sans autres revenus, tout renseigné. */
function semer(m: Partial<Faits> = {}): void {
  useFaits.setState({ faits: {
    ...faitsVides(), partsFiscales: 1, autresRevenusFoyer: euros(0), versementPerDeductible: euros(0), impositionCommune: false,
    pensionsAlimentaires: euros(0), reductionsImpot: euros(0), creditsImpot: euros(0),
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2023-03-01'), versementLiberatoire: false },
    recettes: [recette], depenses: [achat], ...m
  } });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
});

describe('micro-BNC ou réel', () => {
  it('préremplit recettes et achats, et dit qui laisse le plus', () => {
    semer();
    render(<ComparateurReel />);
    expect(screen.getByLabelText<HTMLInputElement>(/Recettes de l’année/).value).toBe('60000');
    // 60 000 € passent le seuil de la franchise : la TVA des achats se récupère.
    expect(screen.getByLabelText<HTMLInputElement>(/Frais déductibles/).value).toBe('5000');
    expect(screen.getByText(/Exercice 2026 — le seul/)).toBeTruthy();
    expect(screen.getByText(/Foyer : 1 part, sans autres revenus/)).toBeTruthy();
    expect(screen.getByText(/Le micro te laisse/)).toBeTruthy();
    // L'équilibre n'est pas à 34 % : la jauge le dit.
    expect(screen.getAllByText(/Le réel l’emporte au-delà de/).length).toBeGreaterThan(0);
  });

  it('bascule vers le réel quand les frais dépassent l’équilibre', async () => {
    semer();
    render(<ComparateurReel />);
    const frais = screen.getByLabelText(/Frais déductibles/);
    await userEvent.clear(frais);
    await userEvent.type(frais, '12000');
    expect(screen.getByText(/Le réel te laisse/)).toBeTruthy();
  });

  it('s’abstient quand le foyer n’est pas renseigné', () => {
    semer({ partsFiscales: null });
    render(<ComparateurReel />);
    expect(screen.getByRole('status').textContent).toMatch(/À compléter/);
    expect(screen.getByRole('link', { name: /Réglages › Foyer fiscal/ }).getAttribute('href')).toBe('#/reglages/impot');
  });

  // La même date que « Avant le 31 décembre » au Pilote (`bareme/optionReel`).
  it('donne le dernier jour pour opter, ou avoue qu’il n’est pas publié', () => {
    const note = () => (screen.getAllByText(/L’option pour/u)[0]?.textContent ?? '').replace(/\u00a0/gu, ' ');
    render(<ComparateurReel />);
    expect(note()).toMatch(/L’option pour 2026 se prend jusqu’au 20 mai 2027 \(le dépôt de ta déclaration, la 2035\)/u);
    expect(screen.getByText(/se choisiront ici/u).textContent).toMatch(/Du 1ᵉʳ janvier au 20 mai 2027, 2026 et 2027 se choisiront ici/u);
    cleanup();
    vi.setSystemTime(new Date('2027-12-06T09:00:00Z'));
    render(<ComparateurReel />);
    expect(note()).toMatch(/L’option pour 2027 se prend jusqu’au dépôt de ta déclaration de mai 2028 \(la 2035\)/u);
    expect(screen.getByText(/se choisiront ici/u).textContent).toMatch(/De janvier à mai 2028, 2027 et 2028 se choisiront ici/u);
  });

  it('de janvier à mai, propose les deux exercices ouverts, celui qui périme d’abord', () => {
    vi.setSystemTime(new Date('2027-02-10T09:00:00Z'));
    semer();
    render(<ComparateurReel />);
    // 2026 d'abord : son option périme en mai, et 2027 n'a que deux mois.
    expect(screen.getByRole('button', { name: '2026' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: '2027' })).toBeTruthy();
  });
});
