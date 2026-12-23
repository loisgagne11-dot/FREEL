import { joursDuMois, joursFeries, type ZoneFeries } from '../../domain/calculs/calendrier';
import { type FormuleDelai, echeanceDe } from '../../domain/calculs/delaiPaiement';
import { JOURS_SEMAINE, type Rythme, planifier } from '../../domain/calculs/planning';
import { type DateISO, type Euros, type Mois, euros } from '../../domain/types';

/** Le démarrage guidé, sans React : ce que les réponses veulent dire. */

/** « 1 250,50 € » lu comme un nombre ; `null` si vide, illisible ou négatif. */
export function montantLu(saisie: string): Euros | null {
  const net = saisie.replace(/[\s\u00a0\u202f€]/gu, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/u.test(net)) return null;
  return euros(Number(net));
}

/** Trois jours et demi par semaine : du lundi au jeudi midi. À ajuster au jour près dans Activité. */
export function semaineDe(jours: number): Rythme['parJour'] {
  const parJour: Partial<Record<(typeof JOURS_SEMAINE)[number], number>> = {};
  JOURS_SEMAINE.slice(0, 5).forEach((j, i) => {
    const part = Math.min(1, Math.max(0, jours - i));
    if (part > 0) parJour[j] = part;
  });
  return parJour;
}

const dernierDuMois = (d: DateISO, plus = 0): DateISO =>
  new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) + plus, 0)).toISOString().slice(0, 10) as DateISO;

/**
 * Jusqu'où poser les jours d'une mission sans date de fin : trois mois d'avance.
 *
 * Rien ne s'arrête sans fin, et un planning sans borne n'existe pas. Plus loin,
 * FREEL compterait un an de chiffre d'affaires que personne n'a signé ; pas du
 * tout, la mission ne poserait aucun jour. L'écran dit la date retenue.
 */
export const finDesJours = (debut: DateISO, fin: DateISO | null, aujourdhui: DateISO): DateISO =>
  fin ?? dernierDuMois(debut > aujourdhui ? debut : aujourdhui, 3);

const premierDe = (m: Mois): DateISO => `${m}-01` as DateISO;
const moisApres = (m: Mois): Mois => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1)).toISOString().slice(0, 7) as Mois;

/** Les mois déjà finis d'une mission commencée avant FREEL : ils ont pu être facturés ailleurs. */
export function moisDejaFinis(debut: DateISO, aujourdhui: DateISO): readonly Mois[] {
  const mois: Mois[] = [];
  for (let m = debut.slice(0, 7) as Mois; m < aujourdhui.slice(0, 7) && mois.length < 24; m = moisApres(m)) mois.push(m);
  return mois;
}

/**
 * Le premier jour que FREEL suit. Les mois facturés dans un autre outil n'en
 * sont pas : posés au planning, le Pilote aurait réclamé leur facture.
 */
export const debutDesJours = (debut: DateISO, factureJusquA: Mois | null): DateISO =>
  (factureJusquA === null || factureJusquA < debut.slice(0, 7) ? debut : premierDe(moisApres(factureJusquA)));

export interface Apercu { readonly mois: Mois; readonly jours: number; readonly aFacturer: Euros; readonly payeVers: DateISO }

/** « Ce que ça donne » : le mois prochain, ou le mois de la mission qui en est le plus proche. */
export function apercuDeLaMission(
  { rythme, tarif, delai }: { readonly rythme: Rythme; readonly tarif: Euros; readonly delai: FormuleDelai },
  aujourdhui: DateISO, zone: ZoneFeries = 'general'
): Apercu {
  const prochain = moisApres(aujourdhui.slice(0, 7) as Mois);
  const du = rythme.du.slice(0, 7) as Mois;
  const au = rythme.au.slice(0, 7) as Mois;
  const mois = prochain < du ? du : prochain > au ? au : prochain;
  const jours = planifier(joursDuMois(mois), {
    rythmes: [rythme], ajustements: {}, feries: new Set(joursFeries(Number(mois.slice(0, 4)), zone)), conges: {}
  }).reduce((t, j) => t + j.retenu, 0);
  return { mois, jours, aFacturer: euros(jours * tarif), payeVers: echeanceDe(dernierDuMois(premierDe(mois)), delai) };
}

/** Les formes juridiques qu'un ami peut avoir ; les autres se disent « Société ». */
const FORMES: Readonly<Record<string, string>> = {
  '1000': 'Entrepreneur individuel', 5498: 'EURL', 5499: 'SARL', 5710: 'SAS', 5720: 'SASU', 5785: 'SELAS', 5485: 'SELARL', 6540: 'SCI'
};
export const libelleDeForme = (code: string): string => FORMES[code] ?? 'Société';
/** Seul l'entrepreneur individuel relève du régime micro. */
export const formeCalculable = (code: string): boolean => code === '1000';
