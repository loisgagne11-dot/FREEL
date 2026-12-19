/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { CaseSemaine } from './Pilote.semaine';

/* Valeurs et noms fictifs. Mercredi 10 juin 2026. */
afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00'));
});

function mission(nom: string, parJour: Record<string, number>): Mission {
  return {
    id: `m-${nom}`, clientId: null, clientNom: nom, description: 'Mission',
    tjm: euros(500), debut: dateISO('2026-05-01'), fin: dateISO('2026-07-31'), statut: 'active',
    entites: [{
      id: `e-${nom}`, nom, couleur: '#1f8b58', adresse: '', contact: '', email: '', telephone: '',
      rythmes: [{ du: dateISO('2026-05-01'), au: dateISO('2026-07-31'), parJour, tjm: null }],
      ajustements: {}
    }]
  };
}

const recette = (m: Partial<Recette>): Recette => ({
  id: 'r', clientNom: 'Atelier Beta', libelle: 'Prestation', montant: euros(2400),
  emiseLe: dateISO('2026-05-12'), encaisseeLe: null, modeReglement: null,
  numero: 'F-2026-014', echeanceLe: dateISO('2026-06-11'), ...m
});

function semer(m: Partial<Faits>): void {
  useFaits.setState({ faits: { ...faitsVides(), ...m } });
}

describe('la case « Cette semaine »', () => {
  it('range la semaine : un client par jour, la demi-journée, le jour libre, aujourd’hui', () => {
    semer({ missions: [mission('Studio Alpha', { lun: 1, mar: 1, mer: 1 }), mission('Atelier Beta', { jeu: 0.5 })] });
    render(<CaseSemaine />);
    const jours = screen.getAllByRole('listitem').slice(0, 5);
    expect(jours.map((j) => j.textContent)).toEqual([
      'lun. 8Studio Alpha', 'mar. 9Studio Alpha', 'mer. 10Studio Alpha', 'jeu. 11Atelier Beta½ j', 'ven. 12libre'
    ]);
    expect(jours[2]?.getAttribute('aria-current')).toBe('date');
    expect(screen.getByText('Du lundi 8 au vendredi 12 juin')).toBeTruthy();
  });

  it('dit ce qui doit arriver sur le compte : les échéances de la semaine, pas les retards', () => {
    semer({ recettes: [recette({}), recette({ id: 'r2', numero: 'F-2026-009', echeanceLe: dateISO('2026-05-30') })] });
    render(<CaseSemaine />);
    const section = screen.getByRole('region', { name: 'Cette semaine' });
    expect(within(section).getByText(/Facture F-2026-014 · Atelier Beta/)).toBeTruthy();
    expect(within(section).queryByText(/F-2026-009/)).toBeNull();
    expect(within(section).getByText('Attendu sur le compte cette semaine').nextSibling?.textContent).toMatch(/2\s?400/);
  });

  it('le week-end, montre la semaine qui vient et le dit', () => {
    vi.setSystemTime(new Date('2026-06-13T09:00:00'));
    semer({});
    render(<CaseSemaine />);
    expect(screen.getByRole('heading', { name: 'La semaine prochaine' })).toBeTruthy();
    expect(screen.getByText('Du lundi 15 au vendredi 19 juin')).toBeTruthy();
  });
});

describe('au téléphone', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  /*
   * Le téléphone gardait le DERNIER mot du nom : « Brasserie Vent d’Ouest »
   * devenait « Ouest », qui ne désigne personne. Le nom entier passe.
   *
   * Et la semaine y est une LISTE (lot 75, audit du 19/12) : cinq colonnes de
   * 60 px coupaient chaque nom. Une ligne par jour porte la date, que le
   * téléphone taisait, et le lieu, comme au bureau.
   */
  it('passe en liste : une ligne par jour, date, nom entier et lieu', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('max-width'), media: q,
      addEventListener: () => undefined, removeEventListener: () => undefined
    }));
    semer({ missions: [mission('Brasserie Vent d’Ouest', { mer: 1 })] });
    render(<CaseSemaine />);
    const liste = screen.getAllByRole('list')[0] as HTMLElement;
    expect(liste.className).toMatch(/liste/u);
    const mercredi = within(liste).getAllByRole('listitem')[2] as HTMLElement;
    expect(mercredi.textContent).toMatch(/^mer\. 10Brasserie Vent d’Ouest/u);
  });
});
