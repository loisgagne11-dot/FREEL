/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from '../../state/schema';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { CarteSemaine, moisACloturer, semaineEnBref } from './Pilote.semaine';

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

const CaseSemaine = ({ nue = false }) => <CarteSemaine aujourdhui={dateDuJour()} onOuvrir={() => {}} nue={nue} />;

describe('la carte « Cette semaine »', () => {
  it('range la semaine : un client par jour, la demi-journée, le jour libre, aujourd’hui', () => {
    semer({ missions: [mission('Studio Alpha', { lun: 1, mar: 1, mer: 1 }), mission('Atelier Beta', { jeu: 0.5 })] });
    render(<CaseSemaine />);
    const jours = screen.getAllByRole('listitem').slice(0, 5);
    expect(jours.map((j) => j.textContent)).toEqual([
      'lun. 8 Studio Alpha', 'mar. 9 Studio Alpha', 'mer. 10 Studio Alpha', 'jeu. 11 Atelier Beta½ j', 'ven. 12 libre'
    ]);
    expect(jours[2]?.getAttribute('aria-current')).toBe('date');
    // À deux clients, chaque jour écrit le sien ; à un seul, son nom est sous la semaine.
    expect(screen.getAllByText('Studio Alpha', { selector: 'b' })).toHaveLength(3);
  });

  // TVA comprise : ce qui arrivera sur le compte. Un retard n'a plus de date à annoncer.
  // Au bureau il suit la facture reçue ; au téléphone, il est ici.
  it('dit le prochain paiement attendu, pas un retard', () => {
    semer({ recettes: [recette({ tvaCollectee: euros(480) }), recette({ id: 'r2', numero: 'F-2026-009', echeanceLe: dateISO('2026-05-30') })] });
    render(<CaseSemaine nue />);
    expect(screen.getByRole('button', { name: /^Prochain paiement attendu/u }).textContent?.replace(/\s/gu, ' '))
      .toMatch(/Atelier Beta, le 11 juin 2 880 €/u);
  });

  it('dit les retards quand il n’y a qu’eux', () => {
    semer({ recettes: [recette({ echeanceLe: dateISO('2026-05-30') })] });
    render(<CaseSemaine nue />);
    expect(screen.getByRole('button', { name: /^Paiements en retard1 facture/u })).toBeTruthy();
  });

  /* Du 1ᵉʳ au 5, le compte rendu à remettre est celui du mois qui vient de finir :
     le bouton ouvrait décembre le 3 décembre. */
  it('le CRA et la clôture visent le mois à clôturer', () => {
    expect(['2026-11-24', '2026-11-25', '2026-12-05', '2026-12-06'].map((d) => moisACloturer(dateISO(d))))
      .toEqual([null, '2026-11', '2026-11', null]);
    const lien = (jour: string): string | null => {
      cleanup(); vi.setSystemTime(new Date(`${jour}T09:00:00`)); semer({}); render(<CaseSemaine />);
      return screen.getByRole('link', { name: /^CRA de (novembre|décembre) Générer/u }).getAttribute('href');
    };
    expect(lien('2026-12-03')).toBe('#/activite/compte-rendu-2026-11');
    expect(screen.getByRole('button', { name: /^Clôturer novembre/u })).toBeTruthy();
    expect(lien('2026-12-15')).toBe('#/activite/compte-rendu-2026-12');
    expect(screen.queryByRole('button', { name: /^Clôturer/u })).toBeNull();
  });

  it('le week-end, montre la semaine qui vient et le dit', () => {
    vi.setSystemTime(new Date('2026-06-13T09:00:00'));
    semer({});
    render(<CaseSemaine />);
    expect(screen.getByRole('heading', { name: 'La semaine prochaine' })).toBeTruthy();
    expect(screen.getByText('lun. 15')).toBeTruthy();
  });
});

describe('la semaine en une ligne, au téléphone', () => {
  const bref = (m: Partial<Faits>) => semaineEnBref({ ...faitsVides(), ...m }, dateISO('2026-06-10'));
  it('dit le client en entier, le seul jour libre, et les jours travaillés', () => {
    expect(bref({ missions: [mission('Brasserie Vent d’Ouest', { lun: 1, mar: 1, mer: 1, jeu: 0.5 })] }))
      .toEqual({ titre: 'Cette semaine', note: 'Brasserie Vent d’Ouest · vendredi libre', valeur: '3,5 jours' });
  });
  // Une demi-journée posée laisse l'autre : « congé » tout court la disait prise.
  it('dit une demi-journée de congé pour ce qu’elle est', () => {
    expect(bref({ missions: [mission('Studio Alpha', { lun: 1, mar: 1, mer: 1, jeu: 1 })], conges: [{ date: dateISO('2026-06-12'), quotite: 0.5 }] }).note)
      .toBe('Studio Alpha · vendredi congé ½ j');
  });
  it('dit une semaine vide', () => { expect(bref({}).note).toBe('aucune journée posée'); });
});
