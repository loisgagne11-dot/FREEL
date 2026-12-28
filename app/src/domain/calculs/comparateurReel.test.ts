import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../types';
import { anneesOuvertesAuReel, comparerMicroEtReel, type EntreesComparateurReel } from './comparateurReel';

const BASE: EntreesComparateurReel = {
  annee: 2026, recettes: euros(60_000), frais: euros(6_000), cfe: euros(500), type: 'BNC', caisse: 'ssi',
  sousAcre: false, debutActivite: null, versementLiberatoire: false,
  foyer: { parts: 1, autresRevenus: euros(0), impositionCommune: false },
  foyerManquant: [], recettesN1: null, recettesN2: null
};

function comparer(e: Partial<EntreesComparateurReel> = {}) {
  const r = comparerMicroEtReel({ ...BASE, ...e });
  if (r.statut === 'refuse') throw new Error(r.motif);
  return r;
}

describe('micro-BNC ou déclaration contrôlée', () => {
  /**
   * L'heuristique « le réel gagne au-delà de 34 % de frais » oublie que le
   * réel change aussi les cotisations, et que le bénéfice se diminue des
   * cotisations et de la CSG déductible. Sur 60 000 € de recettes, le réel
   * l'emporte dès environ 7 700 € de frais — 13 %, pas 34 %.
   */
  it('trouve un point d’équilibre des frais bien sous l’abattement de 34 %', () => {
    const eq = comparer().valeur.fraisDEquilibre;
    expect(eq).not.toBeNull();
    expect(eq ?? Infinity).toBeLessThan(60_000 * 0.34);
    expect(eq).toBeGreaterThanOrEqual(7_682);
    expect(eq).toBeLessThanOrEqual(7_684);
  });

  it('déduit du bénéfice imposable les cotisations et la CSG déductible', () => {
    const { reel } = comparer().valeur;
    expect(reel.revenuProfessionnel).toBe(53_500);
    expect(reel.beneficeImposable).toBeCloseTo(53_500 - reel.detail.cotisations - reel.detail.csgDeductible, 2);
  });

  it('dit l’écart dans le sens de la question : positif quand le réel laisse plus', () => {
    const peu = comparer().valeur;
    expect(peu.ecart).toBeLessThan(0);
    const beaucoup = comparer({ frais: euros(15_000) }).valeur;
    expect(beaucoup.ecart).toBeGreaterThan(0);
    expect(beaucoup.ecart).toBeCloseTo(beaucoup.reel.reste - beaucoup.micro.reste, 2);
  });

  it('ne déduit la CFE qu’au réel', () => {
    const sans = comparer({ cfe: euros(0) }).valeur;
    const avec = comparer({ cfe: euros(1_000) }).valeur;
    expect(sans.micro.reste - avec.micro.reste).toBeCloseTo(1_000, 2);
    expect(sans.reel.reste - avec.reel.reste).toBeLessThan(1_000);
  });

  it('à recettes nulles : le micro ne coûte rien, le réel ses minima', () => {
    const c = comparer({ recettes: euros(0), frais: euros(0), cfe: euros(0) }).valeur;
    expect(c.micro.prelevements).toBe(0);
    expect(c.reel.prelevements).toBeGreaterThan(1_000);
  });

  it('prend le versement libératoire pour l’impôt du micro quand il est choisi', () => {
    const c = comparer({ versementLiberatoire: true }).valeur;
    expect(c.micro.impot).toBeCloseTo(60_000 * 0.022, 2);
  });

  it('est une hypothèse, comme le barème des indépendants qu’il lit', () => {
    expect(comparer().statut).toBe('hypothese');
  });

  it('refuse une activité commerciale, l’ACRE et la Cipav', () => {
    expect(comparerMicroEtReel({ ...BASE, type: 'BIC_service' }).statut).toBe('refuse');
    expect(comparerMicroEtReel({ ...BASE, sousAcre: true }).statut).toBe('refuse');
    expect(comparerMicroEtReel({ ...BASE, caisse: 'cipav' }).statut).toBe('refuse');
  });

  /** Décision du propriétaire (6/12) : foyer incomplet au barème, le calcul s'abstient — ici aussi, VL compris. */
  it('s’abstient quand le foyer fiscal est incomplet, même sous versement libératoire', () => {
    const r = comparerMicroEtReel({ ...BASE, versementLiberatoire: true, foyerManquant: ['parts du foyer'] });
    expect(r.statut).toBe('refuse');
    if (r.statut === 'refuse') expect(r.motif).toMatch(/À compléter : parts du foyer/);
  });

  it('ne compare pas quand deux années au-dessus du plafond imposent le réel', () => {
    expect(comparerMicroEtReel({ ...BASE, recettesN1: euros(90_000), recettesN2: euros(90_000) }).statut).toBe('refuse');
    // Une seule année au-dessus : le micro reste ouvert.
    expect(comparerMicroEtReel({ ...BASE, recettesN1: euros(90_000), recettesN2: euros(50_000) }).statut).not.toBe('refuse');
    // 80 000 € passent le seuil de 2024 et de 2025, pas celui de 2026, qui seul décide de 2026.
    expect(comparerMicroEtReel({ ...BASE, recettesN1: euros(80_000), recettesN2: euros(80_000) }).statut).not.toBe('refuse');
  });

  it('avertit, sans refuser, quand les recettes de l’année passent le plafond', () => {
    expect(comparer({ recettes: euros(90_000), frais: euros(9_000) }).valeur.depasseLePlafond).toBe(true);
    expect(comparer().valeur.depasseLePlafond).toBe(false);
  });
});

describe('les exercices dont l’option est ouverte', () => {
  it('deux de janvier à mai, un seul ensuite', () => {
    // L'année passée d'abord : c'est elle qui périme au dépôt de mai.
    expect(anneesOuvertesAuReel(dateISO('2027-02-10'))).toEqual([2026, 2027]);
    // Publié : 2026 se ferme le 20 mai 2027, au jour près.
    expect(anneesOuvertesAuReel(dateISO('2027-05-20'))).toEqual([2026, 2027]);
    expect(anneesOuvertesAuReel(dateISO('2027-05-21'))).toEqual([2027]);
    // Pas encore publié pour 2027 : mai 2028 entier est compté ouvert.
    expect(anneesOuvertesAuReel(dateISO('2028-05-31'))).toEqual([2027, 2028]);
    expect(anneesOuvertesAuReel(dateISO('2028-06-01'))).toEqual([2028]);
    expect(anneesOuvertesAuReel(dateISO('2026-12-06'))).toEqual([2026]);
  });
});
