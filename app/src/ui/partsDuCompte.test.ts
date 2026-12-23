import { describe, expect, it } from 'vitest';
import { euros } from '../domain/types';
import type { Faits } from '../state/schema';
import { jeuAu, le } from '../test/jeu-d-essai';
import { beneficeNetDeLAnnee } from '../state/selecteurs.analyse';
import { moisConnus } from '../state/selecteurs.moisParMois';
import { etatPilote } from '../state/selecteurs.pilote';
import type { DateISO } from '../domain/types';
import { type PartDuCompte, compositionAToi, compositionDeLaProvision, enRetard } from './partsDuCompte';

const LE_30 = le(2026, 11, 30);
const au30 = (): Faits => jeuAu('2026-11-30' as DateISO);
/** Le virement de novembre comprend 600 € d'impôt, comme sur la planche. */
const avecImpot = (): Faits => ({
  ...au30(),
  mouvementsBancaires: au30().mouvementsBancaires.map((m) =>
    (m.id === 'mv-remuneration-2026-11' ? { ...m, impot: { montant: euros(600), exercice: 2026 } } : m))
});
const somme = (l: readonly { readonly montant: number }[]): number => l.reduce((t, x) => t + x.montant, 0);
/** Ce que l'écran montre : le calcul, moins ce qui est payé quand c'est retiré. */
const retombe = (c: PartDuCompte): number => somme(c.calcul) - (c.paye.retire ? somme(c.paye.lignes) : 0);

describe('de quoi chaque provision est faite', () => {
  it.each(['impot', 'urssaf', 'tva', 'cfe'] as const)('%s : les lignes retombent sur le total de l’anneau', (cle) => {
    const f = avecImpot();
    const c = compositionDeLaProvision(f, cle, LE_30);
    const v = etatPilote(f, f.echeances, LE_30).provisionsParNature;
    expect(c.total).toBeCloseTo(cle === 'urssaf' ? v.urssaf + v.cfp : v[cle], 2);
    expect(c.total).toBeGreaterThan(100);
    expect(retombe(c)).toBeCloseTo(c.total, 2);
    // Aucun « écart de calcul » : chaque euro a son nom.
    expect(c.calcul.some((l) => /[ÉE]cart|Crédit|Payé en plus/u.test(l.nom))).toBe(false);
  });

  /* « On est bien d'accord qu'il y a une prise en compte de tout ce que j'ai
     déclaré comme payé ? » (propriétaire, 22/12) */
  it('retire de l’impôt les prélèvements et le virement fait pour lui, une seule fois', () => {
    const sans = compositionDeLaProvision(au30(), 'impot', LE_30);
    const avec = compositionDeLaProvision(avecImpot(), 'impot', LE_30);
    expect(sans.total - avec.total).toBeCloseTo(600, 2);
    expect(avec.paye.lignes[0]).toMatchObject({ nom: 'Viré à ton compte perso pour l’impôt', montant: 600 });
    expect(avec.paye.lignes.filter((l) => l.nom.startsWith('Prélèvement'))).toHaveLength(sans.paye.lignes.length);
  });

  it('l’URSSAF : la période en retard d’abord, son geste, et ce qui est déjà payé', () => {
    const c = compositionDeLaProvision(au30(), 'urssaf', LE_30);
    expect(c.calcul[0]).toMatchObject({ retard: true, note: 'limite 31 octobre' });
    expect(c.aDeclarer?.id).toBe('2026-T3');
    expect(c.paye.retire).toBe(false);
    expect(c.paye.lignes.map((l) => Math.round(l.montant))).toEqual([6021, 2335, 1417]);
  });

  /* Le T3 payé sans passer par « C'est déclaré » restait provisionné, et la
     carte invitait encore à le déclarer (lot 89). */
  it('l’URSSAF : un trimestre payé sans être déclaré sort du calcul et passe en payé', () => {
    const f = au30();
    const avant = compositionDeLaProvision(f, 'urssaf', LE_30);
    const modele = f.echeances.find((e) => e.nature === 'urssaf' && e.payeeLe !== null);
    if (modele === undefined) throw new Error('le jeu d’essai n’a plus d’appel URSSAF payé');
    const paye: Faits = { ...f, echeances: [...f.echeances, {
      ...modele, id: 'urssaf-t3', periode: '2026-T3', montant: euros(1000), montantPaye: null, payeeLe: '2026-11-05' as DateISO
    }] };
    const c = compositionDeLaProvision(paye, 'urssaf', LE_30);
    expect(c.aDeclarer).toBeNull();
    expect(c.calcul.some((l) => l.retard)).toBe(false);
    expect(avant.total - c.total).toBeCloseTo(avant.calcul[0]?.montant ?? 0, 2);
    expect(retombe(c)).toBeCloseTo(c.total, 2);
    expect(c.paye.lignes.some((l) => l.montant === 1000)).toBe(true);
  });

  it('la TVA dit celle qui est à ta charge, à vérifier', () => {
    const c = compositionDeLaProvision(au30(), 'tva', LE_30);
    expect(c.calcul.find((l) => l.aVerifier)).toMatchObject({ nom: 'TVA de 2 factures payées sans TVA', montant: 2000 });
  });

  it('range du plus grand au plus petit', () => {
    for (const cle of ['impot', 'urssaf', 'tva'] as const) {
      const m = compositionDeLaProvision(avecImpot(), cle, LE_30).calcul.map((l) => Math.abs(l.montant));
      expect(m).toEqual([...m].sort((a, b) => b - a));
    }
  });
});

describe('de quoi « à toi » est fait', () => {
  it('retombe sur « à toi », et le bénéfice net est celui de l’Analyse', () => {
    const f = au30();
    const b = beneficeNetDeLAnnee(f, 2026, LE_30);
    if (b.statut === 'refuse') throw new Error(b.motif);
    const analyse = b.valeur.composition.benefice;
    const lignes = compositionAToi(moisConnus(f, 2026, LE_30), 2026, analyse);
    expect(somme(lignes)).toBeCloseTo(etatPilote(f, f.echeances, LE_30).tresorerie.dispo, 2);
    expect(lignes[0]).toMatchObject({ nom: 'Bénéfice après impôt depuis janvier', note: 'le même que dans l’Analyse', montant: analyse });
  });
  it('se tait sans aucun mois connu', () => expect(compositionAToi([null], 2026, null)).toEqual([]));
});

describe('« en retard »', () => {
  const dette = [{ nature: 'cfp', le: '2026-10-31' as DateISO, montant: 12 }];
  it('la formation se lit avec l’URSSAF', () => expect(enRetard(dette, 'urssaf', '2026-11-30' as DateISO)).toBe(true));
  it('le jour de la limite n’est pas un retard', () => expect(enRetard(dette, 'urssaf', '2026-10-31' as DateISO)).toBe(false));
});
