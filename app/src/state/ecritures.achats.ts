import type { MotifSansContrepartie } from '../domain/calculs/banque';
import { compteDeDepense, comptesDesRapprochements, libelleCompteValide } from '../domain/calculs/comptes';
import type { EtatRapprochement } from '../domain/calculs/depenses';
import type { Depense, Faits } from './schema';
import { ecrireFaits, useFaits } from './store';

/**
 * Les écritures des dépenses et du relevé bancaire.
 *
 * Même motif que `ecritures.echeances` : aucune n'est déclenchable depuis le
 * Pilote, et le code d'entrée avait dépassé son budget. Elles appartiennent à
 * Achats et au relevé, chargés à la demande. Même état, même porte vers le
 * disque (`ecrireFaits`) : pas de second magasin.
 */

const faitsCourants = (): Faits => useFaits.getState().faits;

/**
 * Identifiant d'une nouvelle dépense — attribué ici, jamais par l'écran : deux
 * écrans qui les fabriqueraient chacun de leur côté finiraient par en produire
 * deux identiques. L'horloge seule ne suffit pas : deux ajouts dans la même
 * milliseconde — un import de plusieurs lignes — produiraient le même, et la
 * seconde dépense écraserait la première à la relecture.
 */
function identifiantDepense(existantes: readonly Depense[]): string {
  const connus = new Set(existantes.map((d) => d.id));
  let id = '';
  do {
    id = `dep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  } while (connus.has(id));
  return id;
}

/**
 * Ajoute un compte bancaire, ou dit pourquoi pas.
 *
 * L'identifiant est attribué ici, comme celui d'une dépense : il ne dépend pas
 * du libellé, pour que renommer un compte ne détache aucune opération.
 */
export function ajouterCompte(saisi: string): { readonly id: string } | { readonly motif: string } {
  const actuel = faitsCourants();
  const valide = libelleCompteValide(saisi, actuel.comptes);
  if ('motif' in valide) return valide;
  const connus = new Set(actuel.comptes.map((c) => c.id));
  let id = '';
  do {
    id = `cpt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  } while (connus.has(id));
  ecrireFaits({ ...actuel, comptes: [...actuel.comptes, { id, libelle: valide.libelle }] });
  return { id };
}

/**
 * Renomme un compte. L'identifiant ne bouge pas : aucune opération n'est
 * touchée, c'est la raison d'être de la référence par identifiant.
 */
export function renommerCompte(id: string, saisi: string): { readonly ok: true } | { readonly motif: string } {
  const actuel = faitsCourants();
  if (!actuel.comptes.some((c) => c.id === id)) return { motif: 'Ce compte n’existe plus.' };
  const valide = libelleCompteValide(saisi, actuel.comptes, id);
  if ('motif' in valide) return valide;
  ecrireFaits({
    ...actuel,
    comptes: actuel.comptes.map((c) => (c.id === id ? { ...c, libelle: valide.libelle } : c))
  });
  return { ok: true };
}

/**
 * Retire un compte : ses opérations et ses dépenses passent à « non précisé ».
 *
 * Une seule écriture pour les trois listes : retirer le compte en laissant son
 * identifiant sur des opérations ferait un identifiant orphelin, que le filtre
 * ne saurait plus nommer — une seconde vérité à côté de la liste des comptes.
 * Aucune opération n'est supprimée : seul le rattachement tombe. Une dépense
 * rapprochée à une opération sans compte retombe sur le sien (`compteDeDepense`),
 * d'où la remise à `null` des deux côtés.
 */
export function retirerCompte(id: string): void {
  const actuel = faitsCourants();
  if (!actuel.comptes.some((c) => c.id === id)) return;
  // Lu AVANT de détacher les opérations : après, `compteDeDepense` ne retrouverait
  // plus que le compte déclaré, et une dépense rapprochée sur ce compte (déclarée
  // ailleurs) passerait à l'autre compte au lieu de « non précisé ».
  const rapproches = comptesDesRapprochements(actuel.mouvementsBancaires);
  ecrireFaits({
    ...actuel,
    comptes: actuel.comptes.filter((c) => c.id !== id),
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) => (m.compteId === id ? { ...m, compteId: null } : m)),
    depenses: actuel.depenses.map((d) => (
      d.compteId === id || compteDeDepense(d.id, d.compteId, rapproches) === id ? { ...d, compteId: null } : d
    ))
  });
}

export function ajouterDepense(saisie: Omit<Depense, 'id'>): string {
  const actuel = faitsCourants();
  const id = identifiantDepense(actuel.depenses);
  ecrireFaits({ ...actuel, depenses: [...actuel.depenses, { ...saisie, id }] });
  return id;
}

/**
 * `id` est retiré de la modification par le type : une dépense ne change pas
 * d'identité, sinon les pièces qui la référencent la perdent.
 */
export function modifierDepense(id: string, modification: Partial<Omit<Depense, 'id'>>): void {
  const actuel = faitsCourants();
  ecrireFaits({
    ...actuel,
    depenses: actuel.depenses.map((d) => (d.id === id ? { ...d, ...modification } : d))
  });
}

/**
 * Supprime une dépense — et défait le rapprochement qui la désignait.
 *
 * Le mouvement du relevé rapproché à la dépense restait « Rapprochée » à une
 * écriture disparue : il sortait de la file « à traiter » sans contrepartie
 * au registre, et la tuile « à rapprocher » le taisait. Il y revient, comme
 * si on avait cliqué « Défaire ». La pièce jointe, elle, n'est pas touchée :
 * elle est à conservation légale, et l'archive la range parmi les pièces
 * sans fait.
 */
export function supprimerDepense(id: string): void {
  const actuel = faitsCourants();
  ecrireFaits({
    ...actuel,
    depenses: actuel.depenses.filter((d) => d.id !== id),
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
      (m.rapprocheAvec === id ? { ...m, rapprocheAvec: null } : m))
  });
}

/**
 * Rattache une pièce à une dépense — ou la détache avec `null`.
 *
 * C'est la seule action qui rend une TVA récupérable, et c'est voulu :
 * l'invariant « pas de TVA récupérable sans pièce » n'est pas contournable par
 * une autre porte.
 */
export function attacherJustificatif(id: string, justificatifId: string | null): void {
  modifierDepense(id, { justificatifId });
}

/** Pose, ou retire avec `null`, le lien vers la facture rangée ailleurs. Un repère, pas une pièce : il ne rend rien récupérable. */
export function definirLienDepense(id: string, lienPiece: string | null): void {
  modifierDepense(id, { lienPiece });
}

/** Corrige l'état de rapprochement d'une dépense. */
export function definirRapprochement(id: string, etat: EtatRapprochement): void {
  modifierDepense(id, { rapprochement: etat });
}

/**
 * Rattache un mouvement à une écriture — ou le détache avec `null`.
 *
 * L'appariement est une décision de l'utilisateur, jamais une déduction :
 * l'ancienne application appariait seule et n'en laissait aucune trace.
 * Rapprocher lève l'état « sans contrepartie » : les deux se contrediraient.
 */
export function rapprocherMouvement(mouvementId: string, ecritureId: string | null): void {
  const actuel = faitsCourants();
  ecrireFaits({
    ...actuel,
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
      (m.id === mouvementId
        ? { ...m, rapprocheAvec: ecritureId, sansContrepartie: null, ignoree: false } : m))
  });
}

/**
 * Déclare qu'aucune écriture ne correspond, et POURQUOI : `remuneration` pour
 * un virement qu'on s'est versé, `autre` pour des frais ou un remboursement,
 * `null` pour remettre le mouvement dans la file « à traiter ». Le motif ne
 * change aucun total ; il permet de répondre à « combien me suis-je versé ce
 * mois-ci ».
 */
export function marquerSansContrepartie(mouvementId: string, motif: MotifSansContrepartie | null): void {
  const actuel = faitsCourants();
  ecrireFaits({
    ...actuel,
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
      (m.id === mouvementId
        ? { ...m, sansContrepartie: motif, rapprocheAvec: null, ignoree: false } : m))
  });
}

/**
 * Écarte une opération qui ne regarde pas l'activité — ou la reprend avec
 * `false`, ce qui la remet dans la file « à traiter ».
 *
 * Ignorer lève le rapprochement et le motif : une ligne à la fois ignorée et
 * « sans contrepartie » compterait dans le solde calculé tout en étant dite
 * hors de tout total. Les trois états s'excluent ici, à l'écriture, pour que
 * les lecteurs n'aient jamais à départager.
 */
export function ignorerMouvement(mouvementId: string, ignoree: boolean): void {
  const actuel = faitsCourants();
  ecrireFaits({
    ...actuel,
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
      (m.id === mouvementId
        ? { ...m, ignoree, rapprocheAvec: null, sansContrepartie: null } : m))
  });
}

/** Efface tous les mouvements importés. Ne touche à aucune écriture. */
export function viderReleve(): void {
  ecrireFaits({ ...faitsCourants(), mouvementsBancaires: [] });
}

/**
 * Retire UNE opération du relevé — une ligne venue d'un autre compte, un
 * doublon d'un export mal découpé.
 *
 * Il n'y avait que `viderReleve` : pour écarter une ligne, il fallait tout
 * effacer et réimporter, en perdant chaque rapprochement fait à la main. Le
 * rapprochement de la ligne part avec elle — il est porté par le mouvement —,
 * mais la dépense ou la recette qu'elle désignait reste au registre : une
 * recette encaissée par ce rapprochement le reste. Corriger le montant d'une
 * ligne n'aurait pas de sens : c'est le relevé de la banque qui fait foi ; on
 * retire, et on réimporte s'il le faut.
 */
export function retirerMouvement(mouvementId: string): void {
  const actuel = faitsCourants();
  ecrireFaits({
    ...actuel,
    mouvementsBancaires: actuel.mouvementsBancaires.filter((m) => m.id !== mouvementId)
  });
}
