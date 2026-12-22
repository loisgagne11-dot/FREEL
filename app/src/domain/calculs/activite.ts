/**
 * Plan de charge, occupation et délai de paiement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI LES JOURS OUVRÉS SONT CALCULÉS ET NON SAISIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un taux d'occupation n'a de sens que rapporté à un nombre de jours
 * réellement travaillables. L'ancienne application divisait par 20 — une
 * constante — si bien qu'un mois de mai à 19 jours ouvrés donnait 95 %
 * d'occupation à quelqu'un qui avait travaillé tous les jours ouvrables, et
 * qu'un mois de 22 jours en donnait 110 %. Un chiffre supérieur à 100 % qui
 * s'affiche sans broncher est le signe qu'aucun dénominateur n'a été pensé.
 *
 * Les jours fériés sont ici **calculés**, pas listés. Ce n'est pas une
 * exception à l'invariant « aucun chiffre officiel en dur » : les onze jours
 * fériés légaux sont fixés par l'article L3133-1 du Code du travail et n'ont
 * pas bougé depuis 1948. Quatre d'entre eux dépendent de Pâques, dont la date
 * se déduit par un calcul stable depuis le concile de Nicée. Les lister
 * année par année reviendrait à réintroduire une table à maintenir là où une
 * règle suffit.
 */

import { type DateISO, type Euros, type Mois, type Ratio, euros, ratio } from '../types';
import { joursEntre } from '../dates';

import {
  joursDuMois, joursFeries, estWeekEnd, paques, type ZoneFeries
} from './calendrier';

// Réexport : les lecteurs existants importent ces règles d'ici.
export { joursDuMois, joursFeries, estWeekEnd, paques };
export type { ZoneFeries };

/** Nature d'un jour, pour le calendrier de l'écran. */
export type NatureJour = 'ouvrable' | 'week_end' | 'ferie' | 'conge';

export interface Jour {
  readonly date: DateISO;
  readonly nature: NatureJour;
}

/**
 * Le calendrier d'un mois, jour par jour.
 *
 * L'ordre des tests compte : un congé posé sur un jour férié n'est pas un
 * congé consommé. Le classer comme tel ferait payer deux fois le même jour à
 * l'utilisateur, une fois sur son solde de congés et une fois sur son
 * occupation.
 */
/** Un congé posé, tel que le calendrier a besoin de le connaître. */
export interface CongePose {
  readonly date: DateISO;
  readonly quotite: number;
}

/**
 * La part d'un congé POSÉ réellement PRISE, une fois le travail du jour connu.
 *
 * Le congé n'occupe que les moitiés libres de la journée : c'est ce que dessine
 * la case du planning. Le contrôle visuel du lot 30 a trouvé, sur la
 * démonstration, un jeudi posé en congé ET corrigé en journée travaillée :
 * l'en-tête comptait « dont 2 de congé », la grille n'en dessinait qu'un, et
 * le jour travaillé sortait du dénominateur de l'occupation. Le travail saisi
 * l'emporte : c'est le fait le plus récent, et le seul que le CRA facture.
 *
 * Une soustraction « posé − travaillé » serait fausse pour la demi-journée :
 * congé le matin, travail l'après-midi — le congé est bien pris.
 */
export function congePris(pose: number, travail: number): number {
  return Math.min(pose, Math.max(0, 1 - Math.min(1, travail)));
}

/**
 * Un congé posé que le travail du jour contredit (décision 35) : la part posée
 * n'est pas entièrement prise. Une demi-journée de congé et une demi-journée de
 * travail se partagent la journée — ce n'est pas un conflit.
 */
export function congeEnConflit(pose: number, travail: number): boolean {
  return pose > 0 && congePris(pose, travail) < pose;
}

export function calendrierDuMois(
  m: Mois,
  conges: readonly CongePose[],
  zone: ZoneFeries = 'general'
): readonly Jour[] {
  const feries = new Set(joursFeries(Number(m.slice(0, 4)), zone));
  // Une demi-journée posée reste un jour « en congé » au calendrier : la case
  // doit se voir. C'est le DÉCOMPTE qui distingue la moitié de l'entier.
  const posesEnConge = new Set(conges.filter((c) => c.quotite > 0).map((c) => c.date));
  return joursDuMois(m).map((date) => ({
    date,
    nature: estWeekEnd(date) ? 'week_end'
      : feries.has(date) ? 'ferie'
      : posesEnConge.has(date) ? 'conge'
      : 'ouvrable'
  }));
}


/**
 * Ce qu'il reste à travailler parmi des jours du calendrier, congés retirés.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE DEMI-JOURNÉE DE CONGÉ RETIRE UNE DEMI-JOURNÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ce dénominateur de l'occupation retirait la journée ENTIÈRE dès qu'elle
 * portait un congé, même d'une demi-journée. Le contre-exemple : le
 * 24 décembre, travaillé le matin et en congé l'après-midi, comptait pour 0,5
 * au numérateur et pour rien au dénominateur — 15,5 jours sur 18 au lieu de
 * 18,5, soit 86 % d'occupation au lieu de 84.
 */
export function joursTravaillables(
  calendrier: readonly Jour[], conges: readonly CongePose[]
): number {
  const poses = new Map<string, number>(conges.map((c) => [c.date, c.quotite]));
  return calendrier.reduce((s, j) => s + (
    j.nature === 'ouvrable' ? 1
      : j.nature === 'conge' ? Math.max(0, 1 - (poses.get(j.date) ?? 1))
        : 0
  ), 0);
}

/**
 * Où passent les jours d'une période : la barre du calendrier, et sa légende.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CINQ PARTS QUI RETOMBENT SUR LE PLANNING
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `faits + aVenir + enTrop` vaut les journées du planning, et `libres` ce que
 * les jours OUVRÉS portent encore de place, congés retirés. `enTrop` est ce
 * qu'un jour porte au-delà d'une journée : deux clients le même mardi font
 * deux jours posés sur un seul. Les fondre dans « faits » annoncerait 23 jours
 * travaillés en avril, qui n'en a que 21 d'ouvrés, sans dire lesquels ne
 * peuvent pas exister.
 *
 * Un samedi travaillé compte dans « faits », jamais dans « libres » : c'est un
 * jour de plus, pas une place qui se libère.
 */
export interface RepartitionDesJours {
  /** Ni week-end, ni férié. Les congés y sont COMPRIS. */
  readonly ouvres: number;
  readonly faits: number;
  readonly aVenir: number;
  readonly conges: number;
  readonly libres: number;
  readonly enTrop: number;
}

export function repartirJours(
  jours: readonly {
    readonly date: DateISO; readonly ferie: boolean; readonly weekEnd: boolean;
    readonly conge: number; readonly retenu: number;
  }[],
  aujourdhui: DateISO
): RepartitionDesJours {
  let ouvres = 0; let faits = 0; let aVenir = 0; let conges = 0; let libres = 0; let enTrop = 0;
  for (const j of jours) {
    const travail = Math.min(1, j.retenu);
    enTrop += Math.max(0, j.retenu - 1);
    // Aujourd'hui compris, comme « Ton année » (`joursDuMoisJusquA`).
    if (j.date <= aujourdhui) faits += travail; else aVenir += travail;
    if (j.ferie || j.weekEnd) continue;
    ouvres += 1;
    conges += j.conge;
    libres += Math.max(0, 1 - travail - j.conge);
  }
  return { ouvres, faits, aVenir, conges, libres, enTrop };
}

export interface PlanDeCharge {
  readonly mois: Mois;
  /** Jours ni week-end, ni fériés, moins la part posée en congé. Le dénominateur. */
  readonly joursOuvrables: number;
  readonly joursFeries: number;
  readonly joursDeConge: number;
  /** Jours effectivement facturés, déduits du chiffre d'affaires et du TJM. */
  readonly joursFactures: number;
  /**
   * Part des jours ouvrables effectivement facturés, ou `null` quand il n'y a
   * aucun jour ouvrable — un mois entièrement pris en congé n'a pas un taux
   * d'occupation de 0 %, il n'en a pas.
   */
  readonly occupation: Ratio | null;
}

/**
 * Jours facturés d'un mois, déduits du montant facturé et du tarif journalier.
 *
 * L'application ne tient pas de feuille de temps, et en tenir une serait une
 * saisie de plus à faire chaque jour. Le montant facturé divisé par le TJM en
 * donne l'équivalent, à ceci près qu'un forfait au résultat plutôt qu'à la
 * journée fausse la division. C'est pourquoi le résultat est présenté comme un
 * **équivalent-jours** et non comme un relevé.
 */
export function joursEquivalents(montant: Euros, tjm: Euros): number {
  if (tjm <= 0) return 0;
  return montant / tjm;
}

/**
 * D'où viennent les jours travaillés d'un mois.
 *
 * `planning` : comptés sur les journées réellement retenues, ajustements
 * compris. C'est un FAIT.
 *
 * `facturation` : déduits du montant facturé divisé par le tarif journalier.
 * C'est une ESTIMATION, et elle se trompe dans trois cas au moins — un mois
 * sans facture émise (facturation trimestrielle) affiche zéro alors qu'on a
 * travaillé plein temps ; un forfait au résultat divise n'importe quoi ; un
 * client à deux tarifs prend celui de sa première mission.
 */
export type SourceCharge = 'planning' | 'facturation';

export interface ChargeDuMois {
  readonly jours: number;
  /** Ce qui a produit ce nombre — l'écran doit pouvoir le dire. */
  readonly source: SourceCharge;
  /**
   * Recettes du mois dont le tarif journalier est inconnu.
   *
   * Elles ne sont pas comptées dans les jours : les inclure à un tarif
   * supposé fabriquerait de l'occupation. Le nombre est remonté pour que
   * l'écran puisse dire que la mesure est partielle, plutôt que de laisser
   * croire à un mois creux.
   */
  readonly recettesSansTarif: number;
}

/**
 * Jours facturés d'un mois, à partir des recettes émises et des tarifs connus.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE REPLI, PAS LA MESURE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Depuis que le planning existe, les journées travaillées sont un FAIT : le
 * rythme et ses ajustements les donnent directement. Les déduire d'un montant
 * quand on dispose des jours, c'est fabriquer une approximation là où l'on a
 * la chose même.
 *
 * Cette fonction ne sert donc plus que lorsque AUCUN planning n'a été saisi —
 * une mission sans rythme, un mois entièrement hors contrat. Et le résultat
 * porte alors `source: 'facturation'`, pour que l'écran ne présente pas une
 * estimation comme une mesure.
 *
 * Le rattachement se fait par nom de client, faute de lien entre une recette et
 * la mission qui l'a produite. Un client qui a plusieurs missions à des tarifs
 * différents fausse la conversion — raison de plus pour parler
 * d'équivalent-jours.
 */
export function chargeDuMois(
  recettes: readonly { readonly clientNom: string; readonly montant: Euros; readonly emiseLe: DateISO | null }[],
  tarifParClient: ReadonlyMap<string, Euros>,
  m: Mois
): ChargeDuMois {
  let jours = 0;
  let recettesSansTarif = 0;
  for (const r of recettes) {
    if (r.emiseLe === null || r.emiseLe.slice(0, 7) !== m) continue;
    const tjm = tarifParClient.get(r.clientNom);
    if (tjm === undefined || tjm <= 0) {
      recettesSansTarif += 1;
      continue;
    }
    jours += joursEquivalents(r.montant, tjm);
  }
  return { jours, source: 'facturation', recettesSansTarif };
}

export function planDeCharge(
  m: Mois,
  conges: readonly CongePose[],
  joursFactures: number,
  zone: ZoneFeries = 'general'
): PlanDeCharge {
  const calendrier = calendrierDuMois(m, conges, zone);
  const compter = (n: NatureJour) => calendrier.filter((j) => j.nature === n).length;

  // Le décompte suit les QUOTITÉS : deux demi-journées valent un jour, et
  // compter les cases en donnerait deux. C'est le solde de congés de
  // l'utilisateur qui s'en trouverait faux.
  const joursDeConge = conges
    .filter((c) => c.date.startsWith(m) && calendrier.some(
      (j) => j.date === c.date && j.nature === 'conge'
    ))
    .reduce((s, c) => s + c.quotite, 0);

  const joursOuvrables = joursTravaillables(calendrier, conges);

  return {
    mois: m,
    joursOuvrables,
    joursFeries: compter('ferie'),
    joursDeConge,
    joursFactures,
    // Diviser par une constante donnerait des taux supérieurs à 100 % les mois
    // longs, et inférieurs à la réalité les mois courts.
    occupation: joursOuvrables === 0 ? null : ratio(joursFactures / joursOuvrables)
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   Délai de paiement
   ───────────────────────────────────────────────────────────────────────── */

export interface RecettePayee {
  /** Son identifiant : c'est lui que nomme l'avoir qui l'annule. */
  readonly id?: string;
  /** L'écriture qu'elle annule, quand c'est un avoir. */
  readonly annuleEcriture?: string | null;
  readonly clientNom: string;
  readonly montant: Euros;
  readonly emiseLe: DateISO | null;
  readonly encaisseeLe: DateISO | null;
}

export interface DelaiClient {
  readonly clientNom: string;
  /** Nombre de factures encaissées et datées des deux côtés. */
  readonly facturesMesurees: number;
  /**
   * Délai médian en jours, ou `null` si rien n'est mesurable.
   *
   * La médiane, pas la moyenne : un client qui paie à 30 jours neuf fois et à
   * 300 jours une fois n'est pas un client à 57 jours. La moyenne décrit un
   * client qui n'existe pas ; la médiane décrit le comportement habituel.
   */
  readonly delaiMedian: number | null;
  readonly delaiMaximum: number | null;
  /** Montant émis mais pas encore encaissé, HT — ni brouillon, ni avoir, ni facture annulée. */
  readonly enAttente: Euros;
  /** Factures émises depuis plus longtemps que le délai médian observé. */
  readonly enRetard: number;
}

function mediane(valeurs: readonly number[]): number | null {
  if (valeurs.length === 0) return null;
  const triees = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(triees.length / 2);
  return triees.length % 2 === 1
    ? triees[milieu] as number
    : ((triees[milieu - 1] as number) + (triees[milieu] as number)) / 2;
}

/**
 * Délai de paiement observé, par client.
 *
 * Le délai contractuel est une intention ; celui-ci est un constat. L'écart
 * entre les deux est ce qui décide s'il faut relancer, demander un acompte, ou
 * cesser de travailler avec quelqu'un.
 *
 * UN AVOIR N'EST PAS UN PAIEMENT. Sa date « encaissée » est celle d'un
 * remboursement : comptée comme un règlement, elle donnait à un client du jeu
 * d'essai « 31 j, 99 j au pire » quand il paie en 27 jours, 31 au pire. Une
 * facture annulée n'est plus due non plus ; réglée avant de l'être, elle dit
 * encore en combien de temps le client a payé. Un brouillon n'a rien demandé à
 * personne.
 */
export function delaisParClient(
  recettes: readonly RecettePayee[],
  aujourdhui: DateISO
): readonly DelaiClient[] {
  const annulees = new Set(recettes.map((r) => r.annuleEcriture)
    .filter((id): id is string => typeof id === 'string'));
  const parClient = new Map<string, RecettePayee[]>();
  for (const r of recettes) {
    if (typeof r.annuleEcriture === 'string') continue;
    const nom = r.clientNom || 'Client non renseigné';
    const liste = parClient.get(nom);
    if (liste) liste.push(r); else parClient.set(nom, [r]);
  }

  const resultat: DelaiClient[] = [];
  for (const [clientNom, liste] of parClient) {
    const delais = liste
      .filter((r) => r.emiseLe !== null && r.encaisseeLe !== null)
      .map((r) => joursEntre(r.emiseLe as DateISO, r.encaisseeLe as DateISO))
      // Un encaissement antérieur à l'émission est une saisie fautive, pas un
      // délai négatif : l'inclure tirerait la médiane vers le bas.
      .filter((d) => d >= 0);

    const delaiMedian = mediane(delais);
    const attente = liste.filter((r) => r.emiseLe !== null && r.encaisseeLe === null
      && !(r.id !== undefined && annulees.has(r.id)));

    resultat.push({
      clientNom,
      facturesMesurees: delais.length,
      delaiMedian,
      delaiMaximum: delais.length === 0 ? null : Math.max(...delais),
      enAttente: euros(attente.reduce((s, r) => s + r.montant, 0)),
      // « En retard » se juge au comportement observé du client, faute de
      // connaître ses conditions contractuelles ici. Sans historique, aucune
      // facture n'est déclarée en retard : accuser sans référence serait pire
      // que se taire.
      enRetard: delaiMedian === null
        ? 0
        : attente.filter((r) =>
            r.emiseLe !== null && joursEntre(r.emiseLe, aujourdhui) > delaiMedian).length
    });
  }

  return resultat.sort((a, b) => b.enAttente - a.enAttente);
}
