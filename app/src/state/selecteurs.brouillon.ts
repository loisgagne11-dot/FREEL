/**
 * La facture du mois, avant qu'elle existe — et ce que le planning en doit.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN MODULE À PART DE `selecteurs.facture`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « À faire » compte les lignes à émettre, et son calcul est chargé au
 * démarrage du Pilote. Il lisait le brouillon du mois dans
 * `selecteurs.facture`, qui emporte avec lui les mentions obligatoires, le
 * calcul d'amende et la réédition : tout le Pilote aurait attendu un document
 * qu'il ne montre pas. Le brouillon ne dépend que du planning ; il vit ici,
 * et `selecteurs.facture` le réexporte pour ses lecteurs d'avant. Les lignes
 * du facturier d'un autre logiciel vivent dans `selecteurs.lignes`, et lisent
 * d'ici la valorisation du planning (`lignesDuPlanning`).
 */

import type { Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import {
  type BrouillonDeFacture, type FactureEmise, type LigneDeBrouillon, brouillonsDuMois,
  cleDuBrouillon, tarifsDesJoursRetenus, ventilerParFacturation
} from '../domain/calculs/brouillon';
import { moisFactureDe } from '../domain/calculs/emission';
import { previsionDuMois } from '../domain/calculs/prevision';
import type { Faits } from './schema';
import { libelleDeLaLigne, planningsDuMois } from './selecteurs.prevision';

/**
 * Les brouillons de facture du mois, dérivés du planning.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * IL SUIT L'ACTIVITÉ PARCE QU'IL N'EN EST PAS SÉPARÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « La facture du mois en cours est créée en brouillon et se met à jour en
 * fonction de mes modifications d'Activité. » Un brouillon enregistré serait
 * juste à l'instant de sa création puis faux dès la première journée corrigée,
 * et il faudrait le resynchroniser — c'est-à-dire réécrire un fait à partir
 * d'un calcul, ce que cette application s'interdit partout ailleurs.
 *
 * Celui-ci n'est stocké nulle part. Il vient du même planning que le CRA et
 * que la prévision, ce qui garantit que les trois disent le même nombre de
 * journées : une facture qui ne collerait pas au compte rendu signé est
 * exactement le document qu'on ne veut pas envoyer.
 *
 * Les journées valorisées sont les journées RETENUES — ajustements compris —
 * et non les journées prévues : on facture ce qui a été fait.
 *
 * Une mission facturée en commun rend une ligne par client opérationnel, au
 * payeur de la mission — comme avant le schéma 24. Facturée client par client,
 * elle rend une ligne par client opérationnel ET par payeur : les journées sont
 * réparties selon la plage qui les couvre, puis valorisées par la même
 * `previsionDuMois` que la prévision du mois — la somme des parts retombe donc
 * sur le tout, au centime.
 */
export function brouillonsDeFacture(
  faits: Faits,
  m: Mois
): readonly BrouillonDeFacture[] {
  return brouillonsDuMois(m, lignesDuPlanning(faits, m), facturesEmisesDuMois(faits, m));
}

/** Une ligne du planning valorisée, et les tarifs qui l'ont valorisée. */
export type LigneValorisee = LigneDeBrouillon & {
  /** Voir `tarifsDesJoursRetenus` : ce qui dit un écart en journées sans l'inventer. */
  readonly tarifs: readonly Euros[];
};

/**
 * Ce que le planning du mois doit à chaque payeur, client opérationnel par
 * client opérationnel — valorisé.
 *
 * La seule valorisation : le brouillon de FREEL et les lignes du facturier
 * d'un autre logiciel la lisent toutes deux. Deux calculs du « montant du
 * mois » finiraient par ne pas tomber d'accord, et la ligne enregistrée
 * depuis l'autre logiciel ne collerait plus au brouillon du même mois.
 *
 * Les tarifs se lisent dans le même passage, sur les mêmes journées : les
 * relire à part referait le planning de chaque mois une seconde fois, pour
 * douze mois et plus à chaque ouverture du facturier.
 */
export function lignesDuPlanning(faits: Faits, m: Mois): readonly LigneValorisee[] {
  return planningsDuMois(faits, m)
    .flatMap(({ mission, entite, planning }) => {
      const libelle = libelleDeLaLigne(mission, entite);
      // Le client qui REÇOIT la facture, et non celui chez qui l'on travaille :
      // une mission passée par une agence a les deux, et c'est l'agence qui paie.
      return [...ventilerParFacturation(planning, entite.rythmes, mission)]
        .map(([clientNom, jours]) => {
          const p = previsionDuMois(m, jours, entite.rythmes, mission.tjm);
          return {
            missionId: mission.id,
            entiteId: entite.id,
            libelle,
            clientNom,
            cle: cleDuBrouillon(clientNom, mission, entite.id),
            jours: p.joursRetenus,
            montant: p.montantRetenu,
            tarifs: tarifsDesJoursRetenus(jours, entite.rythmes, mission.tjm)
          };
        });
    })
    .filter((l) => l.clientNom !== '');
}

/**
 * Les factures déjà émises POUR ce mois-là, par client.
 *
 * Sert à marquer un brouillon plutôt qu'à le supprimer : voir côte à côte ce
 * qui a été facturé et ce que le planning compte est la seule façon de
 * remarquer un écart avant que le client le remarque.
 *
 * Le mois retenu est celui que la facture COUVRE (`moisFactureDe`) : la
 * facture d'août enregistrée depuis Tiime le 2 septembre marque août. Faute de
 * mois dit, celui d'émission, la règle d'avant.
 *
 * Une facture annulée par un avoir ne couvre plus rien : l'avoir l'a effacée,
 * et la compter laisserait le mois « déjà facturé » alors qu'il est à
 * refacturer — et le brouillon ne proposerait plus de l'émettre.
 */
function facturesEmisesDuMois(faits: Faits, m: Mois): ReadonlyMap<string, FactureEmise> {
  const annulees = new Set(faits.recettes.flatMap((r) =>
    (typeof r.annuleEcriture === 'string' ? [r.annuleEcriture] : [])));
  const parClient = new Map<string, FactureEmise>();
  for (const r of faits.recettes) {
    if (moisFactureDe(r) !== m) continue;
    if (typeof r.annuleEcriture === 'string' || annulees.has(r.id)) continue;
    // Le montant CUMULÉ du mois, et non celui de la première facture : deux
    // factures au même client le même mois se comparent au planning
    // ensemble. N'en retenir qu'une afficherait un écart qui n'existe pas.
    const acc = parClient.get(r.clientNom);
    parClient.set(r.clientNom, {
      numero: acc === undefined ? r.numero : `${acc.numero} +`,
      montant: euros((acc?.montant ?? 0) + r.montant)
    });
  }
  return parClient;
}
