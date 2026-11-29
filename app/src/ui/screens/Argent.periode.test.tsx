/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Tresorerie } from './Tresorerie';
import { Activite } from './Activite';

/**
 * LE POINT D'ENTRÉE DE LA BASCULE D'ANNÉE, CÔTÉ ÉCRAN.
 *
 * `selecteurs.test.ts` prouve la règle sur `etatArgent`, à l'écart de React.
 * Ce fichier vérifie le seul fil qui manque : que les écrans câblent bien
 * l'année jusque-là — l'Analyse d'Activité, qui a hérité du chiffre
 * d'affaires de l'année (lot 51) —, et que la Trésorerie, qui n'a pas
 * d'année, ne bouge pas quand elle change.
 */

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-07-15T09:00:00Z'));
});

function recette(id: string, montant: number, le: string) {
  return {
    id, clientNom: 'Client d’essai', libelle: 'Prestation', montant: euros(montant),
    emiseLe: dateISO(le), encaisseeLe: dateISO(le),
    modeReglement: 'virement' as const, numero: id
  };
}

function semer(m: Partial<Faits> = {}): void {
  useFaits.setState({
    faits: {
      ...faitsVides(),
      soldeInitial: euros(10_000),
      soldeInitialAu: dateISO('2000-01-01'),
      ...m
    } as Faits
  });
}


/** La carte du bénéfice de l'Analyse, une fois arrivée. */
async function benefice(): Promise<HTMLElement> {
  const titre = await screen.findByText(/^Bénéfice net (après|avant) impôt$/u, undefined, { timeout: 3000 });
  return titre.closest('section') as HTMLElement;
}

describe('bascule d’année, vue depuis les écrans', () => {
  /*
   * Depuis la version 2 de l'Analyse (lot 50), l'année se choisit en tête du
   * bénéfice — la seule carte qu'elle gouverne —, et non plus dans l'en-tête
   * de l'écran par le mois partagé. Le mois de l'application reste celui de
   * la grille : choisir 2025 dans l'Analyse ne déplace pas le planning.
   */
  it('affiche le bénéfice de l’année choisie dans sa carte, pas celle de l’horloge', async () => {
    semer({
      recettes: [
        recette('a', 12_000, '2025-04-01'),
        recette('b', 40_000, '2026-04-01')
      ]
    });
    const onMois = vi.fn();
    window.location.hash = '#/activite/analyse';
    render(<Activite mois={mois('2026-07')} onMois={onMois} />);
    const carte = await benefice();
    await userEvent.click(within(carte).getByRole('button', { name: '2025' }));
    expect(within(carte).getByRole('button', { name: '2025' }).getAttribute('aria-pressed')).toBe('true');
    expect(carte.textContent).toMatch(/Tes 12\s000\s€ encaissés/u);
    expect(carte.textContent).not.toMatch(/40\s000/u);
    expect(onMois).not.toHaveBeenCalled();
  });

  /**
   * LE POINT DUR DU LOT, VU DEPUIS L'ÉCRAN.
   *
   * La Trésorerie affiche le disponible du compte : un état instantané, pas
   * une période. S'il changeait avec l'année choisie, l'utilisateur verrait
   * son compte en banque « changer de valeur » en naviguant dans un
   * historique — ce qui n'a pas de sens pour de l'argent qui est, ou n'est
   * pas, sur le compte aujourd'hui.
   */
  it('n’affiche pas un disponible différent selon l’année choisie', async () => {
    semer({
      recettes: [
        recette('a', 12_000, '2025-04-01'),
        recette('b', 40_000, '2026-04-01')
      ]
    });

    /* Le disponible de la cascade (lot 49) : la valeur qui suit son libellé. */
    const disponible = async (): Promise<string | null | undefined> =>
      (await screen.findByRole('button', { name: /^Disponible : d’où vient ce chiffre/ }))
        .closest('dt')?.nextElementSibling?.textContent;
    window.location.hash = '#/tresorerie';
    render(<Tresorerie annee={2025} />);
    const disponible2025 = await disponible();
    cleanup();

    render(<Tresorerie annee={2026} />);
    const disponible2026 = await disponible();

    expect(disponible2025).toMatch(/\d/u);
    expect(disponible2025).toBe(disponible2026);
  });

  /** Sans mois, l'écran retombe sur l'année de l'horloge — le cas de tous les
   *  tests qui montent un écran seul. */
  it('retombe sur l’année de l’horloge sans sélecteur', async () => {
    semer({ recettes: [recette('a', 5000, '2026-05-01')] });
    window.location.hash = '#/activite/analyse';
    render(<Activite />);
    const carte = await benefice();
    expect(carte.textContent).toMatch(/2026, au 15 juillet/u);
    expect(carte.textContent).toMatch(/Tes 5\s000\s€ encaissés/u);
    // Une seule année d'activité : pas de commande à proposer.
    expect(within(carte).queryByRole('group', { name: /Année du bénéfice/ })).toBeNull();
  });
});
