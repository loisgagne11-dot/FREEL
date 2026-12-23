import { describe, expect, it } from 'vitest';
import { euros } from '../types';
import { anneesReportables, etatDuPer, plafondNeDe } from './plafondPer';

const e = euros;
const RESTES = [{ annee: 2025, montant: e(1000) }, { annee: 2023, montant: e(1900) }, { annee: 2024, montant: e(2400) }];

describe('le plafond du PER (planche validée le 23/12)', () => {
  it('7 010 € encore déductibles, et 3 610 € à verser pour sauver les 1 900 € de 2023', () => {
    const s = etatDuPer(2026, e(4710), RESTES, e(3000));
    expect(s).toMatchObject({ total: 10_010, encore: 7010, depasse: 0, perdu: { annee: 2023, montant: 1900, aVerser: 3610 } });
  });

  it('l’année d’abord, puis le plus ancien', () => {
    const s = etatDuPer(2026, e(4710), RESTES, e(5710));
    expect(s.perdu).toEqual({ annee: 2023, montant: 900, aVerser: 900 });
    expect(s.reporte).toEqual([{ annee: 2024, montant: 2400 }, { annee: 2025, montant: 1000 }]);
  });

  it('au-delà du total, la part en trop se dit', () => {
    expect(etatDuPer(2026, e(4710), RESTES, e(11_010))).toMatchObject({ encore: 0, depasse: 1000, perdu: null, reporte: [] });
  });

  it('trois ans pour les plafonds d’avant 2026, cinq ensuite', () => {
    expect(anneesReportables(2026)).toEqual([2023, 2024, 2025]);
    expect(anneesReportables(2027)).toEqual([2024, 2025, 2026]);
    expect(anneesReportables(2031)).toEqual([2026, 2027, 2028, 2029, 2030]);
  });

  it('10 % du revenu, jamais moins de 10 % du PASS, et rien sans PASS publié', () => {
    expect(plafondNeDe(2026, e(60_000))).toBe(6000);
    expect(plafondNeDe(2026, e(10_000))).toBe(4806);
    expect(plafondNeDe(2026, e(900_000))).toBe(38_448);
    expect(plafondNeDe(2031, e(60_000))).toBeNull();
  });
});
