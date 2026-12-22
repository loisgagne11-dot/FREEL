import type { Euros } from '../types';
import { euros } from '../types';
import { revalorisationBaseCfe, trancheBaseCfe } from '../bareme/cfe.base';

/**
 * La commune du siège, dans les fichiers que l'administration publie
 * (`public/cfe`, fabriqués par `scripts/generer-cfe.mjs`).
 *
 * Demande du propriétaire (22/12) : appliquer les règles en vigueur d'après
 * l'adresse du siège et l'année de création, plutôt que de faire recopier un
 * avis. Le TAUX est publié pour toutes les communes, un an en retard ; la BASE
 * votée ne l'est que là où une délibération a été transmise — 21 675 communes
 * sur 34 874. Ailleurs on ne reconduit rien : l'écran demande la base de
 * l'avis, dans la fourchette nationale.
 */
export interface FichierCfe {
  /** L'année des taux. */
  readonly taux: number;
  /** L'année des bases. */
  readonly bases: number;
  /** Les six montants votés, par tranche de chiffre d'affaires ; 0 = pas publié. */
  readonly grilles: readonly (readonly number[])[];
  /** [nom, codes postaux, taux en %, rang de sa grille ou −1]. */
  readonly communes: readonly (readonly [string, string, number, number])[];
}

export interface CommuneCfe {
  readonly nom: string;
  readonly taux: number;
  readonly anneeTaux: number;
  readonly anneeBases: number;
  readonly grille: readonly number[] | null;
}

/** Le fichier qui porte un code postal : son département, ou les trois chiffres outre-mer. */
export function prefixeCodePostal(codePostal: string): string | null {
  const cp = codePostal.replace(/\s/gu, '');
  if (!/^\d{5}$/u.test(cp)) return null;
  return cp.startsWith('97') ? cp.slice(0, 3) : cp.slice(0, 2);
}

/** « St-Étienne Cedex 2 », « SAINT ETIENNE » : le même nom. */
const cle = (nom: string): string => nom.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
  .replace(/\bCEDEX\b.*$/u, '').replace(/[^A-Z]+/gu, ' ').trim()
  .replace(/\bSTE\b/gu, 'SAINTE').replace(/\bST\b/gu, 'SAINT')
  .replace(/ (?:ER?|E|EME)(?: ARRONDISSEMENT)?$/u, '');

/**
 * Le code postal d'abord, le nom ensuite. Un code postal couvre souvent
 * plusieurs communes, et un nom se répète d'un département à l'autre : le nom
 * seul donnerait le taux d'une autre. Un code CEDEX n'est à personne : le nom
 * décide alors, s'il est unique dans le fichier. Deux candidates : aucune.
 */
export function trouverCommuneCfe(f: FichierCfe, codePostal: string, ville: string): CommuneCfe | null {
  const cp = codePostal.replace(/\s/gu, '');
  const memeCode = f.communes.filter((c) => c[1].split(' ').includes(cp));
  const memeNom = (c: FichierCfe['communes'][number]): boolean => cle(c[0]) === cle(ville);
  const candidates = memeCode.length === 1 ? memeCode : (memeCode.length > 1 ? memeCode : f.communes).filter(memeNom);
  const trouvee = candidates.length === 1 ? candidates[0] : undefined;
  if (trouvee === undefined) return null;
  const [nom, , taux, rang] = trouvee;
  return { nom, taux, anneeTaux: f.taux, anneeBases: f.bases, grille: f.grilles[rang] ?? null };
}

/**
 * La base minimum votée, pour une année et un chiffre d'affaires de référence.
 * L'année qui suit le fichier, elle est relevée d'office (BOI-IF-CFE-20-20-40-10,
 * § 160) ; au-delà, ou sans délibération publiée, `null`.
 */
export function baseVotee(c: CommuneCfe, annee: number, caDeReference: Euros): Euros | null {
  const votee = c.grille?.[trancheBaseCfe(caDeReference)] ?? 0;
  if (votee <= 0) return null;
  if (annee === c.anneeBases) return euros(votee);
  const hausse = annee === c.anneeBases + 1 ? revalorisationBaseCfe(annee) : null;
  return hausse === null ? null : euros(Math.round(votee * (1 + hausse)));
}
