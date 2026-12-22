/**
 * Les missions en cours et leur planning, pour les deux vues de la Synthèse.
 *
 * « Ton activité » disait « Carnet de commandes : 0 j · 0 € » pendant que la
 * version banque en comptait 115 : la première lisait le carnet signé, qui
 * écarte une mission sans date de fin, la seconde le planning. Une source pour
 * les deux, ici ; à part, parce que l'une n'a pas à charger l'autre.
 */
import { echeanceEnCours } from '../domain/calculs/carnetDeCommandes';
import { decalerMois } from '../domain/calculs/periode';
import { tarifALaDate } from '../domain/calculs/planification';
import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import type { Faits } from './schema';
import { realiseEtEncaisse } from './selecteurs.analyse';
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
  /** Du mois courant au dernier mois qui a des jours au planning. */
  readonly du: Mois;
  readonly jusquA: Mois | null;
  /** Les jours au planning des missions signées : la rangée de l'onglet Missions. */
  readonly jours: number;
  /** Leur valeur hors taxes : le réalisé prévu de l'Analyse, mois par mois. */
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
 * Les jours au planning des douze prochains mois, et ce qu'ils valent.
 *
 * Le carnet signé de la Synthèse écarte une mission sans date de fin : son
 * reste ne se compte pas, et la carte disait « 0 j · 0 € » pendant que le
 * planning portait ≈ 115 jours de décembre à juin. Ici, on lit le planning
 * lui-même — la rangée « jours signés » de l'onglet Missions, et le réalisé
 * prévu de l'Analyse pour les mêmes mois : deux lecteurs d'un même planning,
 * aucun compte à part.
 */
export function planningDe(faits: Faits, m0: Mois, maintenant: Date, carnet: EtatDuCarnet = etatDuCarnet(faits, maintenant)): PlanningBanque {
  const fin = decalerMois(m0, 11);
  const realise = realiseEtEncaisse(faits, maintenant, { du: m0, au: fin }).mois;
  let jours = 0;
  let jusquA: Mois | null = null;
  for (let i = 0; i < carnet.mois.length; i += 1) {
    const m = carnet.mois[i];
    const j = carnet.joursSignes[i] ?? null;
    if (m !== undefined && j !== null && j > 0) { jours += j; jusquA = m; }
  }
  const borne = jusquA;
  const montant = borne === null ? 0 : realise.filter((m) => m.mois <= borne).reduce((t, m) => t + m.realise, 0);
  return { du: m0, jusquA: borne, jours, montant: euros(montant) };
}
