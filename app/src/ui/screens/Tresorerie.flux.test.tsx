/** @vitest-environment jsdom */

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, type Mois } from '../../domain/types';
import type { MoisDeTresorerie, PartDuMois } from '../../state/selecteurs.tresorerie';
import { eur } from '../format';
import { GrapheFlux } from './Tresorerie.flux';

afterEach(cleanup);

const part = (entrees: number, charges: number, pourToi: number, depenses = 0): PartDuMois => ({
  entrees: euros(entrees), enRetard: euros(0),
  charges: charges > 0 ? [{ nature: 'urssaf', le: dateISO('2026-12-05'), montant: euros(charges), origine: 'du' }] : [],
  depenses: euros(depenses), impotMisDeCote: euros(0), autresSorties: euros(0),
  chargesActivite: euros(charges + depenses), pourToi: euros(pourToi),
  aClasser: { nombre: 0, montant: euros(0) }
});

/** Un mois tel que le sélecteur le rend : `sorties` y compte « pour toi », comme au rapport. */
function mois(m: string, nature: MoisDeTresorerie['nature'], arrive: PartDuMois | null, attendu: PartDuMois | null): MoisDeTresorerie {
  const parts = [arrive, attendu].filter((p): p is PartDuMois => p !== null);
  const s = (f: (p: PartDuMois) => number) => euros(parts.reduce((t, p) => t + f(p), 0));
  return {
    mois: m as Mois, nature,
    entrees: s((p) => p.entrees), entreesFactures: euros(0), entreesPlanning: s((p) => p.entrees),
    charges: parts.flatMap((p) => p.charges), pourToi: s((p) => p.pourToi), depenses: s((p) => p.depenses),
    autres: euros(0), sorties: s((p) => p.chargesActivite + p.pourToi),
    arrive, attendu, chargesActivite: s((p) => p.chargesActivite),
    disponible: euros(1_000), disponibleSansVersement: null, solde: euros(1_000)
  };
}

const NOVEMBRE = mois('2026-11', 'constate', part(4_000, 700, 5_000), null);
const DECEMBRE = mois('2026-12', 'prevu', part(3_000, 600, 1_500), part(2_000, 400, 900));
const JANVIER = mois('2027-01', 'prevu', null, part(6_000, 1_100, 900));

const dessiner = (initial: number) => render(
  <GrapheFlux mois={[NOVEMBRE, DECEMBRE, JANVIER]} titre="Ce qui entre et ce qui sort" entrees="entrées"
    initial={initial} aujourdhui={dateISO('2026-12-14')} />
);

/*
 * « Rien n'est sorti » s'écrivait sur un mois dont le relevé portait trois
 * prélèvements que personne n'avait classés.
 */
describe('les débits à classer', () => {
  const enAttente = (nombre: number, montant: number, charges = 0): MoisDeTresorerie =>
    mois('2026-11', 'constate', { ...part(4_000, charges, 0), aClasser: { nombre, montant: euros(montant) } }, null);
  const dessinerUn = (m: MoisDeTresorerie) => render(
    <GrapheFlux mois={[m]} titre="Flux" entrees="entrées" initial={0} aujourdhui={dateISO('2026-12-14')} />
  );

  it('le mois dit combien, pour quel montant, et mène au relevé', () => {
    dessinerUn(enAttente(2, 88));
    const lien = screen.getByRole('link', { name: '2 débits à classer' });
    expect(lien.getAttribute('href')).toBe('#/tresorerie/releve');
    expect(lien.closest('p')?.textContent).toContain(eur(88));
    expect(lien.closest('p')?.textContent).not.toContain('Rien n’est sorti');
  });

  it('le net du mois ne les compte pas', async () => {
    dessinerUn(enAttente(1, 88, 700));
    await userEvent.setup().click(screen.getByRole('button', { name: /Le détail/ }));
    const ligne = screen.getByRole('cell', { name: '1 débit du relevé, hors des totaux' }).closest('tr') as HTMLElement;
    expect(ligne.textContent).toContain(eur(-88));
    expect(screen.getByText('Net du mois').closest('tr')?.textContent).toContain(eur(3_300));
  });

  it('un mois tout classé n’en dit rien', () => {
    dessinerUn(enAttente(0, 0));
    expect(screen.queryByText(/à classer/)).toBeNull();
    expect(screen.getByText(/Rien n’est sorti/)).toBeTruthy();
  });
});

describe('le graphe des flux', () => {
  /*
   * Si le graphe relisait `sorties`, novembre porterait 5 700 € de sorties
   * pour 700 € de cotisations : le salaire qu'on se verse, dessiné comme une
   * charge de l'activité.
   */
  // La règle des graphes (glossaire) : un graphe de trésorerie dit qu'il compte TTC.
  it('dit dans sa légende qu’il compte TTC', () => {
    dessiner(1);
    expect(screen.getByText('montants TTC, TVA comprise')).toBeTruthy();
  });

  it('ne dessine jamais « pour toi » dans les sorties, ni au mois clos ni au mois prévu', () => {
    dessiner(0);
    const phrase = screen.getByRole('img').getAttribute('aria-label') ?? '';
    expect(phrase).toContain(`${eur(700)} de charges de l’activité`);
    expect(phrase).not.toContain(eur(5_700));
    cleanup();
    dessiner(2);
    const janvier = screen.getByRole('img').getAttribute('aria-label') ?? '';
    expect(janvier).toContain(`${eur(1_100)} attendues de charges de l’activité`);
    expect(janvier).not.toContain(eur(2_000));
  });

  /*
   * Un mois à venir dessiné plein se lisait comme de l'argent déjà là ; le
   * mois courant réduit à sa fin projetée taisait ce qui était arrivé.
   */
  it('dessine l’arrivé plein, l’attendu hachuré, et le mois courant en deux parts', () => {
    dessiner(1);
    const svg = screen.getByRole('img');
    const rects = (m: string) => [...svg.querySelectorAll(`g[data-mois="${m}"] rect`)];
    const hachures = (m: string) => rects(m).filter((r) => r.hasAttribute('data-attendu')).length;
    const pleins = (m: string) => rects(m).filter((r) => !r.hasAttribute('data-attendu')).length;
    expect([pleins('2026-11'), hachures('2026-11')]).toEqual([2, 0]);
    expect([pleins('2026-12'), hachures('2026-12')]).toEqual([2, 2]);
    expect([pleins('2027-01'), hachures('2027-01')]).toEqual([0, 2]);
    expect(svg.getAttribute('aria-label')).toContain(
      `${eur(3_000)} arrivés et ${eur(2_000)} attendus d’entrées, ${eur(600)} arrivées et ${eur(400)} attendues de charges`
    );
  });

  it('sépare dans le détail l’arrivé et l’attendu, et dit le versé sous le net de l’activité', async () => {
    dessiner(1);
    await userEvent.click(screen.getByRole('button', { name: /Le détail de décembre/ }));
    const table = screen.getByRole('table', { name: /Le détail de décembre/ });
    expect(within(table).getByRole('rowheader', { name: 'Arrivé' })).toBeTruthy();
    expect(within(table).getByRole('rowheader', { name: 'Attendu' })).toBeTruthy();
    const lignes = within(table).getAllByRole('row').map((r) => r.textContent ?? '');
    const net = lignes.findIndex((l) => l.startsWith('Net de l’activité'));
    expect(lignes[net]).toContain(eur(5_000 - 1_000));
    expect(lignes.findIndex((l) => l.startsWith('Versé à toi'))).toBeGreaterThan(net);
    expect(lignes.at(-1)).toContain(eur(4_000 - 1_500 - 900));
    expect(screen.getByText(/la courbe du disponible retire aussi ce qui va à toi/u)).toBeTruthy();
  });
});
