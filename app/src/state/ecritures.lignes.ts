import type { DateISO, Euros, Mois } from '../domain/types';
import { moisFactureDe, numeroDejaPris, seCorrigeIci } from '../domain/calculs/emission';
import type { Faits, Recette } from './schema';
import { ecrireFaits, useFaits } from './store';
import { dateDuJour } from './selecteurs';
import { type LigneDuFacturier, lignesDeFacturation } from './selecteurs.lignes';

/**
 * Les écritures des lignes du facturier, quand les factures s'émettent dans un
 * autre logiciel : dire qu'une ligne est émise, et corriger ce qui a été
 * recopié.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE GARDE-FOU EST DANS L'ÉCRITURE, PAS DANS LE BOUTON
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Des mois déjà facturés ont été enregistrés une seconde fois depuis l'autre
 * logiciel, sous un autre numéro : l'unicité du numéro ne pouvait rien y voir.
 * Ce qui l'empêche désormais, c'est la LIGNE : une seule facture la couvre, et
 * une seconde ne s'écrit que si on le dit (`complementaire`) — la facture
 * réellement complémentaire existe, elle ne doit jamais naître par défaut.
 * Cacher le bouton ne suffisait pas : un volet resté ouvert, un second
 * onglet, et le doublon passait.
 *
 * Module à part de `ecritures.recettes` : il lit les lignes, donc le planning,
 * et seul le facturier d'un autre logiciel l'appelle. Les écrans qui encaissent
 * ou rapprochent n'ont pas à le télécharger.
 */

const faitsCourants = (): Faits => useFaits.getState().faits;

const nouvelId = (): string =>
  `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const FORME_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const FORME_MOIS = /^\d{4}-(0[1-9]|1[0-2])$/u;

/** Midi de ce jour : les lignes se calculent à une date, et minuit tomberait la veille selon le fuseau. */
const aMidi = (jour: DateISO): Date => new Date(`${jour}T12:00:00`);

/** Ce qu'on recopie de la facture émise ailleurs pour une ligne. */
export interface SaisieEmission {
  /** La ligne que la facture couvre (`LigneDeFacturation.cle`). */
  readonly cle: string;
  /** Vrai seulement par le geste « facture complémentaire ». */
  readonly complementaire: boolean;
  readonly montant: Euros;
  readonly tvaCollectee: Euros;
  /** Le numéro que l'autre logiciel lui a donné — jamais un numéro de FREEL. */
  readonly numero: string;
  readonly emiseLe: DateISO;
  /** `null` : pas encore partie. */
  readonly envoyeeLe: DateISO | null;
  readonly echeanceLe: DateISO;
}

/** Les numéros des factures d'une ligne, pour le dire dans un refus. */
const numerosDe = (l: LigneDuFacturier): string =>
  l.factures.map((f) => f.recette.numero || 'sans numéro').join(', ');

/**
 * Une ligne est émise : la facture de l'autre logiciel entre au suivi.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN FAIT RECOPIÉ, PAS UNE FACTURE PRODUITE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le numéro est celui de l'autre logiciel, et il est EXIGÉ : sans lui, le
 * livre des recettes ne renverrait à aucune pièce. Aucun numéro de FREEL n'est
 * consommé, sans quoi sa suite avancerait d'un cran à chaque facture de
 * l'autre logiciel, et le jour où l'on revient à FREEL, sa numérotation aurait
 * des trous qu'aucune facture n'explique. Il est unique parmi les recettes :
 * deux écritures pour une pièce, c'est un chiffre d'affaires compté deux fois.
 *
 * Le client est le PAYEUR de la ligne, le mois est le sien (`moisFacture`), et
 * le libellé est le nom que FREEL donne à la ligne : rien de cela ne se
 * ressaisit, et c'est ce qui la range sur sa ligne à coup sûr — une facture
 * dont le mois se lirait à sa date d'émission couvrirait le mois suivant.
 *
 * Les dates se tiennent : une facture déjà émise n'a pas de date à venir, elle
 * ne part pas avant d'exister, et elle n'est pas due avant d'être émise. Rend
 * l'identifiant de la recette — la pièce jointe s'y rattache ensuite —, ou le
 * motif du refus. Rien n'est écrit en cas de refus.
 */
export function emettreSurLaLigne(
  saisie: SaisieEmission, aujourdhui: DateISO = dateDuJour()
): { readonly id: string } | { readonly motif: string } {
  const actuel = faitsCourants();
  const ligne = lignesDeFacturation(actuel, aMidi(aujourdhui)).lignes.find((l) => l.cle === saisie.cle);
  if (ligne === undefined) {
    return { motif: 'Cette ligne n’existe plus : le planning de ce mois a changé depuis l’ouverture du volet.' };
  }
  if (ligne.factures.length > 0 && !saisie.complementaire) {
    return {
      motif: `Ce mois est déjà facturé (${numerosDe(ligne)}) : une ligne, une facture. Si une seconde `
        + 'facture existe vraiment, choisis « Ajouter une facture complémentaire pour ce mois ».'
    };
  }
  const numero = saisie.numero.trim();
  if (numero === '') {
    return { motif: 'Indique le numéro que ton logiciel a donné à la facture : le livre des recettes doit renvoyer à elle.' };
  }
  if (numeroDejaPris(numero, actuel.recettes)) {
    return { motif: `Le numéro ${numero} est déjà au livre : une pièce, une écriture.` };
  }
  if (!Number.isFinite(saisie.montant) || saisie.montant <= 0) {
    return { motif: 'Indique le montant hors taxes de la facture.' };
  }
  const motifDates = datesIncoherentes(saisie.emiseLe, saisie.echeanceLe, saisie.envoyeeLe, null, aujourdhui);
  if (motifDates !== null) return { motif: motifDates };

  const recette: Recette = {
    id: nouvelId(),
    clientNom: ligne.payeur,
    libelle: ligne.nom,
    montant: saisie.montant,
    tvaCollectee: saisie.tvaCollectee,
    numero,
    emiseLe: saisie.emiseLe,
    envoyeeLe: saisie.envoyeeLe,
    echeanceLe: saisie.echeanceLe,
    encaisseeLe: null,
    modeReglement: null,
    relancesLe: [],
    justificatifId: null,
    // Le document est celui de l'autre logiciel : FREEL n'en garde pas les
    // lignes, et ne prétendra pas le rééditer.
    lignes: null,
    emisePar: 'externe',
    moisFacture: ligne.mois,
    missionIds: [ligne.missionId]
  };
  ecrireFaits({ ...actuel, recettes: [...actuel.recettes, recette] });
  return { id: recette.id };
}

/**
 * Le refus que des dates appellent, ou `null`.
 *
 * L'émission, déjà faite, n'est pas à venir ; l'échéance ne la précède pas ;
 * l'envoi et le règlement, s'ils sont dits, ne la précèdent pas non plus —
 * corriger une émission au-delà de son envoi fabriquerait une facture partie
 * avant d'exister, que le livre signalerait ensuite comme une anomalie.
 */
export function datesIncoherentes(
  emiseLe: string, echeanceLe: string, envoyeeLe: string | null, encaisseeLe: string | null, aujourdhui: DateISO
): string | null {
  if (!FORME_DATE.test(emiseLe)) return 'Indique la date d’émission de la facture.';
  if (emiseLe > aujourdhui) return 'Cette facture est déjà émise : sa date d’émission ne peut pas être à venir.';
  if (envoyeeLe !== null && (!FORME_DATE.test(envoyeeLe) || envoyeeLe < emiseLe || envoyeeLe > aujourdhui)) {
    return 'La date d’envoi tombe entre l’émission et aujourd’hui : une facture ne part ni avant d’exister, ni demain.';
  }
  if (encaisseeLe !== null && encaisseeLe < emiseLe) {
    return 'Cette facture a été réglée avant la date d’émission indiquée : une facture ne se règle pas avant d’exister.';
  }
  if (!FORME_DATE.test(echeanceLe) || echeanceLe < emiseLe) return 'L’échéance ne peut pas précéder l’émission.';
  return null;
}

/** Ce qu'on corrige d'une facture recopiée : ce que porte le document de l'autre logiciel. */
export interface SaisieCorrection {
  readonly numero: string;
  readonly emiseLe: DateISO;
  readonly echeanceLe: DateISO;
  /** Le payeur — le client à qui la facture est adressée. */
  readonly clientNom: string;
  /** Le mois de prestation qu'elle couvre : celui de la ligne. */
  readonly moisFacture: Mois;
  /** Le hors-taxes que porte la facture. */
  readonly montant: Euros;
  /**
   * Sa TVA, quand le montant ou le taux changent. Absente, celle qu'elle porte
   * reste : une reprise dont la TVA n'est pas connue ne doit pas s'en voir
   * inventer une parce qu'on a corrigé son numéro.
   */
  readonly tvaCollectee?: Euros;
}

/** Deux montants au centime près : la saisie « 3 200,00 » ne change pas une facture à 3 200. */
const memeMontant = (a: number, b: number): boolean => Math.abs(a - b) < 0.005;

/** Les champs que « Corriger » peut toucher : ceux dont la trace se garde. */
const CHAMPS_CORRIGES = ['numero', 'emiseLe', 'echeanceLe', 'clientNom', 'moisFacture', 'montant', 'tvaCollectee'] as const;

/**
 * La recette corrigée, et la trace de ce qu'elle disait avant (schéma 37).
 *
 * Seuls les champs qui ont CHANGÉ entrent dans la trace, et une correction
 * qui ne change rien n'en laisse aucune : rouvrir le volet puis valider sans
 * rien toucher n'est pas une correction, et une trace de « rien » noierait
 * les vraies.
 */
export function avecLaTrace(avant: Recette, apres: Recette, le: DateISO): Recette {
  const change: Record<string, unknown> = {};
  for (const c of CHAMPS_CORRIGES) {
    const a = avant[c] ?? null;
    if (a !== (apres[c] ?? null)) change[c] = a;
  }
  if (Object.keys(change).length === 0) return apres;
  return { ...apres, corrections: [...(avant.corrections ?? []), { le, avant: change }] };
}

/**
 * Corrige une facture recopiée — son numéro, sa date d'émission, son échéance,
 * son payeur, son mois, son montant. Rend le motif du refus, ou `null`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MIROIR SE CORRIGE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Avec un autre logiciel, FREEL ne fait que refléter celui qui fait foi. Une
 * reprise de l'ancienne version porte un numéro et une date approximatifs ; une
 * facture recopiée, une faute de frappe : les corriger pour dire ce que porte
 * le document réel est légitime. Pas une facture que FREEL a numérotée dans sa
 * suite (`seCorrigeIci`), ni un avoir, ni une facture qu'un avoir a annulée —
 * celle-là n'est plus qu'une trace.
 *
 * La facture corrigée devient celle de l'autre logiciel (`emisePar`) : FREEL
 * ne la reconstruira plus, sans quoi « Revoir » produirait, sous le numéro de
 * l'autre logiciel, un document que le client n'a jamais reçu. Le mois est
 * écrit en clair : corriger la date d'une reprise ne doit pas la faire glisser
 * sur le mois suivant, et laisser le sien « à émettre ».
 *
 * Elle ne vient pas couvrir une ligne qu'une AUTRE facture couvre déjà : ce
 * serait le doublon par un autre chemin. Aucune trace de la correction n'est
 * gardée — l'ancienne valeur est remplacée : voir la liste de sortie.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MONTANT, TANT QU'IL N'EST PAS AU LIVRE (29/11)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écart avec le planning appelle la correction d'une faute de saisie : la
 * facture de 4 200 € recopiée 4 400 €. Le montant se corrige donc, et sa TVA
 * le suit — calculée par l'écran selon le régime, comme à l'émission.
 *
 * Pas celui d'une facture ENCAISSÉE : son montant est au livre des recettes,
 * qui se tient en ajout seul (`encaisserRecette` le refuse déjà), et il est
 * peut-être déjà déclaré — le chiffre d'affaires d'un trimestre déposé
 * changerait sous la déclaration qui le porte, sans que rien ne le dise. Une
 * facture réellement fausse se corrige dans l'autre logiciel, par un avoir.
 */
export function corrigerFacture(
  id: string, saisie: SaisieCorrection, aujourdhui: DateISO = dateDuJour()
): string | null {
  const actuel = faitsCourants();
  const recette = actuel.recettes.find((r) => r.id === id);
  if (recette === undefined) return 'Facture introuvable.';
  if (recette.emiseLe === null) return 'Ce brouillon n’est pas émis : il n’y a rien à corriger.';
  if (typeof recette.annuleEcriture === 'string') return 'Un avoir suit la facture qu’il annule : il ne se corrige pas seul.';
  if (actuel.recettes.some((r) => r.annuleEcriture === id)) {
    return 'Cette facture est annulée par un avoir : elle n’est plus qu’une trace, et ne se corrige pas.';
  }
  if (!seCorrigeIci(recette)) {
    return `La facture ${recette.numero} a été numérotée par FREEL : son document existe, et changer son numéro `
      + 'le rendrait libre pour une autre facture.';
  }
  const numero = saisie.numero.trim();
  if (numero === '') return 'Indique le numéro que porte la facture de ton logiciel.';
  if (numeroDejaPris(numero, actuel.recettes.filter((r) => r.id !== id))) {
    return `Le numéro ${numero} est déjà au livre : une pièce, une écriture.`;
  }
  const clientNom = saisie.clientNom.trim();
  if (clientNom === '') return 'Indique le client facturé, à qui la facture est adressée.';
  if (!FORME_MOIS.test(saisie.moisFacture)) return 'Indique le mois que la facture couvre.';
  if (!Number.isFinite(saisie.montant) || saisie.montant <= 0) return 'Indique le montant hors taxes de la facture.';
  const { tvaCollectee } = saisie;
  if (tvaCollectee !== undefined && (!Number.isFinite(tvaCollectee) || tvaCollectee < 0)) {
    return 'La TVA de la facture n’est pas un montant.';
  }
  const montantTouche = !memeMontant(saisie.montant, recette.montant)
    || (tvaCollectee !== undefined && (recette.tvaCollectee == null || !memeMontant(tvaCollectee, recette.tvaCollectee)));
  if (montantTouche && recette.encaisseeLe !== null) {
    return `La facture ${recette.numero || 'sans numéro'} est encaissée : son montant est au livre des recettes, `
      + 'qui se tient en ajout seul, et peut-être déjà déclaré. Si la facture de ton logiciel est fausse, '
      + 'c’est un avoir — émis là-bas, puis « Annuler par un avoir » ici.';
  }
  const motifDates = datesIncoherentes(
    saisie.emiseLe, saisie.echeanceLe, recette.envoyeeLe ?? null, recette.encaisseeLe, aujourdhui);
  if (motifDates !== null) return motifDates;

  const nouvelle: Recette = {
    ...recette, numero, emiseLe: saisie.emiseLe, echeanceLe: saisie.echeanceLe, clientNom,
    moisFacture: saisie.moisFacture, emisePar: 'externe',
    ...(montantTouche ? { montant: saisie.montant } : {}),
    ...(tvaCollectee === undefined ? {} : { tvaCollectee }),
    // Le mois redit à la main l'emporte : « TVA non due, travail d'août » gardé
    // sur une facture corrigée à octobre tairait une TVA due (lot 107).
    ...(recette.tvaNonDue?.raison === 'mois' && saisie.moisFacture !== moisFactureDe(recette) ? { tvaNonDue: null } : {})
  };
  const corrigee = avecLaTrace(recette, nouvelle, aujourdhui);
  const apres: Faits = { ...actuel, recettes: actuel.recettes.map((r) => (r.id === id ? corrigee : r)) };
  const doublon = ligneDejaCouverte(actuel, apres, id, aMidi(aujourdhui));
  if (doublon !== null) {
    const autres = { ...doublon, factures: doublon.factures.filter((f) => f.recette.id !== id) };
    return `${doublon.nom} est déjà couverte (${numerosDe(autres)}) : y ranger cette facture en ferait un doublon. `
      + 'Vérifie le client facturé et le mois que porte la facture de ton logiciel.';
  }
  ecrireFaits(apres);
  return null;
}

/**
 * La ligne qu'une facture corrigée viendrait couvrir alors qu'une autre la
 * couvre déjà — ou `null`. Une ligne qu'elle couvrait avant la correction ne
 * compte pas : c'est la sienne, complémentaire comprise.
 */
function ligneDejaCouverte(avant: Faits, apres: Faits, id: string, maintenant: Date): LigneDuFacturier | null {
  const couvre = (l: LigneDuFacturier): boolean => l.factures.some((f) => f.recette.id === id);
  const siennes = new Set(lignesDeFacturation(avant, maintenant).lignes.filter(couvre).map((l) => l.cle));
  return lignesDeFacturation(apres, maintenant).lignes
    .find((l) => couvre(l) && !siennes.has(l.cle) && l.factures.some((f) => f.recette.id !== id)) ?? null;
}

