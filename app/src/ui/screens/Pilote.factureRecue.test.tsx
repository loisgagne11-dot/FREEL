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
  render(<CarteFactureRecue aujourdhui={dateISO('2026-11-30')} onOuvrir={() => {}} />);
  return (screen.getByRole('heading', { name: /^À toi sur/ }).closest('section')?.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');
}

describe('la carte « À toi sur la facture reçue »', () => {
  it('dit la part, sa provenance, ses pourcentages et ce qu’il en reste à verser', () => {
    const t = texte();
    expect(t).toMatch(/4 322 €.*sur 8 640 € reçus le 26 novembre · Agence Démo Conseil/u);
    expect(t).toMatch(/50 %à toi21 %URSSAF17 %TVA12 %impôt/u);
    expect(t).toMatch(/Déjà versé pour toi-3 000 €Avoir remboursé-901 €Encore versable421 €Me verser 421 €$/u);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Ce que tu as reçu : 50 % à toi, 21 % URSSAF, 17 % TVA, 12 % impôt');
  });

  // « Ton compte n'en couvre que 640 € » n'était pas clair : ce qu'il faut laisser a sa ligne.
  it('le compte ne suit pas : la ligne « à laisser » le dit, sans changer le chiffre', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-10-29'), montant: euros(-6_600), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/4 322 €/u);
    const [, laisse, encore] = /À laisser sur ton compte-(\d+) €Encore versable(\d+) €/u.exec(t) ?? [];
    expect(Number(laisse) + Number(encore)).toBe(421);
    expect(t).toMatch(new RegExp(`Ces ${laisse} € servent à payer ce que tu dois`, 'u'));
  });

  it('tout est versé : zéro, et pas de bouton', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-2_000), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/Encore versable0 €$/u);
    expect(screen.queryByRole('button', { name: /^Me verser/u })).toBeNull();
  });

  it('foyer incomplet : elle mène à le compléter, sans montant', () => {
    const t = texte({ partsFiscales: null });
    expect(t).toMatch(/À compléter : ton foyer fiscal/u);
    expect(t).not.toMatch(/Encore versable\d/u);
  });

  it('rien reçu : la prochaine facture, annoncée comme prévue, sans bouton', () => {
    const t = texte({ recettes: novembre.recettes.filter((r) => r.encaisseeLe === null || !r.encaisseeLe.startsWith('2026-11')) });
    expect(t).toMatch(/^À toi sur la prochaine facture/u);
    expect(t).toMatch(/≈.*sur 8 640 € attendus le 31 décembre · Agence Démo Conseil/u);
    expect(t).toMatch(/○ rien reçu en novembre$/u);
    expect(screen.queryByRole('button', { name: /^Me verser/u })).toBeNull();
  });

  it('rien reçu, rien d’attendu : elle le dit', () => {
    expect(texte({ recettes: [] })).toMatch(/rien reçu en novembre$/u);
  });

  /* Foyer vide et rien d'encaissé : rien d'imposable, donc rien à compléter, et la
     carte écrivait « aucune facture attendue » au-dessus de la facture attendue. */
  it('première facture attendue, foyer vide : elle demande le foyer', () => {
    const t = texte({ partsFiscales: null, recettes: novembre.recettes.filter((r) => r.id === 'rec-2026-011').map((r) => ({ ...r, echeanceLe: dateISO('2027-01-15') })) });
    expect(t).toMatch(/À compléter : ton foyer fiscal/u);
    expect(t).not.toMatch(/rien reçu/u);
  });

  it('deux factures : le total, et leur nombre', () => {
    const r = novembre.recettes.find((x) => x.id === 'rec-2026-010')!;
    const t = texte({ recettes: [...novembre.recettes, { ...r, id: 'b', numero: '2026-099', encaisseeLe: dateISO('2026-11-28') }] });
    expect(screen.getByRole('heading', { name: 'À toi sur les factures reçues' })).toBeTruthy();
    expect(t).toMatch(/sur 17 280 € reçus en novembre · 2 factures/u);
  });
});
