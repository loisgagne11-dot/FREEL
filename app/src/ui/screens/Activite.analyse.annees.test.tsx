/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { completerFaitsCourants } from '../../state/schema';
import { useFaits } from '../../state/store';
import { mois } from '../../domain/types';
import { OngletAnalyse } from './Activite.analyse';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
  window.location.hash = '#/activite/analyse';
  // Le jeu d'essai porte 2025 et 2026 : l'horloge des captures `essai/`.
  useFaits.setState({ faits: completerFaitsCourants(JSON.parse(readFileSync('src/test/jeu-d-essai.json', 'utf8'))) });
});

/*
 * Le disponible de l'année choisie en tête : 2026, puis 2025. Le contrôleur ne
 * pouvait pas le voir sur une image figée ; ce test le constate.
 */
describe('l’Analyse sur deux années', () => {
  it('passe de 2026 à 2025 par « Période précédente »', async () => {
    window.location.hash = '#/activite/analyse/versements';
    render(<OngletAnalyse mois={mois('2026-12')} />);
    const lire = async (annee: string): Promise<void> => {
      await userEvent.click(await screen.findByRole('button', { name: /^Trésorerie nette/u }, { timeout: 3000 }));
      const v = await screen.findByRole('dialog', { name: 'Trésorerie nette, mois par mois' }, { timeout: 3000 });
      expect(await within(v).findByRole('heading', { name: `Ton disponible en ${annee}` }, { timeout: 3000 })).toBeTruthy();
      await userEvent.keyboard('{Escape}');
    };
    await lire('2026');
    await userEvent.click(screen.getByRole('button', { name: 'Période précédente' }));
    await lire('2025');
  });
});

/*
 * Lot 70 (J5) : le barème de l'impôt 2026 est repris de 2025 (`hypothese`).
 * Le résultat net de l'exercice s'affichait pourtant exact, sans un signe.
 */
describe('le résultat net d’un exercice estimé', () => {
  it('se dit estimé à côté du grand nombre', async () => {
    render(<OngletAnalyse mois={mois('2026-12')} />);
    expect(await screen.findByText('◇ estimé')).toBeTruthy();
  });
});

/*
 * Les retours du 28/12 : deux moyennes sur le graphe, le temps qui reste avant
 * un retard, d'où vient le prévu, et le CA de chaque client.
 */
describe('les retours du 28/12', () => {
  const ouvrir = (onglet: string): void => {
    window.location.hash = `#/activite/analyse/${onglet}`;
    render(<OngletAnalyse mois={mois('2026-12')} />);
  };
  const lu = (e: HTMLElement): string => (e.textContent ?? '').replace(/\s+/gu, ' ');
  const volet = async (nom: RegExp, titre: string): Promise<HTMLElement> => {
    await userEvent.click(await screen.findByRole('button', { name: nom }, { timeout: 3000 }));
    const v = await screen.findByRole('dialog', { name: titre }, { timeout: 3000 });
    await waitFor(() => { expect(within(v).queryByText('Chargement…')).toBeNull(); }, { timeout: 3000 });
    return v;
  };

  it('trace le versable et le versé moyens, et écrit l’excès d’un mois trop versé', async () => {
    ouvrir('versements');
    const g = await screen.findByRole('img', { name: /^Le versable et ce que tu t’es versé/u }, { timeout: 3000 });
    expect(g.getAttribute('aria-label')).toMatch(/En moyenne : 4\s049\s€ versables, 3\s000\s€ versés/u);
    expect(g.querySelectorAll('line[class*="moyenneVersable"], line[class*="moyenneVersee"]')).toHaveLength(2);
    const ecrits = [...g.querySelectorAll('text')].map((t) => t.textContent);
    expect(ecrits).toEqual(expect.arrayContaining(['4,0', '3,0', '+0,5', '+0,2']));
  });

  it('dit dans combien de jours la prochaine facture serait en retard, et quand chacune arrive', async () => {
    ouvrir('versements');
    const v = await volet(/^À encaisser, HT 9\s000\s€ ● Rien en retard, échéance dans 16 jours/u, 'À encaisser, HT');
    const [a, b] = within(v).getAllByRole('listitem').map(lu);
    expect(a).toMatch(/Agence Démo Conseil7 200 € HT.*2026-011.*8 640 € TTC.*Dans 16 jours.*31 déc\..*Paie d’habitude en 26 jours : attendu vers le 26 décembre/u);
    expect(b).toMatch(/Dans 25 jours/u);
    expect(lu(v)).toMatch(/Payés en janvier, ces 1 800 € HT compteront dans ton CA de 2027/u);
  });

  it('compose le prévu : les missions moins les congés', async () => {
    ouvrir('journees');
    const v = await volet(/^D’où vient le prévu.*2 missions, 209 jours, moins tes congés/u, 'D’où vient le prévu');
    expect(lu(v)).toMatch(/202 jours à 480 €96 960 €.*7 jours à 600 €4 200 €.*Tes congés25 par an, 21 tombent un jour de mission−10 053 €Prévu en 202691 107 €/u);
  });

  it('dit quelle mission manque au prévu, et mène à ses jours', async () => {
    const f = useFaits.getState().faits;
    useFaits.setState({ faits: { ...f, missions: f.missions.map((m) => ({ ...m, entites: m.entites.map((e) => ({ ...e, rythmes: [], ajustements: {} })) })) } });
    ouvrir('journees');
    const v = await volet(/^D’où vient le prévu.*aucun jour au planning.*◇ 2 clients sans planning/u, 'D’où vient le prévu');
    expect(lu(v)).toMatch(/◇ Agence Démo Conseil ne compte pas/u);
    expect(within(v).getAllByRole('link', { name: 'Renseigner ses jours' })[0]?.getAttribute('href')).toBe('#/activite/mission-mis-agence');
  });

  it('répartit le CA par client final, ou par client facturé', async () => {
    ouvrir('journees');
    const c = (await screen.findByRole('heading', { name: /^CA encaissé par client/u }, { timeout: 3000 })).closest('section') as HTMLElement;
    expect(within(c).getAllByRole('listitem').map(lu)).toEqual([
      expect.stringMatching(/^Client Final Démo 146 jours, Agence Démo Conseil 70 080 € 97 %$/u), expect.stringMatching(/^Société Démo Direct 4 jours, en direct 2 400 € 3 %$/u)
    ]);
    await userEvent.click(within(c).getByRole('button', { name: 'Client facturé' }));
    expect(lu(within(c).getAllByRole('listitem')[0] as HTMLElement)).toMatch(/^Agence Démo Conseil 70 080 €/u);
  });
});
