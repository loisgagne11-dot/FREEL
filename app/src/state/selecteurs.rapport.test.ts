import { describe, expect, it } from 'vitest';
import type { Depense } from '../domain/calculs/depenses';
import { dateISO, euros, mois, ratio } from '../domain/types';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { beneficeNetDeLaPeriode } from './selecteurs.analyse';
import { type Pas, periodeCourante, periodeDuMois } from './selecteurs.periode';
import { balanceDuComptePro, rapportDeSynthese } from './selecteurs.rapport';
import { moisConstate } from './selecteurs.tresorerie';

const JUIN = le(2026, 6, 10);
const ESSAI = faitsAu(chargerJeu(), JUIN);

const depense = (id: string, ttc: number, payeeLe: string): Depense => ({
  id, libelle: 'Achat', fournisseur: 'Fournisseur fictif', provenance: 'france',
  montantTtc: euros(ttc), tauxTva: ratio(0.2), payeeLe: dateISO(payeeLe), justificatifId: 'piece', rapprochement: 'en_attente'
});

describe('la balance du compte professionnel (décision 31)', () => {
  // Le mois en cours compte ce qui est déjà payé : un rapport édité le 10 juin
  // qui ignorerait l'achat du 5 juin dirait une balance que le relevé dément.
  it('retire une sortie du mois en cours, à l’euro près', () => {
    const avant = balanceDuComptePro(ESSAI, mois('2026-01'), mois('2026-06'));
    const apres = balanceDuComptePro({ ...ESSAI, depenses: [...ESSAI.depenses, depense('rapport', 123, '2026-06-05')] }, mois('2026-01'), mois('2026-06'));
    expect(apres.sorties - avant.sorties).toBe(123);
    expect(avant.balance - apres.balance).toBe(123);
  });

  it('additionne les mois de la Trésorerie, sans autre source', () => {
    const b = balanceDuComptePro(ESSAI, mois('2026-01'), mois('2026-05'));
    const lus = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05'].map(mois);
    const entrees = lus.reduce((t, m) => t + moisConstate(ESSAI, m).entrees, 0);
    const sorties = lus.reduce((t, m) => t + moisConstate(ESSAI, m).sorties, 0);
    expect(b.entrees).toBeCloseTo(entrees, 2);
    expect(b.balance).toBeCloseTo(entrees - sorties, 2);
    expect(b.entrees).toBeGreaterThan(0);
  });
});

describe('le rapport de synthèse lit les sources de l’écran', () => {
  // Deux chemins mènent à l'encaissé de la période : la carte « réalisé et
  // encaissé » et la composition du bénéfice. S'ils divergeaient, le rapport
  // dirait un CA que le bénéfice, deux lignes plus bas, ne compte pas.
  it.each<Pas>(['exercice', 'trimestre', 'mois', 'creation'])('même encaissé que le bénéfice net — %s', (pas) => {
    const p = periodeCourante(pas, JUIN);
    const r = rapportDeSynthese(ESSAI, p, JUIN);
    const b = beneficeNetDeLaPeriode(ESSAI, p, JUIN);
    expect(b.statut).not.toBe('refuse');
    if (b.statut === 'refuse') return;
    expect(r.encaisse).toBeCloseTo(b.valeur.composition.encaisse, 2);
  });

  it('juge les seuils d’une période passée sur son année close', () => {
    const r = rapportDeSynthese(ESSAI, periodeDuMois('trimestre', mois('2025-04')), JUIN);
    expect(r.anneeClose).toBe(true);
    expect(r.seuils.annee).toBe(2025);
    expect(rapportDeSynthese(ESSAI, periodeCourante('exercice', JUIN), JUIN).anneeClose).toBe(false);
  });

  it('s’abstient sur une période sans activité', () => {
    const r = rapportDeSynthese(ESSAI, periodeDuMois('mois', mois('2019-01')), JUIN);
    expect(r.bornes).toBeNull();
    expect(r.balance).toBeNull();
    expect(r.benefice.statut).toBe('refuse');
  });
});
