/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { mois } from '../../domain/types';
import { FluxDuMoisCarte } from './Tresorerie.fluxDuMois';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
});

function semer(modif: Partial<Faits> = {}): void {
  useFaits.setState({ faits: { ...faitsVides(), ...modif } });
}

/**
 * LE FLUX DU MOIS, ARRIVÉ DU PILOTE AVEC SES GESTES (lot 52).
 *
 * Ces trois comportements vivaient sur le Pilote et y sont éprouvés depuis le
 * lot 6 : en déménageant la carte, on ne les a pas rendus moins vrais. Un
 * déménagement sans eux aurait laissé la carte verte et le geste perdu.
 */
describe('un autre mois', () => {
  it('montre le flux de ce mois-là, sans versable, et ramène au mois courant', async () => {
    semer();
    const onMois = vi.fn();
    render(<FluxDuMoisCarte mois={mois('2026-05')} onMois={onMois} />);

    expect(await screen.findByRole('heading', { name: /Le flux du mois · mai 2026/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Verser sur mon compte' })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Revenir à juin 2026' })[0]!);
    expect(onMois).toHaveBeenCalledWith('2026-06');
  });
});

describe('pointer un encaissement', () => {
  const impayee = {
    id: 'impayee', clientNom: 'Client démo', libelle: 'Prestation', montant: 1500,
    emiseLe: '2026-04-02', encaisseeLe: null, modeReglement: null,
    numero: '2026-001', echeanceLe: '2026-05-02'
  } as unknown as Faits['recettes'][number];

  it('ouvre le panneau depuis la pastille en retard, et le flux suit le pointage', async () => {
    semer({ recettes: [impayee] });
    render(<FluxDuMoisCarte />);
    const entrees = screen.getByText('Entrées').parentElement as HTMLElement;
    expect(entrees.querySelector('p')?.textContent).toMatch(/1\s*500.*en attente/u);

    fireEvent.click(screen.getByRole('button', { name: /Client démo.*en retard.*pointer l’encaissement/ }));
    const panneau = await screen.findByRole('dialog', { name: /Encaissements/ });
    fireEvent.click(within(panneau).getByRole('button', { name: 'Confirmer le règlement' }));

    expect(useFaits.getState().faits.recettes[0]?.encaisseeLe).toBe('2026-06-10');
    expect(entrees.querySelector('p')?.textContent).toMatch(/rien en attente/);
  });
});

describe('pointer un paiement', () => {
  it('ouvre le panneau depuis la pastille d’une échéance en retard, et la colonne suit', async () => {
    semer({
      echeances: [{
        id: 'mai', nature: 'urssaf', montant: 800, echeanceLe: '2026-05-05', payeeLe: null, montantPaye: null
      }] as unknown as Faits['echeances']
    });
    render(<FluxDuMoisCarte />);

    fireEvent.click(screen.getByRole('button', { name: /Cotisations URSSAF.*en retard.*pointer le paiement/ }));
    const panneau = await screen.findByRole('dialog', { name: /Ce qui est dû/ });
    fireEvent.click(within(panneau).getByRole('button', { name: 'Confirmer le paiement' }));

    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBe('2026-06-10');
    fireEvent.click(within(panneau).getByRole('button', { name: 'Terminé' }));
    const sorties = screen.getByText('Dû').parentElement as HTMLElement;
    expect(within(sorties).queryByRole('button', { name: /pointer le paiement/ })).toBeNull();
  });
});
