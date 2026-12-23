import { beforeEach, describe, expect, it } from 'vitest';
import { euros } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import { definirFoyerFiscal } from './ecritures.foyer';
import { type Faits, type FoyerDeLAnnee, faitsVides } from './schema';
import { completerFaits } from './schema.migrations';
import { motifRefusExterieur } from './schema.exterieur';
import { chargesDeLAnnee } from './selecteurs.analyse.charges';
import { foyerDe, retenuEnTropDe } from './selecteurs.foyer';
import { impotAProvisionnerDe } from './selecteurs.impotCalendrier';
import { provisionIrDe } from './selecteurs.pilote';
import { ecrireFaits, useFaits } from './store';

const e = euros;
const vide = {
  partsFiscales: null, impositionCommune: null, autresRevenusFoyer: null, impotRetenu: null,
  versementPerDeductible: null, pensionsAlimentaires: null, reductionsImpot: null, creditsImpot: null
};
const en2025: FoyerDeLAnnee = { ...vide, annee: 2025, partsFiscales: 1.5, impositionCommune: false, autresRevenusFoyer: e(9000), versementPerDeductible: e(500) };
const dossier: Faits = {
  ...faitsVides(), foyerAnnee: 2026, partsFiscales: 1, impositionCommune: false, autresRevenusFoyer: e(0),
  versementPerDeductible: e(3000), pensionsAlimentaires: e(0), reductionsImpot: e(100), creditsImpot: e(50), foyersParAnnee: [en2025]
};

describe('foyerDe : chaque année a son foyer (décision 70)', () => {
  it('2025 garde ses parts et son salaire quand 2026 n’en a plus', () => {
    expect(foyerDe(dossier, 2025)).toMatchObject({ partsFiscales: 1.5, autresRevenusFoyer: 9000, versementPerDeductible: 500 });
    expect(foyerDe(dossier, 2026)).toMatchObject({ partsFiscales: 1, autresRevenusFoyer: 0, versementPerDeductible: 3000, reprisDe: null });
  });

  it('une année sans réponse reprend parts, situation et revenus de la plus proche, mais rien qui baisse l’impôt', () => {
    expect(foyerDe(dossier, 2027)).toMatchObject({
      partsFiscales: 1, impositionCommune: false, autresRevenusFoyer: 0, reprisDe: 2026,
      versementPerDeductible: 0, reductionsImpot: 0, creditsImpot: 0, impotRetenu: null
    });
    expect(foyerDe(dossier, 2024)).toMatchObject({ partsFiscales: 1.5, autresRevenusFoyer: 9000, reprisDe: 2025 });
  });

  it('sans année notée, les réponses valent pour toutes, comme avant', () => {
    const { foyerAnnee: _a, foyersParAnnee: _b, ...sans } = dossier;
    expect(foyerDe(sans, 2024)).toMatchObject({ versementPerDeductible: 3000, reprisDe: null });
  });

  it('jamais répondu : tout reste « pas renseigné », jamais zéro', () => {
    expect(foyerDe(faitsVides(), 2026)).toEqual({ ...vide, reprisDe: null });
  });
});

describe('retenuEnTropDe : seul l’excédent paie l’impôt de l’activité', () => {
  const salaire = (retenu: number): Faits => ({ ...dossier, autresRevenusFoyer: e(20_000), versementPerDeductible: e(0), reductionsImpot: e(0), creditsImpot: e(0), impotRetenu: e(retenu) });

  it('une retenue qui couvre juste l’impôt du salaire ne baisse rien', () => {
    expect(retenuEnTropDe(salaire(300), 2026)).toBe(0);
  });
  it('au-delà, chaque euro de plus compte, et un seul', () => {
    const a = retenuEnTropDe(salaire(3000), 2026);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(3000);
    expect(retenuEnTropDe(salaire(3500), 2026) - a).toBeCloseTo(500, 2);
  });
  it('sans autre revenu, toute la retenue compte', () => {
    expect(retenuEnTropDe({ ...dossier, impotRetenu: e(400) }, 2026)).toBe(400);
  });

  it('baisse la provision du même montant, et l’Analyse montre la ligne et le même reste', () => {
    const avec: Faits = { ...chargerJeu(), impotRetenu: e(100), autresRevenusFoyer: e(0) };
    const sans: Faits = { ...avec, impotRetenu: null };
    const quand = le(2026, 12, 15);
    const provision = (f: Faits): number => {
      const r = provisionIrDe(f, quand);
      return r === null || r.statut === 'refuse' ? Number.NaN : r.valeur.resteAProvisionner;
    };
    expect(provision(sans) - provision(avec)).toBeCloseTo(100, 2);
    const impot = (f: Faits) => chargesDeLAnnee(f, 2026, quand).charges.find((c) => c.cle === 'impot');
    expect(impot(avec)?.paiements.find((p) => p.cle === 'retenu')?.paye).toBe(100);
    expect(impot(sans)?.paiements.some((p) => p.cle === 'retenu')).toBe(false);
    expect(impot(avec)?.prevu).toBe(impot(sans)?.prevu);
    // Le détail mois par mois retranche la même somme : sinon son total contredirait la provision.
    expect((impotAProvisionnerDe(avec, quand)?.preleve ?? 0) - (impotAProvisionnerDe(sans, quand)?.preleve ?? 0)).toBeCloseTo(100, 2);
  });
});

describe('definirFoyerFiscal : écrire dans une année ne touche pas les autres', () => {
  beforeEach(() => ecrireFaits(dossier));

  it('corriger 2025 laisse 2026', () => {
    definirFoyerFiscal(2025, { autresRevenusFoyer: e(8000) });
    const { faits } = useFaits.getState();
    expect(foyerDe(faits, 2025).autresRevenusFoyer).toBe(8000);
    expect(foyerDe(faits, 2025).partsFiscales).toBe(1.5);
    expect(faits.autresRevenusFoyer).toBe(0);
  });
  it('ouvrir 2027 ajoute une année, et elle seule', () => {
    definirFoyerFiscal(2027, { impotRetenu: e(10) });
    const { faits } = useFaits.getState();
    expect(faits.foyersParAnnee?.map((f) => f.annee)).toEqual([2025, 2027]);
    expect(faits.impotRetenu ?? null).toBeNull();
  });
});

describe('schéma 49 → 50 : le foyer prend une année', () => {
  it('les réponses deviennent celles de 2026, et les années de l’ancienne application reviennent', () => {
    const lu = completerFaits({ version: 49, partsFiscales: 1, autresRevenusFoyer: 0, configImpotBrute: { '2025': { parts: 1.5, autresRevenus: 9000, perAnnuel: 0 }, '2026': { parts: 1 } } });
    expect(lu.foyerAnnee).toBe(2026);
    expect(lu.foyersParAnnee).toEqual([{ ...vide, annee: 2025, partsFiscales: 1.5, autresRevenusFoyer: 9000, versementPerDeductible: 0 }]);
  });
  it('un foyer jamais rempli ne reçoit pas d’année', () => {
    expect(completerFaits({ version: 49 }).foyerAnnee).toBeUndefined();
  });
  it('un fichier qui porte deux foyers pour la même année est refusé', () => {
    expect(motifRefusExterieur({ ...dossier })).toBeNull();
    expect(motifRefusExterieur({ ...dossier, foyersParAnnee: [en2025, en2025] })).toMatch(/foyer fiscal/);
    expect(motifRefusExterieur({ ...dossier, foyersParAnnee: [{ ...en2025, annee: 2026 }] })).toMatch(/foyer fiscal/);
    expect(motifRefusExterieur({ ...dossier, foyersParAnnee: [{ ...en2025, autresRevenusFoyer: 'x' }] })).toMatch(/foyer fiscal/);
  });
});
