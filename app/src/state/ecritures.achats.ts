import type { MotifSansContrepartie, PartImpot } from '../domain/calculs/banque';
import { partImpotTient } from '../domain/calculs/banque.virement';
import { compteDeDepense, comptesDesRapprochements, libelleCompteValide } from '../domain/calculs/comptes';
import { regroupementDe } from '../domain/calculs/banque.regroupements';
import type { EtatRapprochement } from '../domain/calculs/depenses';
import { validerPaiement } from '../domain/calculs/paiement';
import type { Echeance } from '../domain/calculs/provisions';
import type { Depense, Faits } from './schema';
import { RESTE_REPRIS, delierEcritures, horsDuRegroupement, resteReprisApres } from './liensDuReleve';
import { dateDuJour } from './selecteurs';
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

/** Le dossier, cette ligne sortie de son regroupement s'il y en a un : voir `horsDuRegroupement`. */
function sansGroupe(mouvementId: string, rendreDues: boolean): Faits {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  return m === undefined ? actuel : horsDuRegroupement(actuel, m, rendreDues);
}

/**
 * Identifiant d'une nouvelle dépense — attribué ici, jamais par l'écran : deux
 * écrans qui les fabriqueraient chacun de leur côté finiraient par en produire
 * deux identiques. L'horloge seule ne suffit pas : deux ajouts dans la même
 * milliseconde — un import de plusieurs lignes — produiraient le même, et la
 * seconde dépense écraserait la première à la relecture.
 */
export function identifiantDepense(existantes: readonly Depense[]): string {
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
  const rapproches = comptesDesRapprochements(actuel.mouvementsBancaires, actuel.regroupements);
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
  const { tauxTva, provenance } = modification;
  const lue = actuel.depenses.find((d) => d.id === id);
  /* Un taux saisi n'est plus supposé. Une fois d'une dépense qui revient dit
     celui des autres : la prochaine facture du même abonnement porte la même TVA. */
  const r = tauxTva !== undefined && lue?.tauxSuppose === true ? lue.recurrenteId ?? null : null;
  const dit = { ...(tauxTva === undefined ? {} : { tauxTva, tauxSuppose: null }), ...(provenance === undefined ? {} : { provenance }) };
  ecrireFaits({
    ...actuel,
    depenses: actuel.depenses.map((d) => (d.id === id ? { ...d, ...dit, ...modification }
      : r !== null && d.recurrenteId === r && d.tauxSuppose === true ? { ...d, ...dit } : d)),
    ...(r === null ? {} : { depensesRecurrentes: actuel.depensesRecurrentes.map((x) => (x.id === r && x.tauxSuppose === true ? { ...x, ...dit } : x)) })
  });
}

/**
 * « Oui, c'est la TVA de la facture. » Une dépense qui revient le retient pour
 * elle et pour toutes ses fois : douze factures du même abonnement auraient
 * posé douze fois la même question.
 */
export function confirmerTaux(id: string): void {
  const actuel = faitsCourants();
  const lue = actuel.depenses.find((d) => d.id === id);
  if (lue === undefined) return;
  const r = lue.recurrenteId ?? null;
  const sienne = (d: Depense): boolean => d.id === id || (r !== null && d.recurrenteId === r && d.tauxTva === lue.tauxTva);
  ecrireFaits({
    ...actuel,
    depenses: actuel.depenses.map((d) => (d.tauxSuppose === true && sienne(d) ? { ...d, tauxSuppose: null } : d)),
    depensesRecurrentes: actuel.depensesRecurrentes.map((x) => (x.id === r && x.tauxSuppose === true ? { ...x, tauxSuppose: null } : x))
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
    ...delierEcritures(actuel, new Set([id]))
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
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE ÉCHÉANCE IMPAYÉE EST PAYÉE PAR LE MÊME GESTE, EN UNE ÉCRITURE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La ligne du relevé dit la date et le montant du débit : les redemander dans
 * un formulaire n'apprendrait rien. Lier sans payer serait pire que ne rien
 * faire — la ligne rapprochée ne compte plus, l'échéance pas encore payée non
 * plus, et le solde remonterait de l'argent parti. D'où une seule écriture.
 *
 * Défaire reprend ce que le geste a écrit : un paiement à la date ET au montant
 * de la ligne. Un paiement saisi à une autre date est un fait que l'utilisateur
 * a posé, et il reste. Saisi à la même date, il s'efface aussi — la ligne est
 * alors reproposée, et un clic le remet ; l'inverse aurait laissé payée, sans
 * que rien ne le dise, une échéance pointée par erreur.
 *
 * Rend le motif du refus (`validerPaiement`), ou `null`.
 */
export function rapprocherMouvement(mouvementId: string, ecritureId: string | null): string | null {
  const r = rapprocher(faitsCourants(), mouvementId, ecritureId);
  if ('motif' in r) return r.motif;
  ecrireFaits(r.faits);
  return null;
}

/** La même chose sans l'écrire : régler une échéance prévue la crée et la paie en une seule écriture. */
export function rapprocher(
  courants: Faits, mouvementId: string, ecritureId: string | null
): { readonly faits: Faits } | { readonly motif: string } {
  const portee = courants.mouvementsBancaires.find((m) => m.id === mouvementId);
  if (portee === undefined) return { motif: 'Cette ligne n’est plus au relevé.' };
  const groupe = regroupementDe(portee, courants.regroupements);
  if (groupe !== null && resteReprisApres(courants, groupe.id)) {
    return { motif: RESTE_REPRIS };
  }
  const actuel = horsDuRegroupement(courants, portee, true);
  const ligne = { ...portee, ...(groupe === null ? {} : { rapprocheAvec: null }) };
  const debite = -ligne.montant;

  let echeances = actuel.echeances;
  const remplacer = (id: string, paiement: Pick<Echeance, 'payeeLe' | 'montantPaye'>): void => {
    echeances = echeances.map((e) => (e.id === id ? { ...e, ...paiement } : e));
  };
  const quittee = ligne.rapprocheAvec === ecritureId
    ? undefined : echeances.find((e) => e.id === ligne.rapprocheAvec);
  if (quittee !== undefined && quittee.payeeLe === ligne.date
    && Math.abs((quittee.montantPaye ?? quittee.montant) - debite) < 0.005) {
    remplacer(quittee.id, { payeeLe: null, montantPaye: null });
  }
  const reglee = echeances.find((e) => e.id === ecritureId);
  if (reglee !== undefined && reglee.payeeLe === null) {
    const paiement = validerPaiement(ligne.date, String(debite), reglee.montant, dateDuJour());
    if (!paiement.ok) return { motif: paiement.erreur };
    remplacer(reglee.id, { payeeLe: paiement.payeeLe, montantPaye: paiement.montantPaye });
  }

  return {
    faits: {
      ...actuel,
      echeances,
      mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
        (m.id === mouvementId
          ? { ...m, rapprocheAvec: ecritureId, sansContrepartie: null, impot: null, ignoree: false, classement: null } : m))
    }
  };
}

/**
 * Déclare qu'aucune écriture ne correspond, et POURQUOI : `remuneration` pour
 * un virement qu'on s'est versé, `autre` pour des frais ou un remboursement,
 * `null` pour remettre le mouvement dans la file « à traiter ». Le motif ne
 * change aucun total ; il permet de répondre à « combien me suis-je versé ce
 * mois-ci ».
 */
export function marquerSansContrepartie(mouvementId: string, motif: MotifSansContrepartie | null): void {
  classer(mouvementId, motif, null);
}

/**
 * Un virement vers le compte personnel qui comprend de l'impôt : la part et
 * l'année de revenus qu'elle règle. Rend `false`, sans rien écrire, si la part
 * dépasse le virement ou si l'année n'est ni la sienne ni la précédente.
 */
export function classerVirementAvecImpot(mouvementId: string, part: PartImpot): boolean {
  const ligne = faitsCourants().mouvementsBancaires.find((m) => m.id === mouvementId);
  if (ligne === undefined || !partImpotTient(ligne, part)) return false;
  classer(mouvementId, 'remuneration', part);
  return true;
}

/* La part suit le classement : gardée sur une ligne reprise, elle reviendrait
   toute seule le jour où la ligne redevient un versement. */
function classer(mouvementId: string, motif: MotifSansContrepartie | null, impot: PartImpot | null): void {
  const actuel = sansGroupe(mouvementId, true);
  ecrireFaits({
    ...actuel,
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
      (m.id === mouvementId
        ? { ...m, sansContrepartie: motif, impot, rapprocheAvec: null, ignoree: false, classement: null } : m))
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
  const actuel = sansGroupe(mouvementId, true);
  ecrireFaits({
    ...actuel,
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
      (m.id === mouvementId
        ? { ...m, ignoree, rapprocheAvec: null, sansContrepartie: null, impot: null, classement: null } : m))
  });
}

/** Efface tous les mouvements importés. Ne touche à aucune écriture. */
export function viderReleve(): void {
  ecrireFaits({ ...faitsCourants(), mouvementsBancaires: [], regroupements: [] });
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
  // Ce que son regroupement avait payé le reste : seule la ligne s'en va.
  const actuel = sansGroupe(mouvementId, false);
  ecrireFaits({
    ...actuel,
    mouvementsBancaires: actuel.mouvementsBancaires.filter((m) => m.id !== mouvementId)
  });
}
