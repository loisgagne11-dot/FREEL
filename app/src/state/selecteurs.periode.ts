/**
 * La période de l'Analyse (lot 52 quater, planches `analyse-periodes.html` et
 * `lot52quater-tour2.html`, validées le 6/12) : Exercice · Trimestre · Mois ·
 * Depuis la création, une commande pour tout l'écran.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SEULE RÈGLE DE BORNES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une période se lit du premier mois connu au mois courant, jamais au-delà :
 * un mois d'avant l'activité compté pour zéro ferait lire un résultat moyen
 * d'un tiers trop bas à qui a commencé en octobre, et un mois à venir n'a rien
 * d'encaissé. L'année de l'Analyse et celle de la case Activité du Pilote
 * avaient chacune leur copie de cette règle ; elles passent toutes deux ici.
 */
import { decalerMois } from '../domain/calculs/periode';
import type { Mois } from '../domain/types';
import type { Faits } from './schema';
import { moisCourant } from './selecteurs';
import { premierMoisConnu } from './selecteurs.debut';

export type Pas = 'exercice' | 'trimestre' | 'mois' | 'creation';

export interface Periode {
  readonly pas: Pas;
  /** Le premier mois de la période, au calendrier : janvier, un début de trimestre, le mois. Ignoré depuis la création. */
  readonly debut: Mois;
}

export interface Bornes {
  readonly du: Mois;
  readonly au: Mois;
}

const LONGUEUR: Readonly<Record<Exclude<Pas, 'creation'>, number>> = { exercice: 12, trimestre: 3, mois: 1 };

/** La période du pas qui contient le mois `m`. */
export function periodeDuMois(pas: Pas, m: Mois): Periode {
  const annee = m.slice(0, 4);
  if (pas === 'exercice' || pas === 'creation') return { pas, debut: `${annee}-01` as Mois };
  if (pas === 'mois') return { pas, debut: m };
  const t = Math.floor((Number(m.slice(5, 7)) - 1) / 3);
  return { pas, debut: `${annee}-${String(t * 3 + 1).padStart(2, '0')}` as Mois };
}

export function periodeCourante(pas: Pas, maintenant: Date = new Date()): Periode {
  return periodeDuMois(pas, moisCourant(maintenant));
}

/** La période `n` pas plus loin ; depuis la création, il n'y en a qu'une. */
export function decalerPeriode(p: Periode, n: number): Periode {
  if (p.pas === 'creation') return p;
  return { pas: p.pas, debut: decalerMois(p.debut, n * LONGUEUR[p.pas]) };
}

/** La même période l'an passé : juin 2026 contre juin 2025. `null` depuis la création. */
export function memePeriodeAnPasse(p: Periode): Periode | null {
  return p.pas === 'creation' ? null : { pas: p.pas, debut: decalerMois(p.debut, -12) };
}

/**
 * Les mois lus : du premier mois connu (ou du début de la période) au mois
 * courant (ou à la fin de la période). `null` quand la période tombe tout
 * entière avant l'activité ou après aujourd'hui.
 */
export function bornesDeLaPeriode(faits: Faits, p: Periode, maintenant: Date = new Date()): Bornes | null {
  const courant = moisCourant(maintenant);
  const premier = premierMoisConnu(faits);
  const debut = p.pas === 'creation' ? (premier ?? courant) : p.debut;
  const fin = p.pas === 'creation' ? courant : decalerMois(p.debut, LONGUEUR[p.pas] - 1);
  const du = premier !== null && premier > debut ? premier : debut;
  const au = fin > courant ? courant : fin;
  return du > au ? null : { du, au };
}

/**
 * Les mois que DESSINE une carte qui regarde aussi devant (réalisé et encaissé,
 * rentabilité par mission) : du premier mois connu à la fin naturelle de la
 * période, mois à venir compris — l'exercice en cours montre décembre prévu.
 * Depuis la création, jusqu'au 31 décembre de l'année en cours.
 */
export function moisDessines(faits: Faits, p: Periode, maintenant: Date = new Date()): Bornes | null {
  const courant = moisCourant(maintenant);
  const b = bornesDeLaPeriode(faits, p, maintenant);
  if (b === null) return null;
  const fin = p.pas === 'creation' ? `${courant.slice(0, 4)}-12` as Mois : decalerMois(p.debut, LONGUEUR[p.pas] - 1);
  return { du: b.du, au: fin };
}

/** Une période voisine se propose si elle a des mois lisibles. */
export function periodeLisible(faits: Faits, p: Periode, maintenant: Date = new Date()): boolean {
  return bornesDeLaPeriode(faits, p, maintenant) !== null;
}

/** L'exercice dont relève la période — celui du seuil de CA ; `null` depuis la création. */
export function exerciceDeLaPeriode(p: Periode): number | null {
  return p.pas === 'creation' ? null : Number(p.debut.slice(0, 4));
}
