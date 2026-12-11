import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../types';
import { type AcompteVerse, type CasesDeDeclaration, aLEuro, casesDeDeclaration } from './casesDeDeclaration';
import { type PieceAutoliquidee, type PieceCollectee, dossierTva } from './dossierTva';

const enc = (id: string, le: string, ht: number, tva: number | null): PieceCollectee => ({
  id, numero: `F-${id}`, clientNom: 'Client fictif', encaisseeLe: dateISO(le), montantHt: euros(ht),
  tva: tva === null ? null : euros(tva),
  ventilation: tva === null ? null : [{ taux: 0.2, base: euros(ht), tva: euros(tva) }]
});
const auto = (id: string, base: number, regime: 'franchise' | 'assujetti' = 'assujetti', provenance: 'ue' | 'hors_ue' = 'hors_ue'): PieceAutoliquidee => ({
  id, libelle: 'Abonnement', fournisseur: 'Éditeur fictif', provenance, payeeLe: dateISO('2026-05-10'),
  baseHt: euros(base), tvaDue: euros(base * 0.2), regime
});

function cases(
  { encaissements = [], achats = 0, autos = [], refus = null, acomptes = [], sorte = 'ca12' as const }: {
    encaissements?: PieceCollectee[]; achats?: number; autos?: PieceAutoliquidee[]; refus?: string | null;
    acomptes?: AcompteVerse[]; sorte?: 'ca12' | 'ca3';
  } = {}
): CasesDeDeclaration {
  const d = dossierTva({
    du: dateISO('2026-01-01'), au: dateISO('2026-12-31'), encaissements,
    achats: achats > 0 ? [{ id: 'a', libelle: 'Écran', payeeLe: dateISO('2026-04-02'), montantTtc: euros(achats * 6), tvaRecuperable: euros(achats) }] : [],
    autoliquidations: autos
  });
  return casesDeDeclaration({ sorte, dossier: d, refus, acomptes, verifieLe: dateISO('2026-12-11'), depuis: mois('2026-12') });
}
const val = (c: CasesDeDeclaration, cases: string, rang = 0) => {
  const l = c.groupes.flatMap((g) => g.cases).filter((x) => x.cases === cases)[rang];
  return l?.valeur.statut === 'refuse' ? '◇' : l?.valeur.valeur;
};
const ligne = (c: CasesDeDeclaration, cases: string) => c.groupes.flatMap((g) => g.cases).find((x) => x.cases === cases);

describe('arrondi à l’euro (notice 3310-CA3 2026, cadre B)', () => {
  /* « Fractions inférieures à 0,50 négligées, supérieures ou égales comptées pour 1. » */
  it('compte 0,50 pour 1 et néglige 0,49, même quand le flottant tombe juste en dessous', () => {
    expect(aLEuro(1540.5)).toBe(1541);
    expect(aLEuro(1540.49)).toBe(1540);
    expect(aLEuro(0.1 + 0.2 + 1540.2)).toBe(1541); // 1540,5000000000002
    expect(aLEuro(1540.4999999999998)).toBe(1541); // 1540,50 au centime
  });

  /* Les totaux se font sur les cases arrondies : c'est ce que l'utilisateur
     recopie et ce que le formulaire additionne. */
  it('fait les totaux sur les cases arrondies, pas sur les montants exacts', () => {
    const c = cases({ encaissements: [enc('1', '2026-03-01', 2.5, 0.5)], autos: [auto('x', 2.5)] });
    // 5A taxe : 0,50 → 1 ; AC taxe : 0,50 → 1 ; 16 = 2, pas aLEuro(1,00) = 1.
    expect(val(c, '5A', 1)).toBe(1);
    expect(val(c, 'AC', 1)).toBe(1);
    expect(val(c, '16 · 19')).toBe(2);
  });
});

describe('la CA12, case par case', () => {
  it('reporte la base et la taxe en 5A, l’autoliquidée en AC et en 20, et le solde en 56', () => {
    const c = cases({
      encaissements: [enc('1', '2026-03-18', 38_400, 7680)], achats: 190, autos: [auto('x', 600)],
      acomptes: [{ mois: 7, attendu: 1540, paye: 1540 }, { mois: 12, attendu: 1120, paye: null }]
    });
    expect(val(c, '5A', 0)).toBe(38_400);
    expect(val(c, '5A', 1)).toBe(7680);
    expect([val(c, 'AC', 0), val(c, 'AC', 1)]).toEqual([600, 120]);
    expect(val(c, '16 · 19')).toBe(7800);
    expect(val(c, '20')).toBe(310);
    expect(val(c, '28')).toBe(7490);
    expect(val(c, '30')).toBe(2660);
    expect(val(c, '33 · 54 · 56')).toBe(4830);
    expect(val(c, '57')).toBe(7490);
    expect(c.aPayer).toMatchObject({ valeur: 4830 });
  });

  /* Une autoliquidation payée en franchise se déclare sur sa propre CA3 : la
     mettre en AC ferait déclarer deux fois la même taxe. */
  it('ne met en AC que les achats payés en régime de TVA', () => {
    const c = cases({ encaissements: [enc('1', '2026-03-18', 1000, 200)], autos: [auto('x', 100, 'franchise')] });
    expect(ligne(c, 'AC')).toBeUndefined();
    expect(val(c, '16 · 19')).toBe(200);
  });

  /* Lot 67 : une TVA inconnue n'est pas nulle. Tout ce qui découle de 5A se tait. */
  it('propage le refus de 5A à 16, 28, 56 et 57', () => {
    const c = cases({ encaissements: [enc('1', '2026-03-18', 1000, 200)], refus: 'F-7 n’a pas de TVA connue.' });
    for (const k of ['5A', '16 · 19', '28', '33 · 54 · 56', '57']) expect(val(c, k)).toBe('◇');
    expect(c.aPayer.statut).toBe('refuse');
    expect(c.baseAcomptes?.statut).toBe('refuse');
    expect(val(c, '20')).toBe(0);
  });

  /* « Ne jamais indiquer de sommes négatives » : un crédit va sur sa case. */
  it('ne porte jamais un 28 ou un 56 négatif, et dit le crédit', () => {
    const c = cases({ encaissements: [enc('1', '2026-03-18', 100, 20)], achats: 50 });
    expect(val(c, '28')).toBe(0);
    expect(ligne(c, '28')?.doute).toMatch(/Crédit de TVA de 30/u);
    const e = cases({ encaissements: [enc('1', '2026-03-18', 1000, 200)], acomptes: [{ mois: 7, attendu: 550, paye: 550 }] });
    expect(val(e, '33 · 54 · 56')).toBe(0);
    expect(ligne(e, '33 · 54 · 56')?.doute).toMatch(/excédent/u);
  });
});

describe('la case 30, acomptes payés et restant dus', () => {
  const base = { encaissements: [enc('1', '2026-03-18', 50_000, 10_000)] };

  it('additionne le payé et l’attendu non payé', () => {
    const c = cases({ ...base, acomptes: [{ mois: 7, attendu: 1100, paye: 1100 }, { mois: 12, attendu: 800, paye: null }] });
    expect(val(c, '30')).toBe(1900);
    expect(ligne(c, '30')?.doute).toBeUndefined();
  });

  /* Planche validée (décision 33) : un paiement qui diffère de l'acompte peut
     mêler le solde de l'an passé. On garde l'acompte calculé, chiffre debout,
     et on le dit — sans refuser, sans ventiler. */
  it('garde l’acompte calculé quand le paiement diffère, et le signale sans refuser', () => {
    const c = cases({ ...base, acomptes: [{ mois: 7, attendu: 1540, paye: 2900 }, { mois: 12, attendu: 1120, paye: null }] });
    expect(val(c, '30')).toBe(2660);
    expect(ligne(c, '30')?.doute).toMatch(/2 900/u);
    expect(ligne(c, '33 · 54 · 56')?.doute).toMatch(/case 30/u);
    expect(c.aPayer.statut).toBe('hypothese');
  });

  /* Sous 1 000 € de base, aucun acompte : seul ce qui a été payé compte. */
  it('ne compte sous la dispense que ce qui a été payé', () => {
    const rien = cases({ ...base, acomptes: [{ mois: 7, attendu: 549, paye: null }, { mois: 12, attendu: 399, paye: null }] });
    expect(val(rien, '30')).toBe(0);
    const paye = cases({ ...base, acomptes: [{ mois: 7, attendu: 549, paye: 300 }, { mois: 12, attendu: 399, paye: null }] });
    expect(val(paye, '30')).toBe(300);
  });

  /* Le cas du propriétaire : la TVA de l'année du passage ne se calcule pas
     (lot 67), l'acompte de l'année suivante non plus, et le paiement de
     juillet peut porter le solde. Le payé entre, mais pas sans réserve. */
  it('garde le payé sans base connue, en le disant douteux', () => {
    const c = cases({ ...base, acomptes: [{ mois: 7, attendu: null, paye: 2900 }, { mois: 12, attendu: null, paye: null }] });
    expect(val(c, '30')).toBe('◇');
    const seul = cases({ ...base, acomptes: [{ mois: 7, attendu: null, paye: 2900 }] });
    expect(val(seul, '30')).toBe(2900);
    expect(ligne(seul, '30')?.doute).toMatch(/rien ne dit que ton paiement de 2\u00a0900/u);
  });

  it('se tait quand l’acompte dû ne se calcule pas et n’est pas payé', () => {
    const c = cases({ ...base, acomptes: [{ mois: 7, attendu: null, paye: null }] });
    expect(val(c, '30')).toBe('◇');
    expect(val(c, '33 · 54 · 56')).toBe('◇');
    expect(val(c, '57')).toBe(10_000);
  });
});

describe('la CA3', () => {
  /* Notice 3310-CA3 2026, ligne A3 : « prestataire non établi en France […]
     articles 259-1° et 283-2 » — Union ou non. L'application les séparait. */
  it('met en A3 tous les services achetés hors de France, Union ou non', () => {
    const c = cases({ sorte: 'ca3', encaissements: [enc('1', '2026-03-18', 1000, 200)], autos: [auto('u', 100, 'assujetti', 'ue'), auto('h', 50)] });
    expect(val(c, 'A3', 0)).toBe(150);
    expect(ligne(c, 'A3')?.libelle).toMatch(/non établi en France/u);
    expect(ligne(c, 'A3')?.libelle).not.toMatch(/intracommunautaire|confirmer/u);
    expect([val(c, 'A1'), val(c, '08', 0), val(c, '08', 1), val(c, '16'), val(c, '20'), val(c, 'TD'), val(c, '32')])
      .toEqual([1000, 1000, 200, 230, 30, 200, 200]);
    // La notice ne dit pas si A3 s'ajoute en 08 : la case le dit.
    expect(ligne(c, '08')?.doute).toMatch(/confirmer/u);
  });

  /* Le pied de l'obligation lit le solde au centime (la Trésorerie le met de
     côté au centime) ; la case 32 en est l'arrondi à l'euro. */
  it('donne le solde au centime, dont la case 32 est l’arrondi', () => {
    const c = cases({ sorte: 'ca3', encaissements: [enc('1', '2026-03-18', 1002.6, 200.52)], achats: 10.27 });
    expect(c.aPayerExact).toMatchObject({ valeur: expect.closeTo(190.25, 5) });
    // Les cases, elles, s'arrondissent chacune : 201 − 10 = 191, pas aLEuro(190,25) = 190.
    expect(val(c, '32')).toBe(191);
  });

  /* La CA3 du franchisé qui achète un service hors de France : A3 la porte,
     rien ne se déduit. Filtrée comme sur la CA12, elle annonçait 0 €. */
  it('porte en A3 l’achat payé en franchise, sans le déduire', () => {
    const c = cases({ sorte: 'ca3', autos: [auto('u', 100, 'franchise', 'ue')] });
    expect([val(c, 'A3', 0), val(c, 'A3', 1), val(c, '16'), val(c, '20'), val(c, '32')]).toEqual([100, 20, 20, 0, 20]);
  });
});
