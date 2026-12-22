import { describe, expect, it } from 'vitest';
import { mois } from '../types';
import { caAvantTrancheSuivante, detailImpotFoyer, type EntreesImpotFoyer } from './impotDuFoyer.detail';

const BASE: EntreesImpotFoyer = {
  ca: 79680, autresRevenus: 31000, per: 0, pensions: 0, reductions: 0, credits: 0, parts: 2, impositionCommune: true
};
const M = mois('2026-12');
const detail = (e: Partial<EntreesImpotFoyer> = {}, m = M) => {
  const r = detailImpotFoyer({ ...BASE, ...e }, m, 'BNC');
  if (r.statut === 'refuse') throw new Error(r.motif);
  return r.valeur;
};

describe('l’impôt du foyer, ligne à ligne', () => {
  it('rend les nombres de la planche', () => {
    const d = detail();
    expect(Math.round(d.imposable)).toBe(83589);
    expect(d.marches.map((x) => [x.taux, Math.round(x.revenu), Math.round(x.impot)]))
      .toEqual([[0, 23200, 0], [0.11, 35958, 3955], [0.3, 24431, 7329]]);
    expect(Math.round(d.impot)).toBe(11285);
    expect(d.tauxMoyen).toBeCloseTo(0.135, 3);
  });

  /* L'écran additionne ce qu'il montre : une ligne oubliée ferait un total que
     rien n'explique. */
  it('ses lignes font toujours son total', () => {
    for (const ca of [0, 5000, 20000, 45000, 90000, 250000]) for (const parts of [1, 1.5, 2, 3, 4]) {
      for (const impositionCommune of [true, false, null]) for (const reductions of [0, 900]) {
        const d = detail({ ca, parts, impositionCommune, reductions, credits: 200, autresRevenus: 12000 });
        const somme = d.marches.reduce((t, x) => t + x.impot, 0) + d.quotientPlafonne - d.decote - d.reductions - d.credits;
        expect(somme).toBeCloseTo(d.impot, 1);
      }
    }
  });

  it('rajoute les versements PER au revenu fiscal de référence, pas les pensions', () => {
    expect(Math.round(detail({ per: 3000, pensions: 1000 }).revenuFiscalDeReference)).toBe(82589);
  });

  it('dit quand la situation, non renseignée, change le montant', () => {
    expect(detail({ ca: 20000, autresRevenus: 28000, impositionCommune: null }).situationDecisive).toBe(true);
    expect(detail({ parts: 1, impositionCommune: null }).situationDecisive).toBe(false);
  });

  it('est une hypothèse tant que le barème de l’année n’est pas publié', () => {
    expect(detailImpotFoyer(BASE, M, 'BNC').statut).toBe('hypothese');
    expect(detailImpotFoyer(BASE, mois('2025-12'), 'BNC').statut).toBe('publie');
    expect(detailImpotFoyer(BASE, mois('2015-12'), 'BNC').statut).toBe('refuse');
  });
});

describe('le chiffre d’affaires qui reste avant la tranche du dessus', () => {
  it('compte l’abattement : 129 644 € avant 41 %', () => {
    const a = caAvantTrancheSuivante(BASE, M, 'BNC');
    expect([Math.round(a?.ca ?? 0), a?.taux]).toEqual([129644, 0.41]);
  });

  /* Le seuil lu × les parts dirait 149 154 ; plafonné, le foyer est taxé sur
     une part et y arrive à 84 577 €. */
  it('suit le plafonnement du quotient, pas le seuil multiplié par les parts', () => {
    const a = caAvantTrancheSuivante({ ...BASE, ca: 0, autresRevenus: 80000, impositionCommune: false }, M, 'BNC');
    expect(a?.taux).toBe(0.41);
    expect(Math.abs((a?.ca ?? 0) * 0.66 - 4577)).toBeLessThan(2);
  });

  it('se tait dans la dernière tranche', () => {
    expect(caAvantTrancheSuivante({ ...BASE, autresRevenus: 500000 }, M, 'BNC')).toBeNull();
  });
});
