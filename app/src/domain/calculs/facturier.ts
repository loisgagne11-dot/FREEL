import type { DateISO, Euros } from '../types';
import type { TvaNonDue } from './tvaNonDue';
import type { TvaEnDedans } from './tvaEnDedans';
import { euros } from '../types';
import { joursEntre } from '../dates';

/**
 * Le suivi des factures — de l'émission au règlement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE MODULE EXISTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le livre des recettes ne montre que les ENCAISSEMENTS : c'est sa définition,
 * et il a raison de s'y tenir. Mais celui qui facture a besoin de voir ses
 * factures, toutes, dans un seul endroit — y compris celles qui ne sont pas
 * encore réglées, et celles qui ne le seront jamais.
 *
 * Sans cette vue, l'application demandait de deviner : les brouillons nulle
 * part, les factures en attente dans un écran, les encaissements dans un
 * autre, et aucun moyen de passer de l'un à l'autre. On ne pouvait donc PAS
 * enregistrer un règlement — le geste le plus fréquent de tous.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE STATUT EST DÉRIVÉ, JAMAIS STOCKÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Invariant n°5. L'ancienne application portait un champ `status` que l'on
 * pouvait mettre à « payée » sans date d'encaissement : le registre affichait
 * alors une facture réglée dont aucune écriture ne prouvait le règlement.
 *
 * Ici, le statut se LIT sur les faits : la date d'émission, la date
 * d'encaissement, l'écriture d'annulation. Deux faits ne peuvent pas se
 * contredire, parce qu'il n'y a qu'un seul jeu de faits.
 */

/**
 * Le délai supplétif, faute de client rattaché au carnet.
 *
 * Trente jours : c'est le délai légal à défaut de convention (art. L441-10 du
 * code de commerce). Retenir zéro afficherait « en retard » dès le jour de
 * l'émission, et une étiquette qu'on voit toujours cesse d'être lue.
 */
/* `DELAI_PAIEMENT_DEFAUT` et `echeanceDe` vivaient ici, en nombre de jours.
   Ils sont partis dans `delaiPaiement.ts`, qui sait dire « fin de mois » — ce
   qu'une addition de jours ne peut pas. Deux représentations d'une même notion
   finissent par ne pas tomber d'accord ; il n'en reste qu'une. */

/**
 * Les états d'une facture.
 *
 * `annulation` et `annulee` sont deux choses distinctes : l'avoir lui-même, et
 * la facture qu'il neutralise. Les confondre ferait disparaître l'un des deux
 * de la liste, alors que le registre exige que les DEUX restent visibles.
 */
export type StatutFacture =
  | 'brouillon'
  | 'emise'
  | 'envoyee'
  | 'en_retard'
  | 'encaissee'
  | 'annulee'
  | 'annulation';

/** Ce qu'il faut d'une recette pour la suivre. Volontairement minimal. */
export interface RecetteSuivie {
  readonly id: string;
  /** Un total repris au démarrage : pas une facture, donc ni client ni délai de paiement. */
  readonly reprise?: boolean;
  readonly clientNom: string;
  readonly libelle: string;
  readonly montant: Euros;
  readonly emiseLe: DateISO | null;
  /** Date d'envoi au client. `undefined` sur les recettes d'avant le schéma 8. */
  readonly envoyeeLe?: DateISO | null;
  readonly encaisseeLe: DateISO | null;
  readonly numero: string;
  readonly annuleEcriture?: string | null;
  /**
   * L'échéance imprimée sur la facture. `undefined` avant le schéma 13.
   *
   * C'est elle qui fait foi. Voir `suivre`.
   */
  readonly echeanceLe?: DateISO | null;
  /**
   * TVA portée par le document. `undefined` avant le schéma 9.
   *
   * Voir `montantsDeLaFacture` : `null` et `0` ne veulent pas dire la même
   * chose, et les confondre est précisément ce qu'on ne veut pas faire.
   */
  readonly tvaCollectee?: Euros | null;
  /** La TVA à ta charge (lot 69 bis) : voir `tvaEnDedans.ts`. */
  readonly tvaEnDedans?: TvaEnDedans | null;
  /** La raison pour laquelle elle n'en doit pas (lot 107) : voir `tvaNonDue.ts`. */
  readonly tvaNonDue?: TvaNonDue | null;
}

/**
 * Les trois montants d'une facture, tels qu'ils se lisent.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI LES TROIS, ET POURQUOI ENSEMBLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les écrans n'affichaient qu'un montant, sans dire lequel. C'était le HT —
 * l'assiette du chiffre d'affaires en micro, celle que l'URSSAF réclame — et
 * c'est le bon chiffre pour les déclarations. Mais ce n'est pas celui que le
 * client vire, ni celui qu'on retrouve sur le relevé bancaire : ceux-là sont
 * en TTC. Rapprocher un virement d'une facture demandait donc de refaire le
 * calcul de tête, à un taux qu'aucun écran ne rappelait.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « PAS DE TVA » ET « TVA INCONNUE » NE SE CONFONDENT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `tvaCollectee` vaut `null` dans deux situations que le dossier de
 * déclaration distingue déjà, et que l'affichage doit distinguer aussi :
 *
 *   - une facture émise EN FRANCHISE ne porte pas de TVA. C'est zéro, et
 *     c'est juste : le TTC vaut le HT.
 *   - une facture d'avant le schéma 9 en portait peut-être une, et on ne la
 *     connaît pas. Là, le TTC est INCONNU.
 *
 * Afficher « TTC = HT » dans le second cas serait un chiffre inventé, et
 * d'autant plus crédible qu'il est rond. On s'abstient et on le dit — c'est
 * la même règle que partout ailleurs ici.
 */
export interface MontantsFacture {
  /** L'assiette du chiffre d'affaires. Toujours connue. */
  readonly ht: Euros;
  /** `null` quand la TVA du document n'est pas connue. */
  readonly tva: Euros | null;
  /** `null` quand la TVA n'est pas connue, donc le total non plus. */
  readonly ttc: Euros | null;
  /** Vrai quand le document ne porte pas de TVA : le TTC vaut le HT. */
  readonly sansTva: boolean;
}

export function montantsDeLaFacture(r: {
  readonly montant: Euros;
  readonly tvaCollectee?: Euros | null;
  readonly tvaNonDue?: TvaNonDue | null;
}): MontantsFacture {
  // `undefined` comme `null` : la recette est d'avant le schéma 9, ou la TVA
  // n'a jamais été renseignée. Dans les deux cas on ne la connaît pas.
  // Dite non due (lot 107), elle est connue : le client a payé le hors-taxes.
  const tva = r.tvaCollectee ?? (r.tvaNonDue == null ? null : euros(0));
  if (tva === null) {
    return { ht: r.montant, tva: null, ttc: null, sansTva: false };
  }
  return {
    ht: r.montant,
    tva,
    ttc: euros(r.montant + tva),
    // Zéro EST une réponse : franchise en base, ou autoliquidation chez un
    // client étranger. L'écran dit « sans TVA » plutôt que « TVA 0 € », qui
    // laisserait croire qu'un taux a été appliqué et qu'il tombe à rien.
    sansTva: tva === 0
  };
}

export interface FactureSuivie<R extends RecetteSuivie = RecetteSuivie> {
  readonly recette: R;
  readonly statut: StatutFacture;
  /** `null` pour un brouillon : sans émission, il n'y a pas d'exigibilité. */
  readonly echeanceLe: DateISO | null;
  /** Jours de retard, 0 si l'échéance n'est pas dépassée ou sans objet. */
  readonly joursDeRetard: number;
}

/**
 * Range les factures par état.
 *
 * L'ordre des tests n'est pas indifférent : une facture annulée reste au
 * registre, et l'afficher « encaissée » parce qu'elle porte une date
 * d'encaissement donnerait à croire que l'argent est acquis. L'annulation
 * l'emporte donc sur l'encaissement.
 */
/**
 * L'échéance est LUE sur la recette, plus recalculée.
 *
 * Elle est imprimée sur le document envoyé au client : c'est un fait, et le
 * papier ne change pas parce qu'on a renégocié depuis. La recalculer depuis
 * les conditions du client faisait changer de réponse à « cette facture
 * était-elle en retard ? », rétroactivement, et le compteur de retards avec.
 *
 * `secours` ne sert qu'aux recettes qu'aucune migration n'aurait comblées —
 * un bloc écrit à la main, un jeu d'essai. Une facture émise sans échéance
 * serait autrement réputée jamais échue, et les retards les plus anciens
 * seraient précisément ceux qu'on ne verrait pas.
 */
export function suivre<R extends RecetteSuivie>(
  recettes: readonly R[],
  secours: (clientNom: string, emiseLe: DateISO) => DateISO,
  aujourdhui: DateISO
): readonly FactureSuivie<R>[] {
  const annulees = new Set(
    recettes.map((r) => r.annuleEcriture).filter((id): id is string => typeof id === 'string')
  );

  return recettes.map((recette) => {
    const echeanceLe = recette.emiseLe === null
      ? null
      : recette.echeanceLe ?? secours(recette.clientNom, recette.emiseLe);

    const statut = statutDe(recette, annulees, echeanceLe, aujourdhui);
    const enRetard = statut === 'en_retard' && echeanceLe !== null;

    return {
      recette,
      statut,
      echeanceLe,
      joursDeRetard: enRetard ? Math.max(0, joursEntre(echeanceLe as DateISO, aujourdhui)) : 0
    };
  });
}

function statutDe(
  recette: RecetteSuivie,
  annulees: ReadonlySet<string>,
  echeanceLe: DateISO | null,
  aujourdhui: DateISO
): StatutFacture {
  if (typeof recette.annuleEcriture === 'string') return 'annulation';
  if (annulees.has(recette.id)) return 'annulee';
  if (recette.emiseLe === null) return 'brouillon';
  if (recette.encaisseeLe !== null) return 'encaissee';
  // Strictement supérieur : une facture n'est pas en retard LE jour de son
  // échéance, elle l'est le lendemain.
  if (echeanceLe !== null && aujourdhui > echeanceLe) return 'en_retard';

  // ÉMISE N'EST PAS ENVOYÉE. Le document peut exister, porter son numéro, et
  // dormir dans un dossier — c'est même le cas courant en fin de mois, où l'on
  // établit les factures d'un coup avant de les envoyer. Les confondre fait
  // relancer un client qui n'a jamais rien reçu.
  //
  // Le retard l'emporte sur les deux : une facture échue est en retard qu'on
  // l'ait envoyée ou non, et si on ne l'a pas envoyée, c'est le premier
  // problème à régler.
  return recette.envoyeeLe == null ? 'emise' : 'envoyee';
}

/** Ce qui a été facturé et qui n'est pas rentré. */
export interface Encours {
  /** Émis et non réglé, annulations déduites. */
  readonly resteARentrer: Euros;
  /** La part de ce reste dont l'échéance est passée. */
  readonly enRetard: Euros;
  /**
   * Combien de factures composent ce reste.
   *
   * L'écran écrit « 3 610 € · 2 factures en attente ». Ce nombre se compte ICI
   * et non à l'écran : recompter à côté avec un filtre écrit une seconde fois,
   * c'est se donner deux définitions de « en attente » qui finiront par ne pas
   * s'accorder — un montant sur trois factures et un compte de deux.
   */
  readonly nombre: number;
}

/**
 * L'encours d'une liste de factures suivies.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SEULE DÉFINITION DE « RESTE À RENTRER »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran Argent en portait une seconde, et elle était fausse : la différence
 * entre le CA réalisé et le CA encaissé de l'année, bornée à zéro. Deux
 * agrégats annuels ne se soustraient pas — une facture émise en décembre et
 * encaissée en janvier gonfle l'encaissé d'une année sans contrepartie dans le
 * réalisé de la même. Sur 50 000 € réalisés et 52 000 € encaissés dont 8 000 €
 * venus de l'an dernier, le vrai reste à rentrer est de 6 000 € et l'écran
 * affichait 0 €. La borne à zéro n'était pas une protection : elle effaçait le
 * signal au lieu de le corriger.
 *
 * Le reste à rentrer ne se déduit pas d'agrégats. Il se COMPTE, facture par
 * facture : celles qui sont émises et que rien n'a réglées. C'est ce que fait
 * cette fonction, et c'est désormais la seule à le faire.
 */
/**
 * Une facture « à encaisser » : émise, envoyée ou en retard.
 *
 * Une facture non encore envoyée est due autant qu'une envoyée : le client
 * n'a simplement pas encore été mis au courant. L'exclure ferait disparaître
 * du « reste à rentrer » les factures de fin de mois, c'est-à-dire les plus
 * récentes.
 *
 * Exportée pour le filtre « À encaisser » du facturier : il comptait le seul
 * statut `emise` (« À envoyer ») et affichait 0 sous une tuile « À encaisser »
 * de 6 010 € — deux ensembles sous un même mot.
 */
export const estAEncaisser = (f: { readonly statut: StatutFacture }): boolean =>
  f.statut === 'emise' || f.statut === 'envoyee' || f.statut === 'en_retard';

export function encoursDe(factures: readonly FactureSuivie[]): Encours {
  const somme = (garde: (f: FactureSuivie) => boolean): Euros =>
    euros(factures.filter(garde).reduce((t, f) => t + f.recette.montant, 0));
  const dues = estAEncaisser;

  return {
    resteARentrer: somme(dues),
    enRetard: somme((f) => f.statut === 'en_retard'),
    nombre: factures.filter(dues).length
  };
}

/** Les libellés d'état, au singulier de ce que la facture EST. */
export const LIBELLE_STATUT: Readonly<Record<StatutFacture, string>> = {
  brouillon: 'Brouillon',
  // « À envoyer » plutôt que « Émise » : le libellé dit ce qu'il reste à
  // faire, là où l'état seul laissait croire que la facture était partie.
  emise: 'À envoyer',
  envoyee: 'Envoyée',
  en_retard: 'En retard',
  encaissee: 'Encaissée',
  annulee: 'Annulée',
  annulation: 'Avoir'
};
