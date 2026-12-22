import { describe, expect, it } from 'vitest';
import { chargerJeu, le } from '../test/jeu-d-essai';
import { REGULARISATION_URSSAF } from '../domain/calculs/provisions';
import { euros } from '../domain/types';
import type { Faits } from './schema';
import { tvaAReverserDe } from './selecteurs';
import { beneficeNetDeLAnnee } from './selecteurs.analyse';
import { type Charge, type CleCharge, chargesDeLAnnee } from './selecteurs.analyse.charges';

/*
 * « Impôts et cotisations » : une année face à elle-même. Les nombres sont ceux
 * de la planche validée le 22/12, sur le jeu d'essai au 15 décembre 2026.
 */

const LE = le(2026, 12, 15);
const JEU = chargerJeu();
const charge = (f: Faits, cle: CleCharge, annee = 2026, quand = LE): Charge =>
  chargesDeLAnnee(f, annee, quand).charges.find((c) => c.cle === cle) as Charge;

describe('le total de l’année', () => {
  it('classe les charges de la plus grande à la plus petite', () => {
    const x = chargesDeLAnnee(JEU, 2026, LE);
    expect(x.charges.map((c) => [c.cle, Math.round(c.prevu), Math.round(c.paye)])).toEqual([
      ['urssaf', 16365, 8356], ['impot', 10265, 600], ['tva', 5584, 2444], ['cfe', 214, 0]
    ]);
    expect(Math.round(x.prevu)).toBe(32428);
    expect(x.paye).toBe(11400);
    expect(x.points).toBe(3);
  });

  it('dit le même prévu que l’anneau du bénéfice, juste au-dessus', () => {
    for (const annee of [2025, 2026]) {
      const b = beneficeNetDeLAnnee(JEU, annee, LE);
      if (b.statut === 'refuse') throw new Error(b.motif);
      const c = b.valeur.composition;
      expect(charge(JEU, 'urssaf', annee).prevu).toBeCloseTo(c.cotisations + c.formation, 1);
      expect(charge(JEU, 'impot', annee).prevu).toBeCloseTo(c.impot ?? 0, 1);
    }
  });

  it('laisse à 2025 ce qui a été payé en 2026 pour 2025', () => {
    expect(chargesDeLAnnee(JEU, 2026, LE).payePourAvant).toBe(1417 + 640);
    expect(charge(JEU, 'urssaf', 2025).paiements.map((p) => p.paye)).toEqual([915, 1063, 1417]);
    expect(charge(JEU, 'impot', 2025).paye).toBe(640);
  });

  it('un paiement et son reste font toujours le prévu, à l’écart près', () => {
    for (const annee of [2025, 2026]) {
      for (const c of chargesDeLAnnee(JEU, annee, LE).charges) {
        const reste = c.paiements.filter((p) => p.paye === null).reduce((t, p) => t + (p.prevu ?? 0), 0);
        expect(c.paye + reste - c.ecart, `${c.cle} ${annee}`).toBeCloseTo(c.prevu, 1);
      }
    }
  });
});

describe('les cotisations', () => {
  it('met en retard le trimestre dont la limite est passée, pas celui qui court', () => {
    const c = charge(JEU, 'urssaf');
    expect(c.paiements.map((p) => [p.nom, p.etat])).toEqual([
      ['T1 2026', 'paye'], ['T2 2026', 'paye'], ['T3 2026', 'en_retard'], ['T4 2026, à ce jour', 'a_venir']
    ]);
    expect(Math.round(c.enRetard)).toBe(4598);
  });

  it('le jour de la limite n’est pas encore un retard', () => {
    expect(charge(JEU, 'urssaf', 2026, le(2026, 10, 31)).enRetard).toBe(0);
    expect(charge(JEU, 'urssaf', 2026, le(2026, 11, 3)).enRetard).toBeGreaterThan(0);
  });

  it('un paiement sans période se signale, sans entrer dans le payé', () => {
    const paye = { id: 'x', nature: 'urssaf' as const, montant: euros(4598), echeanceLe: '2026-10-31' as never, payeeLe: '2026-10-30' as never, montantPaye: null, periode: null };
    const avec = (e: object): Faits => ({ ...JEU, echeances: [...JEU.echeances, { ...paye, ...e }] });
    expect(charge(avec({}), 'urssaf')).toMatchObject({ sansPeriode: 4598, paye: 8356 });
    expect(chargesDeLAnnee(avec({}), 2026, LE).points).toBe(4);
    // Pas encore payé, ou payé une autre année : rien à rattacher en 2026.
    expect(charge(avec({ payeeLe: null }), 'urssaf').sansPeriode).toBe(0);
    expect(charge(avec({ payeeLe: '2025-10-30' }), 'urssaf').sansPeriode).toBe(0);
    // Une régularisation ne règle aucune période, et c'est voulu.
    expect(charge(avec({ obligation: REGULARISATION_URSSAF }), 'urssaf').sansPeriode).toBe(0);
    // Rattaché, il règle son trimestre.
    expect(charge(avec({ periode: '2026-T3' }), 'urssaf')).toMatchObject({ sansPeriode: 0, enRetard: 0 });
  });

  it('reconnaît la CFP absente des montants payés', () => {
    const c = charge(JEU, 'urssaf');
    expect(c.ecart).toBeCloseTo(-83.36, 2);
    expect(c.ecartEstLaCfp).toBe(true);
  });

  it('ne nomme pas la CFP quand l’écart est ailleurs', () => {
    const f: Faits = { ...JEU, echeances: JEU.echeances.map((e) => (e.id === 'ech-urssaf-2026-t2' ? { ...e, montantPaye: euros(5000) } : e)) };
    expect(charge(f, 'urssaf').ecartEstLaCfp).toBe(false);
  });

  it('l’arrondi à l’euro n’est pas un écart', () => {
    const f: Faits = {
      ...JEU,
      echeances: JEU.echeances.map((e) => (e.id === 'ech-urssaf-2026-t1' ? { ...e, montant: euros(2371) } : e.id === 'ech-urssaf-2026-t2' ? { ...e, montant: euros(6068) } : e))
    };
    expect(charge(f, 'urssaf').ecart).toBe(0);
  });
});

describe('l’impôt', () => {
  it('un virement et le prélèvement qu’il finance ne se comptent qu’une fois', () => {
    const f: Faits = {
      ...JEU,
      // Acomptes prélevés sur le compte personnel : aucune ligne du relevé pro ne les porte.
      mouvementsBancaires: JEU.mouvementsBancaires.filter((m) => !m.id.startsWith('mv-ech-impot-acompte'))
        .map((m) => (m.id === 'mv-remuneration-2026-11' ? { ...m, sansContrepartie: 'remuneration' as const, impot: { exercice: 2026, montant: euros(600) } } : m))
    };
    const c = charge(f, 'impot');
    expect(c.paye).toBe(600);
    expect(c.paiements.map((p) => p.cle)).toEqual(['vires', 'solde']);
  });

  it('une fois l’avis payé, l’écart avec le calcul se dit et rien n’est plus attendu', () => {
    const c = charge(JEU, 'impot', 2025);
    expect(c.paiements.every((p) => p.etat === 'paye')).toBe(true);
    expect(Math.round(c.ecart)).toBe(-2034);
  });

  it('sans foyer renseigné, l’impôt se dit non calculé et ne compte pas pour zéro', () => {
    const x = chargesDeLAnnee({ ...JEU, partsFiscales: null }, 2026, LE);
    expect(x.charges.some((c) => c.cle === 'impot')).toBe(false);
    expect(x.nonCalculees.map((n) => n.cle)).toEqual(['impot']);
  });
});

describe('la TVA et la CFE', () => {
  it('le reste de TVA est la provision de la Trésorerie, au centime', () => {
    const c = charge(JEU, 'tva');
    expect(c.prevu - c.paye).toBe(tvaAReverserDe(JEU));
    expect(c.suppose).toContain('2026-007');
  });

  it('un débit du relevé qui ressemble à la CFE la met à confirmer', () => {
    expect(charge(JEU, 'cfe').paiements[0]?.etat).toBe('a_confirmer');
    const sans: Faits = { ...JEU, mouvementsBancaires: JEU.mouvementsBancaires.filter((m) => m.id !== 'mv-cfe-2026') };
    expect(charge(sans, 'cfe').paiements[0]?.etat).toBe('a_venir');
    expect(charge(sans, 'cfe', 2026, le(2026, 12, 20)).paiements[0]?.etat).toBe('en_retard');
  });

  it('l’avis de CFE absent ne se réclame qu’à partir de novembre', () => {
    const f: Faits = { ...JEU, echeances: JEU.echeances.filter((e) => e.nature !== 'cfe') };
    expect(charge(f, 'cfe')?.incomplet).toContain('CFE 2026');
    expect(charge(f, 'cfe', 2026, le(2026, 9, 1))).toBeUndefined();
  });
});

describe('d’ici le 31 décembre', () => {
  it('dit ce que l’attendu ajoute, part par part', () => {
    const s = chargesDeLAnnee(JEU, 2026, LE).suite;
    expect(s === null ? null : [s.attendu, Math.round(s.cotisations), s.tva, Math.round(s.impot ?? 0)]).toEqual([7200, 1858, 1440, 1020]);
  });

  it('une année close n’attend plus rien', () => {
    expect(chargesDeLAnnee(JEU, 2025, LE).suite).toBeNull();
  });
});

it('une année où tout est payé juste n’a aucun point', () => {
  const x = chargesDeLAnnee({
    ...JEU,
    echeances: JEU.echeances.flatMap((e) => (e.periode === '2025-T2' ? [{ ...e, montant: euros(930) }]
      : e.periode === '2025-T3' ? [{ ...e, montant: euros(1080) }] : e.periode === '2025-T4' ? [{ ...e, montant: euros(1440) }]
        : e.exercice === 2025 ? [{ ...e, montant: euros(2674) }] : [e]))
  }, 2025, LE);
  expect(x.points).toBe(0);
  expect(x.enRetard).toBe(0);
});
