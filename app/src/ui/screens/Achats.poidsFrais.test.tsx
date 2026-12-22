/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { dateISO, euros, ratio } from '../../domain/types';
import { type Depense, type Faits, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { prerempliDuComparateurReel } from '../../state/selecteurs.comparateurReel';
import { comparerMicroEtReel } from '../../domain/calculs/comparateurReel';
import { eur } from '../format';
import { PoidsDesFrais } from './Achats.poidsFrais';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const recette: Recette = {
  id: 'r1', clientNom: 'Client', libelle: 'Prestation', montant: euros(60000),
  emiseLe: dateISO('2026-03-01'), encaisseeLe: dateISO('2026-03-15'),
  modeReglement: 'virement', numero: '2026-001'
};
const achat = (montant: number): Depense => ({
  id: 'd1', libelle: 'Matériel', fournisseur: 'Fournisseur', provenance: 'france', montantTtc: euros(montant),
  tauxTva: ratio(0.2), payeeLe: dateISO('2026-04-10'), justificatifId: 'p', rapprochement: 'en_attente', compteId: null
});

/** Le foyer du comparateur (lot 43) : 1 part, sans autres revenus, tout renseigné. */
function semer(m: Partial<Faits> = {}): void {
  useFaits.setState({ faits: {
    ...faitsVides(), partsFiscales: 1, autresRevenusFoyer: euros(0), versementPerDeductible: euros(0), impositionCommune: false,
    pensionsAlimentaires: euros(0), reductionsImpot: euros(0), creditsImpot: euros(0),
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2023-03-01'), versementLiberatoire: false },
    recettes: [recette], depenses: [achat(6000)], ...m
  } });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
});

describe('le poids des frais sur Achats', () => {
  /**
   * UNE SEULE SOURCE. L'équilibre affiché ici est celui du comparateur, sur
   * le même prérempli : un calcul à part finirait par placer le basculement
   * ailleurs que l'écran vers lequel la bande renvoie.
   */
  it('dit l’équilibre du comparateur, pas 34 %, sur l’exercice', () => {
    semer();
    const p = prerempliDuComparateurReel(useFaits.getState().faits, 2026);
    const r = comparerMicroEtReel({ ...p.contexte, recettes: p.recettes, frais: p.frais, cfe: p.cfe ?? euros(0) });
    if (r.statut === 'refuse' || r.valeur.fraisDEquilibre === null) throw new Error('le comparateur devait conclure');
    render(<PoidsDesFrais />);
    const bande = screen.getByRole('region', { name: 'Poids de tes frais' });
    expect(bande.textContent).toContain('exercice 2026');
    expect(bande.textContent).toContain(`ne l’emporterait qu’au-delà de ${eur(r.valeur.fraisDEquilibre)}`);
    expect(bande.textContent).toMatch(/l’équilibre n’est donc pas à l’abattement de 34/);
    expect(screen.getByRole('link', { name: 'Comparer micro et réel →' }).getAttribute('href')).toBe('#/simulateurs/frais-reels');
  });

  it('au-delà de l’équilibre, invite à comparer', () => {
    semer({ depenses: [achat(14400)] });
    render(<PoidsDesFrais />);
    expect(screen.getByRole('region', { name: 'Poids de tes frais' }).textContent).toMatch(/le réel l’emporte.: compare les deux régimes/);
  });

  it('foyer incomplet : la jauge reste, l’équilibre s’abstient', () => {
    semer({ partsFiscales: null } as unknown as Partial<Faits>);
    render(<PoidsDesFrais />);
    const bande = screen.getByRole('region', { name: 'Poids de tes frais' });
    expect(bande.textContent).toContain('Équilibre avec le réel\u00a0: pas de calcul.');
    expect(bande.textContent).toMatch(/à compléter/i);
    expect(bande.textContent).not.toMatch(/équilibre\s*\d/); // pas de trait ni de montant d'équilibre
  });

  it('sans recettes, ne divise pas par zéro', () => {
    semer({ recettes: [] });
    render(<PoidsDesFrais />);
    expect(screen.getByRole('region', { name: 'Poids de tes frais' }).textContent)
      .toContain('Pas encore de recettes encaissées en 2026');
  });
});
