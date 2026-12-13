import { describe, expect, it } from 'vitest';
import { enK, graduationsDe } from './graduations';

describe('graduationsDe — trois pas ronds, du haut vers le bas (lot 30)', () => {
  it('de 0 à 15 000 : 15k, 10k, 5k, comme la maquette', () => {
    expect(graduationsDe(0, 15_000)).toEqual([15_000, 10_000, 5_000]);
  });
  it('au plus trois, jamais la ligne de base', () => {
    const g = graduationsDe(0, 12_000);
    expect(g.length).toBeLessThanOrEqual(3);
    expect(g).not.toContain(0);
  });
  it('un écart nul ne gradue rien', () => { expect(graduationsDe(5, 5)).toEqual([]); });
  it('étiquette en k au-delà de mille', () => {
    expect(enK(15_000)).toBe('15k');
    expect(enK(2_500)).toBe('2,5k');
    expect(enK(800)).toBe('800');
  });
});
