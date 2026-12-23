import type { DateISO, Euros, Ratio } from '../types';
import { sansIdentifiant, sansRepetition } from './banque.libelle';
import { LIBELLE_COMPTE_MAX } from './comptes';
import { type CategorieDepense, estCategorieDepense } from './depenses.categories';

/**
 * Les règles de classement (schéma 40, décision 41) : ce qu'une réponse de
 * l'utilisateur dit des lignes suivantes.
 *
 * Une règle vient TOUJOURS d'une réponse, jamais d'un libellé deviné : FREEL
 * peut demander « une assurance ? » sur un mot du libellé, il ne range rien
 * tant qu'on n'a pas répondu. Et elle porte le montant, au centime : le libellé
 * seul est un seul signe — une assurance passée de 42 € à 58 € se redemande.
 */
export type SuiteRegle =
  /** Un achat qui revient : la dépense est créée, sans pièce, et l'écran la réclame. */
  | {
    readonly type: 'depense'; readonly categorie: CategorieDepense | null;
    readonly libelle: string; readonly fournisseur: string; readonly tauxTva: Ratio;
    readonly provenance: 'france' | 'ue' | 'hors_ue';
  }
  /** Sans contrepartie : des frais bancaires. */
  | { readonly type: 'autre' }
  /** Écartée : un virement vers un autre de tes comptes. */
  | { readonly type: 'ignorer' };

export interface RegleClassement {
  readonly id: string;
  /** Le libellé réduit à ce qui ne change pas d'un mois à l'autre : `cleDeLibelle`. */
  readonly cle: string;
  /** Signé, comme la ligne : −42 ne classe pas un remboursement de 42. */
  readonly montant: Euros;
  readonly suite: SuiteRegle;
  readonly poseeLe: DateISO;
}

export const CLE_MAX = 120;

/** Des mots que la banque met devant n'importe qui : seuls, ils ne désignent personne. */
const SANS_NOM: ReadonlySet<string> = new Set([
  'prlv', 'prelevement', 'vir', 'virement', 'sepa', 'cb', 'carte', 'paiement', 'pmt', 'achat', 'facture',
  'inst', 'instantane', 'recu', 'emis', 'vers', 'de', 'du', 'par', 'ref', 'europeen', 'web', 'permanent', 'frais'
]);

/**
 * Ce qu'un libellé a de stable, ou `null` s'il ne nomme personne.
 *
 * Tout mot qui porte un chiffre s'en va : une date, un numéro de carte, une
 * référence de mandat changent chaque mois, et la règle ne resservirait
 * jamais. « VIR SEPA 0042 » n'a plus alors que des mots de banque : il
 * reconnaîtrait n'importe quel virement du même montant — pas de règle.
 *
 * Chaque question compare la ligne à tout le relevé : trois ans d'activité y
 * demandaient la même clé cent mille fois, et les Achats mettaient 0,8 s à
 * s'ouvrir. La clé ne dépend que du libellé : on la retient.
 */
export function cleDeLibelle(libelle: string): string | null {
  const connue = CLES.get(libelle);
  if (connue !== undefined) return connue;
  const cle = calculerCle(libelle);
  // Bornée : un très long import ne doit pas garder ses libellés en mémoire.
  if (CLES.size >= CLES_RETENUES) CLES.clear();
  CLES.set(libelle, cle);
  return cle;
}

const CLES = new Map<string, string | null>();
const CLES_RETENUES = 5000;

function calculerCle(libelle: string): string | null {
  /* Le même assureur, une fois écrit deux fois et une fois une seule, faisait deux abonnements. */
  const mots = sansRepetition(sansIdentifiant(libelle).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .split(/[^\p{L}\p{N}&]+/u)
    .filter((mot) => mot !== '' && !/\p{N}/u.test(mot)));
  if (!mots.some((mot) => mot.length >= 3 && !SANS_NOM.has(mot))) return null;
  return mots.join(' ').slice(0, CLE_MAX).trim();
}

/** Un prélèvement public : il règle une échéance, aucune règle ne doit le ranger ailleurs. */
export const estPrelevementPublic = (libelle: string): boolean =>
  /\b(?:urssaf|dgfip|impots?|tva|cfe|tresor public|finances publiques|prelevement a la source)\b/.test(cleDeLibelle(libelle) ?? '');

/** La règle que cette ligne suit : même libellé, même montant au centime. */
export function regleDe(
  ligne: { readonly libelle: string; readonly montant: Euros }, regles: readonly RegleClassement[]
): RegleClassement | null {
  const cle = cleDeLibelle(ligne.libelle);
  if (cle === null || estPrelevementPublic(ligne.libelle)) return null;
  return regles.find((r) => r.cle === cle && Math.abs(r.montant - ligne.montant) < 0.005) ?? null;
}

/**
 * Une règle venue d'un fichier est-elle lisible ? Sa clé et ses noms viennent
 * d'un libellé de banque, donc d'un tiers : bornés, sans caractère de
 * contrôle. Et une clé que `cleDeLibelle` n'aurait pas produite n'est pas la
 * nôtre — « vir » rangerait tous les virements du même montant.
 */
export function regleLisible(r: unknown): r is RegleClassement {
  if (typeof r !== 'object' || r === null) return false;
  const o = r as Record<string, unknown>;
  const texte = (v: unknown, max: number): v is string =>
    typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f]/u.test(v);
  if (!texte(o['id'], LIBELLE_COMPTE_MAX) || o['id'] === '' || !texte(o['cle'], CLE_MAX) || cleDeLibelle(o['cle']) !== o['cle']
    || typeof o['montant'] !== 'number' || !Number.isFinite(o['montant']) || o['montant'] === 0
    || typeof o['poseeLe'] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o['poseeLe'])
    || typeof o['suite'] !== 'object' || o['suite'] === null) return false;
  const s = o['suite'] as Record<string, unknown>;
  if (s['type'] === 'autre' || s['type'] === 'ignorer') return true;
  // Un repas ne suit jamais une règle : il lui faut son ticket.
  return s['type'] === 'depense' && o['montant'] < 0
    && (s['categorie'] === null || (estCategorieDepense(s['categorie']) && s['categorie'] !== 'Repas'))
    && texte(s['libelle'], CLE_MAX) && texte(s['fournisseur'], CLE_MAX)
    && typeof s['tauxTva'] === 'number' && s['tauxTva'] >= 0 && s['tauxTva'] < 1
    && (s['provenance'] === 'france' || s['provenance'] === 'ue' || s['provenance'] === 'hors_ue');
}
