import { type DateISO, type Euros, dateISO, euros } from '../domain/types';
import { type Faits, faitsVides } from '../state/schema';

/**
 * Le compte de la planche `ecarts-de-paiement.html` : l'URSSAF de juillet
 * prélevée en deux fois dont une de trop, avril payé en retard, et un avis
 * d'impôt 2025 gonflé par la case 5HY. Valeurs factices.
 */
const ENCAISSES: readonly (readonly [string, number])[] = [
  ['01', 4000], ['02', 4000], ['03', 6000], ['04', 4000], ['05', 5000], ['06', 4000], ['07', 6000], ['09', 5000], ['10', 4000], ['11', 5000]
];
const PAYES: readonly (readonly [string, number, string])[] = [
  ['01', 1032, '2026-03-02'], ['02', 1032, '2026-03-31'], ['03', 1548, '2026-04-30'], ['04', 1032, '2026-06-18'], ['05', 1290, '2026-06-30'],
  ['06', 1032, '2026-07-31'], ['07', 1548, '2026-10-02'], ['09', 1290, '2026-11-02'], ['10', 1032, '2026-11-30']
];

const recette = (id: string, montant: number, le: string, plus: object = {}) => ({
  id, clientNom: 'Studio Démo', libelle: '', numero: id, montant: euros(montant), emiseLe: dateISO(le), encaisseeLe: dateISO(le), modeReglement: 'virement', ...plus
});

export const ligne = (id: string, date: string, montant: number, libelle = 'PRLV URSSAF DEMO', plus: object = {}): Faits['mouvementsBancaires'][number] => ({
  id, date: dateISO(date), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId: null, ...plus
} as Faits['mouvementsBancaires'][number]);

export const appel = (mois: string, montant: number, payeeLe: string | null, plus: object = {}): Faits['echeances'][number] => ({
  id: `u-${mois}`, nature: 'urssaf', montant: euros(montant), echeanceLe: dateISO(payeeLe ?? `2026-12-31`),
  payeeLe: payeeLe as DateISO | null, montantPaye: null as Euros | null, periode: `2026-${mois}`, ...plus
} as Faits['echeances'][number]);

export const impotPreleve = (date: string, montant: number): Faits['echeances'][number] => ({
  id: `i-${date}`, nature: 'impot', montant: euros(montant), echeanceLe: dateISO(date), payeeLe: dateISO(date), montantPaye: null, exercice: 2025
} as Faits['echeances'][number]);

export function compteAvecEcarts(plus: Partial<Faits> = {}): Faits {
  const vide = faitsVides();
  return {
    ...vide,
    entreprise: { ...vide.entreprise, debutActivite: dateISO('2025-01-02'), urssafPeriodicite: 'mensuel' },
    aRenseigner: [],
    recettes: [recette('2025-001', 40000, '2025-06-30'), ...ENCAISSES.map(([m, n], i) => recette(`2026-${String(i + 1).padStart(3, '0')}`, n, `2026-${m}-20`))] as unknown as Faits['recettes'],
    // 2025 a été déclaré avant FREEL, à des dates que personne n'a données.
    periodesDeclarees: Array.from({ length: 12 }, (_, i) => ({
      nature: 'urssaf', periode: `2025-${String(i + 1).padStart(2, '0')}`, declareeLe: null
    })) as unknown as Faits['periodesDeclarees'],
    echeances: [
      ...PAYES.map(([m, n, le]) => appel(m, n, le)),
      ...['2026-09-25', '2026-10-26', '2026-11-25'].map((d) => impotPreleve(d, 1595))
    ],
    mouvementsBancaires: [ligne('en-trop', '2026-08-31', -774)],
    avisImpot: [{ annee: 2025, impot: euros(1468), prelevementsSociaux: euros(4910) }],
    partsFiscales: 1, impositionCommune: false, autresRevenusFoyer: euros(0), versementPerDeductible: euros(0),
    pensionsAlimentaires: euros(0), reductionsImpot: euros(0), creditsImpot: euros(0),
    ...plus
  };
}
