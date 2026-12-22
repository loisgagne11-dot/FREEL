/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type DateISO, euros } from '../../domain/types';
import { completerFaits } from '../../state/schema.migrations';
import { useFaits } from '../../state/store';
import { chargerJeu } from '../../test/jeu-d-essai';
import { CarteCharges } from './Activite.analyse.charges';

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
  useFaits.setState({ faits: chargerJeu() });
});

const texte = (e: HTMLElement): string => (e.textContent ?? '').replace(/\s+/gu, ' ').trim();
const ouvrir = async (nom: RegExp): Promise<string> => {
  await userEvent.click(screen.getByRole('button', { name: nom }));
  return texte(screen.getByRole('dialog'));
};

it('dit le payé, le prévu, et ce qui cloche sur chaque ligne', () => {
  render(<CarteCharges annee={2026} telephone={false} />);
  expect(texte(screen.getByRole('region', { name: /Impôts et cotisations de 2026/u }))).toContain('11 400 € payés sur 32 428 € prévus');
  expect(screen.getByText('3 points à vérifier')).toBeTruthy();
  const lignes = screen.getAllByRole('listitem').map(texte);
  expect(lignes[0]).toContain('3ᵉ trimestre pas payé, limite 31 octobre');
  expect(lignes[0]).toContain('4 598 € en retard');
  expect(lignes[3]).toContain('un débit t’attend au relevé');
});

it('ouvre le détail, et mène à l’endroit où agir', async () => {
  render(<CarteCharges annee={2026} telephone={false} />);
  const v = await ouvrir(/Cotisations et CFP/u);
  expect(v).toContain('83 € de moins que le calcul');
  expect(v).toContain('exactement ta CFP');
  const lien = within(screen.getByRole('dialog')).getByRole('link', { name: 'Ouvrir dans Obligations' });
  expect(lien.getAttribute('href')).toBe('#/obligations/urssaf-2026-T3');
});

it('le reste est l’écart des deux nombres lus, et l’automne n’est dit que de l’impôt', () => {
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: completerFaits(JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8'))) });
  render(<CarteCharges annee={2026} telephone={false} />);
  const t = texte(screen.getByRole('region', { name: /Impôts et cotisations/u }));
  expect(t).toContain('1 484 € payés sur 3 482 € prévus');
  expect(t).toContain('reste 1 998 €');
  expect(t).toContain('reste à payer, sans date connue');
  expect(t).not.toContain('automne');
});

it('un paiement sans période se lit au volet, avec le geste qui le règle', async () => {
  const f = chargerJeu();
  useFaits.setState({ faits: { ...f, echeances: [...f.echeances, {
    id: 'x', nature: 'urssaf', montant: euros(4598), echeanceLe: '2026-10-31' as DateISO, payeeLe: '2026-10-30' as DateISO, montantPaye: null, periode: null
  }] } });
  render(<CarteCharges annee={2026} telephone={false} />);
  expect(await ouvrir(/Cotisations et CFP/u)).toContain('payés, sans période');
  expect(within(screen.getByRole('dialog')).getByRole('link', { name: 'Choisir la période' }).getAttribute('href')).toBe('#/obligations');
});

it('la suite de l’année se détaille au clic, de la plus grande part à la plus petite', async () => {
  render(<CarteCharges annee={2026} telephone={false} />);
  expect(await ouvrir(/D’ici le 31 décembre/u)).toMatch(/Cotisations et CFP ?1 858 €.*TVA, encaissée en plus ?1 440 €.*Impôt sur le revenu ?1 020 €.*4 317 €/u);
});
