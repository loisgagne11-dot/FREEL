/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { type Mission, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { ClotureDuMois } from './Activite.cloture';

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-08-10T09:00:00Z'));
  const jours = Object.fromEntries(
    Array.from({ length: 31 }, (_, i) => `2026-07-${String(i + 1).padStart(2, '0')}`)
      .filter((d) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && d !== '2026-07-14'; })
      .map((d) => [d, { quotite: 1, lieu: 'teletravail' as const }])
  );
  const mission: Mission = {
    id: 'm1', clientId: null, clientNom: 'Client France', description: 'Mission A',
    tjm: euros(500), debut: dateISO('2026-06-01'), fin: dateISO('2026-12-31'), statut: 'active',
    entites: [{
      id: 'm1-co', nom: 'Client France', couleur: '', adresse: '', contact: '', email: '', telephone: '',
      rythmes: [{ du: dateISO('2026-06-01'), au: dateISO('2026-12-31'), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500) }],
      ajustements: jours
    }]
  };
  useFaits.setState({ faits: { ...faitsVides(), missions: [mission] } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

/*
 * LES QUATRE ÉTAPES SE LISENT, ET CHACUNE MÈNE OÙ SE FAIT SON GESTE.
 * Un état est un signe et un mot : « Vérifiées », « À émettre » — jamais la
 * couleur seule.
 */
describe('Clôturer le mois', () => {
  it('dit les quatre étapes dans l’ordre, avec le mot de chaque état', () => {
    render(<ClotureDuMois mois={mois('2026-07')} onAller={() => {}} />);
    const etapes = screen.getAllByRole('listitem', { name: /^Étape / });
    expect(etapes.map((e) => e.getAttribute('aria-label'))).toEqual([
      'Étape 1, Les journées', 'Étape 2, Comptes rendus', 'Étape 3, Factures du mois', 'Étape 4, Déclaration'
    ]);
    expect(within(etapes[0] as HTMLElement).getByText(/Vérifiées/)).toBeTruthy();
    expect(within(etapes[1] as HTMLElement).getByText(/Prêts/)).toBeTruthy();
    expect(within(etapes[2] as HTMLElement).getByText(/À émettre/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/se clôture quand les quatre étapes sont faites.*2\s*\/\s*4/);
  });

  it('chaque geste mène à son écran', async () => {
    const allers: string[] = [];
    render(<ClotureDuMois mois={mois('2026-07')} onAller={(c) => allers.push(c)} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Ouvrir le compte rendu' }));
    await u.click(screen.getByRole('button', { name: /^Préparer la facture/ }));
    await u.click(screen.getByRole('button', { name: 'Ouvrir la déclaration' }));
    expect(allers).toEqual(['compte-rendu', 'factures', 'declaration']);
  });

  it('la déclaration dit que c’est l’encaissé qui se déclare, pas le facturé', () => {
    render(<ClotureDuMois mois={mois('2026-07')} onAller={() => {}} />);
    expect(screen.getByText(/ce qui est/).textContent).toMatch(/encaissé.*pas ce qui est facturé/);
  });
});

describe('une facture émise qui ne tombe plus sur le planning (lot 30 bis)', () => {
  it('montre son écart, pas le total du planning, et ne la compte pas à préparer', () => {
    const f = useFaits.getState().faits;
    useFaits.setState({ faits: { ...f, recettes: [{
      id: 'r1', numero: '2026-001', clientId: null, clientNom: 'Client France', missionId: 'm1',
      montant: euros(4000), emiseLe: dateISO('2026-07-31'), encaisseeLe: null, periode: '2026-07',
      tvaCollectee: null, lignes: []
    } as never] } });
    render(<ClotureDuMois mois={mois('2026-07')} onAller={() => {}} />);
    const etape = screen.getByRole('listitem', { name: 'Étape 3, Factures du mois' });
    expect(within(etape).getByText(/· émise/)).toBeTruthy();
    // Facturé moins planning, la règle des lignes du facturier : 4 000 € émis
    // pour 22 jours à 500 € — du travail non facturé, donc négatif.
    const signe = within(etape).getByText(/· émise/).closest('li')?.querySelector('b')?.textContent ?? '';
    expect(signe.replace(/[\s\u00a0\u202f]/gu, '')).toMatch(/^[−-]7000/u);
    expect(within(etape).queryByRole('button', { name: /Préparer/ })).toBeNull();
  });
});

describe('un brouillon déjà enregistré pour le client (lot 30 bis)', () => {
  it('le signale au lieu de laisser croire qu’il faut en préparer un', () => {
    const f = useFaits.getState().faits;
    useFaits.setState({ faits: { ...f, recettes: [{
      id: 'r-b', numero: '2026-009', clientId: null, clientNom: 'Client France', missionId: null,
      montant: euros(1000), emiseLe: null, encaisseeLe: null, tvaCollectee: null, lignes: null
    } as never] } });
    render(<ClotureDuMois mois={mois('2026-07')} onAller={() => {}} />);
    const etape = screen.getByRole('listitem', { name: 'Étape 3, Factures du mois' });
    expect(within(etape).getByText(/Un brouillon est déjà enregistré pour Client France/)).toBeTruthy();
  });
});
