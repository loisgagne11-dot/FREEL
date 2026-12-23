/**
 * Mouvements bancaires et rapprochement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CLASSER CE QUI EST SÛR, DEMANDER LE RESTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application rapprochait automatiquement : `reconcileTransactions`
 * appariait des opérations par ressemblance et écrivait le résultat sans
 * jamais poser d'état consultable ni corrigeable. L'audit l'a relevé pour deux
 * raisons. D'abord parce qu'un appariement faux devenait invisible — rien
 * n'indiquait qu'un rapprochement avait eu lieu, ni sur quoi. Ensuite parce
 * qu'« chaque opération est rapprochée » n'était donc pas vérifiable : la
 * phrase ne renvoyait à aucun fait.
 *
 * Ce module PROPOSE des candidats et dit combien il y en a. Un candidat unique
 * n'est pas une certitude : il n'a qu'un signe, le montant. Depuis la décision
 * 41, une ligne qui en a DEUX — le montant au centime, et la date de
 * l'échéance ou une règle posée — se classe seule (`banque.sure`). Ce qu'on
 * reprochait à l'ancienne version reste interdit : la ligne porte la trace de
 * ce classement (`classement`), l'écran la montre à part, et un geste l'annule.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UNE EMPREINTE SUR CHAQUE MOUVEMENT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Réimporter un relevé qui chevauche le précédent est le cas ordinaire, pas
 * l'exception : on exporte « le mois dernier » puis « les trois derniers
 * mois ». Sans identité stable, le solde doublerait sur la période commune.
 * L'empreinte — date, montant, libellé normalisé — rend l'import idempotent.
 */

import type { DateISO, Euros } from '../types';
import { joursEntre } from '../dates';
import { estATraiter } from './banque.etat';

/**
 * Pourquoi un mouvement n'a aucune écriture en face.
 *
 * `remuneration` est distingué parce que c'est le seul dont on veut le total :
 * il se compare au besoin mensuel, et c'est la question qu'on se pose en fin
 * de mois. Les autres — frais, remboursements — n'ont besoin que d'être
 * écartés de la file « à traiter ».
 *
 * Il y a eu un motif `impot` (lot 35) : le virement entier payait l'impôt, ou
 * rien. On vire rarement les deux à part : 3 000 € dont 600 pour le fisc se
 * comptaient 3 000 pour soi, ou 3 000 d'impôt. C'est maintenant une PART du
 * virement (`MouvementBancaire['impot']`, schéma 39).
 */
export type MotifSansContrepartie = 'remuneration' | 'autre';

/** La part d'impôt d'un virement : son montant, et les revenus de quelle année elle règle. */
export interface PartImpot {
  /** Positif, au plus le montant du virement. */
  readonly montant: Euros;
  /** L'année des revenus : un virement de janvier peut payer l'impôt de l'an passé. */
  readonly exercice: number;
}

export interface MouvementBancaire {
  /** Empreinte stable : le même mouvement réimporté garde le même identifiant. */
  readonly id: string;
  readonly date: DateISO;
  readonly libelle: string;
  /** Signé : négatif au débit, positif au crédit. */
  readonly montant: Euros;
  /**
   * Écriture à laquelle ce mouvement a été rattaché, ou le regroupement qui en
   * réunit plusieurs (schéma 47) — se lit par `ecrituresDeLaLigne`. `null` tant
   * que personne n'a tranché.
   */
  readonly rapprocheAvec: string | null;
  /**
   * Ce que l'utilisateur a déclaré d'un mouvement qu'aucune écriture ne
   * justifie : frais bancaires, remboursement — ou une RÉMUNÉRATION qu'il
   * s'est versée. Sans cet état, ces mouvements resteraient éternellement
   * « à traiter » et l'écran finirait par ne plus être regardé.
   *
   * ───────────────────────────────────────────────────────────────────────
   * POURQUOI UN MOTIF ET PLUS UN BOOLÉEN
   * ───────────────────────────────────────────────────────────────────────
   *
   * Se verser de l'argent n'est PAS une opération comptable en micro : la
   * personne et l'entreprise sont la même, un virement du compte pro vers le
   * compte perso ne crée ni charge ni recette. Ce n'est donc pas une écriture
   * de plus à saisir — c'est un mouvement bancaire à NOMMER.
   *
   * L'enregistrer comme un fait distinct le compterait deux fois : le virement
   * figure déjà au relevé, et le solde le reflète déjà. Le motif, lui, ne
   * change aucun total — il permet seulement de répondre à « combien me
   * suis-je versé ce mois-ci », que rien ne savait dire.
   */
  readonly sansContrepartie: MotifSansContrepartie | null;
  /**
   * Ce que ce virement vers le compte personnel comprend d'impôt sur le revenu,
   * qui s'y règle (schéma 39, décision 41). Seulement sur une `remuneration`.
   * Se lit par `partsDuVirement`, jamais à la main. Facultatif : absent et
   * `null` disent la même chose, rien n'y est pour l'impôt.
   */
  readonly impot?: PartImpot | null;
  /**
   * L'utilisateur a écarté cette opération : elle ne regarde pas l'activité.
   *
   * ───────────────────────────────────────────────────────────────────────
   * « IGNORÉE » N'EST PAS « SANS CONTREPARTIE »
   * ───────────────────────────────────────────────────────────────────────
   *
   * « Sans contrepartie » dit : l'argent a bougé, aucune écriture ne le porte,
   * donc le mouvement COMPTE dans le solde calculé — des frais bancaires, une
   * rémunération. « Ignorée » dit l'inverse : cette ligne ne change rien à ce
   * que l'application compte — un virement vers un autre de tes comptes, une
   * opération annulée et sa contre-passation. Elle sort de la file à traiter
   * et n'entre dans aucun total.
   *
   * Le motif `autre` servait aux deux, et c'était faux dans un sens ou dans
   * l'autre : 5 000 € mis de côté sur un livret, pointés « sans
   * contrepartie », faisaient baisser le solde calculé de 5 000 € qui n'ont
   * pas été dépensés.
   *
   * Un booléen et non une date : rien ne se calcule sur le jour où l'on a
   * écarté une ligne. Exclusif des deux autres états — les écritures le
   * tiennent (`ecritures.achats`).
   */
  readonly ignoree: boolean;
  /**
   * Le compte d'où vient l'opération (schéma 32), par identifiant — `null` :
   * non précisé (importée avant le schéma 32, ou sans compte choisi).
   * Facultatif au type pour ne pas obliger chaque constructeur de mouvement à
   * le dire ; la migration le pose à `null` dans chaque élément.
   */
  readonly compteId?: string | null;
  /**
   * Qui a classé cette ligne (schéma 40). Un FAIT : rien d'autre au dossier ne
   * distingue ce que FREEL a rangé de ce que l'utilisateur a tranché.
   *
   *  · `seule` : classée par FREEL, sur deux signes ;
   *  · `seule_payee` : de même, et l'échéance a été marquée payée par ce geste.
   *    Annuler reprend alors le paiement — et seulement alors : effacer celui
   *    que l'utilisateur avait saisi lui-même serait perdre son travail ;
   *  · `seule_notee` : de même, et la dépense était déjà notée (schéma 47).
   *    Annuler la garde : `seule` sur une dépense dit qu'une règle l'a créée ;
   *  · `annulee` : l'utilisateur a repris ce classement. Une règle posée plus
   *    tard ne repasse pas sur sa décision.
   *
   * Absent ou `null` : personne, ou l'utilisateur. Ne compte que sur une ligne
   * classée : se lit par `classeeSeule`.
   */
  readonly classement?: 'seule' | 'seule_payee' | 'seule_notee' | 'annulee' | null;
}

/**
 * L'empreinte d'un mouvement.
 *
 * Le libellé est normalisé — casse, accents, espaces multiples — parce qu'une
 * même opération peut être exportée avec une mise en forme différente d'un
 * relevé à l'autre. La date et le montant, eux, sont pris tels quels : deux
 * opérations du même jour au même montant avec le même libellé sont
 * indiscernables, et les traiter comme une seule est le comportement voulu
 * pour un réimport.
 */
export function empreinteMouvement(
  date: DateISO,
  montant: Euros,
  libelle: string
): string {
  const normalise = libelle
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${date}|${montant.toFixed(2)}|${normalise}`;
}

export interface ResultatImport {
  readonly mouvements: readonly MouvementBancaire[];
  readonly ajoutes: number;
  /** Mouvements déjà présents, écartés pour ne pas doubler le solde. */
  readonly deja: number;
  /**
   * Parmi les déjà présents, ceux qui n'avaient pas de compte et qui ont reçu
   * celui de l'import (schéma 32) : réimporter un relevé d'avant les comptes
   * est la façon de les rattacher.
   */
  readonly rattaches: number;
}

/**
 * Fusionne un relevé importé avec les mouvements déjà connus.
 *
 * Les mouvements existants ne sont jamais remplacés : un rapprochement déjà
 * tranché par l'utilisateur survit au réimport. C'est la propriété qui rend
 * l'opération sans risque, et donc réellement utilisable.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE COMPTE ET L'EMPREINTE (schéma 32)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Deux contre-exemples tirent en sens contraire, et la règle tient les deux.
 *
 *  · Le compte DANS l'identité seule — `compte|empreinte` pour tous : un relevé
 *    importé avant le schéma 32 (sans compte), réimporté après avoir choisi un
 *    compte, ne retrouvait pas ses lignes. Chacune se doublait, et le solde
 *    avec elle.
 *  · Le compte HORS de l'identité — l'empreinte seule : le même prélèvement de
 *    9,99 € au même libellé le même jour, passé sur deux comptes, se lisait
 *    comme un réimport. La seconde ligne était écartée « déjà présente » et le
 *    solde de ce compte manquait 9,99 € sans que rien ne le dise.
 *
 * Donc : une ligne est « déjà présente » si une opération de même empreinte
 * existe sur le MÊME compte. Une opération SANS compte (d'avant le schéma 32,
 * ou importée sans en choisir) est reconnue — et reçoit alors le compte de
 * l'import : c'est ce qui permet de rattacher l'existant sans le ressaisir, et
 * ce qui empêche qu'une opération sans compte « avale » à son tour la ligne
 * d'un autre compte. Le rapprochement et le motif déjà posés ne bougent pas.
 *
 * L'identifiant d'une opération sans compte reste l'empreinte seule (rien
 * d'existant ne change de nom) ; celui d'une opération créée sur un compte la
 * préfixe du compte, pour que deux comptes puissent porter la même empreinte.
 * L'empreinte est la même pour le CSV et pour l'OFX : une opération vue dans
 * les deux formats est la même opération.
 */
export function importerMouvements(
  existants: readonly MouvementBancaire[],
  lignes: readonly { readonly date: DateISO; readonly libelle: string; readonly montant: Euros }[],
  compteId: string | null = null
): ResultatImport {
  const liste: MouvementBancaire[] = [...existants];
  // Index par empreinte : un relevé de 5 000 lignes ne doit pas coûter 25 millions de comparaisons.
  const parEmpreinte = new Map<string, number[]>();
  const indexer = (m: MouvementBancaire, i: number): void => {
    const e = empreinteMouvement(m.date, m.montant, m.libelle);
    parEmpreinte.set(e, [...(parEmpreinte.get(e) ?? []), i]);
  };
  liste.forEach(indexer);

  let ajoutes = 0;
  let deja = 0;
  let rattaches = 0;
  /*
   * UNE OPÉRATION CONNUE NE RECONNAÎT QU'UNE LIGNE DU FICHIER.
   *
   * Deux cafés à 3,50 € chez le même commerçant le même jour ont la même
   * empreinte : la seconde ligne trouvait la première (connue, ou ajoutée
   * l'instant d'avant) et passait « déjà présente ». Le solde manquait 3,50 €
   * et rien ne le disait. Chaque opération existante absorbe donc au plus une
   * ligne : k lignes identiques dans le fichier, j déjà connues, k − j
   * ajoutées. Réimporter le même fichier n'ajoute rien ; le réimporter après
   * cette correction récupère les doublons perdus.
   */
  const consommes = new Set<number>();
  const ids = new Set(liste.map((m) => m.id));

  for (const ligne of lignes) {
    const empreinte = empreinteMouvement(ligne.date, ligne.montant, ligne.libelle);
    const candidats = (parEmpreinte.get(empreinte) ?? []).filter((i) => !consommes.has(i));
    const memeCompte = candidats.find((i) => (liste[i]?.compteId ?? null) === compteId);
    if (memeCompte !== undefined) { consommes.add(memeCompte); deja += 1; continue; }
    // Sans compte à poser, toute opération de même empreinte est « déjà là » :
    // importer sans choisir ne crée pas de doublon d'un relevé déjà rattaché.
    const sansCompte = compteId === null
      ? candidats[0]
      : candidats.find((i) => (liste[i]?.compteId ?? null) === null);
    if (sansCompte !== undefined) {
      consommes.add(sansCompte);
      deja += 1;
      const m = liste[sansCompte];
      if (m !== undefined && compteId !== null) { liste[sansCompte] = { ...m, compteId }; rattaches += 1; }
      continue;
    }
    // La deuxième opération identique prend « #2 » : l'identifiant n'est
    // qu'une poignée (aucun autre fait ne le cite), et ceux qui existent ne
    // changent pas de nom.
    const base = compteId === null ? empreinte : `${compteId}|${empreinte}`;
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}#${n}`;
    ids.add(id);
    const nouveau: MouvementBancaire = {
      id,
      date: ligne.date,
      libelle: ligne.libelle,
      montant: ligne.montant,
      rapprocheAvec: null,
      sansContrepartie: null,
      impot: null,
      ignoree: false,
      compteId
    };
    liste.push(nouveau);
    indexer(nouveau, liste.length - 1);
    // Ajoutée par CETTE ligne : elle ne reconnaîtra pas la ligne identique suivante.
    consommes.add(liste.length - 1);
    ajoutes += 1;
  }

  return {
    mouvements: liste.sort((a, b) => b.date.localeCompare(a.date)),
    ajoutes,
    deja,
    rattaches
  };
}

/* `soldeBancaire` vit dans `banque.solde` : voir l'en-tête de ce module. */
export { soldeBancaire } from './banque.solde';

/** Une écriture candidate au rapprochement : dépense, recette, échéance ou saisie du compte. */
export interface EcritureRapprochable {
  readonly id: string;
  readonly libelle: string;
  /**
   * Ce qui passe sur le compte, TVA comprise. Positif pour une dépense ou une
   * échéance, qui ne peuvent que sortir ; SIGNÉ pour une recette (un avoir
   * remboursé sort) et pour un mouvement du compte saisi à la main.
   */
  readonly montant: Euros;
  readonly date: DateISO | null;
  readonly nature: 'depense' | 'recette' | 'echeance' | 'compte';
  /**
   * Une échéance pas encore payée : la rapprocher écrit aussi son paiement, et
   * sa date est celle où elle est DUE, pas celle d'un débit déjà constaté.
   */
  readonly aPayer?: boolean;
  /** Une dépense dite payée hors banque, en espèces : proposée si son montant passe au relevé, jamais rapprochée seule. */
  readonly horsBanque?: boolean;
  /** `true` si elle est déjà rattachée à un mouvement. */
  readonly dejaRapprochee: boolean;
}

/**
 * Fenêtre de recherche, en jours.
 *
 * Sept jours de part et d'autre : un virement émis un vendredi arrive le
 * lundi, un prélèvement est daté de l'échéance et non du débit, et un chèque
 * peut traîner une semaine. Une fenêtre plus étroite manquerait ces cas
 * ordinaires ; plus large, elle ferait remonter des candidats sans rapport.
 */
export const FENETRE_JOURS = 7;

/**
 * Combien de jours AVANT sa date une échéance impayée peut avoir été débitée.
 *
 * Après, aucune limite : un appel d'avril réglé en juin est toujours impayé
 * dans les faits, et la fenêtre de sept jours le taisait — la ligne finissait
 * « sans contrepartie » et l'argent comptait deux fois. Avant, un mois : on
 * paie en avance, mais l'appel de l'an prochain n'a rien à faire là.
 */
export const AVANCE_ECHEANCE_JOURS = 31;

export interface Candidats {
  readonly mouvementId: string;
  readonly ecritures: readonly EcritureRapprochable[];
}

/**
 * Les écritures qui pourraient correspondre à un mouvement.
 *
 * Le montant doit correspondre **au centime**. Une tolérance sur le montant
 * paraîtrait accommodante, mais elle apparierait une facture de 1 200 € à un
 * paiement de 1 199,50 € — c'est-à-dire masquerait un écart de règlement, qui
 * est précisément ce qu'un rapprochement doit faire apparaître.
 *
 * Le sens, lui, n'est pas négociable : une dépense ou une échéance ne règle
 * qu'un débit. Une recette et une saisie du compte sont signées, et c'est leur
 * signe qui doit correspondre : un avoir de −1 800 € se retrouve sur le
 * remboursement de 1 800 €, jamais sur un encaissement.
 *
 * Ce qui manque à cette liste se compte deux fois, parce que le seul recours
 * offert est alors « sans contrepartie ». Les échéances y manquaient : 2 000 €
 * d'URSSAF pointés payés, et leur prélèvement classé faute de mieux, faisaient
 * tomber un solde de 10 000 € à 6 000 € au lieu de 8 000 €.
 */
export function candidatsPour(
  mouvement: MouvementBancaire,
  ecritures: readonly EcritureRapprochable[],
  fenetreJours: number = FENETRE_JOURS
): readonly EcritureRapprochable[] {
  return estATraiter(mouvement) ? correspondances(mouvement, ecritures, fenetreJours) : [];
}

/** Ce que l'écriture fait au compte, signé comme une ligne de relevé. */
const surLeCompte = (e: EcritureRapprochable): number =>
  (e.nature === 'depense' || e.nature === 'echeance' ? -e.montant : e.montant);

function dansLaFenetre(e: EcritureRapprochable, date: DateISO, fenetreJours: number): boolean {
  if (e.date === null) return true;
  if (e.aPayer === true) return joursEntre(date, e.date) <= AVANCE_ECHEANCE_JOURS;
  return Math.abs(joursEntre(e.date, date)) <= fenetreJours;
}

/** Même montant, même sens, dates voisines — que la ligne soit déjà classée ou non. */
function correspondances(
  mouvement: MouvementBancaire, ecritures: readonly EcritureRapprochable[], fenetreJours: number
): readonly EcritureRapprochable[] {
  return ecritures
    .filter((e) => !e.dejaRapprochee)
    .filter((e) => Math.abs(surLeCompte(e) - mouvement.montant) < 0.005)
    .filter((e) => dansLaFenetre(e, mouvement.date, fenetreJours))
    // La plus proche en date d'abord : c'est le candidat le plus probable, et
    // celui que l'utilisateur voudra voir en tête.
    .sort((a, b) => {
      if (a.date === null) return 1;
      if (b.date === null) return -1;
      return Math.abs(joursEntre(a.date, mouvement.date)) - Math.abs(joursEntre(b.date, mouvement.date));
    });
}

/**
 * L'échéance qu'un débit règle probablement, ou `null`.
 *
 * Toutes les portes qui classent un débit la demandent avant d'écrire : classé
 * « versement » ou « sans contrepartie », le prélèvement s'ajouterait à une
 * échéance qui compte déjà. Elle répond aussi pour une ligne DÉJÀ classée :
 * celles qui l'ont été avant que les échéances soient proposées restent en
 * double, et rien d'autre ne les signale.
 */
export function echeanceDuDebit(
  mouvement: MouvementBancaire, ecritures: readonly EcritureRapprochable[]
): EcritureRapprochable | null {
  if (mouvement.rapprocheAvec !== null || mouvement.ignoree) return null;
  return correspondances(mouvement, ecritures.filter((e) => e.nature === 'echeance'), FENETRE_JOURS)[0] ?? null;
}

export interface ResumeRapprochement {
  readonly total: number;
  readonly rapproches: number;
  readonly sansContrepartie: number;
  /** Opérations écartées par l'utilisateur : hors file, hors totaux. */
  readonly ignorees: number;
  /** Mouvements pour lesquels exactement une écriture correspond. */
  readonly propositionsEvidentes: number;
  /** Mouvements pour lesquels plusieurs écritures correspondent. */
  readonly ambigus: number;
  /** Mouvements sans aucun candidat : à qualifier à la main. */
  readonly sansCandidat: number;
}

/**
 * L'état du rapprochement.
 *
 * `propositionsEvidentes` compte les mouvements à un seul candidat. Le mot
 * « évidente » n'autorise pas à les valider d'office : il manque à ceux-là le
 * second signe, sinon `banque.sure` les aurait classés à l'import.
 */
export function resumerRapprochement(
  mouvements: readonly MouvementBancaire[],
  ecritures: readonly EcritureRapprochable[],
  fenetreJours: number = FENETRE_JOURS
): ResumeRapprochement {
  let rapproches = 0;
  let sansContrepartie = 0;
  let ignorees = 0;
  let evidentes = 0;
  let ambigus = 0;
  let sansCandidat = 0;

  for (const m of mouvements) {
    if (m.rapprocheAvec !== null) { rapproches += 1; continue; }
    if (m.sansContrepartie !== null) { sansContrepartie += 1; continue; }
    if (m.ignoree) { ignorees += 1; continue; }
    const n = candidatsPour(m, ecritures, fenetreJours).length;
    if (n === 0) sansCandidat += 1;
    else if (n === 1) evidentes += 1;
    else ambigus += 1;
  }

  return {
    total: mouvements.length,
    rapproches,
    sansContrepartie,
    ignorees,
    propositionsEvidentes: evidentes,
    ambigus,
    sansCandidat
  };
}
