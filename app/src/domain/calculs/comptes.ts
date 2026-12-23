import { type Regroupement, ecrituresDeLaLigne } from './banque.regroupements';

/**
 * Les comptes bancaires de l'utilisateur (schéma 32, lot 39).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN COMPTE EST UN FAIT NOMMÉ, RÉFÉRENCÉ PAR IDENTIFIANT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un micro-entrepreneur a rarement un seul compte : le compte pro, un second
 * pour les provisions, parfois le compte personnel. L'ancienne version
 * filtrait par NOM de banque (« Qonto / BNP / Perso ») — un libellé libre,
 * recopié à la main sur chaque opération. Renommer « Perso » en « Compte
 * perso » aurait laissé la moitié des opérations sous l'ancien nom, et le
 * filtre n'en aurait montré qu'une moitié sans le dire.
 *
 * Les opérations et les dépenses portent donc l'IDENTIFIANT du compte, jamais
 * son libellé : renommer un compte ne touche aucune opération.
 *
 * Ce que ce module NE fait pas : il ne porte ni IBAN ni solde. Un IBAN dans le
 * dépôt est une donnée personnelle (invariant 6), et le solde d'un compte se
 * DÉRIVE de ses opérations — le stocker en ferait un second calcul.
 */

/** Un compte bancaire : un identifiant stable, un libellé que l'utilisateur choisit. */
export interface Compte {
  readonly id: string;
  readonly libelle: string;
}

/** Longueur maximale d'un libellé de compte : assez pour « Compte pro — provisions ». */
export const LIBELLE_COMPTE_MAX = 40;

/**
 * Le compte d'une dépense.
 *
 * Deux sources, et une règle pour les départager : **le mouvement bancaire
 * l'emporte**. La banque dit sur quel compte l'argent est réellement sorti ;
 * la dépense, elle, ne porte que ce que l'utilisateur a déclaré en la saisissant.
 * Contre-exemple : une dépense saisie « compte perso » puis rapprochée d'une
 * ligne du relevé pro. Si la saisie l'emportait, la dépense apparaîtrait sous
 * le filtre du compte perso alors que son rapprochement la place sur le pro —
 * et chaque filtre contredirait l'autre.
 *
 * Un mouvement sans compte (importé avant le schéma 32, ou sans compte choisi)
 * ne dit rien : la dépense garde alors le sien. `null` veut dire « non précisé »
 * et rien d'autre.
 */
export function compteDeDepense(
  depenseId: string,
  compteDeLaDepense: string | null | undefined,
  comptesRapproches: ReadonlyMap<string, string>
): string | null {
  return comptesRapproches.get(depenseId) ?? compteDeLaDepense ?? null;
}

/**
 * Pour chaque écriture rapprochée, le compte de l'opération qui la porte —
 * construite une fois : chercher l'opération de chaque dépense ferait, sur un
 * relevé de 10 000 lignes, des millions de comparaisons à chaque affichage.
 * Une opération sans compte n'y figure pas : elle ne dit rien.
 */
export function comptesDesRapprochements(
  mouvements: readonly { readonly rapprocheAvec: string | null; readonly compteId?: string | null }[],
  regroupements: readonly Regroupement[]
): ReadonlyMap<string, string> {
  const table = new Map<string, string>();
  for (const m of mouvements) {
    if (m.compteId != null) for (const id of ecrituresDeLaLigne(m, regroupements)) table.set(id, m.compteId);
  }
  return table;
}

/** Le libellé d'un compte, ou `null` s'il n'existe pas (identifiant orphelin). */
export function libelleDuCompte(comptes: readonly Compte[], id: string | null | undefined): string | null {
  if (id === null || id === undefined) return null;
  return comptes.find((c) => c.id === id)?.libelle ?? null;
}

/**
 * Le libellé saisi, nettoyé — ou le motif du refus.
 *
 * Deux comptes de même libellé seraient indiscernables dans le filtre et dans
 * le choix à l'import : le refus se dit ici, à la saisie, pas à la lecture. La
 * comparaison ignore casse et espaces — « Compte pro » et « compte  PRO » sont
 * le même nom pour qui lit l'écran.
 */
export function libelleCompteValide(
  saisi: string,
  existants: readonly Compte[],
  renomme?: string
): { readonly libelle: string } | { readonly motif: string } {
  const libelle = saisi.replace(/\s+/g, ' ').trim();
  if (libelle === '') return { motif: 'Donne un nom au compte.' };
  if (libelle.length > LIBELLE_COMPTE_MAX) {
    return { motif: `Le nom d’un compte tient en ${LIBELLE_COMPTE_MAX} caractères au plus.` };
  }
  const cle = libelle.toLowerCase();
  // Renommer « Compte pro » en « Compte Pro » (ou ré-enregistrer sans rien
  // changer) n'est pas un doublon : le compte ne se heurte pas à lui-même.
  if (existants.some((c) => c.id !== renomme && c.libelle.toLowerCase() === cle)) {
    return { motif: 'Un compte porte déjà ce nom.' };
  }
  return { libelle };
}

/**
 * Ce que le retrait d'un compte touche : les opérations du relevé et les
 * dépenses qu'il porte. Calculé, jamais stocké.
 *
 * Une dépense compte par son compte EFFECTIF (`compteDeDepense` : le mouvement
 * rapproché l'emporte), pas par celui qu'elle déclare. Contre-exemple : une
 * dépense déclarée sur B mais rapprochée d'une opération de A se lit sous A ;
 * lire le champ stocké la compterait sous B, et la confirmation de retrait de A
 * ne la mentionnerait pas alors qu'elle quitte A.
 */
export function usageDuCompte(
  faits: {
    readonly mouvementsBancaires: readonly { readonly rapprocheAvec: string | null; readonly compteId?: string | null }[];
    readonly depenses: readonly { readonly id: string; readonly compteId?: string | null }[];
    readonly regroupements: readonly Regroupement[];
  },
  id: string
): { readonly operations: number; readonly depenses: number } {
  const rapproches = comptesDesRapprochements(faits.mouvementsBancaires, faits.regroupements);
  return {
    operations: faits.mouvementsBancaires.filter((m) => m.compteId === id).length,
    depenses: faits.depenses.filter((d) => compteDeDepense(d.id, d.compteId, rapproches) === id).length
  };
}
