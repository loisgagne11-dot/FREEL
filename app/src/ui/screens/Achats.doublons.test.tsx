// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { dateISO, euros, ratio } from '../../domain/types';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import Doublons from './Achats.doublons';

const poser = (n: number): void => useFaits.setState({ faits: { ...faitsVides(), depenses: Array.from({ length: n }, (_, i) => ({
  id: `d${i}`, libelle: 'Assurance Démo', fournisseur: '', provenance: 'france' as const, montantTtc: euros(42), tauxTva: ratio(0),
  payeeLe: dateISO('2026-02-14'), justificatifId: null, rapprochement: 'en_attente' as const
})) } });
afterEach(cleanup);

describe('Achats › dépenses en double', () => {
  it('ne montre rien sans doublon', () => {
    poser(1);
    expect(render(<Doublons />).container.textContent).toBe('');
  });
  it('garde une, supprime les autres, et « Annuler » les rend', () => {
    poser(12);
    render(<Doublons />);
    expect(screen.getByRole('heading', { name: '12 dépenses identiques le même jour' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Garder une, supprimer 11' }));
    expect(useFaits.getState().faits.depenses).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(useFaits.getState().faits.depenses).toHaveLength(12);
  });
});
