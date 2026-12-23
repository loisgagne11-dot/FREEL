/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { OrigineDeLaDate } from './Config.tva.passage';

const texte = (e: Element | null): string => (e?.textContent ?? '').replace(/\s/gu, ' ');
const r = (n: number): Recette => ({
  id: `r${n}`, clientNom: 'Studio Exemple', libelle: 'Prestation', montant: euros(5000), emiseLe: dateISO(`2026-0${n}-10`),
  encaisseeLe: dateISO(`2026-0${n}-10`), modeReglement: 'virement', numero: `F-${n}`
});

describe('D’où vient cette date', () => {
  beforeEach(() => { cleanup(); useFaits.setState({ faits: { ...faitsVides(), recettes: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(r) } }); });

  it('montre l’encaissement qui dépasse, le cumul et les précédents à la demande', async () => {
    const { container } = render(<OrigineDeLaDate />);
    expect(texte(container)).toMatch(/Le 10 septembre 2026, tu avais encaissé 45 000 € HT dans l’année, plus que le seuil majoré/u);
    expect(texte(screen.getAllByRole('row')[1] ?? null)).toMatch(/5 000 €45 000 €dépasse le seuil majoré/u);
    expect(screen.getAllByRole('row')).toHaveLength(4);
    await userEvent.click(screen.getByRole('button', { name: 'Voir les 6 précédents' }));
    expect(screen.getAllByRole('row')).toHaveLength(10);
    expect(texte(container)).toMatch(/Début d’activité.*pas saisi/u);
  });

  it('dit l’option quand elle précède le seuil, et rien à dater sous les seuils', () => {
    useFaits.setState({ faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-03') } } });
    const { container, rerender } = render(<OrigineDeLaDate />);
    expect(texte(container)).toMatch(/Tu as opté pour la TVA depuis mars 2026/u);
    useFaits.setState({ faits: faitsVides() });
    rerender(<OrigineDeLaDate />);
    expect(texte(container)).toMatch(/aucun seuil n’est dépassé/u);
  });
});
