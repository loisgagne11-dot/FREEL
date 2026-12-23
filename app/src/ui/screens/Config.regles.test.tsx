/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, ratio } from '../../domain/types';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { DepensesQuiReviennent, ReglesDuReleve } from './Config.regles';

afterEach(cleanup);

describe('tes règles de classement', () => {
  it('se relisent — libellé, montant, suite — et s’effacent', async () => {
    useFaits.setState({ faits: { ...faitsVides(), reglesClassement: [
      { id: 'r1', cle: 'frais tenue compte', montant: euros(-4.5), poseeLe: dateISO('2026-11-03'), suite: { type: 'autre' } }
    ] } });
    render(<ReglesDuReleve />);
    expect(screen.getByRole('listitem').textContent?.replace(/[\u00a0\u202f]/gu, ' ')).toMatch(/FRAIS TENUE COMPTE.*4,50 €.*frais ou remboursement.*posée le/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Effacer la règle FRAIS TENUE COMPTE' }));
    expect(useFaits.getState().faits.reglesClassement).toEqual([]);
    expect(screen.getByText(/jamais d’un libellé deviné/)).toBeTruthy();
  });
});

describe('tes dépenses qui reviennent', () => {
  it('se listent avec leur rythme, l’arrêtée en dernier, et s’ajoutent', async () => {
    const r = (id: string, libelle: string, montant: number, jusquAu: string | null) => ({
      id, libelle, fournisseur: libelle, cle: null, montantTtc: euros(montant), variable: false, rythme: 'mois' as const,
      depuis: dateISO('2026-01-05'), jusquAu: jusquAu === null ? null : dateISO(jusquAu), categorie: null, tauxTva: ratio(0.2), provenance: 'france' as const
    });
    useFaits.setState({ faits: { ...faitsVides(), depensesRecurrentes: [r('a', 'Ancien outil', 90, '2026-06-30'), r('b', 'RC Pro', 42, null)] } });
    render(<DepensesQuiReviennent />);
    expect(screen.getAllByRole('listitem').map((l) => l.textContent?.replace(/[\u00a0\u202f]/gu, ' '))).toEqual([
      expect.stringMatching(/^RC Pro.*42 € TTC · chaque mois/), expect.stringMatching(/^Ancien outil.*arrêtée le 30 juin 2026/)
    ]);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ajouter une dépense qui revient' }));
    expect(await screen.findByRole('dialog', { name: 'Une dépense qui revient' })).toBeTruthy();
  });
});
