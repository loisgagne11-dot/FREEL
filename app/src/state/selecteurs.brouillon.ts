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
 * qu'il ne montre pas. Le brouillon dépend du planning et des factures déjà
 * émises (leur couverture, lot 71) ; il vit ici,
 * et `selecteurs.facture` le réexporte pour ses lecteurs d'avant. Les lignes
 * du facturier d'un autre logiciel vivent dans `selecteurs.lignes`, et lisent
 * d'ici la valorisation du planning (`lignesDuPlanning`).
 */

import type { Euros, Mois } from '../domain/types';
import {
  type BrouillonDeFacture, type FactureEmise, type LigneDeBrouillon, brouillonsDuMois,
  cleDuBrouillon, tarifsDesJoursRetenus, ventilerParFacturation
} from '../domain/calculs/brouillon';
import {
  type NomsDeLaMission, type PartDuPlanning, cleDuNom, repartirLesFactures
} from '../domain/calculs/lignesFacturation';
import { previsionDuMois } from '../domain/calculs/prevision';
import type { Faits } from './schema';
import { facturesSuivies } from './selecteurs.suivi';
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
  const lignes = lignesDuPlanning(faits, m);
  return brouillonsDuMois(m, lignes, couverturesDuMois(faits, m, lignes));
}

/**
 * Le numéro qui couvre déjà ce brouillon, ou `null` s'il reste à émettre.
 *
 * Lu au moment d'écrire, par les deux chemins d'émission : l'éditeur lit son
 * brouillon une fois, à l'ouverture, et un onglet resté ouvert — ou le
 * bouton « précédent » — émettait une seconde facture numérotée pour un mois
 * que l'autre onglet venait de facturer.
 */
export function numeroQuiCouvre(faits: Faits, m: Mois, cle: string): string | null {
  return brouillonsDeFacture(faits, m).find((b) => b.cle === cle)?.dejaEmise ?? null;
}

/**
 * Le brouillon ENREGISTRÉ (une recette sans date d'émission) qui pourrait déjà
 * porter la facture de ce payeur pour ce mois — `null` s'il n'y en a pas.
 *
 * La démonstration avait les deux à l'écran : « Carte & menus », brouillon
 * enregistré à 2 880 €, et « La facture de juin » qui proposait d'émettre la
 * même Brasserie à 1 380 € en un clic — le même travail facturé deux fois.
 * `couverturesDuMois` ne lit que les factures émises ; ceci lit l'autre moitié.
 *
 * Un brouillon qui porte son mois (`moisFacture`, repris de la facture du
 * mois) ne vaut que pour ce mois. Un brouillon sans mois (rédigé depuis
 * « Nouveau ») vaut pour tous : on ne sait pas ce qu'il couvre, et le dire
 * coûte moins cher qu'une facture en double, qui ne s'efface pas du livre.
 */
export function brouillonEnregistrePour(
  faits: Pick<Faits, 'recettes'>, m: Mois, clientNom: string
): { readonly id: string; readonly montant: Euros; readonly libelle: string } | null {
  const cle = cleDuNom(clientNom);
  // Payée sans date d'émission, elle n'est pas un brouillon : « Reprendre »
  // l'aurait réécrite, encaissement compris (lot 124).
  const r = faits.recettes.find((x) => x.emiseLe === null && x.encaisseeLe === null && (x.annuleEcriture ?? null) === null
    && cleDuNom(x.clientNom) === cle && (x.moisFacture == null || x.moisFacture === m));
  return r === undefined ? null : { id: r.id, montant: r.montant, libelle: r.libelle };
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
 * Ce qui couvre déjà chaque brouillon du mois, par clé de brouillon.
 *
 * La couverture est celle des lignes du facturier (`repartirLesFactures`) :
 * le mois que la facture COUVRE (`moisFactureDe`, la facture d'août émise le
 * 2 septembre marque août), son payeur ou l'un de ses alias, et ni une
 * facture annulée ni son avoir. Le brouillon avait sa propre règle — le nom
 * exact du client — et une reprise au nom du client final laissait
 * « Émettre » ouvert sur un mois facturé. Deux règles de « ce mois est-il
 * facturé ? » finissent par ne pas tomber d'accord ; il n'y en a plus qu'une.
 *
 * Un brouillon rassemble une ou plusieurs lignes (en commun, toutes celles du
 * payeur) : il est couvert dès que l'une l'est, et porte l'écart que la
 * répartition a mesuré sur les factures partagées.
 */
function couverturesDuMois(
  faits: Faits, m: Mois, lignes: readonly LigneValorisee[]
): ReadonlyMap<string, FactureEmise> {
  const { lignes: reparties } = repartirLesFactures(
    partsDuMois(faits, m, lignes), nomsDesMissions(faits), facturesSuivies(faits));
  const parCle = new Map<string, { numeros: Set<string>; ecart: FactureEmise['ecart'] }>();
  for (const l of lignes) {
    const couvertes = reparties.filter((r) => r.factures.length > 0
      && r.missionId === l.missionId && cleDuNom(r.payeur) === cleDuNom(l.clientNom));
    if (couvertes.length === 0) continue;
    const acc = parCle.get(l.cle) ?? { numeros: new Set<string>(), ecart: couvertes[0]?.ecart ?? null };
    for (const r of couvertes) for (const f of r.factures) acc.numeros.add(f.recette.numero);
    parCle.set(l.cle, acc);
  }
  return new Map([...parCle].map(([cle, { numeros, ecart }]) => {
    const [premier = ''] = numeros;
    return [cle, { numero: numeros.size > 1 ? `${premier} +` : premier, ecart }];
  }));
}

/** Le payeur, les clients opérationnels et les payeurs de plage de chaque mission. */
export function nomsDesMissions(faits: Faits): ReadonlyMap<string, NomsDeLaMission> {
  return new Map(faits.missions.map((x) => [x.id, {
    payeur: x.clientNom,
    entites: x.entites.map((e) => e.nom),
    // Lus même quand la mission se facture en commun et les ignore : une
    // facture a pu être émise au nom de la plage avant le passage en commun.
    facturerA: x.entites.flatMap((e) => e.rythmes.map((r) => r.facturerA?.trim() ?? '')).filter((n) => n !== '')
  }]));
}

/**
 * Le planning du mois, découpé comme la facture l'attend : la valorisation du
 * brouillon (`lignesDuPlanning`), et non une seconde.
 */
export function partsDuMois(
  faits: Faits, m: Mois, lignes: readonly LigneValorisee[] = lignesDuPlanning(faits, m)
): readonly PartDuPlanning[] {
  const missions = new Map(faits.missions.map((x) => [x.id, x]));
  return lignes.map((l) => {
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
