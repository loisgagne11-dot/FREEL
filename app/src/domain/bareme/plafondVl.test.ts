import { describe, expect, it } from 'vitest';
import { dateISO } from '../types';
import { optionVlOuverte, plafondRfrVersementLiberatoire } from './plafondVl';

const montant = (annee: number, parts: number | null = 1): number | null => {
  const r = plafondRfrVersementLiberatoire(annee, parts);
  return r.statut === 'refuse' ? null : r.valeur;
};

/*
 * CGI art. 151-0 : le revenu fiscal de référence de Y−2, pour une part, ne
 * dépasse pas la limite haute de la deuxième tranche du barème des revenus de
 * Y−2. Lu sur le barème d'un an trop tôt ou trop tard, le plafond de 2026
 * vaudrait 29 579 € au lieu de 29 315 € : 264 € de marge qui n'existent pas,
 * et une option prise à tort qui se paie d'un rappel.
 */
describe('plafond de revenu fiscal de référence du versement libératoire', () => {
  it('vaut 29 315 € par part pour opter en 2026 (barème des revenus 2024)', () => {
    expect(montant(2026)).toBe(29315);
  });

  it('vaut 29 579 € par part pour opter en 2027 (barème des revenus 2025)', () => {
    expect(montant(2027)).toBe(29579);
  });

  // Majoré de 50 % par demi-part, 25 % par quart : la limite fois les parts.
  it('se multiplie par le nombre de parts : 2,5 parts, 2,5 fois la limite', () => {
    expect(montant(2026, 2.5)).toBe(73287.5);
    expect(montant(2027, 1.25)).toBe(36973.75);
  });

  // Parts inconnues : le plafond d'une part, que l'écran dit tel.
  it('rend le plafond d’une part quand les parts ne sont pas connues', () => {
    expect(montant(2027, null)).toBe(29579);
  });

  /* Le barème des revenus 2026 n'est pas publié : le plafond de 2028 est une
     ESTIMATION, et le statut le porte jusqu'à l'écran. « publie » y ferait lire
     un droit d'opter sur un nombre que personne n'a voté. */
  it('rend une hypothèse tant que le barème n’est pas publié, et refuse avant le premier connu', () => {
    const futur = plafondRfrVersementLiberatoire(2028, 2);
    expect([futur.statut, futur.statut === 'refuse' ? null : futur.valeur]).toEqual(['hypothese', 59158]);
    const passe = plafondRfrVersementLiberatoire(2025, 1);
    expect(passe.statut).toBe('refuse');
    expect('valeur' in passe).toBe(false);
  });

  it('dit sa source : l’article et le barème lu', () => {
    const r = plafondRfrVersementLiberatoire(2026, 1);
    expect(r.statut !== 'refuse' && r.source).toMatch(/151-0.*revenus 2024/);
  });
});

/*
 * L'option vaut au 1er janvier suivant, sauf à la création : jusqu'au dernier
 * jour du troisième mois qui suit, elle vaut dès le début. Annoncer à qui crée
 * en février le plafond de l'an prochain lui ferait vérifier le mauvais revenu.
 */
describe('l’option encore ouverte, et son dernier jour', () => {
  const ouverte = (jour: string, debut: string | null) =>
    optionVlOuverte(dateISO(jour), debut === null ? null : dateISO(debut));

  it('est celle de l’année suivante jusqu’au 30 septembre inclus', () => {
    expect(ouverte('2026-08-13', '2025-03-01')).toEqual({ annee: 2027, limite: '2026-09-30' });
    expect(ouverte('2026-09-30', null)).toEqual({ annee: 2027, limite: '2026-09-30' });
  });

  // En décembre 2026, le comparateur annonçait encore 2027 (lot 80).
  it('saute une année passé le 30 septembre', () => {
    expect(ouverte('2026-10-01', null)).toEqual({ annee: 2028, limite: '2027-09-30' });
    expect(ouverte('2026-12-15', '2025-04-01')).toEqual({ annee: 2028, limite: '2027-09-30' });
  });

  it('est l’année du début jusqu’au dernier jour du troisième mois qui suit', () => {
    expect(ouverte('2026-05-31', '2026-02-10')).toEqual({ annee: 2026, limite: '2026-05-31' });
    expect(ouverte('2026-06-01', '2026-02-10')).toEqual({ annee: 2027, limite: '2026-09-30' });
    // Un début en septembre : la fenêtre se ferme le 31 décembre.
    expect(ouverte('2026-12-15', '2026-09-10')).toEqual({ annee: 2026, limite: '2026-12-31' });
  });

  it('passe d’une année à l’autre pour un début en novembre', () => {
    expect(ouverte('2027-02-28', '2026-11-15')).toEqual({ annee: 2026, limite: '2027-02-28' });
    expect(ouverte('2027-03-01', '2026-11-15')).toEqual({ annee: 2028, limite: '2027-09-30' });
  });
});
