import type { DateISO, Euros, Mois } from '../domain/types';
import type { Lieu } from '../domain/calculs/planning';
import type { Faits, Mission } from './schema';
import { craDuMoisParMission } from './selecteurs.activite';
import { type DestinataireCra, TOUT_LE_MOIS } from '../domain/calculs/suiviCra';
import { concerne, journeesDuMois } from './selecteurs.cra';

/**
 * Ce que la page Planning dit en plus de la grille : où les journées se sont
 * passées, et ce que chaque client en rapporte.
 *
 * À part de `selecteurs.activite` : aucun autre écran ne les lit, et ce
 * module-là voyage déjà avec quatre fragments.
 */

/** L'identité d'une affectation — une mission et l'un de ses clients opérationnels. */
export const cleAffectation = (missionId: string, entiteId: string): string =>
  `${missionId}·${entiteId}`;

/**
 * Le lieu prêté aux journées qui n'en portent pas, par affectation.
 *
 * Le client qui facture le déclare (`Client.lieuParDefaut`), et le compte rendu
 * s'en sert déjà (`journeesDuMois`). La grille doit lire la même chose : sans
 * lui, elle écrivait « lieu à préciser » sous une journée que le compte rendu
 * du même mois rangeait en télétravail.
 */
export function lieuxParDefaut(faits: Faits): ReadonlyMap<string, Lieu> {
  const declares = new Map(faits.clients.map((c) => [c.nom, c.lieuParDefaut ?? null]));
  const lieux = new Map<string, Lieu>();
  for (const m of faits.missions) {
    const lieu = declares.get(m.clientNom) ?? null;
    if (lieu !== null) for (const e of m.entites) lieux.set(cleAffectation(m.id, e.id), lieu);
  }
  return lieux;
}

/**
 * Le lieu que propose une mission quand on lui attribue des journées : celui
 * que le client DÉCLARE d'abord, sinon le dernier saisi pour lui. Sans journée
 * documentée, aucun — l'inventer remplirait la part de télétravail de journées
 * que personne n'a déclarées.
 */
export function lieuPropose(
  faits: Faits, mission: Mission, entite: Mission['entites'][number]
): Lieu | null {
  const declare = faits.clients.find((c) => c.nom === mission.clientNom)?.lieuParDefaut ?? null;
  if (declare !== null) return declare;
  let quand = '';
  let lieu: Lieu | null = null;
  for (const [date, a] of Object.entries(entite.ajustements)) {
    if (a.lieu !== undefined && date > quand) { quand = date; lieu = a.lieu; }
  }
  return lieu;
}

export interface LieuxDuMois {
  readonly teletravail: number;
  readonly surSite: number;
  readonly sansLieu: number;
  /** Parmi les jours sans lieu, ceux qui ont déjà eu lieu : les seuls à réclamer. */
  readonly sansLieuFaits: number;
  /** Leurs dates, pour les choisir d'un geste dans la grille. */
  readonly datesSansLieu: readonly DateISO[];
}

/**
 * Où les journées du mois se sont passées — la lecture du compte rendu
 * (`journeesDuMois`), et non une seconde : la ligne « Lieu à préciser » du
 * planning et « 4 j sans lieu » du document portent sur les mêmes jours.
 *
 * `document` : les seules journées d'un destinataire, pour le « Préciser » de son
 * document. Sans lui, choisir les jours d'un client emportait ceux des autres.
 */
export function lieuxDuMois(
  faits: Faits, m: Mois, aujourdhui: DateISO, document: DestinataireCra = TOUT_LE_MOIS
): LieuxDuMois {
  let teletravail = 0; let surSite = 0; let sansLieu = 0; let sansLieuFaits = 0;
  const dates = new Set<DateISO>();
  for (const j of journeesDuMois(faits, m)) {
    if (!concerne(document, j)) continue;
    if (j.lieu === 'teletravail') teletravail += j.quotite;
    else if (j.lieu === 'sur_site') surSite += j.quotite;
    else {
      sansLieu += j.quotite;
      if (j.date <= aujourdhui) { sansLieuFaits += j.quotite; dates.add(j.date); }
    }
  }
  return { teletravail, surSite, sansLieu, sansLieuFaits, datesSansLieu: [...dates].sort() };
}

export interface ClientDuMois {
  readonly cle: string;
  readonly nom: string;
  /** La description de la mission, et par qui elle passe quand ce n'est pas le client lui-même. */
  readonly mission: string;
  readonly couleur: string;
  readonly jours: number;
  readonly montant: Euros;
}

/** Ce que chaque client du mois porte, du plus grand montant au plus petit. */
export function clientsDuMois(faits: Faits, m: Mois): readonly ClientDuMois[] {
  return craDuMoisParMission(faits, m)
    .map((c) => {
      const mission = faits.missions.find((x) => x.id === c.missionId);
      const entite = mission?.entites.find((x) => x.id === c.entiteId);
      const via = mission !== undefined && mission.clientNom !== c.clientNom ? `via ${mission.clientNom}` : '';
      return {
        cle: cleAffectation(c.missionId, c.entiteId),
        nom: c.clientNom,
        mission: [mission?.description ?? '', via].filter((x) => x !== '').join(', '),
        couleur: entite?.couleur ?? '',
        jours: c.cra.totalJours,
        montant: c.cra.montant
      };
    })
    .sort((a, b) => b.montant - a.montant || b.jours - a.jours);
}
