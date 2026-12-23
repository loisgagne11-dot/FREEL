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
  return (screen.getByRole('heading', { level: 2 }).closest('section')?.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');
}

describe('la carte « Bénéfice après impôt »', () => {
  /* Planche `termes-comptables.html` : ce que la facture rapporte, puis ce qu'il en reste à prendre. */
  it('dit ce que la facture rapporte, ses parts, puis ce qu’il en reste à te verser', () => {
    const t = texte();
    expect(t).toMatch(/^Bénéfice après impôt.*de la facture reçue4 322 €sur 8 640 € TTC reçus le 26 novembre · Agence Démo Conseil/u);
    expect(t).toMatch(/50 %bénéfice21 %URSSAF17 %TVA12 %impôt/u);
    expect(t).toMatch(/Reste à te verser3 000 € déjà versés · 901 € d’avoir 421 € Me verser/u);
    expect(t).toMatch(/Prochain paiement attenduAgence Démo Conseil, le 31 décembre 8 640 €/u);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Ce que tu as reçu : 50 % bénéfice, 21 % URSSAF, 17 % TVA, 12 % impôt');
  });

  // « Ton compte n'en couvre que 640 € » n'était pas clair : ce qu'il faut laisser a sa ligne.
  it('le compte ne suit pas : la phrase « restent sur ton compte » le dit, et le montant à verser s’arrête là', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-10-29'), montant: euros(-5_800), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/4 322 €sur/u);
    const encore = /d’avoir (\d+) € Me verser/u.exec(t)?.[1];
    const laisse = /(\d+) € restent sur ton compte : ils servent à payer ce que tu dois/u.exec(t)?.[1];
    expect(Number(laisse)).toBeGreaterThan(0);
    expect(Number(laisse) + Number(encore)).toBe(421);
  });

  it('tout est versé : zéro, et pas de bouton', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-2_000), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/Reste à te verser5 000 € déjà versés · 901 € d’avoir ● tout est versé/u);
    expect(screen.queryByRole('button', { name: /Me verser/u })).toBeNull();
  });

  it('foyer incomplet : elle mène à le compléter, sans montant', () => {
    const t = texte({ partsFiscales: null });
    expect(t).toMatch(/À compléter : ton foyer fiscal/u);
    expect(t).not.toMatch(/Reste à te verser\d/u);
  });

  it('rien reçu : la prochaine facture, annoncée comme prévue, sans bouton', () => {
    const t = texte({ recettes: novembre.recettes.filter((r) => r.encaisseeLe === null || !r.encaisseeLe.startsWith('2026-11')) });
    expect(t).toMatch(/^Bénéfice après impôt.*du prochain paiement≈/u);
    expect(t).toMatch(/≈.*○ rien reçu en novembresur 8 640 € TTC attendus le 31 décembre · Agence Démo Conseil/u);
    expect(screen.queryByRole('button', { name: /Me verser/u })).toBeNull();
  });

  it('rien reçu, rien d’attendu : elle le dit', () => {
    expect(texte({ recettes: [] })).toMatch(/rien reçu en novembre/u);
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
    expect(t).toMatch(/des 2 factures reçues.*sur 17 280 € TTC reçus en novembre · 2 factures/u);
  });

  /* Le 1ᵉʳ décembre, les 421 € laissés en novembre disparaissaient avec la facture qui les avait apportés. */
  it('le mois suivant : le reste de novembre garde sa ligne, et part quand il est versé', () => {
    const decembre = faitsAu(chargerJeu(), le(2026, 12, 15));
    const lire = (f: Faits): string => {
      cleanup(); vi.setSystemTime(le(2026, 12, 15)); useFaits.setState({ faits: f });
      render(<CarteFactureRecue aujourdhui={dateISO('2026-12-15')} onOuvrir={() => {}} />);
      return (screen.getByRole('heading', { level: 2 }).closest('section')?.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');
    };
    expect(lire(decembre)).toMatch(/Pas encore versé de novembretoujours sur ton compte pro 421 € Me verser/u);
    const versement = { id: 'd', date: dateISO('2026-12-03'), montant: euros(-421), nature: 'versementASoi' as const, libelle: '' };
    expect(lire({ ...decembre, mouvementsDuCompte: [...decembre.mouvementsDuCompte, versement] })).not.toMatch(/Pas encore versé/u);
  });

  it('une petite dépense se dit sous le reste, après les retraits plus gros', () => {
    const d = novembre.depenses[0]!;
    expect(texte({ depenses: [...novembre.depenses, { ...d, id: 'z', montant: euros(50), payeeLe: dateISO('2026-11-20') }] as Faits['depenses'] }))
      .toMatch(/901 € d’avoir · \d+ € de dépenses/u);
  });

  it('versé plus que ta part : la phrase le dit, la barre garde ses quatre parts', () => {
    const t = texte({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-2_000), nature: 'versementASoi', libelle: '' }] });
    expect(t).toMatch(/Tu t’es déjà versé 1 579 € de plus que ce qui te restait/u);
    expect(t).toMatch(/50 %bénéfice21 %URSSAF/u);
  });
});
