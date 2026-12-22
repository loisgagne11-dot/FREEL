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
import { calendrierDuMois, joursTravaillables, planDeCharge } from '../domain/calculs/activite';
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
  const conges = congesPris(faits);
  const ouvrables = joursTravaillables(
    calendrierDuMois(m, conges, zoneFeriesDe(faits)).filter((j) => j.date <= jusquAu), conges
  );
  if (chiffres.source !== 'planning') return { travailles: chiffres.joursTravailles, ouvrables };
  const travailles = planningsDuMois(faits, m)
    .reduce((s, p) => s + p.planning.filter((j) => j.date <= jusquAu).reduce((t, j) => t + j.retenu, 0), 0);
  return { travailles, ouvrables };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'année
   ───────────────────────────────────────────────────────────────────────── */

/**
 * La capacité d'une année en jours — ouvrés moins le repos (`joursVises`) —
 * et ce qui la remplit : fait, signé, à trouver.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « À TROUVER » NE DÉPASSE PAS CE QUI RESTE À TRAVAILLER (audit du 19/12)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le contre-exemple : « À trouver 23,5 j » le 15 décembre, quand il restait
 * onze jours ouvrés. La capacité moins le fait et le signé compte aussi les
 * jours ouvrés passés sans être travaillés : ceux-là ne se trouvent plus. Ils
 * sortent du « à trouver » pour « hors d'atteinte », et « à trouver » s'arrête
 * aux jours ouvrés qui restent, une fois le signé et le repos restant posés.
 * La somme fait + signé + à trouver + hors d'atteinte retombe sur la capacité.
 */
export interface CapaciteDeLAnnee extends JoursVises {
  readonly annee: number;
  /** Les jours faits : le numérateur de l'occupation, le même nombre. */
  readonly faits: number;
  /** Les jours planifiés après aujourd'hui et jusqu'au 31/12, missions signées, échéance comprise. */
  readonly signes: number;
  /** Ce qui peut encore se trouver : jamais plus que les jours ouvrés libres qui restent. */
  readonly aTrouver: number;
  /** La part de la capacité passée sans être travaillée : elle ne se rattrape plus. */
  readonly horsDAtteinte: number;
  /** (faits + signés) ÷ capacité ; `null` sans jour visé. Peut dépasser 1. */
  readonly part: number | null;
  /** L'activité a commencé dans l'année : la capacité ne porte que sur ses mois. */
  readonly depuis: Mois | null;
}

/**
 * Les jours signés d'une suite de mois, après `apres` : planning des missions
 * signées, coupé à l'échéance de chacune — un renouvellement non dit ne
 * signe rien.
 */
function joursSignesApres(faits: Faits, mois: readonly Mois[], apres: DateISO): number {
  let signes = 0;
  // Un mois fini n'a plus de jour après aujourd'hui : son planning ne se lit pas.
  for (const m of mois.filter((x) => x >= moisDe(apres))) {
    for (const { mission, planning } of planningsDuMois(faits, m)) {
      if (!estSignee(mission)) continue;
      const echeance = echeanceEnCours(mission, apres);
      signes += planning
        .filter((j) => j.date > apres && (echeance === null || j.date <= echeance))
        .reduce((t, j) => t + j.retenu, 0);
    }
  }
  return signes;
}

/** Les jours ouvrés d'une suite de mois après `apres`, congés posés retirés. */
function ouvresApres(faits: Faits, mois: readonly Mois[], apres: DateISO): number {
  const pris = congesPris(faits);
  const zone = zoneFeriesDe(faits);
  return mois.filter((x) => x >= moisDe(apres)).reduce((t, m) => t + calendrierDuMois(m, pris, zone)
    .filter((j) => j.nature === 'ouvrable' && j.date > apres).length, 0);
}

/**
 * La capacité d'une suite de mois, vue d'aujourd'hui. `passe` vient de
 * l'appelant : l'occupation à ce jour (jours travaillés, jours ouvrés hors
 * congés posés), ou zéro pour une année qui n'a pas commencé.
 *
 * Les jours ouvrés passés sans être travaillés comptent D'ABORD comme le repos
 * du réglage : qui n'a pas posé ses congés dans l'application les a pris quand
 * même. Les compter à la fois comme repos à venir et comme jours perdus
 * retirait deux fois les mêmes jours du « à trouver ».
 */
function capacite(
  faits: Faits, annee: number, mois: readonly Mois[], aujourdhui: DateISO,
  passe: { readonly travailles: number; readonly ouvrables: number }, depuis: Mois | null
): CapaciteDeLAnnee {
  const vises = joursVises(faits, mois);
  const signes = joursSignesApres(faits, mois, aujourdhui);
  const brut = Math.max(0, vises.vises - passe.travailles - signes);
  const nonTravailles = Math.max(0, passe.ouvrables - passe.travailles);
  // Le repos que l'année doit encore porter : le réglage, moins le posé, moins ce que le passé a déjà pris.
  const reposRestant = Math.max(0, vises.repos - vises.congesPoses - nonTravailles);
  const libres = Math.max(0, ouvresApres(faits, mois, aujourdhui) - signes - reposRestant);
  const aTrouver = Math.min(brut, libres);
  return {
    ...vises,
    annee,
    faits: passe.travailles,
    signes,
    aTrouver,
    horsDAtteinte: brut - aTrouver,
    part: vises.vises > 0 ? (passe.travailles + signes) / vises.vises : null,
    depuis
  };
}

/**
 * La capacité de l'année QUI VIENT, regardée en décembre (audit du 19/12).
 *
 * Le 15 décembre, l'année en cours n'a plus rien à trouver : ce qui compte est
 * ce que l'année prochaine a déjà de signé. Rien n'y est fait ; le repos est
 * celui du réglage, les congés déjà posés s'y décomptent.
 */
export function capaciteDeLAnneeSuivante(faits: Faits, maintenant: Date = new Date()): CapaciteDeLAnnee {
  const aujourdhui = dateDuJour(maintenant);
  const annee = Number(aujourdhui.slice(0, 4)) + 1;
  const mois = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}` as Mois);
  return capacite(faits, annee, mois, aujourdhui, { travailles: 0, ouvrables: 0 }, null);
}

export interface ActiviteDeLAnnee {
  readonly annee: number;
  readonly aujourdhui: DateISO;
  readonly occupation: {
    readonly travailles: number;
    readonly ouvrables: number;
    /** `null` quand rien n'était encore ouvrable : pas 0 %, rien à lire. */
    readonly taux: number | null;
  };
  readonly objectif: CapaciteDeLAnnee;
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

  const moisVises: Mois[] = [];
  for (let m = du; m <= decembre; m = decalerMois(m, 1)) moisVises.push(m);
  const s = seuilsDeLAnnee(faits, maintenant);

  return {
    annee,
    aujourdhui,
    occupation: { travailles, ouvrables, taux: ouvrables > 0 ? travailles / ouvrables : null },
    // Le signé ne compte qu'après aujourd'hui : les mois passés de la fenêtre n'en ont pas.
    objectif: capacite(faits, annee, moisVises, aujourdhui, { travailles, ouvrables }, du > janvier ? du : null),
    visibilite: finDeVisibilite(faits.missions, aujourdhui),
    encaisse: s.seuils.caEncaisse,
    projete: s.projete
  };
}
