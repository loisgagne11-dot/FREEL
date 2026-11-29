/**
 * Les lignes du facturier quand les factures s'émettent dans un autre logiciel.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « LES LIGNES SONT GÉNÉRÉES PAR FREEL ET ATTENDENT MES FACTURES »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le propriétaire (28/11) : FREEL dérive une ligne par mois travaillé, par
 * mission et par payeur ; elle attend un numéro, une date, un envoi, un
 * règlement et le PDF de la facture émise ailleurs. Le nom de la ligne est
 * celui de FREEL. Rien n'est stocké pour la ligne : elle se recalcule depuis le
 * planning et les factures, et son statut depuis la facture qui la couvre.
 *
 * Elle remplace « Les mois en attente », qui cherchait les factures au seul nom
 * du payeur : les factures reprises au nom du client final ne s'y voyaient pas,
 * et des mois déjà facturés ont été enregistrés une seconde fois. La règle de
 * couverture vit dans le domaine (`repartirLesFactures`) ; ce module ne fait
 * que lui fournir le planning, les noms et les factures suivies.
 *
 * Module à part : seuls le facturier d'un autre logiciel, son écriture et
 * « À faire » le lisent — ni le Pilote ni le mode FREEL ne l'attendent.
 */

import type { DateISO, Mois } from '../domain/types';
import { ventilerParFacturation } from '../domain/calculs/brouillon';
import { MOIS_EN_ATTENTE_MAX, moisFactureDe } from '../domain/calculs/emission';
import type { FactureSuivie } from '../domain/calculs/facturier';
import {
  type LigneDeFacturation, type NomsDeLaMission, type PartDuPlanning,
  cleDuNom, facturesARattacher as aRattacher, ordonnerLesLignes, repartirLesFactures
} from '../domain/calculs/lignesFacturation';
import { decalerMois } from '../domain/calculs/periode';
import type { Faits, Recette } from './schema';
import { dateDuJour } from './selecteurs';
import { lignesDuPlanning } from './selecteurs.brouillon';
import { facturesSuivies } from './selecteurs.pipeline';
import { planningsDuMois } from './selecteurs.prevision';

export type LigneDuFacturier = LigneDeFacturation<Recette>;

export interface EtatDesLignes {
  /** Les lignes à montrer, la plus récente en tête et « à émettre » d'abord. */
  readonly lignes: readonly LigneDuFacturier[];
  /** Les factures qu'aucune ligne ne reconnaît, et les brouillons. */
  readonly sansLigne: readonly FactureSuivie<Recette>[];
  /** Les lignes à émettre que « À faire » rappelle : l'année écoulée, et le mois fini. */
  readonly aEmettre: readonly LigneDuFacturier[];
  /** Les noms de chaque mission, par identifiant : ce qui reconnaît une facture. */
  readonly noms: ReadonlyMap<string, NomsDeLaMission>;
  /** Toutes les factures suivies : celles qu'une ligne à émettre peut se voir proposer. */
  readonly factures: readonly FactureSuivie<Recette>[];
}

/** Le payeur, les clients opérationnels et les payeurs de plage de chaque mission. */
function nomsDesMissions(faits: Faits): ReadonlyMap<string, NomsDeLaMission> {
  return new Map(faits.missions.map((m) => [m.id, {
    payeur: m.clientNom,
    entites: m.entites.map((e) => e.nom),
    // Lus même quand la mission se facture en commun et les ignore : une
    // facture a pu être émise au nom de la plage avant le passage en commun.
    facturerA: m.entites.flatMap((e) => e.rythmes.map((r) => r.facturerA?.trim() ?? '')).filter((n) => n !== '')
  }]));
}

/**
 * Le planning du mois, découpé comme la facture l'attend : la valorisation du
 * brouillon (`lignesDuPlanning`), et non une seconde.
 */
function partsDuMois(faits: Faits, m: Mois): readonly PartDuPlanning[] {
  const missions = new Map(faits.missions.map((x) => [x.id, x]));
  return lignesDuPlanning(faits, m).map((l) => {
    const mission = missions.get(l.missionId);
    return {
      mois: m,
      missionId: l.missionId,
      // Le nom de la mission, sans celui du client opérationnel que
      // `libelleDeLaLigne` y accole : une ligne couvre toute la mission chez ce
      // payeur, ses clients opérationnels se lisent à côté.
      mission: mission === undefined ? l.libelle : (mission.description !== '' ? mission.description : mission.clientNom),
      payeur: l.clientNom,
      entite: mission?.entites.find((e) => e.id === l.entiteId)?.nom ?? '',
      jours: l.jours,
      montant: l.montant,
      tarifs: l.tarifs
    };
  });
}

/**
 * Les payeurs qui ont encore une journée retenue, ce mois-ci, après aujourd'hui.
 *
 * Le même partage que le brouillon (`ventilerParFacturation`) : une seconde
 * règle de « qui paie ce jour-là » finirait par dire le mois fini pour un
 * payeur dont le brouillon compte encore des jours.
 */
function payeursEncoreAuTravail(faits: Faits, m: Mois, aujourdhui: DateISO): ReadonlySet<string> {
  const payeurs = new Set<string>();
  for (const { mission, entite, planning } of planningsDuMois(faits, m)) {
    const aVenir = planning.filter((j) => j.retenu > 0 && j.date > aujourdhui);
    for (const payeur of ventilerParFacturation(aVenir, entite.rythmes, mission).keys()) payeurs.add(cleDuNom(payeur));
  }
  return payeurs;
}

/**
 * Les lignes du facturier, à cette date.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * QUELS MOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les douze derniers mois (`MOIS_EN_ATTENTE_MAX`) : l'horizon d'un oubli qui se
 * rattrape d'un geste. Le mois en cours quand le payeur n'y a plus aucune
 * journée à venir : la facture d'un mois s'émet son dernier jour travaillé — le
 * vendredi 30 octobre, quand le 31 est un samedi —, et attendre le calendrier
 * la ferait manquer.
 *
 * ET tout mois, plus ancien ou à venir, qui porte déjà une facture : c'est
 * ainsi que l'historique repris se range sur ses lignes, émis et encaissé, au
 * lieu de s'entasser à part. Hors de la fenêtre, une ligne sans facture ne
 * naît pas : trois ans de missions listés mois par mois noieraient les quatre
 * derniers, les seuls qu'on cherche.
 */
export function lignesDeFacturation(faits: Faits, maintenant: Date = new Date()): EtatDesLignes {
  const aujourdhui = dateDuJour(maintenant);
  const courant = aujourdhui.slice(0, 7) as Mois;
  const fenetre = new Set(Array.from({ length: MOIS_EN_ATTENTE_MAX },
    (_, i) => decalerMois(courant, i - MOIS_EN_ATTENTE_MAX)));
  const factures = facturesSuivies(faits, maintenant);

  const lesMois = new Set<Mois>([...fenetre, courant]);
  for (const f of factures) {
    const m = moisFactureDe(f.recette);
    if (m !== null) lesMois.add(m);
  }
  const noms = nomsDesMissions(faits);
  const { lignes, sansLigne } = repartirLesFactures(
    [...lesMois].flatMap((m) => partsDuMois(faits, m)), noms, factures);

  const auTravail = payeursEncoreAuTravail(faits, courant, aujourdhui);
  const moisFini = (l: LigneDuFacturier): boolean => l.mois === courant && !auTravail.has(cleDuNom(l.payeur));
  const portees = (l: LigneDuFacturier): boolean => l.factures.length > 0 || l.annulees.length > 0;

  const visibles = lignes.filter((l) => portees(l) || fenetre.has(l.mois) || moisFini(l));
  return {
    lignes: ordonnerLesLignes(visibles),
    sansLigne,
    // « À faire » ne rappelle pas une ligne d'il y a deux ans dont la facture
    // a été annulée : c'est un historique, la liste le montre, le Pilote non.
    aEmettre: visibles.filter((l) => l.statut === 'a_emettre' && (fenetre.has(l.mois) || moisFini(l)))
      .sort((a, b) => a.mois.localeCompare(b.mois)),
    noms,
    factures
  };
}

/** Les factures déjà au livre qui couvrent peut-être cette ligne à émettre. Voir le domaine. */
export function facturesARattacher(etat: EtatDesLignes, l: LigneDuFacturier): readonly Recette[] {
  return aRattacher(l, etat.noms.get(l.missionId), etat.factures);
}

