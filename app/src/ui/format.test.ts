import { describe, expect, it } from 'vitest';
import { eur, eurExact } from './format';
import { enKiloEuros } from './format.kilo';

const pointsDeCode = (s: string): string[] => [...s].map((c) => (c.codePointAt(0) as number).toString(16));

/*
 * Décision du propriétaire du 18/12. L'espace fine d'`Intl` (U+202F) mesure
 * moins de trois pixels à la graisse des titres : le titre de la Trésorerie
 * se lisait « 1927 € ». Si la règle sautait, tous les montants à quatre
 * chiffres redeviendraient d'un bloc, sans qu'aucun écran ne casse.
 */
describe('le séparateur des milliers d’un montant affiché', () => {
  it('le séparateur des milliers d’un montant affiché est l’espace insécable U+00A0', () => {
    expect(pointsDeCode(eur(1927))).toEqual(['31', 'a0', '39', '32', '37', 'a0', '20ac']);
    expect(eurExact(1234567.5)).toBe('1\u00a0234\u00a0567,50\u00a0€');
    expect(enKiloEuros(12_345_000)).toBe('12\u00a0345 k€');
  });

  it('ne laisse aucune espace fine dans un montant, au centime comme à l’euro', () => {
    for (const texte of [eur(-98_765), eurExact(10_000), enKiloEuros(2_500_000)]) {
      expect(texte).not.toContain('\u202f');
    }
  });
});
