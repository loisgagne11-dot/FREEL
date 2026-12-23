import type { DateISO, Mois } from '../domain/types';
import type { ModeReglement } from '../domain/calculs/livreRecettes';
import { ecritureDAnnulation } from '../domain/calculs/ecritureRecette';
import { prochainNumero } from '../domain/calculs/numerotation';
import { emiseParFreel } from '../domain/calculs/emission';
import type { Faits, Recette } from './schema';
import { ecrireFaits, useFaits } from './store';
import { dateDuJour } from './selecteurs';

/**
 * Les écritures du livre des recettes : émettre, envoyer, encaisser, relancer,
 * annuler, supprimer un brouillon, joindre une pièce, dire le mois d'une
 * facture. Celles des lignes d'un autre logiciel — l'émission sur une ligne, la
 * correction — vivent dans `ecritures.lignes` : elles lisent le planning.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI ELLES SORTENT DU MAGASIN
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Même motif que `ecritures.carnet`, un lot plus tard. Le filet d'erreur et la
 * validation des éléments de liste ont fait passer le code d'entrée à
 * 80,12 / 80 Ko. Aucune de ces sept écritures n'est déclenchable depuis le
 * Pilote : elles appartiennent au facturier, à la rédaction d'une facture et
 * au livre des recettes, trois écrans chargés à la demande. Elles emportaient
 * pourtant la numérotation et l'écriture d'annulation dans le premier rendu.
 *
 * Les gardes restent avec les écritures — un brouillon ne s'envoie pas, une
 * facture émise ne se supprime pas, une recette encaissée ne se réencaisse
 * pas. Elles lisent le même état (`useFaits.getState()`) et passent par la
 * même porte vers le disque (`ecrireFaits`) : pas de second magasin.
 */

const faitsCourants = (): Faits => useFaits.getState().faits;

const avecRecettes = (actuel: Faits, recettes: readonly Recette[]): Faits =>
  ({ ...actuel, recettes });

type SaisieRecette = Omit<Recette, 'id' | 'numero'> & { readonly numero?: string };

const nouvelId = (): string =>
  `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Le numéro d'une recette : celui fourni, sinon le suivant de l'année — sauf
 * pour un BROUILLON, qui n'en reçoit pas.
 *
 * Un brouillon numéroté réservait son numéro : la facture émise entre-temps
 * passait au-dessus. Abandonné, le brouillon laissait un trou au registre ;
 * émis plus tard, il portait un numéro plus petit qu'une facture antérieure,
 * et la chronologie que la numérotation doit montrer était rompue. Le numéro
 * naît à l'émission, dans l'ordre des émissions (lot 29).
 */
function numeroDe(saisie: SaisieRecette, autres: readonly Recette[]): string {
  const fourni = saisie.numero?.trim() ?? '';
  if (fourni !== '' || (saisie.emiseLe === null && saisie.encaisseeLe === null)) return fourni;
  const emiseLe = saisie.emiseLe ?? saisie.encaisseeLe;
  if (emiseLe === null) return fourni;
  const suivant = prochainNumero(autres, { emiseLe, moisFacture: saisie.moisFacture ?? null });
  // L'écran ne propose pas d'émettre quand la suite est refusée (`numeroSuivant`) :
  // arriver ici quand même, c'est inscrire une facture sans numéro, qu'aucune
  // relecture du livre ne rattraperait. Mieux vaut l'échec visible.
  if (suivant.statut === 'refuse') throw new Error(suivant.motif);
  return suivant.valeur;
}

/**
 * Ajoute une recette. Le numéro est attribué ici s'il n'est pas fourni : la
 * continuité de la numérotation est une exigence du registre, pas une
 * commodité d'affichage. Un brouillon n'en reçoit pas : voir `numeroDe`.
 */
export function ajouterRecette(saisie: SaisieRecette): string {
  const actuel = faitsCourants();
  const id = nouvelId();
  const recette: Recette = { ...saisie, id, numero: numeroDe(saisie, actuel.recettes) };
  ecrireFaits(avecRecettes(actuel, [...actuel.recettes, recette]));
  return id;
}

/**
 * Dit le mois qu'une facture déjà au livre couvre — celle d'avant le schéma
 * 29, qui ne le disait pas. Rend le motif du refus, ou `null`.
 *
 * Le mois couvert n'est imprimé par FREEL sur aucun document — la réédition
 * lit les lignes conservées —, c'est un fait de suivi : le dire ne réécrit
 * pas une facture que le client a reçue. Un avoir n'a pas de mois à lui : il
 * suit la facture qu'il annule.
 */
export function rattacherAuMois(id: string, mois: Mois): string | null {
  const actuel = faitsCourants();
  const recette = actuel.recettes.find((r) => r.id === id);
  if (recette === undefined) return 'Recette introuvable.';
  if (recette.emiseLe === null) return 'Ce brouillon n’est pas émis : il ne couvre encore aucun mois.';
  if (typeof recette.annuleEcriture === 'string') return 'Un avoir suit la facture qu’il annule : il n’a pas de mois à lui.';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/u.test(mois)) return 'Ce mois n’a pas une forme lisible.';
  ecrireFaits(avecRecettes(actuel, actuel.recettes.map((r) => (r.id === id ? { ...r, moisFacture: mois } : r))));
  return null;
}

/** Ce qu'un brouillon garde de la rédaction : tout, sauf la date et le numéro. */
/* `moisFacture` depuis le lot 70 : un brouillon repris de « La facture du mois »
   garde son mois, et le facturier sait alors que ce mois a déjà sa facture en
   cours — sans lui, il proposait d'en émettre une seconde à côté. */
export type SaisieBrouillon = Pick<Recette, 'clientNom' | 'libelle' | 'montant' | 'tvaCollectee' | 'lignes' | 'referenceCommande' | 'moisFacture' | 'missionIds'>;

/**
 * Enregistre la rédaction en BROUILLON — crée-le (`id` nul) ou remplace-le.
 *
 * Pas de numéro, pas de date d'émission : rien n'est sorti. Rend l'id du
 * brouillon, ou un motif quand l'id désigne une facture déjà émise — la
 * réécrire changerait un document qu'un client a peut-être déjà reçu.
 */
export function enregistrerBrouillon(
  id: string | null, saisie: SaisieBrouillon
): { readonly id: string } | { readonly motif: string } {
  const actuel = faitsCourants();
  const brouillon = { ...saisie, emiseLe: null, encaisseeLe: null, modeReglement: null, numero: '' };
  if (id === null) {
    const nouveau: Recette = { ...brouillon, id: nouvelId() };
    ecrireFaits(avecRecettes(actuel, [...actuel.recettes, nouveau]));
    return { id: nouveau.id };
  }
  const existant = actuel.recettes.find((r) => r.id === id);
  if (existant === undefined) return { motif: 'Ce brouillon n’existe plus : il a été supprimé entre-temps.' };
  if (existant.emiseLe !== null) return { motif: 'Cette facture a déjà été émise : elle ne redevient pas un brouillon.' };
  ecrireFaits(avecRecettes(actuel, actuel.recettes.map((r) => (r.id === id ? { ...r, ...brouillon } : r))));
  return { id };
}

/**
 * Émet un brouillon enregistré, SOUS SON IDENTIFIANT.
 *
 * Ajouter une recette émise puis supprimer le brouillon aurait perdu ce qui
 * lui est déjà rattaché — la pièce jointe — et, entre les deux écritures,
 * compté la facture deux fois. Le numéro est attribué maintenant : c'est
 * l'émission qui le fait naître.
 */
export function emettreBrouillon(id: string, saisie: SaisieRecette): string | null {
  const actuel = faitsCourants();
  const existant = actuel.recettes.find((r) => r.id === id);
  if (existant === undefined) return 'Ce brouillon n’existe plus : il a été supprimé entre-temps.';
  if (existant.emiseLe !== null) return 'Ce brouillon a déjà été émis.';
  const autres = actuel.recettes.filter((r) => r.id !== id);
  const emise: Recette = { ...existant, ...saisie, id, numero: numeroDe(saisie, autres) };
  ecrireFaits(avecRecettes(actuel, actuel.recettes.map((r) => (r.id === id ? emise : r))));
  return null;
}

/**
 * Passe une recette en encaissé.
 *
 * La date ET le mode de règlement sont exigés ensemble : ce sont deux mentions
 * obligatoires du livre des recettes, et l'ancienne application n'en portait
 * aucune. Rend le motif du refus, ou `null`.
 */
export function encaisserRecette(
  id: string,
  encaisseeLe: DateISO,
  modeReglement: ModeReglement
): string | null {
  const r = encaissee(faitsCourants(), id, encaisseeLe, modeReglement);
  if ('motif' in r) return r.motif;
  ecrireFaits(r.faits);
  return null;
}

/** La même chose sans l'écrire : « Enregistrer » le relevé encaisse trois factures en une seule écriture. */
export function encaissee(
  actuel: Faits, id: string, encaisseeLe: DateISO, modeReglement: ModeReglement
): { readonly faits: Faits } | { readonly motif: string } {
  const recette = actuel.recettes.find((r) => r.id === id);
  if (recette === undefined) return { motif: 'Recette introuvable.' };
  if (recette.encaisseeLe !== null) {
    // Réencaisser reviendrait à modifier une écriture déjà portée au registre.
    // La correction passe par une annulation.
    return { motif: 'Cette recette est déjà encaissée. Pour la corriger, annule-la : '
      + 'le livre des recettes se tient en ajout seul.' };
  }
  // Une facture annulée par un avoir ne rapporte plus rien : l'encaisser
  // porterait au livre un chiffre d'affaires que l'avoir a déjà effacé, et le
  // rapprochement bancaire peut très bien la proposer pour un virement du
  // même montant. Même refus pour l'écriture d'annulation elle-même.
  if (typeof recette.annuleEcriture === 'string'
    || actuel.recettes.some((r) => r.annuleEcriture === id)) {
    return { motif: 'Cette facture est annulée par un avoir : il n’y a plus rien à '
      + 'encaisser.' };
  }
  return { faits: avecRecettes(actuel, actuel.recettes.map((r) => (r.id === id ? { ...r, encaisseeLe, modeReglement } : r))) };
}

/**
 * Consigne qu'une facture a été relancée, à cette date.
 *
 * C'est un FAIT, au même titre qu'un encaissement : il commande le ton de la
 * relance suivante — rappel, puis ferme, puis mise en demeure — et répond à
 * « je l'ai relancé quand ? ». L'application n'envoie rien : elle rédige, et
 * consigne que tu as envoyé. Prétendre expédier sans savoir ni tracer ni
 * prouver l'envoi ne vaudrait rien le jour où il faudrait démontrer qu'on a
 * relancé.
 */
export function consignerRelance(id: string, le: DateISO): void {
  const actuel = faitsCourants();
  ecrireFaits(avecRecettes(actuel, actuel.recettes.map((r) => {
    if (r.id !== id) return r;
    const faites = r.relancesLe ?? [];
    // Deux relances le même jour sont une double frappe, pas deux démarches :
    // les compter ferait passer au ton suivant sans qu'un second message soit
    // parti.
    if (faites.includes(le)) return r;
    return { ...r, relancesLe: [...faites, le] };
  })));
}

/**
 * Consigne qu'une facture a été ENVOYÉE au client, à cette date.
 *
 * Émise n'est pas envoyée : le document peut exister, porter son numéro et sa
 * date, et dormir dans un dossier — le cas courant en fin de mois. Les
 * confondre fait relancer un client qui n'a jamais reçu la facture, et laisse
 * sans réponse à « je ne l'ai jamais reçue ». Une DATE et non un booléen : un
 * statut qu'aucune date ne prouve ne prouve rien. Rend le motif du refus, ou
 * `null`.
 *
 * Elle se réécrit : c'est ainsi qu'elle se CORRIGE. Elle n'est imprimée sur
 * aucun document, contrairement à la date d'émission.
 */
export function marquerEnvoyee(id: string, le: DateISO): string | null {
  const actuel = faitsCourants();
  const recette = actuel.recettes.find((r) => r.id === id);
  if (recette === undefined) return 'Recette introuvable.';

  // Un brouillon n'a pas de document à envoyer : il n'a ni numéro définitif ni
  // date. L'envoyer d'abord et l'émettre ensuite mettrait la date d'envoi avant
  // la date de la facture.
  if (recette.emiseLe === null) {
    return 'Ce brouillon n’a pas encore été émis : émets-le d’abord, '
      + 'il prendra son numéro et sa date.';
  }
  if (le < recette.emiseLe) {
    return 'Une facture ne peut pas partir avant d’exister : la date d’envoi '
      + 'est antérieure à sa date d’émission.';
  }
  // La date se choisit désormais (22/11) : un envoi daté de demain ferait
  // courir la relance d'une facture qui n'est pas partie.
  if (le > dateDuJour()) {
    return 'Cette date n’est pas encore arrivée : on consigne un envoi fait, pas prévu.';
  }
  ecrireFaits(avecRecettes(actuel, actuel.recettes.map((r) =>
    (r.id === id ? { ...r, envoyeeLe: le } : r))));
  return null;
}

/**
 * Annule une recette ÉMISE par une écriture inverse.
 *
 * Rien n'est supprimé : les deux écritures restent visibles et leur somme est
 * nulle. Un registre qu'on peut réécrire ne prouve rien. Une facture émise mais
 * jamais encaissée s'annule elle aussi — c'est un avoir : l'écriture inverse
 * reste alors hors du livre (`encaisseeLe` à `null`), mais elle neutralise le
 * montant resté à rentrer.
 */
export function annulerRecette(id: string, aujourdhui?: DateISO): string | null {
  const actuel = faitsCourants();
  const origine = actuel.recettes.find((r) => r.id === id);
  if (origine === undefined) return 'Recette introuvable.';
  if (origine.emiseLe === null) {
    return 'Ce brouillon n’a jamais été émis : il se supprime, il n’y a rien '
      + 'à annuler.';
  }
  const jour = aujourdhui ?? dateDuJour();
  if (actuel.recettes.some((r) => r.id === `${origine.id}-annulation`)) {
    return 'Cette recette a déjà été annulée.';
  }
  /* L'avoir d'une facture de FREEL prend le numéro suivant de la suite, daté
     du jour (lot 73) — les MÊMES entrées que la facture suivante : `numeroSuivant`.
     Quand FREEL ne sait pas continuer la suite, il n'émet pas : un avoir sans
     numéro de la suite serait la seconde numérotation qu'il refuse déjà pour
     les factures. L'avoir d'une facture d'un autre logiciel se fait là-bas. */
  let numero: string | undefined;
  if (emiseParFreel(origine)) {
    const suite = prochainNumero(actuel.recettes, { emiseLe: jour });
    if (suite.statut === 'refuse') return `L’avoir n’a pas pu être numéroté. ${suite.motif}`;
    numero = suite.valeur;
  }
  const inverse = ecritureDAnnulation(origine, jour, `${origine.id}-annulation`, numero);

  // Une facture jamais encaissée n'a pas d'écriture au livre : l'avoir n'en
  // crée donc pas non plus. Il neutralise le reste à rentrer, sans inscrire au
  // registre un encaissement qui n'a pas eu lieu.
  const ecriture = origine.encaisseeLe === null ? { ...inverse, encaisseeLe: null } : inverse;
  ecrireFaits(avecRecettes(actuel, [...actuel.recettes, ecriture]));
  return null;
}

/**
 * Supprime un BROUILLON — une recette jamais émise.
 *
 * Le critère est l'émission, pas l'encaissement : un numéro porté par une
 * facture sortie ne peut plus disparaître, sous peine de laisser un trou dans
 * la numérotation. Un brouillon n'a jamais circulé : le supprimer libère son
 * numéro, et c'est ce qu'il faut — le réserver créerait précisément le trou
 * qu'on cherche à éviter.
 */
export function supprimerBrouillon(id: string): string | null {
  const actuel = faitsCourants();
  const recette = actuel.recettes.find((r) => r.id === id);
  if (recette === undefined) return 'Recette introuvable.';
  if (recette.emiseLe !== null) {
    return 'Cette facture a été émise : son numéro est sorti, et la supprimer '
      + 'laisserait un trou dans la numérotation. Annule-la par un avoir.';
  }
  /* Payée, elle est au livre des recettes, qui se tient en ajout seul : une
     reprise sans date d'émission perdait son encaissement avec elle. */
  if (recette.encaisseeLe !== null) return 'Cette facture est payée : elle est au livre des recettes. Ajoute sa date d’émission.';
  ecrireFaits(avecRecettes(actuel, actuel.recettes.filter((r) => r.id !== id)));
  return null;
}

/** Pose, ou retire avec `null`, le lien vers la facture rangée ailleurs. Un repère, pas une pièce. */
export function definirLienRecette(id: string, lienPiece: string | null): void {
  const actuel = faitsCourants();
  ecrireFaits(avecRecettes(actuel, actuel.recettes.map((r) => (r.id === id ? { ...r, lienPiece } : r))));
}

/**
 * Rattache une pièce à une recette — ou la détache avec `null`.
 *
 * Une facture établie ailleurs, ou reprise de l'ancienne version, n'a aucun
 * autre moyen d'être jointe à son document d'origine ; l'audit comptable ne
 * reconnaît une pièce que si elle est effectivement conservée.
 */
export function attacherJustificatifRecette(id: string, justificatifId: string | null): void {
  const actuel = faitsCourants();
  ecrireFaits(avecRecettes(actuel, actuel.recettes.map((r) =>
    (r.id === id ? { ...r, justificatifId } : r))));
}
