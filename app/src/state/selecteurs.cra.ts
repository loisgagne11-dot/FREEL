import type { ZoneFeries } from '../domain/calculs/activite';
import { joursDuMois, joursFeries } from '../domain/calculs/activite';
import type { JourPlanifie } from '../domain/calculs/planning';
import { planifier } from '../domain/calculs/planning';
import { payeursDeLaMission, ventilerParFacturation } from '../domain/calculs/brouillon';
import { type JourTravaille, type SyntheseCra, pourDestinataire, syntheseHebdomadaire } from '../domain/calculs/cra';
import { type DestinataireCra, TOUT_LE_MOIS, memeDestinataire, recoitChaqueMois } from '../domain/calculs/suiviCra';
import type { DateISO, Mois } from '../domain/types';
import { type Faits, zoneFeriesDe } from './schema';

/**
 * Ce que le compte rendu d'activité lit dans les faits.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN MODULE À PART DE `selecteurs.activite`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le générateur de CRA vit sur l'écran Outils, chargé à la demande. Puiser
 * dans `selecteurs.activite` y aurait emporté le plan de charge, la
 * dépendance client et les délais de paiement — trois blocs dont Outils n'a
 * que faire. Le motif est celui qui a fait naître `selecteurs.activite`
 * lui-même : un module unique fait voyager ce qu'on n'a pas demandé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CRA NE SE SAISIT TOUJOURS PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une seule chose se saisit dans le générateur : la phrase de tâches
 * accomplies, qui n'est déductible d'aucun fait. Les jours, eux, viennent du
 * rythme et des ajustements du planning — corriger une journée là-bas met le
 * document à jour ici, et l'inverse n'existe pas.
 */

/** Une journée, et le client facturé pour elle : le même que sur sa facture. */
export interface JourneeDuMois extends JourTravaille {
  readonly clientFacture: string;
}

/** Un compte rendu possible pour le mois, et à qui il s'adresse. */
export interface DocumentPossible extends DestinataireCra {
  /**
   * `reuni` : un client facturé, tous ses clients finaux ; `final` : l'un
   * d'eux ; `direct` : le client facturé est celui chez qui l'on travaille.
   */
  readonly genre: 'reuni' | 'final' | 'direct';
  /** Le nom imprimé en tête du document. */
  readonly nom: string;
  readonly jours: number;
  /** Combien de clients finaux il réunit : 1, sauf pour `reuni`. */
  readonly clientsFinaux: number;
  readonly chaqueMois: boolean;
}

/**
 * Les journées travaillées d'un mois, une par client opérationnel et par date.
 *
 * Les missions `prospect` et `perdue` sont écartées comme partout ailleurs :
 * elles n'ont produit aucune journée, et une mission perdue qui remonterait
 * dans un CRA le rendrait incontestablement faux.
 */
export function journeesDuMois(
  faits: Faits, m: Mois, zone: ZoneFeries = zoneFeriesDe(faits)
): readonly JourneeDuMois[] {
  const dates = joursDuMois(m);
  const annee = Number(m.slice(0, 4));
  const feries = new Set<string>(joursFeries(annee, zone));

  // Le lieu par défaut du client facturé complète une journée SANS lieu, à la
  // lecture : ni le CRA ni le décompte de clôture ne lisent le planning par
  // un autre chemin, donc ils ne peuvent pas diverger (« 3 j sans lieu » à la
  // clôture, 0 sur le document). Un lieu explicite l'emporte toujours.
  const lieuDefaut = new Map(faits.clients.map((c) => [c.nom, c.lieuParDefaut ?? null]));

  const conges: Record<string, number> = {};
  for (const c of faits.conges) conges[c.date] = c.quotite;

  return faits.missions
    .filter((mission) => mission.statut === 'active' || mission.statut === 'terminee')
    .flatMap((mission) => mission.entites.flatMap((entite) => {
      const planning = planifier(dates, {
        rythmes: entite.rythmes, ajustements: entite.ajustements, feries, conges
      });
      // Le nom porté sur le document est celui du client opérationnel : c'est
      // lui qui signe. À défaut, celui qui facture — une mission ordinaire n'a
      // jamais eu à saisir de client opérationnel.
      const client = entite.nom !== '' ? entite.nom : mission.clientNom;
      const parDefaut = lieuDefaut.get(mission.clientNom) ?? null;
      // Le client facturé se lit comme sur la facture : une répartition à part
      // donnerait un compte rendu de 18 jours pour une facture qui en compte 17.
      return [...ventilerParFacturation(planning, entite.rythmes, mission)].flatMap(([clientFacture, jours]) => jours
        .filter((j: JourPlanifie) => j.retenu > 0)
        .map((j: JourPlanifie) => ({
          date: j.date as DateISO,
          clientFacture,
          client,
          quotite: j.retenu,
          lieu: j.lieu ?? parDefaut
        })));
    }));
}

/** Cette journée figure-t-elle sur ce document ? Le seul filtre, pour tout ce qui en parle. */
export const concerne = (d: DestinataireCra, j: JourneeDuMois): boolean =>
  memeDestinataire(d, TOUT_LE_MOIS)
  || (j.clientFacture === d.clientFacture && (d.destinataire === '' || j.client === d.destinataire));

/**
 * Les comptes rendus possibles du mois : chaque client facturé, puis ses
 * clients finaux, du plus occupé au moins occupé.
 *
 * Le document réuni ne s'offre pas quand le client facturé est aussi le seul
 * client final : ce serait deux fois le même papier sous un seul nom.
 */
export function documentsDuMois(
  faits: Faits, m: Mois, zone: ZoneFeries = zoneFeriesDe(faits)
): readonly DocumentPossible[] {
  const parFacture = new Map<string, Map<string, number>>();
  for (const j of journeesDuMois(faits, m, zone)) {
    const finaux = parFacture.get(j.clientFacture) ?? new Map<string, number>();
    finaux.set(j.client, (finaux.get(j.client) ?? 0) + j.quotite);
    parFacture.set(j.clientFacture, finaux);
  }
  const plusOccupe = (a: { readonly jours: number; readonly nom: string }, b: { readonly jours: number; readonly nom: string }): number =>
    b.jours - a.jours || a.nom.localeCompare(b.nom, 'fr');
  const document = (d: DestinataireCra, genre: DocumentPossible['genre'], jours: number, clientsFinaux: number): DocumentPossible => ({
    clientFacture: d.clientFacture, destinataire: d.destinataire, genre, jours, clientsFinaux,
    nom: d.destinataire !== '' ? d.destinataire : d.clientFacture,
    chaqueMois: recoitChaqueMois(faits.envoisCra, d)
  });
  return [...parFacture]
    .map(([nom, finaux]) => ({ nom, finaux, jours: [...finaux.values()].reduce((s, n) => s + n, 0) }))
    .sort(plusOccupe)
    .flatMap(({ nom: clientFacture, finaux, jours }) => {
      const direct = finaux.size === 1 && finaux.has(clientFacture);
      const parFinal = [...finaux]
        .map(([destinataire, n]) => document({ clientFacture, destinataire }, direct ? 'direct' : 'final', n, 1))
        .sort(plusOccupe);
      return direct ? parFinal : [document({ clientFacture, destinataire: '' }, 'reuni', jours, finaux.size), ...parFinal];
    });
}

/** La part d'un document qui revient à un client final. */
export interface PartDuDocument extends DestinataireCra {
  readonly synthese: SyntheseCra;
}

/**
 * Le document découpé par client final, du plus grand au plus petit.
 *
 * La semaine se numérote sur TOUT le mois avant de se restreindre : « Semaine
 * 2 » désigne les mêmes jours chez l'agence et chez son client. Ses dates, elles,
 * sont celles du client : « 02 → 06 novembre, 1 j » disait à celui du jeudi que
 * le reste de la semaine était pris ailleurs.
 */
export function partsDuDocument(
  faits: Faits, m: Mois, d: DestinataireCra, zone: ZoneFeries = zoneFeriesDe(faits)
): readonly PartDuDocument[] {
  const journees = journeesDuMois(faits, m, zone);
  // Le client final seul fondrait les journées de deux agences chez le même.
  const cle = (j: JourneeDuMois): string => `${j.clientFacture}\u0000${j.client}`;
  const tout = syntheseHebdomadaire(m, journees.map((j) => ({ ...j, client: cle(j) })));
  const parts = new Map(journees.filter((j) => concerne(d, j)).map((j) => [cle(j), j]));
  return [...parts]
    .map(([k, j]) => {
      const synthese = pourDestinataire(tout, k);
      const dates = journees.filter((x) => cle(x) === k).map((x) => x.date).sort();
      return {
        clientFacture: j.clientFacture, destinataire: j.client,
        synthese: {
          ...synthese,
          semaines: synthese.semaines.map((s) => {
            const siennes = dates.filter((x) => x >= s.premierJour && x <= s.dernierJour);
            return { ...s, premierJour: siennes[0] ?? s.premierJour, dernierJour: siennes.at(-1) ?? s.dernierJour };
          })
        }
      };
    })
    .sort((a, b) => b.synthese.total - a.synthese.total || a.destinataire.localeCompare(b.destinataire, 'fr'));
}

/**
 * L'adresse à laquelle envoyer le compte rendu d'un destinataire.
 *
 * Réuni, il part au client facturé. Pour un client final, la sienne d'abord —
 * c'est lui qui signe —, puis celle du client facturé quand il n'en a pas : une
 * mission en direct n'a jamais eu à saisir l'adresse deux fois. Vide si rien
 * de valable n'est connu ; `courrielDuCra` revalide de toute façon.
 */
export function adresseDuDestinataire(faits: Faits, d: DestinataireCra): string {
  if (d.destinataire !== '') {
    for (const mission of faits.missions) {
      if (!payeursDeLaMission(mission).has(d.clientFacture)) continue;
      const sienne = mission.entites.find((e) =>
        (e.nom !== '' ? e.nom : mission.clientNom) === d.destinataire && e.email.trim() !== '');
      if (sienne !== undefined) return sienne.email.trim();
    }
  }
  return faits.clients.find((c) => c.nom === d.clientFacture)?.email.trim() ?? '';
}

/**
 * Le document à montrer pour un choix : celui-là s'il existe ce mois-ci, sinon
 * le premier qu'on envoie chaque mois.
 *
 * Un client absent en juillet ne peut pas rester choisi sur le compte rendu de
 * juillet : le choix se relit contre le mois, il ne se remet pas d'accord.
 */
export function documentChoisi(
  documents: readonly DocumentPossible[], choix: DestinataireCra | null
): DestinataireCra | null {
  if (documents.length === 0) return null;
  if (choix !== null && memeDestinataire(choix, TOUT_LE_MOIS)) return TOUT_LE_MOIS;
  return documents.find((d) => choix !== null && memeDestinataire(d, choix))
    ?? documents.find((d) => d.chaqueMois) ?? documents[0] ?? null;
}
