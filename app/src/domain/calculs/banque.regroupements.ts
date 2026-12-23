import { type Euros, euros } from '../types';
import type { MouvementBancaire } from './banque';

/* À part de `banque.ts` pour le paquet d'entrée, comme `banque.virement` : le
   solde du premier rendu demande si une échéance est au relevé. */

/**
 * Plusieurs lignes pour une écriture, une ligne pour plusieurs (schéma 47,
 * décision 63).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN FAIT DE PLUS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une ligne ne pouvait désigner qu'UNE écriture. Deux virements vers l'autre
 * compte pro pour trois prélèvements n'avaient alors aucune réponse juste :
 * « sans contrepartie », 1 500 € virés ET les échéances qu'ils payaient
 * sortaient tous deux du solde, et « à toi » perdait 1 500 € de trop.
 *
 * La ligne garde un seul lien, `rapprocheAvec`, vers le regroupement : ses
 * membres se lisent sur les lignes, jamais une seconde fois ici. Aucun montant
 * n'est gardé non plus — il se relit sur les lignes et les écritures, et le
 * reste d'un virement en découle (`resteSurLAutreCompte`).
 *
 *  · `direct` : la somme des lignes est celle des écritures, au centime. Un
 *    client règle deux factures d'un virement, un prélèvement réunit deux appels ;
 *  · `autre_compte` : l'argent est parti vers un autre compte professionnel,
 *    qui paie. Les écritures sont ce qu'il a payé ; ce qui dépasse y reste, et
 *    sert au prélèvement suivant. Aucune écriture encore : l'argent a bougé, rien
 *    n'est payé. Aucune ligne : une échéance payée avec un reste d'avant.
 */
export interface Regroupement {
  readonly id: string;
  readonly nature: 'direct' | 'autre_compte';
  readonly ecritures: readonly string[];
  /** Les échéances que ce regroupement a marquées payées : « Défaire » les rend dues, elles et pas les autres. */
  readonly payees: readonly string[];
}

/** Ce que les lecteurs demandent : le relevé, et ses regroupements. */
export interface FaitsDuReleve {
  readonly mouvementsBancaires: readonly Pick<MouvementBancaire, 'rapprocheAvec' | 'compteId'>[];
  readonly regroupements: readonly Regroupement[];
}

type Lien = Pick<MouvementBancaire, 'rapprocheAvec'>;

/** Le regroupement d'une ligne, ou `null` : elle désigne une écriture seule, ou rien. */
export const regroupementDe = (m: Lien, regroupements: readonly Regroupement[]): Regroupement | null =>
  (m.rapprocheAvec === null ? null : regroupements.find((g) => g.id === m.rapprocheAvec) ?? null);

/** Les écritures qu'une ligne règle — aucune, une ou plusieurs. */
export function ecrituresDeLaLigne(m: Lien, regroupements: readonly Regroupement[]): readonly string[] {
  if (m.rapprocheAvec === null) return [];
  return regroupementDe(m, regroupements)?.ecritures ?? [m.rapprocheAvec];
}

/**
 * Toutes les écritures que le relevé porte. Un regroupement sans ligne en est :
 * payée depuis l'autre compte avec un reste d'avant, l'échéance l'est autant.
 */
export function ecrituresRattachees(f: FaitsDuReleve): ReadonlySet<string> {
  return new Set([
    ...f.mouvementsBancaires.flatMap((m) => ecrituresDeLaLigne(m, f.regroupements)),
    ...f.regroupements.flatMap((g) => g.ecritures)
  ]);
}

/** Cette écriture est-elle portée par le relevé ? La même règle, pour une seule. */
export const estRattachee = (f: FaitsDuReleve, id: string): boolean =>
  f.mouvementsBancaires.some((m) => m.rapprocheAvec === id) || f.regroupements.some((g) => g.ecritures.includes(id));

const enCentimes = (x: number): number => Math.round(x * 100);

/** Ce que des lignes « autre compte » ont viré, en centimes. */
const vires = (lignes: readonly Pick<MouvementBancaire, 'montant'>[]): number =>
  lignes.reduce((s, m) => s - enCentimes(m.montant), 0);

/**
 * Ce qui reste sur l'autre compte professionnel : viré, pas encore prélevé.
 *
 * Cet argent est toujours dans le solde de FREEL, qui réunit les comptes
 * professionnels : le retirer le ferait compter deux fois, au virement puis au
 * prélèvement. Il se dit sous le solde (« dont 88 € sur ton autre compte »).
 */
export function resteSurLAutreCompte(f: {
  readonly mouvementsBancaires: readonly Pick<MouvementBancaire, 'rapprocheAvec' | 'montant'>[];
  readonly regroupements: readonly Regroupement[];
  readonly echeances: readonly { readonly id: string; readonly montant: Euros; readonly montantPaye: Euros | null }[];
}): Euros {
  const groupes = f.regroupements.filter((g) => g.nature === 'autre_compte');
  if (groupes.length === 0) return euros(0);
  const ids = new Set(groupes.map((g) => g.id));
  const payees = new Set(groupes.flatMap((g) => g.ecritures));
  const partis = vires(f.mouvementsBancaires.filter((m) => m.rapprocheAvec !== null && ids.has(m.rapprocheAvec)));
  const preleves = f.echeances.filter((e) => payees.has(e.id)).reduce((s, e) => s + enCentimes(e.montantPaye ?? e.montant), 0);
  return euros((partis - preleves) / 100);
}

/** Au-delà, une combinaison n'explique plus rien : il s'en trouve toujours une qui tombe juste. */
export const MAX_COMBINAISON = 4;
/** Combien d'éléments on combine : seize donnent moins de trois mille essais. */
const MAX_ELEMENTS = 16;

/**
 * Les éléments dont la somme vaut `cible`, au centime — la première trouvée
 * dans l'ordre donné, du plus petit nombre d'éléments au plus grand. L'appelant
 * range d'abord les plus probables.
 *
 * Une combinaison se PROPOSE, elle ne se classe jamais seule : trois montants
 * qui tombent juste par hasard, ça existe, et rien ne le distinguerait.
 */
export function combinaisonExacte<T>(
  elements: readonly T[], montant: (e: T) => number, cible: number, min: number = 2, max: number = MAX_COMBINAISON
): readonly T[] | null {
  const retenus = elements.slice(0, MAX_ELEMENTS).map((e) => ({ e, c: enCentimes(montant(e)) })).filter((x) => x.c > 0);
  const but = enCentimes(cible);
  const chercher = (depuis: number, combien: number, reste: number): readonly T[] | null => {
    if (combien === 0) return reste === 0 ? [] : null;
    for (let i = depuis; i <= retenus.length - combien; i++) {
      const x = retenus[i];
      if (x === undefined || x.c > reste) continue;
      const suite = chercher(i + 1, combien - 1, reste - x.c);
      if (suite !== null) return [x.e, ...suite];
    }
    return null;
  };
  for (let n = min; n <= Math.min(max, retenus.length); n++) {
    const trouvee = chercher(0, n, but);
    if (trouvee !== null) return trouvee;
  }
  return null;
}

/** Un regroupement venu d'un fichier est-il lisible ? Les liens se vérifient avec le dossier (`schema.exterieur`). */
export function regroupementLisible(g: unknown): g is Regroupement {
  if (typeof g !== 'object' || g === null) return false;
  const o = g as Record<string, unknown>;
  const ids = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === 'string' && x !== '')
    && new Set(v).size === v.length;
  const { ecritures, payees } = o;
  return typeof o['id'] === 'string' && o['id'] !== '' && o['id'].length <= 120
    && (o['nature'] === 'direct' || o['nature'] === 'autre_compte')
    && ids(ecritures) && ids(payees) && payees.every((x) => ecritures.includes(x));
}
