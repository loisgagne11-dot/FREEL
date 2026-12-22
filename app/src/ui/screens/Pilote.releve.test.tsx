/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { chargerJeu, faitsAu, le } from '../../test/jeu-d-essai';
import type { Faits } from '../../state/schema';
import { useFaits } from '../../state/store';
import { questionsDuReleve } from '../questionsDuReleve';
import { AFaire } from './Pilote.decisions';
import { LignesDuReleve } from './Releve.lignes';
import { etatAchats } from '../../state/selecteurs.achats';

/* Le jeu d'essai au 30 novembre : un repas de 46,80 € et une assurance de 42 €. */
const novembre = faitsAu(chargerJeu(), le(2026, 11, 30));
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(le(2026, 11, 30)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const ligne = (id: string, montant: number, libelle: string): MouvementBancaire => ({
  ...novembre.mouvementsBancaires.find((m) => m.id === 'mv-repas-11')!, id, libelle, montant: euros(montant), date: dateISO('2026-11-20')
});
const avec = (...m: MouvementBancaire[]): Faits => ({ ...novembre, mouvementsBancaires: [...novembre.mouvementsBancaires, ...m] });
const texte = (e: Element): string => (e.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');

function poser(faits: Faits, onNombre?: (n: number | null) => void): void {
  useFaits.setState({ faits });
  render(<AFaire sujets={[]} aujourdhui={dateISO('2026-11-30')} onOuvrir={() => {}} onNombre={onNombre} />);
}

describe('« Ton relevé », dans « À faire »', () => {
  it('cite chaque ligne, sa question et son montant, et mène au relevé', async () => {
    const onNombre = vi.fn();
    poser(novembre, onNombre);
    const g = await screen.findByRole('group', { name: 'Ton relevé' });
    expect(texte(g)).toMatch(/◇ 2 questions · le reste est rapproché/u);
    expect(within(g).getAllByRole('listitem').map(texte)).toEqual(['Bistrot Demo Un repas ? -46,80 €', 'Assurance Demo C’est quoi ? -42,00 €']);
    expect(within(g).getByRole('link', { name: 'Répondre' }).getAttribute('href')).toBe('#/tresorerie/questions');
    // Une chose à faire, pas deux ; et « rien ne réclame ton attention » se tait.
    expect(onNombre).toHaveBeenLastCalledWith(1);
    expect(screen.queryByText(/Rien ne réclame/u)).toBeNull();
  });

  it('du plus grand montant au plus petit, trois au plus, le reste compté', async () => {
    poser(avec(ligne('a', -7.2, 'CB CAFE DEMO'), ligne('b', 1000, 'VIR INCONNU DEMO'), ligne('c', -18.9, 'CB PAPETERIE DEMO')));
    const g = await screen.findByRole('group', { name: 'Ton relevé' });
    expect(within(g).getAllByRole('listitem').map(texte)).toEqual([
      expect.stringMatching(/D’où vient cet argent \? \+1 000,00 €$/u), expect.stringMatching(/-46,80 €$/u), expect.stringMatching(/-42,00 €$/u), 'et 2 autres'
    ]);
  });

  it('disparaît quand tout est rapproché', () => {
    poser({ ...novembre, mouvementsBancaires: [] });
    expect(screen.queryByRole('group', { name: 'Ton relevé' })).toBeNull();
    expect(screen.getByText(/Rien ne réclame/u)).toBeTruthy();
  });

  // Une seule liste : le Pilote annoncerait deux questions, et la page de réponse en poserait trois.
  it('pose les mêmes questions que le relevé', () => {
    useFaits.setState({ faits: novembre });
    render(<LignesDuReleve faits={novembre} etat={etatAchats(novembre)} an={2026} toutes ouvertes />);
    const releve = within(screen.getByRole('region', { name: 'À toi de dire' }));
    for (const { question } of questionsDuReleve(novembre)) expect(releve.getByText(question)).toBeTruthy();
    expect(releve.getAllByRole('listitem')).toHaveLength(questionsDuReleve(novembre).length);
  });
});
