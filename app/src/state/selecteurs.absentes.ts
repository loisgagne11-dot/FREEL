import type { Depense } from '../domain/calculs/depenses';
import type { DateISO } from '../domain/types';
import type { Faits } from './schema';
import { detailDuSolde, recettesEncaissees } from './selecteurs';

/** Des dépenses notées payées que le relevé ne montre pas : les mêmes, ensemble. */
export interface SaisiesAbsentes {
  readonly cle: string;
  readonly libelle: string;
  readonly le: DateISO;
  readonly total: number;
  readonly ids: readonly string[];
  /** Aucune ne porte de pièce : les retirer ne perd rien qui se conserve. */
  readonly sansPiece: boolean;
}

/**
 * Ce qui est noté payé pendant la période du relevé, et que le relevé n'a pas vu.
 *
 * Des dizaines de fois la même assurance, toutes datées du même jour par la reprise
 * de l'ancienne version : elles sortaient du solde sans être parties du compte.
 * Elles n'en sortent plus (lot 126) ; il reste à dire lesquelles, et quoi en faire.
 */
export function saisiesAbsentes(faits: Faits): readonly SaisiesAbsentes[] {
  const { absents } = detailDuSolde(faits).releve;
  const absente = (d: Depense): d is Depense & { readonly payeeLe: DateISO } =>
    d.payeeLe !== null && d.rapprochement === 'en_attente' && absents.has(d.id);
  const groupes = new Map<string, SaisiesAbsentes>();
  for (const d of faits.depenses.filter(absente)) {
    /* « (récurrent) » n'est pas un nom : l'ancienne version l'écrivait en guise de
       libellé, et le fournisseur, lui, disait « RC Pro ». */
    const libelle = d.libelle.replace(/\([^)]*\)/gu, '').trim() || d.fournisseur || 'Sans libellé';
    const cle = `${libelle}|${d.payeeLe}`;
    const g = groupes.get(cle);
    const sansPiece = d.justificatifId === null && (d.lienPiece ?? null) === null;
    groupes.set(cle, g === undefined
      ? { cle, libelle, le: d.payeeLe, total: d.montantTtc, ids: [d.id], sansPiece }
      : { ...g, total: Math.round((g.total + d.montantTtc) * 100) / 100, ids: [...g.ids, d.id], sansPiece: g.sansPiece && sansPiece });
  }
  return [...groupes.values()].sort((a, b) => b.total - a.total || b.le.localeCompare(a.le));
}

/** Tout ce qui est noté payé et que le relevé aurait dû montrer : aucun ne compte dans le solde. */
export interface PaiementAbsent {
  readonly id: string; readonly genre: 'depense' | 'echeance' | 'recette' | 'compte';
  readonly nom: string; readonly le: DateISO; readonly montant: number;
}

const NATURES: Readonly<Record<string, string>> = { urssaf: 'URSSAF', cfp: 'Formation', tva: 'TVA', cfe: 'CFE', impot: 'Impôt' };

export function paiementsAbsents(faits: Faits): readonly PaiementAbsent[] {
  const { absents } = detailDuSolde(faits).releve;
  if (absents.size === 0) return [];
  const tous: readonly (Omit<PaiementAbsent, 'le'> & { readonly le: DateISO | null })[] = [
    ...faits.depenses.map((d) => ({ id: d.id, genre: 'depense' as const, nom: d.libelle || d.fournisseur || 'Sans libellé', le: d.payeeLe, montant: d.montantTtc })),
    ...faits.echeances.map((e) => ({ id: e.id, genre: 'echeance' as const, nom: NATURES[e.nature] ?? 'Échéance', le: e.payeeLe, montant: e.montantPaye ?? e.montant })),
    ...recettesEncaissees(faits).map((r) => ({ id: r.id, genre: 'recette' as const, nom: faits.recettes.find((x) => x.id === r.id)?.numero ?? 'Sans numéro', le: r.encaisseeLe, montant: r.montant + (r.tva ?? 0) })),
    ...faits.mouvementsDuCompte.map((m) => ({ id: m.id, genre: 'compte' as const, nom: m.libelle || 'Sans libellé', le: m.date, montant: Math.abs(m.montant) }))
  ];
  return tous.filter((x): x is PaiementAbsent => x.le !== null && absents.has(x.id)).sort((a, b) => b.montant - a.montant);
}
