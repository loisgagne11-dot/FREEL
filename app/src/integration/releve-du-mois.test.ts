import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { type Mois, dateISO, euros } from '../domain/types';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { enregistrerLesRangees } from '../state/ecritures.rangement';
import type { Faits } from '../state/schema';
import { rangements } from '../state/selecteurs.rangement';
import { type ReleveDuMois, releveDuMois } from '../state/selecteurs.releveDuMois';
import { solde } from '../state/selecteurs';
import { useFaits } from '../state/store';

const MAINTENANT = le(2026, 12, 15);
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(MAINTENANT); });
afterEach(() => vi.useRealTimers());

let n = 0;
const ligne = (date: string, libelle: string, montant: number, plus: Partial<MouvementBancaire> = {}): MouvementBancaire => ({
  id: `m${++n}`, date: dateISO(date), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId: null, ...plus
});
const base = (): Faits => ({ ...faitsAu(chargerJeu(), MAINTENANT), reglesClassement: [], regroupements: [], mouvementsBancaires: [], mouvementsDuCompte: [] });
const lire = (f: Faits, mois = '2026-12'): ReleveDuMois => releveDuMois(f, mois as Mois, rangements(f, MAINTENANT), MAINTENANT);
const poste = (r: ReleveDuMois, rubrique: string) => [...r.rentrees.postes, ...r.sorties.postes].find((p) => p.rubrique === rubrique);

describe('le mois, rubrique par rubrique', () => {
  it('« passé » est ce que la banque a bougé, doutes compris, avant comme après « Enregistrer »', () => {
    const jeu = chargerJeu();
    const lignes = [
      ...jeu.mouvementsBancaires.map((m) => ({ ...m, rapprocheAvec: null, sansContrepartie: null, impot: null, ignoree: false, classement: null })),
      ligne('2026-12-06', 'VIR M EXEMPLE', -380), ligne('2026-12-11', 'CB BOUTIQUE INFORMATIQUE DEMO', -1299), ligne('2026-12-08', 'FRAIS TENUE DE COMPTE', -6.5)
    ];
    const f = { ...base(), mouvementsBancaires: lignes };
    const banque = Math.round(lignes.filter((m) => m.date.startsWith('2026-12')).reduce((s, m) => s + m.montant, 0) * 100) / 100;
    const solde = (r: ReleveDuMois): number => Math.round((r.rentrees.passe - r.sorties.passe) * 100) / 100;
    expect(solde(lire(f))).toBe(banque);
    useFaits.setState({ faits: f });
    expect(enregistrerLesRangees().lignes).toBeGreaterThan(5);
    expect(solde(lire(useFaits.getState().faits))).toBe(banque);
  });

  /* Chaque mois, FREEL demandait quelle facture réglaient 6,40 € d'intérêts. */
  it('les intérêts du compte se rangent seuls, à part, et n’entrent ni au chiffre d’affaires ni au bénéfice', () => {
    const f = { ...base(), mouvementsBancaires: [ligne('2026-12-01', 'Interest payment', 6.4), ligne('2026-12-02', 'VIR INTERETS DE RETARD CLIENT DEMO', 12)] };
    const recettes = f.recettes;
    const [interets, retard] = rangements(f, MAINTENANT);
    expect(interets).toMatchObject({ rubrique: 'interets', nom: 'Intérêts', doute: null });
    // Des intérêts de retard viennent d'un client : la question reste posée.
    expect(retard?.doute).toBe('sans_facture');
    useFaits.setState({ faits: f });
    enregistrerLesRangees();
    const apres = useFaits.getState().faits;
    expect(apres.recettes).toEqual(recettes);
    expect(apres.mouvementsBancaires[0]).toMatchObject({ sansContrepartie: 'autre', rapprocheAvec: null });
    expect(poste(lire(apres), 'interets')?.passe).toBe(6.4);
    expect(poste(lire(apres), 'rentree')?.passe ?? 0).toBe(0);
    // Dans le solde, avant comme après.
    expect(solde(apres)).toBeCloseTo(solde(f), 2);
  });

  it('deux virements vers l’autre compte se lisent dans ce qu’ils ont payé, et le reste à part', () => {
    const jeu = base();
    const b = { id: 'acompte', nature: 'impot' as const, montant: euros(150), echeanceLe: dateISO('2026-12-15'), payeeLe: null, montantPaye: null, exercice: 2026 };
    const f = { ...jeu, echeances: [...jeu.echeances, b] };
    const a = f.echeances.find((e) => e.nature === 'cfe' && e.payeeLe === null)!;
    const m = ligne('2026-12-14', 'VIR COMPTE PRO DEMO', -(a.montant + b.montant + 88), { rapprocheAvec: 'g1' });
    const paye = { ...f, mouvementsBancaires: [m], regroupements: [{ id: 'g1', nature: 'autre_compte' as const, ecritures: [a.id, b.id], payees: [a.id, b.id] }],
      echeances: f.echeances.map((e) => (e.id === a.id || e.id === b.id ? { ...e, payeeLe: dateISO('2026-12-14') } : e)) };
    const r = lire(paye);
    expect([poste(r, 'cfe')?.passe, poste(r, 'impot')?.passe, poste(r, 'autre_compte')?.passe]).toEqual([a.montant, b.montant, 88]);
    expect(r.sorties.passe).toBe(-m.montant);
  });

  it('une facture due en novembre et réglée en décembre était attendue les deux mois', () => {
    const f = base();
    const r = { ...f.recettes[0]!, id: 'f', numero: '2026-950', montant: euros(1000), tvaCollectee: euros(0), annuleEcriture: null, emiseLe: dateISO('2026-10-20'), echeanceLe: dateISO('2026-11-20'), encaisseeLe: dateISO('2026-12-05') } as Faits['recettes'][number];
    const paye = { ...f, recettes: [r], missions: [] };
    expect(poste(lire(paye, '2026-11'), 'rentree')?.prevu).toBe(1000);
    expect(poste(lire(paye, '2026-12'), 'rentree')?.prevu).toBe(1000);
    expect(poste(lire(paye, '2026-10'), 'rentree')?.prevu ?? null).toBeNull();
    expect(poste(lire(paye, '2027-01'), 'rentree')?.prevu ?? null).toBeNull();
  });

  it('ce qui se range ne s’attend plus ; le reste du mois s’attend encore', () => {
    const f = base();
    const cfe = f.echeances.find((e) => e.nature === 'cfe' && e.payeeLe === null)!;
    expect(poste(lire(f), 'cfe')?.attendus).toHaveLength(1);
    const r = lire({ ...f, mouvementsBancaires: [ligne('2026-12-15', 'PRLV DGFIP CFE', -cfe.montant)] });
    expect(poste(r, 'cfe')).toMatchObject({ prevu: cfe.montant, passe: cfe.montant, attendus: [] });
  });

  it('une opération écartée ne compte dans aucun total, et reste lisible', () => {
    const r = lire({ ...base(), mouvementsBancaires: [ligne('2026-12-03', 'VIR LIVRET DEMO', -5000, { ignoree: true })] });
    expect(r.sorties.passe).toBe(0);
    expect(r.hors.map((p) => p.montant)).toEqual([-5000]);
  });
});
