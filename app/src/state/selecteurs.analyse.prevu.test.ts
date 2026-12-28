import { describe, expect, it } from 'vitest';
import type { DateISO, Mois } from '../domain/types';
import { euros } from '../domain/types';
import { joursDuMois, joursFeries } from '../domain/calculs/calendrier';
import { planifier } from '../domain/calculs/planification';
import { chargerJeu } from '../test/jeu-d-essai';
import type { AjustementJour } from '../domain/calculs/planning';
import { type Faits, zoneFeriesDe } from './schema';
import { moisEntre, realiseEtEncaisse } from './selecteurs.analyse';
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

  it('s’abstient sans jour ni facture ; avec des factures, le prévu est zéro et il dit qui manque', () => {
    const lire = (faits: typeof JEU) => prevuEtEncaisse(faits, realiseEtEncaisse(faits, LE_15_DECEMBRE), LE_15_DECEMBRE);
    expect(lire({ ...JEU, missions: [], recettes: [] })).toBeNull();
    const x = lire({ ...JEU, missions: [] });
    expect([x?.prevu, x?.causes, x?.composition.missions]).toEqual([0, [], []]);
    expect(x?.composition.sansPlanning.map((s) => s.clientNom)).toEqual(['Agence Démo Conseil', 'Société Démo Direct']);
  });
});

describe('d’où vient le prévu', () => {
  /** La même mission, ses jours posés un par un au lieu d'un rythme. */
  const posee = (id: string) => JEU.missions.map((m) => (m.id !== id ? m : {
    ...m, entites: m.entites.map((e) => ({
      ...e, rythmes: [], ajustements: {
        ...Object.fromEntries(moisEntre('2025-09' as Mois, '2026-12' as Mois).flatMap((mo) =>
          planifier(joursDuMois(mo), { rythmes: e.rythmes, ajustements: {}, feries: new Set(joursFeries(Number(mo.slice(0, 4)), zoneFeriesDe(JEU))), conges: {} })
            .filter((j) => j.prevu > 0).map((j) => [j.date, { quotite: j.prevu } as AjustementJour]))),
        ...e.ajustements
      }
    }))
  }));

  /*
   * « Je pense que ça ne prend pas en compte la mission » (propriétaire,
   * 28/12) : sans rythme, elle valait zéro, 3 769 € au lieu de 91 107 €.
   * Remettre `poseSeul` à zéro fait tomber ce test.
   */
  it('compte les jours posés d’une mission sans rythme, sans leur retirer de congés', () => {
    const p = prevu({ missions: posee('mis-agence') });
    expect(p.prevu).toBeGreaterThan(80_000);
    expect(p.composition.missions[0]?.missionId).toBe('mis-agence');
    expect(p.composition.conges.montant).toBe(431);
    expect(Math.abs(cause(p, 'factures')?.montant ?? 0)).toBeLessThan(5_000);
  });

  it('fait le prévu des missions moins les congés, de la plus grosse à la plus petite', () => {
    const { composition: c, prevu: total } = prevu();
    expect(c.missions.map((m) => [m.missionId, m.jours, m.montant])).toEqual([['mis-agence', 202, 96_960], ['mis-audit', 7, 4_200]]);
    expect(c.conges).toEqual({ jours: 21, montant: 10_053 });
    expect(c.missions.reduce((t, m) => t + m.montant, 0) - c.conges.montant).toBe(Math.round(total));
    expect([c.du, c.au]).toEqual(['2025-12', '2026-11']);
    expect(c.sansPlanning).toEqual([]);
  });

  it('nomme les factures qu’aucun planning n’annonçait, avec la mission à compléter', () => {
    const missions = JEU.missions.map((m) => (m.id !== 'mis-audit' ? m : { ...m, entites: m.entites.map((e) => ({ ...e, rythmes: [], ajustements: {} })) }));
    expect(prevu({ missions }).composition.sansPlanning).toEqual([
      { clientNom: 'Société Démo Direct', missionId: 'mis-audit', mois: ['2026-05'], factures: 1, montant: 2_400 }
    ]);
    expect(prevu({ missions: JEU.missions.filter((m) => m.id !== 'mis-audit') }).composition.sansPlanning[0]?.missionId).toBeNull();
  });
});
