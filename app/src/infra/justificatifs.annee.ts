/**
 * L'année d'un fait — une seule définition, pour l'archive complète (rangement
 * par année), l'archive d'une année et le décompte affiché avant de la créer.
 *
 * Une définition par usage finirait par ranger une recette émise en décembre
 * sous 2026 dans l'archive et sous 2027 dans le décompte. C'est l'année DU FAIT,
 * jamais celle du dépôt de la pièce : un justificatif scanné en janvier pour une
 * dépense de décembre appartient à l'exercice de décembre.
 *
 * Volontairement sans dépendance lourde : l'écran l'importe sans charger le
 * module ZIP.
 */
import { pieceDesignee } from './justificatifs';

export interface FaitsAnnuels {
  readonly depenses: readonly { readonly id: string; readonly payeeLe: string | null; readonly justificatifId?: string | null }[];
  readonly recettes: readonly {
    readonly id: string; readonly emiseLe?: string | null; readonly encaisseeLe?: string | null;
    readonly justificatifId?: string | null;
  }[];
}

/** La date du fait, `undefined` s'il n'existe plus, `null` s'il est sans date. */
export function dateDuFaitDe(faits: FaitsAnnuels, nature: 'depense' | 'recette', id: string): string | null | undefined {
  if (nature === 'depense') return faits.depenses.find((d) => d.id === id)?.payeeLe;
  const r = faits.recettes.find((x) => x.id === id);
  return r === undefined ? undefined : (r.emiseLe ?? r.encaisseeLe ?? null);
}

export const anneeDeLaDate = (date: string | null): string => (date === null ? 'sans-date' : date.slice(0, 4));

/** Les années pour lesquelles il existe au moins un fait daté, de la plus récente à la plus ancienne. */
export function anneesDesFaits(faits: FaitsAnnuels): readonly number[] {
  const annees = new Set<number>();
  const noter = (date: string | null | undefined): void => {
    const n = date === null || date === undefined ? NaN : Number(date.slice(0, 4));
    if (Number.isInteger(n)) annees.add(n);
  };
  faits.depenses.forEach((d) => noter(d.payeeLe));
  faits.recettes.forEach((r) => noter(r.emiseLe ?? r.encaisseeLe));
  return [...annees].sort((a, b) => b - a);
}

export function compteDeLAnnee(
  faits: FaitsAnnuels,
  metas: readonly { readonly id: string; readonly fait: { readonly nature: 'depense' | 'recette'; readonly id: string } }[],
  annee: number
): { readonly recettes: number; readonly depenses: number; readonly pieces: number } {
  const a = String(annee);
  return {
    recettes: faits.recettes.filter((r) => anneeDeLaDate(r.emiseLe ?? r.encaisseeLe ?? null) === a).length,
    depenses: faits.depenses.filter((d) => anneeDeLaDate(d.payeeLe) === a).length,
    // Seules les pièces que le fait DÉSIGNE encore : une pièce remplacée ou
    // détachée entrerait sinon dans l'archive sous le nom d'une dépense qu'elle
    // ne justifie plus.
    pieces: metas.filter((m) => {
      const d = dateDuFaitDe(faits, m.fait.nature, m.fait.id);
      return d !== undefined && anneeDeLaDate(d) === a && pieceDesignee(m, faits);
    }).length
  };
}
