/**
 * Lot 114 : un acompte programmé n'est pas une dette, et la TVA ne sort pas
 * toute à l'acompte de décembre. Trouvés le 23/12 en relisant un compte réel ;
 * tous les nombres d'ici sont factices.
 */
import { describe, expect, it } from 'vitest';
import { type Mois, dateISO, euros } from '../domain/types';
import type { Echeance } from '../domain/calculs/provisions';
import { type Faits, faitsVides } from './schema';
import { acomptesPasDeLAnnee, etatPilote, provisionIrDe } from './selecteurs.pilote';
import { etatProjection, tvaDatee } from './selecteurs.argent';
import type { Obligation } from '../domain/calculs/obligations';
import { planningDe } from './selecteurs.synthese.missions';
import type { EtatDuCarnet } from './selecteurs.carnet';
import { FOYER_SANS_ALLEGEMENT } from '../test/foyer';

const recette = (id: string, montant: number, emise: string, encaissee: string) => ({
  id, clientNom: 'Client d’essai', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(emise), encaisseeLe: dateISO(encaissee), modeReglement: 'virement' as const, numero: id, echeanceLe: dateISO(emise)
});
const le = (iso: string): Date => new Date(`${iso}T12:00:00`);
const acompte = (jour: string, exercice = Number(jour.slice(0, 4))): Echeance => ({
  id: `a-${jour}`, nature: 'impot', libelle: 'Acompte', montant: euros(300), echeanceLe: dateISO(jour), exercice,
  payeeLe: null, montantPaye: null
} as Echeance);
const DE_2027 = ['01', '02', '03', '04', '05', '06', '07', '08'].map((m) => acompte(`2027-${m}-15`));

const faits = (echeances: readonly Echeance[] = []): Faits => ({
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01') },
  ...FOYER_SANS_ALLEGEMENT, partsFiscales: 1, autresRevenusFoyer: euros(0), impositionCommune: false,
  recettes: [recette('r1', 40_000, '2026-02-10', '2026-03-10')],
  echeances
});
const impotDu = (f: Faits, jour: string) => etatPilote(f, f.echeances, le(jour)).provisionsParNature.impot;

describe('les acomptes d’impôt des mois à venir', () => {
  it('ceux de l’an prochain ne baissent pas « à toi » en décembre', () => {
    expect(impotDu(faits(DE_2027), '2026-12-23')).toBeCloseTo(impotDu(faits(), '2026-12-23'), 2);
  });

  // Se limiter à l'année en cours les ramènerait tous d'un bloc ce jour-là.
  it('ni le 1er janvier : seul celui de janvier est appelé', () => {
    expect(impotDu(faits(DE_2027), '2027-01-01') - impotDu(faits(), '2027-01-01')).toBeCloseTo(300, 2);
  });

  it('un acompte en retard, ou le solde d’une année passée, reste dû', () => {
    const solde = { ...acompte('2027-09-27', 2026), id: 'solde' };
    const f = { ...faits(), recettes: [] };
    expect(impotDu({ ...f, echeances: [acompte('2026-11-16')] }, '2026-12-23')).toBeCloseTo(300, 2);
    expect(impotDu({ ...f, echeances: [solde] }, '2027-02-01')).toBeCloseTo(300, 2);
  });

  it('l’Analyse, sans date, les compte tous', () => {
    expect(acomptesPasDeLAnnee(faits(DE_2027), 2027)).toBe(2400);
    expect(acomptesPasDeLAnnee(faits(DE_2027), 2027, le('2027-02-10'))).toBe(600);
  });

  it('l’impôt sort aux acomptes programmés, puis à l’automne, sans un euro de plus', () => {
    const f = faits([acompte('2026-11-16'), acompte('2026-12-15')]);
    const jour = le('2026-10-05');
    const ir = provisionIrDe(f, jour);
    if (ir === null || ir.statut === 'refuse') throw new Error('provision attendue');
    const sorties = etatProjection(f, jour).sorties.flat().filter((s) => s.nature === 'impot' && s.le < '2027-10');
    const par = (m: string) => sorties.filter((s) => s.le.startsWith(m)).reduce((t, s) => t + s.montant, 0);
    expect(par('2026-11')).toBeCloseTo(300, 2);
    expect(par('2026-12')).toBeCloseTo(300, 2);
    // Un quart du solde : l'impôt entier moins les deux acomptes.
    expect(par('2027-09')).toBeCloseTo((ir.valeur.impotMicro - 600) / 4, 1);
  });
});

describe('la TVA à reverser, à ses dates', () => {
  const ob = (id: string, jour: string, montant: Obligation['montant'], etat = 'a_faire'): Obligation => ({
    id, nature: 'tva', montant, saisies: [],
    paiement: { etat, le: dateISO(jour), limite: { statut: 'publie', valeur: dateISO(jour) } }
  } as unknown as Obligation);
  const de = (v: number) => ({ statut: 'hypothese', valeur: euros(v) }) as unknown as Obligation['montant'];
  const inconnu = { statut: 'refuse', motif: 'x' } as unknown as Obligation['montant'];
  const lu = (tvas: readonly Obligation[], tva: number) => tvaDatee(tvas, euros(tva)).map((x) => [x.le, x.montant]);

  it('l’acompte de décembre ne prend que son montant ; le solde attend la CA12', () => {
    expect(lu([ob('ca12-2026', '2027-05-04', de(9_000)), ob('tva-acompte-2026-12', '2026-12-15', de(700))], 10_000))
      .toEqual([['2026-12-15', 700], ['2027-05-04', 9_300]]);
  });

  it('un acompte au montant inconnu ne prend rien', () => {
    expect(lu([ob('tva-acompte-2026-12', '2026-12-15', inconnu), ob('ca12-2026', '2027-05-04', inconnu)], 1_000))
      .toEqual([['2027-05-04', 1_000]]);
  });

  it('chaque CA3 prend le sien, et le reste va à la dernière servie', () => {
    expect(lu([ob('ca3-2026-10', '2026-11-19', de(100), 'fait'), ob('ca3-2026-11', '2026-12-19', de(400)), ob('ca3-2026-12', '2027-01-19', de(250))], 700))
      .toEqual([['2026-12-19', 400], ['2027-01-19', 300]]);
  });

  it('sans aucune déclaration, elle reste sans date', () => {
    expect(lu([], 50)).toEqual([[null, 50]]);
  });
});

it('le carnet finit au dernier jour posé, pas au bout des douze mois du graphe', () => {
  const carnet = {
    carnet: { jours: 200, euros: euros(80_000) }, dernierJour: dateISO('2027-12-31'),
    mois: ['2026-12', '2027-11'] as Mois[], joursSignes: [5, 20], lignes: []
  } as unknown as EtatDuCarnet;
  expect(planningDe(faits(), le('2026-12-23'), carnet).jusquA).toBe('2027-12');
});
