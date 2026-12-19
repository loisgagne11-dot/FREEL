import type { DateISO, Mois } from '../types';
import { type PieceNumerotee, numerosParIdentifiant, porteSonNumero } from './numerotation';

/**
 * Qui émet les factures : FREEL, ou un autre logiciel que FREEL suit.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX MANIÈRES DE TENIR SES FACTURES, ET UNE SEULE ENTREPRISE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * FREEL savait rédiger, numéroter et produire la facture. Celui qui émet déjà
 * dans un logiciel de facturation — Tiime, par exemple, qui porte aussi la
 * facturation électronique — n'avait que deux mauvais choix : émettre deux
 * fois, sous deux numérotations qui finissent par se croiser, ou ne rien
 * saisir, et perdre le livre des recettes, les relances et le suivi des
 * encaissements.
 *
 * Le choix est un FAIT de l'entreprise (`Entreprise.emissionFactures`), et la
 * provenance un fait de chaque facture (`Recette.emisePar`) : changer d'outil
 * en cours d'année ne transforme pas une facture de Tiime en document que
 * FREEL saurait rééditer. Ce module ne connaît ni le magasin ni l'écran.
 */

/** Où les factures naissent. */
export type ModeEmission = 'freel' | 'externe';

/**
 * La facture a-t-elle été produite par FREEL ? Le seul lecteur de `emisePar`.
 *
 * Absent vaut FREEL : c'est ce qu'était toute facture d'avant le schéma 29.
 * Lire l'absence ailleurs, à la main, finirait par la lire autrement — et un
 * « Revoir la facture » sur une facture de Tiime reconstruirait, sous le
 * numéro de Tiime, un document que le client n'a jamais reçu.
 */
export function emiseParFreel(r: { readonly emisePar?: ModeEmission }): boolean {
  return r.emisePar !== 'externe';
}

/**
 * Le mois qu'une facture couvre — le seul lecteur de `moisFacture`.
 *
 * Le mois DIT d'abord : la facture d'août émise le 2 septembre couvre août.
 * Faute de lui, celui que porte un numéro de reprise (`moisDuNumeroDeReprise`) ;
 * à défaut, le mois d'émission — la règle que suivait déjà « facture déjà
 * émise » : en changer pour les seules factures anciennes ferait dire deux
 * choses différentes au brouillon et aux lignes du facturier. `null` pour un
 * brouillon : rien n'est facturé.
 */
export function moisFactureDe(
  r: { readonly moisFacture?: Mois | null; readonly emiseLe: DateISO | null; readonly numero?: string }
): Mois | null {
  if (r.emiseLe === null) return null;
  return r.moisFacture ?? moisDuNumeroDeReprise(r.numero ?? '') ?? (r.emiseLe.slice(0, 7) as Mois);
}

/** `AAAA-MM-JJ-NNNNNN` : la date, puis six chiffres de rang. */
const FORME_REPRISE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])-\d{6}$/u;

/**
 * Le mois facturé que porte un numéro de l'ancienne version, ou `null`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA DATE DU NUMÉRO EST CELLE DU MOIS FACTURÉ, PAS CELLE DE L'ENVOI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne version numérotait `AAAA-MM-JJ-NNNNNN`. À l'émission, daté du
 * jour saisi dans le formulaire ; mais `repairInvoiceNumbers`, lancé à chaque
 * démarrage, renumérotait les factures non verrouillées au DERNIER jour du
 * mois facturé. Un livre repris porte donc surtout cette date-là. Reprises
 * avant le schéma 29, ses factures ne disent pas leur mois, et leur date
 * d'émission est approximative — l'envoi, ou le premier du mois à défaut.
 * Lue à cette date, la facture de novembre envoyée le 2 décembre couvrait
 * décembre : novembre paraissait à facturer, et c'est ainsi que des mois déjà
 * facturés ont été enregistrés une seconde fois depuis l'autre logiciel.
 *
 * Seule cette forme est lue : une date ET six chiffres de rang. Les numéros
 * de FREEL (`AAAA-NNN`) et ceux d'un autre logiciel n'en disent rien, et
 * deviner un mois dans « F-2026-08 » serait l'inventer.
 */
export function moisDuNumeroDeReprise(numero: string): Mois | null {
  const m = FORME_REPRISE.exec(numero.trim());
  return m === null ? null : `${m[1] as string}-${m[2] as string}` as Mois;
}

/** Un numéro de la suite que FREEL tient lui-même, `AAAA-NNN`. */
const FORME_SUITE_FREEL = /^\d{4}-\d+$/u;

/**
 * La facture se corrige-t-elle ici — numéro, date d'émission, payeur, mois ?
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MIROIR SE CORRIGE, LE REGISTRE NON
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Avec un autre logiciel, FREEL n'est que le miroir de celui qui fait foi :
 * une facture recopiée avec une faute de frappe, une reprise portant un numéro
 * et une date approximatifs, se corrigent pour dire ce que porte le document
 * réel. Rien ne s'y oppose, puisque FREEL n'en a imprimé aucun.
 *
 * Sauf une facture dont FREEL a produit le document : le client l'a reçue,
 * et changer son numéro le rendrait libre — `prochainNumero` le redonnerait à
 * la facture suivante, deux documents sous un même numéro. FREEL l'a produite
 * quand il en garde les lignes (schéma 20 : c'est ce qui la fait rééditer) ;
 * avant le schéma 20, quand elle porte un numéro de sa forme d'alors,
 * `AAAA-NNN`.
 *
 * La forme seule ne suffit plus depuis que FREEL continue la suite reprise
 * (lot 41) : sa facture `2026-08-31-000043` ressemble trait pour trait à la
 * reprise `2026-07-31-000042`, que l'on corrige parce que l'ancienne version
 * renumérotait au démarrage et que le numéro repris peut différer du PDF.
 */
export function seCorrigeIci(r: {
  readonly emisePar?: ModeEmission;
  readonly numero: string;
  readonly lignes?: readonly unknown[] | null;
}): boolean {
  if (!emiseParFreel(r)) return true;
  if (Array.isArray(r.lignes) && r.lignes.length > 0) return false;
  return !FORME_SUITE_FREEL.test(r.numero.trim());
}

/** Un numéro tel qu'il se compare : sans blancs autour, sans casse. */
const cleDuNumero = (n: string): string => n.trim().toLocaleLowerCase('fr-FR');

/**
 * Ce numéro est-il déjà porté par une facture du livre ?
 *
 * Sans la casse ni les blancs : « F-2026-08 » et « f-2026-08 » désignent la
 * même pièce pour qui contrôle, et en accepter deux ferait renvoyer deux
 * écritures à un seul document. Un avoir qui a SON numéro le prend (lot 73) :
 * l'écarter laissait la facture suivante reprendre 2026-014 sous l'avoir
 * 2026-014. Seuls les avoirs d'avant, qui recopiaient le numéro de la facture
 * annulée, restent écartés — `porteSonNumero`.
 */
export function numeroDejaPris(numero: string, recettes: readonly PieceNumerotee[]): boolean {
  const cle = cleDuNumero(numero);
  const numeroDe = numerosParIdentifiant(recettes);
  return cle !== '' && recettes.some((r) => porteSonNumero(r, numeroDe) && cleDuNumero(r.numero) === cle);
}

/**
 * Combien de mois en arrière chercher ceux qui restent à enregistrer.
 *
 * Un an : c'est l'horizon d'un oubli qui se rattrape d'un geste — la facture
 * de juillet retrouvée dans Tiime en octobre. Au-delà, ce n'est plus un mois
 * en attente, c'est la reprise d'un historique, et trois ans de missions
 * listés mois par mois noieraient les quatre derniers, les seuls qu'on cherche.
 */
export const MOIS_EN_ATTENTE_MAX = 12;
