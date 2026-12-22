import { describe, expect, it } from 'vitest';
import type { DateISO, Mois } from '../domain/types';
import { euros } from '../domain/types';
import { chargerJeu } from '../test/jeu-d-essai';
import type { Faits } from './schema';
import { realiseEtEncaisse } from './selecteurs.analyse';
import { type PrevuEtEncaisse, prevuEtEncaisse } from './selecteurs.analyse.prevu';

const LE_15_DECEMBRE = new Date('2026-12-15T09:00:00Z');
const ANNEE = { du: '2026-01' as Mois, au: '2026-12' as Mois };
const JEU = chargerJeu();
function prevu(m: Partial<Faits> = {}): PrevuEtEncaisse {
  const faits = { ...JEU, ...m };
  const p = prevuEtEncaisse(faits, realiseEtEncaisse(faits, LE_15_DECEMBRE, ANNEE), LE_15_DECEMBRE);
  if (p === null) throw new Error('le jeu a un rythme');
  return p;
}
const cause = (p: PrevuEtEncaisse, cle: string) => p.causes.find((c) => c.cle === cle);

describe('le prévu, moins les congés de l’année', () => {
  /*
   * « Une somme de jours de congés théorique sur une année, soustraite dans la
   * prévision » (propriétaire, 22/12). Rendre `part` nulle fait tomber ce test.
   */
  it('retire le nombre de congés du réglage, et laisse la projection au planning', () => {
    const lus = [0, 25, 40].map((joursDeReposParAn) => {
      const p = prevu({ joursDeReposParAn });
      return [p.prevu, p.projection, p.ecart].map(Math.round);
    });
    expect(lus).toEqual([[101_160, 79_680, -21_480], [91_107, 79_680, -11_427], [85_075, 79_680, -5_395]]);
  });

  /* Les congés théoriques couvrent d'abord les jours non travaillés : les
     écrire à part mettait « 17 congés pas pris » contre « 42 jours en moins ». */
  it('n’appelle « jours en moins » que ce qui dépasse les congés', () => {
    expect(cause(prevu({ joursDeReposParAn: 0 }), 'jours_en_moins')).toMatchObject({ montant: -20_520 });
    expect(cause(prevu({ joursDeReposParAn: 25 }), 'jours_en_moins')).toMatchObject({ jours: 24.5, montant: -11_907 });
    expect(cause(prevu({ joursDeReposParAn: 25 }), 'conges_en_plus')).toBeUndefined();
  });

  it('dit les congés pas pris quand il en reste plus que de jours en moins', () => {
    const p = prevu({ joursDeReposParAn: 120 });
    expect(cause(p, 'jours_en_moins')).toBeUndefined();
    expect(cause(p, 'conges_restants')?.montant).toBeGreaterThan(0);
  });

  it('fait tomber la somme des causes sur l’écart, de la plus lourde à la plus légère', () => {
    for (const joursDeReposParAn of [0, 25, 40, 120]) {
      const p = prevu({ joursDeReposParAn });
      expect(Math.abs(p.causes.reduce((t, c) => t + c.montant, 0) - p.ecart)).toBeLessThanOrEqual(2);
      const poids = p.causes.map((c) => Math.abs(c.montant));
      expect(poids).toEqual([...poids].sort((a, b) => b - a));
    }
  });
});

describe('d’où vient l’écart', () => {
  /* Trente jours après le 31 janvier tombent en mars : février restait à zéro
     et mars comptait double. */
  it('porte un prévu à chaque mois travaillé, février compris', () => {
    for (const m of prevu().mois) expect(m.prevu).toBeGreaterThan(2_000);
  });

  /* La facture de mai couvre avril : lus séparément, avril se disait « jamais
     facturé » et mai « travaillé en plus ». */
  it('rapproche une facture d’un mois resté sans facture', () => {
    const p = prevu({ joursDeReposParAn: 0 });
    expect(cause(p, 'non_facture')).toBeUndefined();
    expect(cause(p, 'jours_en_plus')).toMatchObject({ jours: 1, montant: 480, mois: ['2026-05'] });
  });

  it('signale le mois où une facture attend, avec son montant', () => {
    const r = JEU.recettes[0];
    if (r === undefined) throw new Error('le jeu a des recettes');
    const p = prevu({ recettes: [...JEU.recettes, {
      ...r, id: 'retard', numero: 'DEMO-RETARD', montant: euros(1_000), emiseLe: '2026-10-05' as DateISO, echeanceLe: '2026-11-04' as DateISO, encaisseeLe: null
    }] });
    expect(p.mois.reduce((t, m) => t + (m.alerte?.enRetard ?? 0), 0)).toBe(1_000);
  });

  it('s’abstient sans rythme : pas de prévu, donc pas d’écart', () => {
    const faits = { ...JEU, missions: [] };
    expect(prevuEtEncaisse(faits, realiseEtEncaisse(faits, LE_15_DECEMBRE, ANNEE), LE_15_DECEMBRE)).toBeNull();
  });
});
