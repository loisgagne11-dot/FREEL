import type { CommuneCfe, FichierCfe } from './communeCfe';

/*
 * Trouver la commune dans le fichier de son département. À part du calcul :
 * les provisions lisent la base votée sur chaque écran, et n'ont que faire de
 * comparer des noms de villes — ensemble, le lot des obligations passait son budget.
 */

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
