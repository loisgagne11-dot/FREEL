import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import type { Faits } from './schema';
import { type EcheancesAPayer, type FluxDuMois, type LigneFlux, LIBELLE_NATURE, dateDuJour, soldeEstSuivi, echeancesDuComptePro, echeancesDues } from './selecteurs';
import { type EtatPilote, resteAProvisionnerDe } from './selecteurs.pilote';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { type Echeance, estPayee } from '../domain/calculs/provisions';

/**
 * Sorti de `selecteurs.ts` au lot 69 bis : seuls des écrans différés le
 * lisent, et l'entrée dépassait son budget de 0,13 Ko avec le prédicat commun
 * de la TVA, que la provision du Pilote doit garder.
 *
 * Ce qu'on s'est effectivement versé sur un mois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DÉRIVÉ DU RELEVÉ, JAMAIS SAISI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Se verser de l'argent n'est pas une opération comptable en micro : la
 * personne et l'entreprise sont la même, et un virement du compte pro vers le
 * compte perso ne crée ni charge ni recette.
 *
 * L'audit demandait « un versement de rémunération à enregistrer ». Ç'aurait
 * été un fait de trop : le virement figure déjà au relevé, le solde le reflète
 * déjà, et le saisir une seconde fois le compterait deux fois. Ce qui manquait
 * n'était pas un fait mais un NOM — savoir lequel des mouvements sortants est
 * une rémunération.
 *
 * L'ancienne application n'avait pas ce choix : elle simulait un solde à
 * partir des encaissements moins les charges, et devait donc enregistrer le
 * salaire pour le retrancher. Ici le solde est réel.
 *
 * Rend zéro tant que rien n'est connu (`versementsConnus`) — et l'écran doit
 * alors dire qu'il ne sait pas, pas afficher zéro comme un constat.
 */
export function remunerationDuMois(faits: Faits, m: Mois): Euros {
  // UNE fonction lit les DEUX sources — le relevé nommé et la saisie à la main
  // (schéma 30). Deux lecteurs concurrents finiraient par ne pas tomber
  // d'accord sur « déjà versé » ; et une saisie ne s'additionne au relevé que
  // parce que l'utilisateur ne saisit pas ce que son relevé contient déjà
  // (limite dite à l'écran).
  const duReleve = faits.mouvementsBancaires
    .filter((mv) => mv.date.startsWith(m))
    // La part pour toi : ce qu'un virement met de côté pour l'impôt n'est pas versé.
    .reduce<number>((somme, mv) => somme + partsDuVirement(mv).pourToi, 0);
  const duCompte = faits.mouvementsDuCompte
    .filter((mv) => mv.nature === 'versementASoi' && mv.date.startsWith(m))
    .reduce<number>((somme, mv) => somme + Math.abs(mv.montant), 0);
  return euros(duReleve + duCompte);
}

/**
 * Le flux d'un mois qui n'est pas le mois courant.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN SECOND SÉLECTEUR, ET PAS UN MODE DE `fluxDuMois`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `fluxDuMois` répond à « où j'en suis AUJOURD'HUI » : ses sorties sont les
 * provisions du jour, sa rémunération le versable du jour. Ce sont des
 * chiffres INSTANTANÉS, et les afficher sous « mai 2026 » ferait lire en mai
 * un versable calculé en juin — un montant qu'on ne pouvait pas se verser.
 *
 * Un mois passé se lit en CONSTAT : ce qui est rentré, ce qui est sorti, ce
 * qu'on s'est versé. Un mois à venir se lit en ÉCHÉANCES : ce qui est attendu,
 * ce qui est dû. Ni l'un ni l'autre n'a de versable. Ce sont d'autres
 * questions ; elles ont leur propre sélecteur, chargé avec la carte qui les
 * pose — le paquet d'entrée n'a pas à les porter pour qui ne quitte jamais le
 * mois courant.
 */
export interface FluxDUnAutreMois {
  readonly temps: 'passe' | 'futur';
  readonly entrees: {
    /** Encaissé sur le mois — toujours nul pour un mois à venir. */
    readonly encaisse: Euros;
    /**
     * Factures non encaissées dont l'échéance tombe dans le mois : en retard
     * pour un mois passé, attendues pour un mois à venir.
     */
    readonly attendu: Euros;
    readonly lignes: readonly LigneFlux[];
  };
  readonly sorties: {
    readonly total: Euros;
    readonly regle: Euros;
    readonly lignes: readonly LigneFlux[];
  };
  /**
   * Ce qu'on s'est versé sur le mois, lu sur le relevé. `null` pour un mois à
   * venir, ou sans relevé suivi : écrire « 0 € » dirait qu'on ne s'est rien
   * versé, ce que personne ne sait.
   */
  readonly verse: Euros | null;
}

export function fluxDUnAutreMois(
  faits: Faits, m: Mois, aujourdhui: DateISO = dateDuJour()
): FluxDUnAutreMois {
  const temps = m < aujourdhui.slice(0, 7) ? 'passe' : 'futur';
  const libelle = (r: Faits['recettes'][number]): string => (r.clientNom !== '' ? r.clientNom : r.libelle);
  const total = (liste: readonly { readonly montant: Euros }[]): Euros =>
    euros(liste.reduce((s, x) => s + x.montant, 0));

  const encaissees = faits.recettes.filter((r) => r.encaisseeLe?.startsWith(m) === true);
  // La même liste que le flux du mois courant et le panneau d'encaissement :
  // une facture annulée par un avoir n'est plus attendue nulle part.
  const attendues = facturesAEncaisser(faits, aujourdhui)
    .filter((f) => f.echeanceLe?.startsWith(m) === true);
  // Les sorties du compte pro seulement : voir `echeancesDuComptePro`.
  const echeances = echeancesDuComptePro(faits).filter((e) => e.echeanceLe.startsWith(m));
  const reglees = echeances.filter((e) => estPayee(e));

  return {
    temps,
    entrees: {
      encaisse: total(encaissees),
      attendu: total(attendues.map((f) => f.recette)),
      lignes: [
        ...encaissees.map((r) => ({
          id: r.id, libelle: libelle(r), montant: r.montant, date: r.encaisseeLe, regle: true
        })),
        ...attendues.map(({ recette: r, echeanceLe }) => ({
          id: r.id, libelle: libelle(r), montant: r.montant, date: echeanceLe,
          regle: false, enRetard: temps === 'passe'
        }))
      ]
    },
    sorties: {
      total: total(echeances),
      regle: total(reglees),
      lignes: echeances.map((e) => ({
        id: e.id, libelle: LIBELLE_NATURE[e.nature], montant: e.montant, date: e.echeanceLe,
        regle: estPayee(e),
        // Une échéance d'un mois passé qui n'est pas payée est en retard ;
        // celle d'un mois à venir est seulement à venir.
        enRetard: temps === 'passe' && !estPayee(e)
      }))
    },
    verse: temps === 'passe' && versementsConnus(faits) ? remunerationDuMois(faits, m) : null
  };
}

/*
 * Sorti de `selecteurs` au lot 69 : seule la carte du flux, différée, le lit,
 * et le paquet d'entrée dépassait son budget de 1,6 Ko.
 */
/**
 * Le flux du mois : ce qui rentre, ce qui sort, ce qui reste.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TROIS COLONNES PARCE QUE CE SONT TROIS QUESTIONS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Combien est rentré ce mois-ci », « combien doit sortir », « combien
 * reste-t-il pour moi » ne se répondent pas avec le même chiffre, et les
 * empiler dans une seule liste oblige à faire la soustraction de tête. La
 * spec de design les met côte à côte ; ce sélecteur les produit d'un seul
 * calcul, pour qu'aucune colonne ne puisse diverger d'une autre.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « EN ATTENTE » N'EST PAS BORNÉ AU MOIS, ET C'EST VOULU
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'encaissement est daté : le limiter au mois observé a un sens. Une facture
 * impayée, elle, n'appartient à aucun mois — elle traîne. La borner au mois
 * ferait disparaître de l'écran la facture de mars toujours pas réglée en
 * août, c'est-à-dire précisément celle qu'il faut relancer.
 */
export function fluxDuMois(
  faits: Faits,
  m: Mois,
  etat: EtatPilote,
  toutesEcheances: readonly Echeance[] = faits.echeances,
  aujourdhui: DateISO = dateDuJour()
): FluxDuMois {
  // Un acompte d'impôt prélevé sur le compte personnel n'est pas une sortie
  // du compte pro : voir `echeancesDuComptePro`.
  // Ni un acompte des mois à venir : il n'est pas au dû (`echeancesDues`).
  const echeances = echeancesDues(faits, new Date(`${aujourdhui}T12:00:00`), toutesEcheances);
  const encaisseesDuMois = faits.recettes.filter(
    (r) => r.encaisseeLe !== null && r.encaisseeLe.startsWith(m)
  );
  // Une écriture d'annulation porte un montant négatif : elle doit diminuer
  // l'encaissé, pas s'y ajouter comme une recette de plus.
  //
  // L'attente, elle, vient de la liste que pointe le panneau d'encaissement :
  // voir `facturesAEncaisser` pour la facture annulée qui y apparaissait deux
  // fois.
  const enAttente = facturesAEncaisser(faits, aujourdhui);

  const echeancesDuMois = echeances.filter((e) => e.echeanceLe.startsWith(m));
  const payeesDuMois = echeancesDuMois.filter(estPayee);
  const { maintenant: aPayer, plusTard } = echeancesAPayer(echeances, aujourdhui, m);

  const total = (liste: readonly { readonly montant: Euros }[]): Euros =>
    euros(liste.reduce((s, x) => s + x.montant, 0));

  return {
    entrees: {
      encaisse: total(encaisseesDuMois),
      enAttente: total(enAttente.map((f) => f.recette)),
      lignes: [
        ...encaisseesDuMois.map((r) => ({
          id: r.id,
          libelle: r.clientNom !== '' ? r.clientNom : r.libelle,
          montant: r.montant,
          date: r.encaisseeLe,
          regle: true
        })),
        ...enAttente.map(({ recette: r, statut }) => ({
          id: r.id,
          libelle: r.clientNom !== '' ? r.clientNom : r.libelle,
          montant: r.montant,
          date: r.emiseLe,
          regle: false,
          enRetard: statut === 'en_retard'
        }))
      ]
    },
    sorties: {
      // Le total vient des PROVISIONS, pas de la liste d'échéances.
      //
      // Tant qu'aucune échéance n'est saisie, la liste est vide — mais la
      // dette, elle, existe : elle naît de l'encaissement. Additionner la
      // liste afficherait « 0 € de sorties » à quelqu'un qui doit plusieurs
      // milliers d'euros de cotisations, ce qui est le pire chiffre possible
      // sur cet écran.
      total: etat.tresorerie.provisions,
      constate: etat.voletConstate,
      aProvisionner: etat.voletAProvisionner,
      // La tête de la colonne est le MOIS, pas le dû entier (lot 79). En
      // décembre du jeu d'essai, « Dû · 20 945 € » rangeait sous le mois les
      // 20 731 € qui ne tombent qu'en 2027 (URSSAF, TVA, impôt jusqu'en
      // septembre) : on lisait qu'il fallait les sortir avant le 31.
      //
      // Le mois se lit sur les LIGNES qu'il montre, pas sur « dû − à
      // provisionner » : le constaté n'a pas de borne de date, et une échéance
      // de janvier déjà saisie serait restée dans la tête de décembre.
      payeCeMois: total(payeesDuMois),
      aPayerCeMois: total(aPayer),
      // Le reste reste à l'écran — c'est ce qui garde le « 0 € de sorties »
      // d'une dette sans échéance saisie. Et il est la somme de SES lignes :
      // « dû − ce mois-ci » mettait sous « à payer plus tard » une échéance de
      // janvier déjà saisie, que seule la ligne des encaissements non
      // déclarés portait par son nom — deux montants sous un mot.
      echeancesPlusTard: total(plusTard),
      aPayerPlusTard: euros(total(plusTard) + etat.voletAProvisionner),
      // Les payées du mois, puis tout ce qui reste à payer d'ici la fin du
      // mois, retards des mois passés compris : voir `echeancesAPayer`.
      lignes: [
        ...payeesDuMois.map((e) => ({
          id: e.id,
          libelle: LIBELLE_NATURE[e.nature],
          montant: e.montant,
          date: e.echeanceLe,
          regle: true
        })),
        ...aPayer.map((e) => ({
          id: e.id,
          libelle: LIBELLE_NATURE[e.nature],
          montant: e.montant,
          date: e.echeanceLe,
          regle: false,
          enRetard: e.enRetard
        }))
      ]
    },
    remuneration: {
      versable: etat.tresorerie.versable,
      provisions: etat.tresorerie.provisions,
      // Les deux parts que lit le versable, et rien d'autre : la même règle
      // que `impotRevenuAProvisionner`, sur l'état déjà calculé.
      impotAMettreDeCote: impotAMettreDeCote(etat)
    }
  };
}

/**
 * Les échéances non payées : celles du mois et les retards, puis le reste.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN APPEL IMPAYÉ N'APPARTIENT À AUCUN MOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le flux ne listait que les échéances DU MOIS. Un prélèvement URSSAF de mai
 * resté impayé disparaissait de la colonne Sorties le 1ᵉʳ juin — alors que le
 * total, tiré des provisions, le comptait toujours. La colonne montrait donc
 * un chiffre sans la ligne qui le faisait, et cachait précisément la sortie
 * qui demande un geste. Côté Entrées, la règle est la même depuis le début :
 * une facture impayée ne quitte pas l'écran parce que le mois a changé.
 *
 * Le flux et le panneau qui pointe un paiement lisent cette liste ; aucun des
 * deux ne la recalcule.
 */
export function echeancesAPayer(
  echeances: readonly Echeance[],
  aujourdhui: DateISO = dateDuJour(),
  /** Le mois jusqu'au bout duquel on regarde : celui du flux affiché. */
  jusquA: Mois = aujourdhui.slice(0, 7) as Mois
): EcheancesAPayer {
  // Borne haute en texte : « 2026-06-31 » n'existe pas, mais il suit bien
  // toutes les dates de juin et précède toutes celles de juillet.
  const finDuMois = `${jusquA}-31`;
  const ouvertes = echeances
    .filter((e) => !estPayee(e))
    .sort((a, b) => a.echeanceLe.localeCompare(b.echeanceLe));
  return {
    // Strictement : une échéance n'est pas en retard LE jour où elle tombe.
    maintenant: ouvertes
      .filter((e) => e.echeanceLe <= finDuMois)
      .map((e) => ({ ...e, enRetard: aujourdhui > e.echeanceLe })),
    plusTard: ouvertes.filter((e) => e.echeanceLe > finDuMois)
  };
}

/**
 * L'impôt sur le revenu encore à mettre de côté — la part du dû qui se paie
 * depuis le compte personnel (décision 17). Une fonction, lue par le flux et
 * par « Ce qui est dû » de la Trésorerie (lot 52 ter) : la ligne a déménagé
 * de l'un à l'autre, le calcul ne se recopie pas.
 */
export function impotAMettreDeCote(etat: EtatPilote): Euros | null {
  // Les deux parts que lit le versable, et rien d'autre : la même règle
  // que `impotRevenuAProvisionner`, sur l'état déjà calculé.
  const parts = [etat.provisionImpotRevenu, etat.soldeImpotPrecedent]
    .map(resteAProvisionnerDe)
    .filter((r): r is Resolution<Euros> => r !== undefined && r.statut !== 'refuse');
  const total = parts.reduce((t, r) => t + (r.statut === 'refuse' ? 0 : r.valeur), 0);
  return total > 0 ? euros(total) : null;
}

/**
 * Sait-on ce qui a été versé ? Oui dès qu'un relevé est importé, OU qu'au moins
 * un versement à soi a été saisi à la main (schéma 30).
 *
 * Quatre écrans testaient `soldeEstSuivi` seul : un versement saisi dans le volet
 * « Mouvements du compte » sans relevé s'affichait « versé » à la Trésorerie
 * (qui n'avait pas la condition) et « à lire sur ton relevé » au flux du mois —
 * deux réponses pour un même fait.
 */
export function versementsConnus(faits: Faits): boolean {
  return soldeEstSuivi(faits) || faits.mouvementsDuCompte.some((m) => m.nature === 'versementASoi');
}
