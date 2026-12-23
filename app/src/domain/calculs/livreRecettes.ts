/**
 * Livre des recettes — le registre obligatoire.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI REND UN REGISTRE OPPOSABLE, ET CE QUI LE DISQUALIFIE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un micro-entrepreneur doit tenir un livre des recettes présentant, pour
 * chaque encaissement : sa **date**, son **montant**, l'**identité du client**,
 * le **mode de règlement** et la **référence de la pièce**. L'ancienne
 * application ne portait ni date d'encaissement ni mode de règlement — son
 * registre n'était donc pas conforme, et l'audit comptable le relevait comme
 * un manquement de premier rang.
 *
 * Trois propriétés font la différence entre un registre et une liste :
 *
 *  1. **AJOUT SEUL.** Une recette encaissée ne se modifie pas et ne se
 *     supprime pas. Elle s'annule par une écriture inverse, datée, qui laisse
 *     la trace de la correction. Un registre qu'on peut réécrire ne prouve
 *     rien : c'est précisément ce qu'un contrôle cherche à vérifier.
 *  2. **CHRONOLOGIE.** Les écritures se suivent dans l'ordre des
 *     encaissements. Une écriture antérieure à la précédente signale soit une
 *     saisie rétroactive, soit une erreur — dans les deux cas, quelque chose
 *     à regarder.
 *  3. **NUMÉROTATION CONTINUE.** Les factures se suivent sans trou. Un numéro
 *     manquant, en contrôle, se lit comme une facture retirée du registre.
 *
 * Ce module ne corrige rien : il CONSTATE. Corriger d'office un registre
 * comptable serait exactement le geste qu'il faut rendre impossible.
 */

import type { TvaNonDue } from './tvaNonDue';
import { type TvaEnDedans, partsDe } from './tvaEnDedans';
import { type DateISO, type Euros, euros } from '../types';
import { SEUIL_GLOBALISATION_DETAIL } from '../bareme/recettes';
import type { ModeEmission } from './emission';
import {
  lireNumero, numerosDeLaSuite, numerosParIdentifiant, piecesParSerie, porteSonNumero, seriesDeLaSuite, type PieceLue
} from './numerotation';

export type ModeReglement = 'virement' | 'cheque' | 'especes' | 'carte' | 'autre';

/**
 * Une écriture du livre.
 *
 * `annuleEcriture` porte l'identifiant de l'écriture corrigée. Une écriture
 * d'annulation a un montant négatif et pointe vers l'originale : les deux
 * restent visibles, et leur somme est nulle.
 */
export interface EcritureRecette {
  readonly id: string;
  readonly clientNom: string;
  readonly libelle: string;
  readonly montant: Euros;
  readonly emiseLe: DateISO | null;
  readonly encaisseeLe: DateISO | null;
  readonly modeReglement: ModeReglement | null;
  readonly numero: string;
  /** Identifiant de l'écriture que celle-ci annule, le cas échéant. */
  readonly annuleEcriture?: string | null;
  /** Le total d'un mois d'avant FREEL : ses mentions sont dans le registre d'avant. */
  readonly reprise?: boolean;
  /**
   * TVA collectée sur l'écriture, quand elle est connue. Portée ici pour que
   * l'écriture d'annulation la reprenne au signe opposé (voir
   * `ecritureDAnnulation`) ; le livre lui-même tient en hors taxe.
   */
  readonly tvaCollectee?: Euros | null;
  /** La TVA prise en dedans du reçu (lot 69 bis) : voir `tvaEnDedans.ts`. */
  readonly tvaEnDedans?: TvaEnDedans | null;
  readonly tvaNonDue?: TvaNonDue | null;
  /** Recette globalisée en fin de journée, sans identité de client. */
  readonly globalisee?: boolean;
  /**
   * Le logiciel qui a numéroté la pièce (schéma 29). Voir `emiseParFreel` :
   * la suite d'un autre logiciel n'est pas celle de FREEL.
   */
  readonly emisePar?: ModeEmission;
}

export type NatureEcart =
  | 'date_encaissement_manquante'
  | 'mode_reglement_manquant'
  | 'client_manquant'
  | 'numero_manquant'
  | 'numero_duplique'
  | 'numero_manquant_dans_la_suite'
  | 'suite_non_chronologique'
  | 'ordre_non_chronologique'
  | 'annulation_orpheline';

export interface EcartConformite {
  readonly nature: NatureEcart;
  /** L'écriture concernée, ou `null` pour un écart portant sur la suite. */
  readonly ecritureId: string | null;
  readonly message: string;
}

/** Une écriture est-elle une annulation ? */
export const estAnnulation = (e: EcritureRecette): boolean =>
  e.annuleEcriture !== undefined && e.annuleEcriture !== null;

/**
 * Les écritures encaissées, dans l'ordre du livre.
 *
 * L'ordre est celui de l'encaissement, pas celui de la saisie : c'est la date
 * de l'encaissement qui fait entrer la recette dans le registre.
 */
export function ecrituresDuLivre(
  recettes: readonly EcritureRecette[]
): readonly EcritureRecette[] {
  return recettes
    .filter((r) => r.encaisseeLe !== null)
    .sort((a, b) => (a.encaisseeLe as DateISO).localeCompare(b.encaisseeLe as DateISO));
}

/**
 * Constate les écarts de conformité.
 *
 * Chaque écart dit quoi et pourquoi. « Registre non conforme » sans plus de
 * précision n'aide personne à le rendre conforme.
 */
export function verifierConformite(
  recettes: readonly EcritureRecette[]
): readonly EcartConformite[] {
  const ecarts: EcartConformite[] = [];
  const encaissees = ecrituresDuLivre(recettes);
  const identifiants = new Set(recettes.map((r) => r.id));

  for (const e of encaissees) {
    if (e.reprise === true) continue;
    if (e.encaisseeLe === null) {
      ecarts.push({
        nature: 'date_encaissement_manquante',
        ecritureId: e.id,
        message: 'Date d’encaissement absente : mention obligatoire du livre des recettes.'
      });
    }
    // Une annulation hérite du mode de règlement de l'écriture qu'elle
    // corrige ; le réclamer une seconde fois n'aurait pas de sens.
    if (e.modeReglement === null && !estAnnulation(e)) {
      ecarts.push({
        nature: 'mode_reglement_manquant',
        ecritureId: e.id,
        message: `Mode de règlement absent pour ${reference(e)} : mention obligatoire.`
      });
    }
    // L'identité du client n'est exigible que hors globalisation, et
    // au-dessus du seuil de tolérance des recettes au détail.
    const globalisationPossible = e.globalisee === true
      && Math.abs(e.montant) <= SEUIL_GLOBALISATION_DETAIL.valeur;
    if (e.clientNom.trim() === '' && !globalisationPossible && !estAnnulation(e)) {
      ecarts.push({
        nature: 'client_manquant',
        ecritureId: e.id,
        message: `Identité du client absente pour ${reference(e)} : obligatoire au-delà de `
          + `${SEUIL_GLOBALISATION_DETAIL.valeur} € ou hors recette globalisée.`
      });
    }
    if (e.numero.trim() === '' && !estAnnulation(e)) {
      ecarts.push({
        nature: 'numero_manquant',
        ecritureId: e.id,
        message: 'Référence de pièce absente : le registre doit renvoyer à la facture.'
      });
    }
    // Une annulation qui ne pointe vers rien laisse un montant négatif
    // inexpliqué dans le registre.
    if (estAnnulation(e) && !identifiants.has(e.annuleEcriture as string)) {
      ecarts.push({
        nature: 'annulation_orpheline',
        ecritureId: e.id,
        message: 'Écriture d’annulation sans écriture d’origine retrouvée.'
      });
    }
  }

  ecarts.push(...ecartsDeNumerotation(recettes));
  ecarts.push(...ecartsDeSuite(recettes));
  ecarts.push(...ecartsDeChronologie(encaissees));
  return ecarts;
}

function reference(e: EcritureRecette): string {
  return e.numero.trim() === '' ? 'une recette sans numéro' : `la facture ${e.numero}`;
}

/**
 * Numéros dupliqués et trous dans la suite.
 *
 * La suite est contrôlée sur les numéros que `numerotation.ts` sait lire —
 * ceux que FREEL continue. Un numéro d'une autre forme n'est pas une erreur :
 * il peut venir d'un logiciel antérieur, et le déclarer fautif ferait crier au
 * loup sur tout un historique repris.
 *
 * Une facture émise dans un autre logiciel est de la suite : le propriétaire
 * n'en veut qu'une, quel que soit le logiciel qui imprime (5/12), et une
 * facture de Tiime absente du livre est une facture absente du registre. Le
 * doublon se contrôle aussi sur tout le livre : une pièce, une écriture.
 */
function ecartsDeNumerotation(
  recettes: readonly EcritureRecette[]
): readonly EcartConformite[] {
  const ecarts: EcartConformite[] = [];
  const vus = new Map<string, string>();
  const numeroDe = numerosParIdentifiant(recettes);

  for (const e of recettes) {
    const numero = e.numero.trim();
    // Un avoir qui a son numéro se contrôle comme une facture (lot 73) ; celui
    // d'avant, qui recopiait le numéro annulé, n'est pas un doublon : un renvoi.
    if (!porteSonNumero(e, numeroDe)) continue;

    const premier = vus.get(numero);
    if (premier !== undefined) {
      ecarts.push({
        nature: 'numero_duplique',
        ecritureId: e.id,
        message: `Le numéro ${numero} est utilisé deux fois : une numérotation `
          + 'doit identifier une facture et une seule.'
      });
    } else {
      vus.set(numero, e.id);
    }
  }

  // Les mêmes séries que celles d'où `prochainNumero` part, lues par le même
  // analyseur : d'une année sur l'autre quand la suite est continue — un saut
  // de « 2026-012 » à « 2027-015 » est trois factures absentes, pas une
  // nouvelle série.
  for (const [suite, rangs] of seriesDeLaSuite(recettes)) {
    const tries = [...new Set(rangs)].sort((a, b) => a - b);
    const premier = tries[0];
    const dernier = tries[tries.length - 1];
    if (premier === undefined || dernier === undefined) continue;

    const manquants: number[] = [];
    for (let n = premier; n <= dernier; n++) {
      if (!tries.includes(n)) manquants.push(n);
    }
    if (manquants.length > 0) {
      ecarts.push({
        nature: 'numero_manquant_dans_la_suite',
        ecritureId: null,
        message: `Numérotation ${suite} : ${manquants.length} numéro(s) manquant(s) `
          + `(${manquants.slice(0, 5).join(', ')}${manquants.length > 5 ? '…' : ''}). `
          + 'En contrôle, un numéro absent se lit comme une facture retirée du registre.'
      });
    }
  }

  return ecarts;
}

/**
 * Numéros qui avancent pendant que les dates d'émission reculent.
 *
 * La suite doit être chronologique, pas seulement continue : la numérotation
 * se fait « chronologiquement au fur et à mesure de l'émission des factures »
 * (BOI-TVA-DECLA-30-20-20-10, § 90). « 2026-001 » du 1er septembre et
 * « 2026-002 » du 1er juillet n'ont ni trou ni doublon, et rien ne le disait.
 * Pour une facture d'un autre logiciel, dont la date et le numéro se recopient
 * à la main, c'est d'abord une faute de saisie.
 *
 * Un écart par série, qui nomme la première inversion : une seule date fausse,
 * en tête, ferait sinon une alerte par facture qui la suit.
 */
function ecartsDeSuite(recettes: readonly EcritureRecette[]): readonly EcartConformite[] {
  const ecarts: EcartConformite[] = [];
  for (const pieces of piecesParSerie(recettes).values()) {
    const inversion = premiereInversion(pieces);
    if (inversion === null) continue;
    const { avant, apres } = inversion;
    ecarts.push({
      nature: 'suite_non_chronologique',
      ecritureId: null,
      message: `La facture ${apres.numero.trim()} est émise le ${enJour(apres.emiseLe)}, avant `
        + `${avant.numero.trim()} (${enJour(avant.emiseLe)}). Les numéros doivent suivre l’ordre `
        + 'd’émission\u00a0: vérifie les deux dates.'
    });
  }
  return ecarts;
}

/** « 01/07/2026 » : le message s'affiche tel quel, et le format de l'écran vit hors du domaine. */
const enJour = (d: DateISO | null): string => (d ?? '').split('-').reverse().join('/');

/** Ce qui précède le rang : l'année, le mois ou le jour que porte le numéro, préfixe compris. */
const periodeDuNumero = (numero: string): string => numero.trim().replace(/-\d+$/u, '');

/**
 * La première facture émise avant une facture de rang plus petit.
 *
 * Un compteur qui repart (chaque mois, chaque année) n'est pas une inversion :
 * « F-202607-003 » précède « F-202608-001 » à bon droit. Un même rang sous
 * deux périodes trahit cette remise à 1, et l'on ne compare alors que dans une
 * période. Et quand le plus petit rang porte la période la plus RÉCENTE —
 * livre repris en cours de route, « 2025-040 » puis « 2026-007 », ou
 * « F-202607-003 » puis « F-202608-001 » sans les deux premières de juillet —,
 * on ne sait pas si le compteur est reparti : on s'abstient plutôt que
 * d'accuser.
 */
function premiereInversion(
  pieces: readonly PieceLue<EcritureRecette>[]
): { readonly avant: EcritureRecette; readonly apres: EcritureRecette } | null {
  const datees = pieces
    .filter((p) => p.recette.emiseLe !== null)
    .sort((a, b) => a.lu.rang - b.lu.rang);
  const periodeDuRang = new Map<number, string>();
  let repart = false;
  for (const { recette, lu } of datees) {
    const periode = periodeDuNumero(recette.numero);
    if ((periodeDuRang.get(lu.rang) ?? periode) !== periode) repart = true;
    periodeDuRang.set(lu.rang, periode);
  }
  for (const [i, apres] of datees.entries()) {
    const avant = datees.slice(0, i).find((p) =>
      p.lu.rang < apres.lu.rang
      && (p.recette.emiseLe as DateISO) > (apres.recette.emiseLe as DateISO)
      && periodeDuNumero(p.recette.numero) <= periodeDuNumero(apres.recette.numero)
      && (!repart || periodeDuNumero(p.recette.numero) === periodeDuNumero(apres.recette.numero)));
    if (avant) return { avant: avant.recette, apres: apres.recette };
  }
  return null;
}

/**
 * Les numéros dont la forme ne se lit pas : ni leurs trous ni leur ordre ne se
 * contrôlent.
 *
 * Ce n'est pas un écart — la forme d'un autre logiciel n'est pas une faute.
 * Mais « 0 écart » au-dessus de « FA-2026/11 » et « FA-2026/13 » se lisait
 * comme une suite vérifiée, quand le 12 manquait : l'écran dit donc combien de
 * numéros il n'a pas contrôlés.
 */
export function numerosNonControles(recettes: readonly EcritureRecette[]): readonly string[] {
  return numerosDeLaSuite(recettes).map((r) => r.numero.trim()).filter((n) => lireNumero(n) === null);
}

/**
 * Écritures antérieures à la date d'émission de leur propre facture.
 *
 * Un encaissement avant émission est soit un acompte mal daté, soit une saisie
 * fautive. Le registre lui-même reste chronologique par construction — il est
 * trié à la lecture —, mais cette incohérence-là ne se voit pas au tri.
 */
function ecartsDeChronologie(
  encaissees: readonly EcritureRecette[]
): readonly EcartConformite[] {
  return encaissees
    .filter((e) =>
      e.emiseLe !== null && e.encaisseeLe !== null && e.encaisseeLe < e.emiseLe)
    .map((e) => ({
      nature: 'ordre_non_chronologique' as const,
      ecritureId: e.id,
      message: `Encaissement (${e.encaisseeLe}) antérieur à l’émission (${e.emiseLe}) : `
        + 'acompte mal daté, ou erreur de saisie.'
    }));
}

export interface TotalLivre {
  readonly ecritures: number;
  /** Somme des montants encaissés, annulations déduites. */
  readonly total: Euros;
  readonly annulations: number;
}

/** Le total du livre. Les annulations s'y soustraient, elles ne s'y cachent pas. */
/*
 * Hors taxes, une TVA à ta charge comprise : l'export CSV l'écrit déjà ainsi,
 * et le total de l'écran donnait 2 000 € de plus que la somme du fichier.
 */
export function totaliser(recettes: readonly EcritureRecette[]): TotalLivre {
  const encaissees = ecrituresDuLivre(recettes);
  return {
    ecritures: encaissees.length,
    total: euros(encaissees.reduce<number>((s, e) => s + partsDe(e).ht, 0)),
    annulations: encaissees.filter(estAnnulation).length
  };
}
