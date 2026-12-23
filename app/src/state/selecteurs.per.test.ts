import { describe, expect, it } from 'vitest';
import { euros } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import type { Faits } from './schema';
import { etatPilote, provisionIrDe } from './selecteurs.pilote';
import { effetDuVersement, perDeLAnnee, plafondDe } from './selecteurs.per';

const e = euros;
const QUAND = le(2026, 12, 15);
const faits: Faits = {
  ...chargerJeu(), versementPerDeductible: e(3000),
  plafondsPer: [{ annee: 2026, deLAnnee: e(4710), nonUtilises: [{ annee: 2023, montant: e(1900) }, { annee: 2024, montant: e(2400) }, { annee: 2025, montant: e(1000) }] }]
};

describe('le PER de l’année', () => {
  it('sans avis recopié, aucun plafond ne s’invente', () => {
    expect(perDeLAnnee(chargerJeu(), QUAND)).toBeNull();
    expect(perDeLAnnee({ ...faits, plafondsPer: [{ annee: 2026, deLAnnee: null, nonUtilises: [] }] }, QUAND)).toBeNull();
  });

  it('en janvier, l’avis de l’an passé avance d’un an : 2023 est perdu, le reste de 2026 s’ajoute', () => {
    const p = plafondDe(faits, 2027, le(2027, 1, 10));
    expect(p).toMatchObject({ estime: true, nonUtilises: [{ annee: 2024, montant: 2400 }, { annee: 2025, montant: 1000 }, { annee: 2026, montant: 1710 }] });
  });

  it('un versement baisse l’impôt du foyer, et la trésorerie nette de ce qu’il coûte', () => {
    const x = effetDuVersement(faits, e(1000), QUAND);
    const avant = provisionIrDe(faits, QUAND);
    expect(avant?.statut).not.toBe('refuse');
    expect(x.impotEnMoins).toBeGreaterThan(0);
    expect(x.impotEnMoins).toBeLessThan(500);
    const t = etatPilote(faits, faits.echeances, QUAND).tresorerie.dispo;
    expect(x.tresorerieApres).toBeGreaterThanOrEqual(t - 1000);
    expect(x.tresorerieApres).toBeLessThanOrEqual(t - 1000 + (x.impotEnMoins ?? 0) + 0.01);
  });
});
