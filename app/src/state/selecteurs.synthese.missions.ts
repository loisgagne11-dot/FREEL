/**
 * Les missions en cours et leur planning, pour les deux vues de la Synthèse.
 *
 * « Ton activité » disait « Carnet de commandes : 0 j · 0 € » pendant que la
 * version banque en comptait 115. Une source pour les deux, le carnet de
 * l'onglet Missions, lue ici ; à part, parce que l'une n'a pas à charger l'autre.
 */
import { echeanceEnCours } from '../domain/calculs/carnetDeCommandes';
import { tarifALaDate } from '../domain/calculs/planification';
import { type DateISO, type Euros, type Mois, moisDe } from '../domain/types';
import type { Faits } from './schema';
import { type EtatDuCarnet, etatDuCarnet } from './selecteurs.carnet';

/** Les mois RÉVOLUS depuis `debut` : au 15 décembre 2026, une activité née le 1ᵉʳ avril 2025 a vingt mois, pas vingt et un. */
export function moisRevolus(debut: DateISO, aujourdhui: DateISO): number {
  const ecart = (Number(aujourdhui.slice(0, 4)) - Number(debut.slice(0, 4))) * 12 + Number(aujourdhui.slice(5, 7)) - Number(debut.slice(5, 7));
  return Math.max(0, aujourdhui.slice(8) >= debut.slice(8) ? ecart : ecart - 1);
}

export interface MissionBanque {
  readonly client: string;
  readonly depuis: DateISO | null;
  /** Le tarif du jour : celui du rythme qui couvre aujourd'hui, sinon celui de la mission. */
  readonly tjm: Euros;
  /** Un tarif différent déjà posé au planning, et son premier jour ; `null` s'il n'y en a pas. */
  readonly prochainTarif: { readonly tjm: Euros; readonly depuis: DateISO } | null;
  /** L'échéance du contrat (reconductions comprises) ; `null` : sans date de fin. */
  readonly fin: DateISO | null;
}

export interface PlanningBanque {
  /** Le dernier mois qui a des jours au planning ; `null` sans aucun. */
  readonly jusquA: Mois | null;
  /** Ce qui reste à produire : le carnet de l'onglet Missions. */
  readonly jours: number;
  /** Sa valeur hors taxes, au tarif de chaque jour. */
  readonly montant: Euros;
}

/**
 * Les missions signées en cours, au tarif du jour.
 *
 * Le TJM de la fiche ne suffit pas : le jeu d'essai porte 480 € sur la
 * mission et 500 € sur le rythme de 2027. Imprimer 480 € taisait la hausse
 * déjà signée, et le montant du planning (au tarif de chaque jour) ne
 * retombait plus sur « jours × TJM » de la même page. Le tarif se lit donc
 * comme la facture le lit (`tarifALaDate`), sur le premier client de la
 * mission — celui qui la facture.
 */
export function missionsEnCours(faits: Faits, aujourdhui: DateISO): readonly MissionBanque[] {
  return faits.missions
    .filter((m) => m.statut === 'active')
    .map((m): MissionBanque => {
      const rythmes = m.entites[0]?.rythmes ?? [];
      const tjm = tarifALaDate(aujourdhui, rythmes, m.tjm);
      const suivant = rythmes
        .filter((r) => r.du > aujourdhui && (r.tjm ?? m.tjm) !== tjm)
        .sort((a, b) => (a.du < b.du ? -1 : 1))[0];
      return {
        client: m.clientNom.trim() || m.description.trim() || 'Client non nommé',
        depuis: m.debut,
        tjm,
        prochainTarif: suivant === undefined ? null : { tjm: suivant.tjm ?? m.tjm, depuis: suivant.du },
        fin: echeanceEnCours(m, aujourdhui)
      };
    })
    .sort((a, b) => ((a.depuis ?? '') < (b.depuis ?? '') ? -1 : 1));
}

/**
 * Le carnet de l'onglet Missions, et le dernier mois que le planning remplit.
 *
 * Cette page refaisait son propre compte, du 1ᵉʳ du mois : 115 jours dont neuf
 * déjà faits, quand Missions ne compte que ce qui reste à produire ; et zéro
 * pour un volume commandé pas encore posé. Un nom, un calcul (invariant n°4).
 */
export function planningDe(faits: Faits, maintenant: Date, carnet: EtatDuCarnet = etatDuCarnet(faits, maintenant)): PlanningBanque {
  const { jours, euros: montant } = carnet.carnet;
  /* Le dernier jour posé, pas le dernier mois du graphe : le graphe porte douze
     mois, et en décembre il s'arrête en novembre. La page écrivait « jusqu'en
     novembre 2027 » pour des jours posés jusqu'au 31 décembre. */
  const jusquA = jours <= 0 || carnet.dernierJour === null ? null : moisDe(carnet.dernierJour);
  return { jusquA, jours, montant };
}
