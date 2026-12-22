/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import { chargerJeu, faitsAu, le } from '../../test/jeu-d-essai';
import type { Faits } from '../../state/schema';
import { useFaits } from '../../state/store';
import { CarteFactureRecue } from './Pilote.factureRecue';

const novembre = faitsAu(chargerJeu(), le(2026, 11, 30));
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(le(2026, 11, 30)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

function texte(modif: Partial<Faits> = {}): string {
  useFaits.setState({ faits: { ...novembre, ...modif } });
  render(<CarteFactureRecue />);
  return (screen.getByRole('heading', { name: /^À toi sur/ }).closest('section')?.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');
}

describe('la carte « À toi sur la facture reçue »', () => {
  it('dit l’équation de la planche, et que le compte la couvre', () => {
    const t = texte();
    expect(t).toMatch(/Agence Démo Conseil, 2026-010, reçue le 26 novembre/u);
    expect(t).toMatch(/Reçu sur le compte8 640 €TVA due-1 440 €URSSAF et CFP-1 858 €Impôt sur le revenu, ce que cette facture ajoute-1 385 €À toi3 957 €/u);
    expect(t).toMatch(/Ton compte le couvre\./u);
  });

  it('le compte ne suit pas : la carte le dit, sans changer le chiffre', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-15_000), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/À toi3 957 €/u);
    expect(t).toMatch(/Ton compte n’en couvre que 0 € aujourd’hui/u);
  });

  // Un disponible de 2 964 € est positif, et ne couvre pas 3 957 €.
  it('un disponible positif mais trop court ne couvre pas la part', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-11_000), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/Ton compte n’en couvre que 2 964 € aujourd’hui/u);
  });

  it('le couvrir en entamant la trésorerie de sécurité se dit', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-5_000), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/Ton compte le couvre, mais en entamant ta trésorerie de sécurité\./u);
  });

  it('foyer incomplet : elle mène à le compléter, sans montant à toi', () => {
    const t = texte({ partsFiscales: null });
    expect(t).toMatch(/À compléter : ton foyer fiscal/u);
    expect(t).toMatch(/À toi◇ non calculé/u);
  });

  it('sans facture dans le mois, elle le dit', () => {
    expect(texte({ recettes: [] })).toMatch(/Aucune facture reçue en novembre 2026\./u);
  });

  it('deux factures : une ligne chacune et le total', () => {
    const r = novembre.recettes.find((x) => x.id === 'rec-2026-010')!;
    texte({ recettes: [...novembre.recettes, { ...r, id: 'b', numero: '2026-099', encaisseeLe: dateISO('2026-11-28') }] });
    expect(screen.getByRole('heading', { name: 'À toi sur les factures reçues' })).toBeTruthy();
    expect(document.querySelectorAll('details')).toHaveLength(2);
  });
});
