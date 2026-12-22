/** @vitest-environment jsdom */

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useFaits } from '../../state/store';
import { chargerJeu, le } from '../../test/jeu-d-essai';
import { VirementAvecImpot } from './VirementAvecImpot';

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(le(2026, 12, 15)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const jeu = chargerJeu();
function saisir(sansLigneEnAttente: boolean): string {
  const faits = {
    ...jeu,
    // Sans les lignes d'acompte : l'impôt se règle vraiment du compte perso.
    mouvementsBancaires: jeu.mouvementsBancaires.filter((m) => !sansLigneEnAttente || !m.id.startsWith('mv-ech-impot-acompte-'))
  };
  useFaits.setState({ faits });
  const mouvement = faits.mouvementsBancaires.find((m) => m.id === 'mv-remuneration-2026-11')!;
  const { container } = render(<VirementAvecImpot mouvement={mouvement} onFini={() => undefined} />);
  fireEvent.change(screen.getByLabelText('Part pour l’impôt'), { target: { value: '600' } });
  return (container.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');
}

it('nomme le prélèvement qui attend au relevé, sans accuser les acomptes', () => {
  const t = saisir(false);
  expect(t).toMatch(/Ton dû baisse de450 €/u);
  expect(t).toMatch(/Un prélèvement d’impôt de 150 € attend dans ton relevé/u);
  expect(t).not.toMatch(/acomptes de 2026/u);
});

it('sans ligne en attente, dit que les acomptes comptaient déjà', () => {
  const t = saisir(true);
  expect(t).toMatch(/Ton dû baisse de0 €/u);
  expect(t).toMatch(/tes acomptes de 2026 déjà payés/u);
});
