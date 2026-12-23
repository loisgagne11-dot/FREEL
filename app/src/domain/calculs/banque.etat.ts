import type { MouvementBancaire } from './banque';

/*
 * Isolé de `banque.ts` pour le paquet d'entrée, comme `banque.solde.ts` avant
 * lui : le solde calculé au premier rendu doit savoir si un mouvement attend
 * une décision, et cet unique test importé depuis `banque.ts` y ramenait tout
 * le module — import de relevé, empreintes, candidats au rapprochement —,
 * 1,3 Ko qu'aucun écran du premier rendu n'emploie.
 */

/** Ni rapprochée, ni pointée sans contrepartie, ni ignorée : elle attend une décision. */
export function estATraiter(m: MouvementBancaire): boolean {
  return m.rapprocheAvec === null && m.sansContrepartie === null && !m.ignoree;
}

/** Rangée par FREEL, et toujours rangée : une échéance supprimée depuis remet la ligne à traiter. */
export const classeeSeule = (m: MouvementBancaire): boolean =>
  (m.classement === 'seule' || m.classement === 'seule_payee' || m.classement === 'seule_notee') && !estATraiter(m);

/**
 * « 3 lignes t'attendent » : le même compte, dit de la même façon par la carte
 * Banque et par le Relevé. L'une disait « à rapprocher », l'autre « à classer »,
 * que le glossaire réserve aux débits d'un mois.
 */
export const lignesQuiAttendent = (n: number): string => (n === 1 ? '1 ligne t’attend' : `${n} lignes t’attendent`);
