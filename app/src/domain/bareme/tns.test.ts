import { describe, expect, it } from 'vitest';
import { baremeTns, cotisationsTns, type BaremeTns } from './tns';

function bareme2026(): BaremeTns {
  const r = baremeTns(2026, 'ssi');
  if (r.statut === 'refuse') throw new Error(r.motif);
  return r.valeur;
}

describe('assiette des cotisations au réel (réforme de 2025)', () => {
  /**
   * Le contre-exemple : l'ancienne assiette retranchait les cotisations
   * d'elles-mêmes. Depuis 2025, c'est le revenu AVANT cotisations moins 26 %,
   * et rien d'autre — 50 000 € de revenu donnent 37 000 € d'assiette.
   */
  it('est le revenu avant cotisations, moins 26 %', () => {
    expect(cotisationsTns(50_000, bareme2026()).assiette).toBe(37_000);
  });

  it('borne l’abattement à 130 % du PASS', () => {
    // 26 % de 300 000 = 78 000 > 130 % × 48 060 = 62 478.
    expect(cotisationsTns(300_000, bareme2026()).assiette).toBeCloseTo(300_000 - 62_478, 2);
  });

  it('sert aussi d’assiette à la CSG-CRDS', () => {
    const c = cotisationsTns(50_000, bareme2026());
    expect(c.csgCrds).toBeCloseTo(37_000 * 0.097, 2);
    expect(c.csgDeductible).toBeCloseTo(37_000 * 0.068, 2);
  });
});

describe('lignes du barème des indépendants', () => {
  /**
   * Ce qui rend le réel cher pour une petite activité : à revenu nul, la
   * retraite de base, l'invalidité-décès, les indemnités journalières et la
   * formation restent dues sur leurs minima.
   */
  it('garde les minima à revenu nul', () => {
    const c = cotisationsTns(0, bareme2026());
    expect(c.assiette).toBe(0);
    expect(c.retraiteBase).toBeCloseTo(0.1787 * 5_409, 2);
    expect(c.invaliditeDeces).toBeCloseTo(0.013 * 0.115 * 48_060, 2);
    expect(c.indemnitesJournalieres).toBeCloseTo(0.005 * 0.4 * 48_060, 2);
    expect(c.total).toBeCloseTo(1_254.71, 2);
  });

  it('applique le taux maladie progressif à toute l’assiette', () => {
    const c = cotisationsTns(50_000, bareme2026());
    const enPass = 37_000 / 48_060;
    const taux = 0.04 + ((enPass - 0.6) / 0.5) * 0.025;
    expect(c.maladie).toBeCloseTo(37_000 * taux, 2);
  });

  it('ne réclame les allocations familiales qu’au-delà de 110 % du PASS', () => {
    expect(cotisationsTns(60_000, bareme2026()).allocationsFamiliales).toBe(0);
    const haut = cotisationsTns(100_000, bareme2026());
    expect(haut.allocationsFamiliales).toBeCloseTo(haut.assiette * 0.031, 2);
  });

  it('plafonne la retraite complémentaire à quatre PASS', () => {
    const c = cotisationsTns(400_000, bareme2026());
    expect(c.retraiteComplementaire).toBeCloseTo(0.081 * 48_060 + 0.091 * 3 * 48_060, 2);
  });
});

describe('recoupement externe', () => {
  /**
   * Les seuls chiffres de ce fichier qui ne sortent pas de ce calcul : les
   * exemples de Légifiscal (12/09/2024) pour 2025, PASS gelé à 46 368 €. Leur
   * « revenu » est déjà l'assiette (ils supposent la nouvelle assiette égale à
   * l'ancienne) : on pose donc un revenu tel que 74 % fassent ce montant.
   */
  it('recoupe les exemples chiffrés publiés pour la maladie et la complémentaire', () => {
    const r = baremeTns(2025, 'ssi');
    if (r.statut === 'refuse') throw new Error(r.motif);
    const b = { ...r.valeur, pass: 46_368 };
    const cas: readonly [number, number, number][] = [[24_000, 713, 1_944], [36_000, 1_758, 2_916], [60_000, 4_055, 4_996]];
    for (const [assiette, maladie, complementaire] of cas) {
      const c = cotisationsTns(assiette / 0.74, b);
      expect(Math.round(c.maladie)).toBe(maladie);
      expect(Math.round(c.retraiteComplementaire)).toBe(complementaire);
    }
  });
});

describe('résolution du barème', () => {
  it('est une hypothèse en 2026 : plusieurs lignes ne sont lues que sur une source secondaire', () => {
    expect(baremeTns(2026, 'ssi').statut).toBe('hypothese');
  });

  it('refuse la Cipav, dont la retraite a d’autres taux', () => {
    expect(baremeTns(2026, 'cipav').statut).toBe('refuse');
  });

  it('refuse avant 2025 (autre assiette) et une année non saisie', () => {
    expect(baremeTns(2024, 'ssi').statut).toBe('refuse');
    expect(baremeTns(2027, 'ssi').statut).toBe('refuse');
  });
});
