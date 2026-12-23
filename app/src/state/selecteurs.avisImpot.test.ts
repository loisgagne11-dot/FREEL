import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { type Faits, faitsVides } from './schema';
import { avisAComparer, comparaisonAvis, erreurCase5HY, origineDesPrelevements, prelevementAnormal } from './selecteurs.avisImpot';
import { motifRefusExterieur } from './schema.exterieur';

/** 40 000 € encaissés en 2025, seul, une part : 26 400 € de bénéfice. Valeurs factices. */
const faits = (plus: Partial<Faits> = {}): Faits => ({
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-02') },
  recettes: [{ id: 'r', clientNom: 'Studio Démo', libelle: '', numero: '2025-001', montant: euros(40000), emiseLe: dateISO('2025-06-01'), encaisseeLe: dateISO('2025-06-30') }] as unknown as Faits['recettes'],
  partsFiscales: 1, impositionCommune: false, autresRevenusFoyer: euros(0), versementPerDeductible: euros(0),
  pensionsAlimentaires: euros(0), reductionsImpot: euros(0), creditsImpot: euros(0), ...plus
});
const avec = (impot: number, sociaux: number, plus: Partial<Faits> = {}) =>
  comparaisonAvis(faits({ avisImpot: [{ annee: 2025, impot: euros(impot), prelevementsSociaux: euros(sociaux) }], ...plus }), 2025);

describe('l’avis d’impôt comparé', () => {
  it('la case 5HY remplie coûte 18,6 % du bénéfice après abattement', () => {
    expect(erreurCase5HY(faits(), 2025)).toEqual({ benefice: 26400, taux: 0.186, cout: 4910 });
  });

  it('reconnaît des contributions réclamées une seconde fois', () => {
    expect(avec(1468, 4910).origine).toBe('case_5hy');
  });

  it('aucun prélèvement social est le cas normal', () => {
    expect(avec(1468, 0).origine).toBe('aucun');
  });

  it('n’accuse pas des loyers ou des placements', () => {
    expect(avec(1468, 600).origine).toBe('autre');
  });

  it('voit l’erreur même quand des placements s’y ajoutent', () => {
    expect(avec(1468, 5510).origine).toBe('dont_case_5hy');
  });

  it('sans recette connue, ne sait rien dire de la case', () => {
    expect(origineDesPrelevements(4910, null)).toBe('autre');
  });

  it('compare l’impôt du foyer entier, salaire compris', () => {
    const seul = avec(1468, 0).impotCalcule;
    expect(seul).toBe(1468);
    expect(avec(1468, 0, { autresRevenusFoyer: euros(20000) }).impotCalcule).toBe(7024);
  });

  it('sans foyer renseigné, s’abstient sur l’impôt et garde le contrôle des prélèvements', () => {
    const c = avec(1468, 4910, { partsFiscales: null });
    expect(c.impotCalcule).toBeNull();
    expect(c.origine).toBe('case_5hy');
  });

  it('la réclamation reste ouverte jusqu’à la fin de la deuxième année après l’avis', () => {
    expect(avec(0, 0).reclamerJusquEn).toBe(2028);
  });
});

describe('le rappel et le signal', () => {
  it('se rappelle d’août à décembre, tant que l’avis n’est pas recopié', () => {
    expect(avisAComparer(faits(), dateISO('2026-07-31'))).toBeNull();
    expect(avisAComparer(faits(), dateISO('2026-08-01'))).toBe(2025);
    expect(avisAComparer(faits({ avisImpot: [{ annee: 2025, impot: euros(0), prelevementsSociaux: euros(0) }] }), dateISO('2026-09-01'))).toBeNull();
    expect(avisAComparer(faitsVides(), dateISO('2026-09-01'))).toBeNull();
  });

  it('un prélèvement quatre fois plus élevé est anormal, un petit écart non', () => {
    expect(prelevementAnormal(1595, 367)).toBe(true);
    expect(prelevementAnormal(400, 367)).toBe(false);
    expect(prelevementAnormal(1200, 1000)).toBe(false);
    expect(prelevementAnormal(90, 20)).toBe(false);
    expect(prelevementAnormal(500, 0)).toBe(false);
  });
});

describe('un avis venu d’un fichier', () => {
  it('refuse un montant en texte, ou deux avis pour la même année', () => {
    const a = { annee: 2025, impot: 10, prelevementsSociaux: 0 };
    expect(motifRefusExterieur({ ...faitsVides(), avisImpot: [a] })).toBeNull();
    expect(motifRefusExterieur({ ...faitsVides(), avisImpot: [{ ...a, impot: '10' }] })).toMatch(/avis d’impôt/u);
    expect(motifRefusExterieur({ ...faitsVides(), avisImpot: [a, a] })).toMatch(/avis d’impôt/u);
  });
});
