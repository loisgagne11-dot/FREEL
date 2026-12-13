import { describe, expect, it } from 'vitest';
import { sortiesParOrganisme } from './Tresorerie.flux';

describe('sortiesParOrganisme — la part à venir est dite (lot 30 bis)', () => {
  it('réunit le dû et l’à-venir de l’URSSAF, et garde la part à venir à part', () => {
    const g = sortiesParOrganisme([
      { nature: 'urssaf', le: '2026-07-31', montant: 1658.88, origine: 'du' },
      { nature: 'cfp', le: '2026-07-31', montant: 25.92, origine: 'du' },
      { nature: 'impot', le: '2026-07-31', montant: 285.12, origine: 'du' },
      { nature: 'urssaf', le: '2026-07-31', montant: 182.4, origine: 'a_venir' }
    ] as never);
    expect(g).toHaveLength(1);
    expect(g[0]?.montant).toBeCloseTo(2152.32, 2);
    // Le dû seul est ce que les Obligations annoncent : 1 969,92 €.
    expect((g[0]?.montant ?? 0) - (g[0]?.aVenir ?? 0)).toBeCloseTo(1969.92, 2);
  });
});
