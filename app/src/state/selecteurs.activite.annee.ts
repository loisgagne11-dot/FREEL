/**
 * L'activité de l'année, telle que la case Activité du Pilote la montre
 * (lot 52 quater, planche validée le 6/12) : le taux d'occupation à ce jour,
 * l'objectif en jours — faits · signés · à trouver —, et le chiffre d'affaires
 * encaissé et projeté.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX MESURES, DEUX BASES, ET JAMAIS DEUX POURCENTAGES CÔTE À CÔTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le taux d'occupation rapporte le fait à l'ouvré net des congés posés ;
 * l'objectif rapporte fait + signé à l'année visée (ouvrés − repos). Les deux
 * ont le même numérateur pour le passé — `faits` EST `occupation.travailles` —
 * et c'est voulu : la barre et le taux ne peuvent pas compter deux « jours
 * faits » différents.
 */
import { calendrierDuMois, planDeCharge } from '../domain/calculs/activite';
import {
  type FinDeVisibilite, echeanceEnCours, estSignee, finDeVisibilite
} from '../domain/calculs/carnetDeCommandes.echeance';
import { decalerMois } from '../domain/calculs/periode';
import { type DateISO, type Euros, type Mois, moisDe } from '../domain/types';
import { type Faits, zoneFeriesDe } from './schema';
import { dateDuJour } from './selecteurs';
import { congesPris, moisEnChiffres } from './selecteurs.activite';
import { premierMoisConnu } from './selecteurs.debut';
import { bornesDeLaPeriode } from './selecteurs.periode';
import { planningsDuMois } from './selecteurs.prevision';
import { seuilsDeLAnnee } from './selecteurs.tresorerie';

/* ─────────────────────────────────────────────────────────────────────────
   Les jours visés : une seule règle, pour l'objectif ET le TJM plancher
   ───────────────────────────────────────────────────────────────────────── */

export interface JoursVises {
  /** Les jours ouvrés de la fenêtre, congés NON retirés. */
  readonly ouvres: number;
  /** Les congés posés sur des jours ouvrés de la fenêtre, en quotités. */
  readonly congesPoses: number;
  /** Le repos que la fenêtre doit porter : le réglage annuel, au prorata des mois. */
  readonly repos: number;
  /** `ouvres − max(repos, congés posés)`, jamais négatif. */
  readonly vises: number;
}

/**
 * Les jours qu'on vise de travailler sur une suite de mois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MAXIMUM, PAS LA SOMME
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les congés posés se décomptent DES cinq semaines : poser l'été ne baisse pas
 * l'objectif, il consomme le repos prévu. Retirer le repos d'une base déjà
 * nette des congés retirait deux fois les mêmes jours — 25 j de repos et 15 j
 * posés faisaient 40 j de moins au lieu de 25. La base est donc l'ouvré BRUT.
 *
 * Le repos se prorate au nombre de mois : un réglage « par an » posé sur douze
 * mois glissants (le TJM plancher) vaut l'année entière ; sur une première
 * année commencée en mars (dix mois), il en vaut les dix douzièmes.
 */
export function joursVises(faits: Faits, mois: readonly Mois[]): JoursVises {
  let ouvres = 0;
  let congesPoses = 0;
  const pris = congesPris(faits);
  const zone = zoneFeriesDe(faits);
  for (const m of mois) {
    ouvres += planDeCharge(m, [], 0, zone).joursOuvrables;
    congesPoses += planDeCharge(m, pris, 0, zone).joursDeConge;
  }
  const repos = faits.joursDeReposParAn * mois.length / 12;
  return { ouvres, congesPoses, repos, vises: Math.max(0, ouvres - Math.max(repos, congesPoses)) };
}

/* ─────────────────────────────────────────────────────────────────────────
   Le mois courant, coupé à aujourd'hui
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Les jours travaillés et ouvrables d'un mois, jusqu'à `jusquAu` compris.
 *
 * `moisEnChiffres` rend le mois ENTIER : au 10 juin, il compterait les vingt
 * jours restants au dénominateur (et au numérateur, ceux que le planning y
 * prévoit). Une occupation « à ce jour » doit couper les deux à la même date,
 * sinon elle mesure un mois qui n'a pas eu lieu.
 *
 * Sans planning, le mois se lit sur ses factures (le repli de
 * `moisEnChiffres`) : une facture ne se date pas jour par jour, elle compte
 * entière — et elle n'existe, de toute façon, que si elle a été émise.
 */
export function joursDuMoisJusquA(
  faits: Faits, m: Mois, jusquAu: DateISO
): { readonly travailles: number; readonly ouvrables: number } {
  const chiffres = moisEnChiffres(faits, m);
  const ouvrables = calendrierDuMois(m, congesPris(faits), zoneFeriesDe(faits))
    .filter((j) => j.nature === 'ouvrable' && j.date <= jusquAu).length;
  if (chiffres.source !== 'planning') return { travailles: chiffres.joursTravailles, ouvrables };
  const travailles = planningsDuMois(faits, m)
    .reduce((s, p) => s + p.planning.filter((j) => j.date <= jusquAu).reduce((t, j) => t + j.retenu, 0), 0);
  return { travailles, ouvrables };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'année
   ───────────────────────────────────────────────────────────────────────── */

export interface ActiviteDeLAnnee {
  readonly annee: number;
  readonly aujourdhui: DateISO;
  readonly occupation: {
    readonly travailles: number;
    readonly ouvrables: number;
    /** `null` quand rien n'était encore ouvrable : pas 0 %, rien à lire. */
    readonly taux: number | null;
  };
  readonly objectif: JoursVises & {
    /** Les jours faits : le numérateur de l'occupation, le même nombre. */
    readonly faits: number;
    /** Les jours planifiés après aujourd'hui et jusqu'au 31/12, missions signées, échéance comprise. */
    readonly signes: number;
    readonly aTrouver: number;
    /** (faits + signés) ÷ visés ; `null` sans jour visé. Peut dépasser 1. */
    readonly part: number | null;
    /** L'activité a commencé dans l'année : l'objectif ne porte que sur ses mois. */
    readonly depuis: Mois | null;
  };
  readonly visibilite: FinDeVisibilite;
  readonly encaisse: Euros;
  readonly projete: Euros;
}

export function activiteDeLAnnee(faits: Faits, maintenant: Date = new Date()): ActiviteDeLAnnee {
  const aujourdhui = dateDuJour(maintenant);
  const courant = moisDe(aujourdhui);
  const annee = Number(courant.slice(0, 4));
  const janvier = `${annee}-01` as Mois;
  const decembre = `${annee}-12` as Mois;
  // La règle des bornes de l'Analyse : du premier mois connu, jamais d'avant.
  const du = bornesDeLaPeriode(faits, { pas: 'exercice', debut: janvier }, maintenant)?.du
    ?? premierMoisConnu(faits) ?? janvier;

  let travailles = 0;
  let ouvrables = 0;
  for (let m = du; m <= courant; m = decalerMois(m, 1)) {
    const j = m < courant
      ? (() => { const c = moisEnChiffres(faits, m); return { travailles: c.joursTravailles, ouvrables: c.joursOuvrables }; })()
      : joursDuMoisJusquA(faits, m, aujourdhui);
    travailles += j.travailles;
    ouvrables += j.ouvrables;
  }

  let signes = 0;
  for (let m = courant; m <= decembre; m = decalerMois(m, 1)) {
    for (const { mission, planning } of planningsDuMois(faits, m)) {
      if (!estSignee(mission)) continue;
      const echeance = echeanceEnCours(mission, aujourdhui);
      signes += planning
        .filter((j) => j.date > aujourdhui && (echeance === null || j.date <= echeance))
        .reduce((s, j) => s + j.retenu, 0);
    }
  }

  const moisVises: Mois[] = [];
  for (let m = du; m <= decembre; m = decalerMois(m, 1)) moisVises.push(m);
  const vises = joursVises(faits, moisVises);
  const s = seuilsDeLAnnee(faits, maintenant);

  return {
    annee,
    aujourdhui,
    occupation: { travailles, ouvrables, taux: ouvrables > 0 ? travailles / ouvrables : null },
    objectif: {
      ...vises,
      faits: travailles,
      signes,
      aTrouver: Math.max(0, vises.vises - travailles - signes),
      part: vises.vises > 0 ? (travailles + signes) / vises.vises : null,
      depuis: du > janvier ? du : null
    },
    visibilite: finDeVisibilite(faits.missions, aujourdhui),
    encaisse: s.seuils.caEncaisse,
    projete: s.projete
  };
}
