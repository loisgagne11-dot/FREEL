/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { ReglesDuReleve } from './Config.regles';

afterEach(cleanup);

describe('tes règles de classement', () => {
  it('se relisent — libellé, montant, suite — et s’effacent', async () => {
    useFaits.setState({ faits: { ...faitsVides(), reglesClassement: [
      { id: 'r1', cle: 'frais tenue compte', montant: euros(-4.5), poseeLe: dateISO('2026-11-03'), suite: { type: 'autre' } }
    ] } });
    render(<ReglesDuReleve />);
    expect(screen.getByRole('listitem').textContent?.replace(/[\u00a0\u202f]/gu, ' ')).toMatch(/FRAIS TENUE COMPTE.*4,50 €.*sans contrepartie.*posée le/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Effacer la règle FRAIS TENUE COMPTE' }));
    expect(useFaits.getState().faits.reglesClassement).toEqual([]);
    expect(screen.getByText(/jamais d’un libellé deviné/)).toBeTruthy();
  });
});
