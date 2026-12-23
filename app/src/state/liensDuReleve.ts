import type { MouvementBancaire } from '../domain/calculs/banque';
import { regroupementDe, resteSurLAutreCompte } from '../domain/calculs/banque.regroupements';
import type { Faits } from './schema';

/**
 * Ce que deviennent les liens du relevé quand une écriture ou une ligne s'en va.
 *
 * Pur, et en un seul endroit : une dépense supprimée, une échéance repassée à
 * payer, une saisie retirée, chacune déliait ses lignes à sa façon, et aucune
 * n'aurait connu les regroupements.
 */

type Liens = Pick<Faits, 'mouvementsBancaires' | 'regroupements'>;

/**
 * Délie des écritures disparues ou redevenues dues.
 *
 * Une ligne qui n'en désignait qu'une revient à traiter. Un regroupement direct
 * ne tombe plus juste : il se défait entier. Un virement vers l'autre compte,
 * lui, reste vrai — l'argent y est toujours, et le reste grossit d'autant.
 */
export function delierEcritures(faits: Faits, parties: ReadonlySet<string>): Liens {
  const defaits = new Set(faits.regroupements
    .filter((g) => g.nature === 'direct' && g.ecritures.some((id) => parties.has(id))).map((g) => g.id));
  const garder = (id: string): boolean => !parties.has(id);
  return {
    mouvementsBancaires: faits.mouvementsBancaires.map((m) =>
      (m.rapprocheAvec !== null && (parties.has(m.rapprocheAvec) || defaits.has(m.rapprocheAvec)) ? { ...m, rapprocheAvec: null } : m)),
    regroupements: faits.regroupements.filter((g) => !defaits.has(g.id)).map((g) =>
      (g.ecritures.some((id) => parties.has(id)) ? { ...g, ecritures: g.ecritures.filter(garder), payees: g.payees.filter(garder) } : g))
      // Ni ligne ni écriture : il ne dit plus rien.
      .filter((g) => g.ecritures.length > 0 || faits.mouvementsBancaires.some((m) => m.rapprocheAvec === g.id))
  };
}

/**
 * Défait un regroupement : ses lignes reviennent à traiter. `rendreDues` : les
 * échéances qu'il avait marquées payées le redeviennent. Les factures qu'il a
 * encaissées le restent — le livre des recettes ne s'efface pas.
 */
export function dissoudre(faits: Faits, id: string, rendreDues: boolean): Faits {
  const g = faits.regroupements.find((x) => x.id === id);
  if (g === undefined) return faits;
  const payees = new Set(rendreDues ? g.payees : []);
  return {
    ...faits,
    regroupements: faits.regroupements.filter((x) => x.id !== id),
    echeances: faits.echeances.map((e) => (payees.has(e.id) ? { ...e, payeeLe: null, montantPaye: null } : e)),
    mouvementsBancaires: faits.mouvementsBancaires.map((m) => (m.rapprocheAvec === id ? { ...m, rapprocheAvec: null, classement: null } : m))
  };
}

/**
 * Le dossier, sa ligne sortie de son regroupement. À appeler avant tout geste
 * qui reclasse UNE ligne : laissée dans le groupe, la somme des autres ne
 * tomberait plus juste sans que rien ne le dise.
 */
export function horsDuRegroupement(faits: Faits, m: Pick<MouvementBancaire, 'rapprocheAvec'>, rendreDues: boolean): Faits {
  const g = regroupementDe(m, faits.regroupements);
  return g === null ? faits : dissoudre(faits, g.id, rendreDues);
}

export const RESTE_REPRIS = 'Un prélèvement plus récent se sert de ce qui restait de ce virement : défais-le d’abord.';

/** Ce regroupement défait, resterait-il moins que rien sur l'autre compte ? Un autre s'est alors servi du reste. */
export const resteReprisApres = (faits: Faits, id: string): boolean => resteSurLAutreCompte(dissoudre(faits, id, true)) < -0.005;
