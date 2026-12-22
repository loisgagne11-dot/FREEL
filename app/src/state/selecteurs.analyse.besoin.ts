/**
 * Ce qu'il te faut, et ce qu'une journée te laisse (lot 50, décision 27) — au
 * taux légal de CHAQUE mois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI PLUS DE TAUX LISSÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ces calculs prenaient le taux de prélèvement des douze derniers mois — un
 * taux moyen. Sous ACRE, il dit 15 % jusqu'au jour où l'ACRE s'arrête, puis il
 * met un an à monter : la démonstration annonçait 5,6 jours par mois pour
 * vivre, quand octobre en demandera 6,6. Le propriétaire : « Faut juste
 * appliquer le taux légal sur le mois concerné, donc en 2025 le taux avec
 * l'ACRE et quand ça s'arrête revenir au taux normal et légal. »
 *
 * Chaque mois à venir porte donc son taux : cotisations et formation du
 * barème à ce mois-là (ACRE comprise jusqu'à sa fin, `bareme/acre`), impôt au
 * versement libératoire de ce mois, ou au barème au taux moyen projeté de
 * l'année. L'horizon est de douze mois GLISSANTS, à partir du mois qui vient :
 * borné au 31 décembre, un calcul fait en novembre ne verrait qu'un mois.
 *
 * Les dépenses et la CFE ne grandissent pas avec ce qu'on facture : elles
 * restent celles d'un mois ordinaire, lues sur les douze derniers mois entiers
 * (`moisLisse`).
 */

import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import { tauxCfp } from '../domain/bareme/impot';
import { planDeCharge } from '../domain/calculs/activite';
import { joursVises } from './selecteurs.activite.annee';
import { decalerMois } from '../domain/calculs/periode';
import { type Faits, zoneFeriesDe } from './schema';
import { dateDuJour, moisCourant, sousAcreLe, tauxImpotAu, vlAu } from './selecteurs';
import { moisEnChiffres, tarifDesContrats, tauxCotisationsAu } from './selecteurs.activite';
import { type MoisLisse, moisEntre, moisLisse, premierMoisConnu, tauxImpotBareme } from './selecteurs.analyse';

/* ─────────────────────────────────────────────────────────────────────────
   Le taux légal d'un mois
   ───────────────────────────────────────────────────────────────────────── */

export interface TauxLegal {
  readonly mois: Mois;
  readonly cotisations: number;
  readonly formation: number;
  /** Versement libératoire, ou impôt au barème au taux moyen de l'année ; `null` s'il ne se calcule pas. */
  readonly impot: number | null;
  /** Ce que le mois prélève sur un euro encaissé — sans l'impôt quand il manque. */
  readonly total: number;
  readonly versementLiberatoire: boolean;
  /** Sous ACRE ce mois-là : l'écran dit « avec l'ACRE », et quand elle s'arrête. */
  readonly acre: boolean;
}

/**
 * Ce qu'un euro encaissé ce mois-là paie : la règle du dû (`voletAProvisionner`)
 * lue à l'unité — `tauxCotisationsAu` pour les cotisations, la part CFP de
 * `tauxImpotAu` pour la formation, le reste pour le versement libératoire.
 *
 * Au barème, le taux moyen de l'impôt de l'année projetée ; pour un mois de
 * l'année suivante, celui de l'année en cours, en hypothèse — le seul qu'on
 * sache calculer. Sans parts fiscales, l'impôt est `null` : le total est alors
 * « avant impôt », et jamais un impôt compté pour zéro.
 */
export function tauxLegalDuMois(faits: Faits, m: Mois, maintenant: Date = new Date()): Resolution<TauxLegal> {
  const cotis = tauxCotisationsAu(faits, m);
  if (cotis.statut === 'refuse') return cotis;
  const contributions = tauxImpotAu(faits)(m);
  const cfp = tauxCfp(m, faits.entreprise.typeActivite);
  const formation = Math.min(contributions, cfp.statut === 'refuse' ? 0 : cfp.valeur);
  const sousVl = vlAu(faits, m);
  let impot: number | null = contributions - formation;
  let hypothese = cotis.statut === 'hypothese';
  if (!sousVl) {
    const annee = Math.min(Number(m.slice(0, 4)), maintenant.getFullYear());
    const bareme = tauxImpotBareme(faits, annee, maintenant);
    if (bareme === null) impot = 0;
    else if (bareme.statut === 'refuse') { impot = null; hypothese = true; }
    else {
      impot = bareme.valeur;
      if (bareme.statut === 'hypothese' || annee < Number(m.slice(0, 4))) hypothese = true;
    }
  }
  const valeur: TauxLegal = {
    mois: m, cotisations: cotis.valeur, formation, impot,
    total: cotis.valeur + formation + (impot ?? 0), versementLiberatoire: sousVl, acre: sousAcreLe(faits)(m)
  };
  return hypothese
    ? { statut: 'hypothese', valeur, source: cotis.source, verifieLe: cotis.verifieLe, depuis: m }
    : { statut: 'publie', valeur, source: cotis.source, verifieLe: cotis.verifieLe };
}

/** Le mois qui vient, puis les onze suivants. */
export function douzeMoisAVenir(maintenant: Date): readonly Mois[] {
  const m0 = moisCourant(maintenant);
  return Array.from({ length: 12 }, (_, i) => decalerMois(m0, i + 1));
}

/** Les taux des douze mois à venir ; refusé dès qu'un seul ne se calcule pas. */
function tauxAVenir(faits: Faits, maintenant: Date): Resolution<readonly TauxLegal[]> {
  const liste: TauxLegal[] = [];
  let hypothese: Exclude<Resolution<TauxLegal>, { statut: 'refuse' }> | null = null;
  let premier: Exclude<Resolution<TauxLegal>, { statut: 'refuse' }> | null = null;
  for (const m of douzeMoisAVenir(maintenant)) {
    const t = tauxLegalDuMois(faits, m, maintenant);
    if (t.statut === 'refuse') return t;
    premier ??= t;
    if (t.statut === 'hypothese') hypothese ??= t;
    liste.push(t.valeur);
  }
  const ref = hypothese ?? premier;
  if (ref === null) return { statut: 'refuse', motif: 'Aucun mois à venir.' };
  return { ...ref, valeur: liste } as Resolution<readonly TauxLegal[]>;
}

/** Le premier mois de l'horizon dont le taux diffère du mois qui vient — la fin de l'ACRE, le plus souvent. */
function changementDeTaux(taux: readonly TauxLegal[]): TauxLegal | null {
  const premier = taux[0];
  if (premier === undefined) return null;
  return taux.find((t) => Math.abs(t.total - premier.total) > 1e-9) ?? null;
}

/** Une résolution qui garde la qualification d'une autre, avec une nouvelle valeur. */
function comme<T>(r: Exclude<Resolution<unknown>, { statut: 'refuse' }>, valeur: T): Resolution<T> {
  return { ...r, valeur } as Resolution<T>;
}

/** Le moins engageant de deux statuts gouverne. */
function pire(
  a: Exclude<Resolution<unknown>, { statut: 'refuse' }>, b: Exclude<Resolution<unknown>, { statut: 'refuse' }>
): Exclude<Resolution<unknown>, { statut: 'refuse' }> {
  return a.statut === 'hypothese' ? a : b;
}

/* ─────────────────────────────────────────────────────────────────────────
   Les charges fixes d'un mois ordinaire
   ───────────────────────────────────────────────────────────────────────── */

/** Dépenses et CFE d'un mois ordinaire, sur les douze derniers mois entiers. */
function fixesDuMois(l: MoisLisse): { readonly depenses: Euros; readonly cfe: Euros } {
  const p = l.periode;
  return { depenses: euros(p.composition.depenses / p.mois), cfe: euros(p.composition.cfe / p.mois) };
}

/* ─────────────────────────────────────────────────────────────────────────
   Combien de jours pour vivre, et à quel prix
   ───────────────────────────────────────────────────────────────────────── */

/** Une suite de mois au même taux : « 5,6 jours jusqu'en septembre ». */
export interface PeriodeDuBesoin {
  readonly du: Mois;
  readonly au: Mois;
  readonly taux: number;
  /** Le chiffre d'affaires d'un de ces mois qui couvre le besoin et les charges fixes. */
  readonly caMensuel: Euros;
  readonly jours: number;
  /** Sous ACRE au premier mois de la période : « quand l'ACRE s'arrête » se lit là. */
  readonly acre: boolean;
}

export interface BesoinEnJours {
  readonly besoin: Euros;
  /** Les dépenses d'un mois ordinaire. */
  readonly depensesMensuelles: Euros;
  /** La CFE ramenée au mois ; zéro sans avis. */
  readonly cfeMensuelle: Euros;
  /** Le tarif moyen des contrats de l'année, sur les journées du planning. */
  readonly tarif: Euros;
  /** Le mois qui vient d'abord, puis chaque changement de taux. */
  readonly periodes: readonly PeriodeDuBesoin[];
  /** Le taux qui ne porte pas d'impôt faute de pouvoir le calculer. */
  readonly avantImpot: boolean;
}

/**
 * Combien de jours il faut facturer par mois pour couvrir son besoin, mois par
 * mois sur les douze à venir.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES DÉPENSES Y SONT, ET LA FORMULE DE L'AUDIT LES OUBLIAIT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Besoin ÷ tarif net d'une journée » répond combien de jours versent le
 * besoin — si rien d'autre ne sortait. Or les dépenses sortent du même
 * chiffre d'affaires, prélevé avant elles : un besoin de 2 300 € et 400 € de
 * dépenses demandent les jours de 2 700 €. Le calcul résout donc le bénéfice
 * du mois à l'envers : CA × (1 − taux du mois) − dépenses − CFE = besoin.
 *
 * Le tarif est celui des contrats, moyenné sur les journées du planning de
 * l'année (`tarifDesContrats`) : le tarif « effectif » se lisait trop bas tant
 * que l'année n'était pas finie.
 */
export function joursNecessaires(faits: Faits, maintenant: Date = new Date()): Resolution<BesoinEnJours> {
  const besoin = faits.besoinMensuel;
  if (!(besoin > 0)) {
    return { statut: 'refuse', motif: 'Indique ton besoin mensuel dans Réglages › Objectifs de l’année : c’est lui qui se compte en jours.' };
  }
  const lisse = moisLisse(faits, maintenant);
  if (lisse.statut === 'refuse') return lisse;
  const taux = tauxAVenir(faits, maintenant);
  if (taux.statut === 'refuse') return taux;
  const tarif = tarifDesContrats(faits, maintenant.getFullYear());
  if (tarif === null || tarif <= 0) {
    return { statut: 'refuse', motif: 'Aucune journée au planning cette année : pas de tarif pour compter en jours.' };
  }
  if (taux.valeur.some((t) => t.total >= 1)) {
    return { statut: 'refuse', motif: 'Le taux de prélèvement ne laisse rien d’une journée.' };
  }
  const { depenses, cfe } = fixesDuMois(lisse.valeur);
  const periodes: PeriodeDuBesoin[] = [];
  for (const t of taux.valeur) {
    const derniere = periodes[periodes.length - 1];
    if (derniere !== undefined && Math.abs(derniere.taux - t.total) < 1e-9) {
      periodes[periodes.length - 1] = { ...derniere, au: t.mois };
      continue;
    }
    const caMensuel = (besoin + depenses + cfe) / (1 - t.total);
    periodes.push({
      du: t.mois, au: t.mois, taux: t.total, caMensuel: euros(caMensuel), jours: caMensuel / tarif, acre: t.acre
    });
  }
  return comme(pire(lisse, taux), {
    besoin, depensesMensuelles: depenses, cfeMensuelle: cfe, tarif, periodes,
    avantImpot: taux.valeur.some((t) => t.impot === null)
  });
}

/** Le plus bas tarif qui couvre les douze mois à venir : besoin, charges fixes, prélèvements. */
export interface TarifPlancher {
  readonly tarif: Euros;
  readonly besoinAnnuel: Euros;
  /** Dépenses et CFE des douze mois, à leur niveau d'un mois ordinaire. */
  readonly fixesAnnuels: Euros;
  /** Jours visés des douze mois : ouvrés, moins le repos de l'année ou les congés posés s'ils le dépassent. */
  readonly joursFacturables: number;
  readonly du: Mois;
  readonly au: Mois;
}

/** Sous trois mois d'historique, les dépenses ne disent encore rien. */
export const MOIS_MINIMUM_PLANCHER = 3;

/**
 * Le tarif plancher : le plus bas tarif journalier qui, facturé chaque jour
 * facturable des douze mois à venir, couvre le besoin et les charges fixes
 * après les prélèvements de CHAQUE mois.
 *
 *     Σ jours(m) × tarif × (1 − taux(m)) = 12 × (besoin + dépenses + CFE)
 *
 * Les jours facturables sont les jours VISÉS (`joursVises`, la règle de
 * l'objectif du Pilote) : ouvrés moins `max(repos de l'année, congés posés)`.
 * Ils étaient jusqu'au lot 52 quater ceux de l'occupation — tout jour non posé
 * comptait comme facturable, et en juin, l'été pas encore posé, le plancher
 * sortait d'un dixième trop bas. Le retrait se répartit sur les mois au
 * prorata de leurs ouvrés : chaque mois garde son propre taux de prélèvement.
 *
 * Refusé sous trois mois d'historique : les dépenses d'un mois d'installation
 * donneraient un plancher qu'on prendrait pour un prix.
 */
export function tarifPlancher(faits: Faits, maintenant: Date = new Date()): Resolution<TarifPlancher> {
  const besoin = faits.besoinMensuel;
  if (!(besoin > 0)) {
    return { statut: 'refuse', motif: 'Indique ton besoin mensuel dans Réglages › Objectifs de l’année : le plancher en part.' };
  }
  const t = tarifQuiLaisse(faits, maintenant, besoin);
  if (t.statut === 'refuse') return t;
  return comme(t, { ...t.valeur, besoinAnnuel: euros(besoin * 12) });
}

/**
 * Le tarif journalier qui laisse `netMensuel` chaque mois des douze à venir,
 * charges fixes payées et prélèvements de chaque mois retirés — le cœur du
 * plancher, partagé avec le TJM de l'objectif pour qu'ils comptent les mêmes
 * jours au même taux : deux calculs voisins finiraient par dire, pour un
 * objectif égal au besoin, deux tarifs différents.
 */
function tarifQuiLaisse(
  faits: Faits, maintenant: Date, netMensuel: number
): Resolution<Omit<TarifPlancher, 'besoinAnnuel'>> {
  const premier = premierMoisConnu(faits);
  const m0 = moisCourant(maintenant);
  const historique = premier === null ? 0 : moisEntre(premier, decalerMois(m0, -1)).length;
  if (historique < MOIS_MINIMUM_PLANCHER) {
    return {
      statut: 'refuse',
      motif: `Il faut ${MOIS_MINIMUM_PLANCHER} mois d’activité pour lire un plancher : les dépenses d’un début ne disent pas encore une année.`
    };
  }
  const lisse = moisLisse(faits, maintenant);
  if (lisse.statut === 'refuse') return lisse;
  const taux = tauxAVenir(faits, maintenant);
  if (taux.statut === 'refuse') return taux;
  const { depenses, cfe } = fixesDuMois(lisse.valeur);
  const vises = joursVises(faits, taux.valeur.map((t) => t.mois));
  const jours = vises.vises;
  let utile = 0;
  for (const t of taux.valeur) {
    const ouvres = planDeCharge(t.mois, [], 0, zoneFeriesDe(faits)).joursOuvrables;
    utile += (vises.ouvres > 0 ? jours * ouvres / vises.ouvres : 0) * (1 - t.total);
  }
  if (utile <= 0) return { statut: 'refuse', motif: 'Aucun jour facturable sur les douze mois à venir.' };
  const fixesAnnuels = euros((depenses + cfe) * 12);
  const mois = taux.valeur.map((t) => t.mois);
  return comme(pire(lisse, taux), {
    tarif: euros((netMensuel * 12 + fixesAnnuels) / utile),
    fixesAnnuels, joursFacturables: jours,
    du: mois[0] as Mois, au: mois[mois.length - 1] as Mois
  });
}

/** Le tarif qui tient l'objectif, et ce que l'objectif laisse par mois. */
export interface TarifPourObjectif {
  readonly tarif: Euros;
  readonly netParMois: Euros;
  readonly joursFacturables: number;
}

/**
 * Le TJM pour ton objectif (P6) : le plancher, avec le net que laisse
 * l'objectif (`objectifEnNet`) à la place du besoin. Mêmes jours visés, même
 * taux de chaque mois, même charges fixes — seul le net change.
 *
 * Le net passe par `objectifEnNet` et non par l'objectif divisé par les jours :
 * c'est lui que l'écran écrit (« pour atteindre 4 435 € nets par mois »), et
 * un tarif tiré d'ailleurs ne le laisserait pas.
 *
 * Absent sans objectif ; refusé quand l'objectif ne paie même pas les charges
 * fixes — un tarif pour « −200 € nets par mois » ne se lit pas comme un prix.
 */
export function tarifPourObjectif(faits: Faits, maintenant: Date = new Date()): Resolution<TarifPourObjectif> {
  const objectif = objectifEnNet(faits, maintenant);
  if (objectif.statut === 'refuse') return objectif;
  const net = objectif.valeur.netParMois;
  if (net <= 0) {
    return { statut: 'refuse', motif: 'Ton objectif ne laisse rien une fois tes dépenses et tes charges payées.' };
  }
  const t = tarifQuiLaisse(faits, maintenant, net);
  if (t.statut === 'refuse') return t;
  return comme(pire(objectif, t), { tarif: t.valeur.tarif, netParMois: net, joursFacturables: t.valeur.joursFacturables });
}

/** L'objectif de chiffre d'affaires, lu en net — sans toucher au fait, qui reste en CA. */
export interface ObjectifEnNet {
  readonly objectif: Euros;
  /** Ce que l'objectif laisse par mois, prélèvements et charges fixes retirés. */
  readonly netParMois: Euros;
  readonly fixesAnnuels: Euros;
}

/**
 * « Ton objectif de X € de CA sur les douze mois à venir te laisse ≈ Y € par
 * mois. » L'objectif se répartit à parts égales sur les douze mois, et chaque
 * part paie le taux de son mois.
 *
 * Le fait stocké reste en chiffre d'affaires (`objectifCaAnnuel`) : c'est ce
 * qu'on compare aux seuils, et un objectif saisi en net changerait de valeur
 * à chaque changement de taux. Ce n'est qu'une lecture.
 */
export function objectifEnNet(faits: Faits, maintenant: Date = new Date()): Resolution<ObjectifEnNet> {
  const objectif = faits.objectifCaAnnuel;
  if (objectif === null || objectif <= 0) {
    return { statut: 'refuse', motif: 'Aucun objectif de chiffre d’affaires : fixe-le dans Réglages › Objectifs de l’année.' };
  }
  const lisse = moisLisse(faits, maintenant);
  if (lisse.statut === 'refuse') return lisse;
  const taux = tauxAVenir(faits, maintenant);
  if (taux.statut === 'refuse') return taux;
  const { depenses, cfe } = fixesDuMois(lisse.valeur);
  const net = taux.valeur.reduce((t, m) => t + (objectif / 12) * (1 - m.total) - depenses - cfe, 0);
  return comme(pire(lisse, taux), {
    objectif, netParMois: euros(net / 12), fixesAnnuels: euros((depenses + cfe) * 12)
  });
}

/* ─────────────────────────────────────────────────────────────────────────
   Sur une journée facturée
   ───────────────────────────────────────────────────────────────────────── */

/** Ce que paie une journée facturée, et ce qu'il en reste à te verser. */
export interface DecompositionDeJournee {
  readonly mois: Mois;
  readonly tjm: Euros;
  readonly cotisations: Euros;
  readonly formation: Euros;
  /** `null` quand l'impôt ne se calcule pas : le reste est alors avant impôt. */
  readonly impot: Euros | null;
  readonly cfe: Euros;
  readonly depenses: Euros;
  /** La journée moins ses charges, impôt sur le revenu à part : le bénéfice avant impôt d'une journée (décision 38). */
  readonly avantImpot: Euros;
  /** `avantImpot − impot`, au centime : ce qui reste d'une journée, impôt sur le revenu payé. */
  readonly reste: Euros;
}

export interface JourneeDeMission {
  readonly missionId: string;
  readonly libelle: string;
  readonly clientNom: string;
  readonly fin: DateISO | null;
  readonly tjm: Euros;
  /** Au taux du mois qui vient. */
  readonly maintenant: DecompositionDeJournee;
  /** Au taux qui suit, quand il change dans les douze mois — la fin de l'ACRE. */
  readonly ensuite: DecompositionDeJournee | null;
}

export interface JourneeFacturee {
  readonly missions: readonly JourneeDeMission[];
  readonly taux: TauxLegal;
  readonly tauxEnsuite: TauxLegal | null;
  /** Les dépenses d'un mois ordinaire, ramenées à la journée facturée. */
  readonly depensesParJour: Euros;
  readonly cfeParJour: Euros;
  /** Les journées facturées des mois ordinaires — le diviseur. */
  readonly journees: number;
  /** Les dépenses comptées sur ces mois. */
  readonly depenses: Euros;
  /** Aucun avis de CFE pour l'année : la CFE n'y est pas encore. */
  readonly cfeSansAvis: boolean;
}

/** Les missions dont on lit la journée : signées, en cours, trois au plus. */
export const MISSIONS_PAR_JOURNEE = 3;

/**
 * Sur une journée facturée, ce qu'il te reste à te verser — la question du
 * propriétaire, mot pour mot : « sur mon HT de TJM, j'ai combien après toutes
 * mes charges, que je peux me verser » (décision 27).
 *
 * Le tarif HT de chaque mission en cours, moins les cotisations et la
 * formation au taux légal du MOIS QUI VIENT (celui où la prochaine journée
 * s'encaissera, à peu près), l'impôt au même mois, la CFE et les dépenses d'un
 * mois ordinaire ramenées à la journée facturée — le diviseur est le jours
 * travaillés de `moisEnChiffres`, factures comprises quand le planning manque,
 * pour que février ne compte pas pour zéro journée.
 *
 * Quand le taux change dans les douze mois — la fin de l'ACRE —, la même
 * journée se relit à ce taux-là : 430 € en juillet, 364 € dès octobre, sur la
 * démonstration. N'en donner qu'un tromperait trois mois sur douze.
 */
export function journeeFacturee(faits: Faits, maintenant: Date = new Date()): Resolution<JourneeFacturee> {
  const aujourdhui = dateDuJour(maintenant);
  const missions = faits.missions
    .filter((m) => m.statut === 'active' && m.tjm > 0 && (m.fin === null || m.fin >= aujourdhui))
    .sort((a, b) => b.tjm - a.tjm)
    .slice(0, MISSIONS_PAR_JOURNEE);
  if (missions.length === 0) {
    return { statut: 'refuse', motif: 'Aucune mission en cours ne porte de tarif journalier.' };
  }
  const taux = tauxAVenir(faits, maintenant);
  if (taux.statut === 'refuse') return taux;
  const lisse = moisLisse(faits, maintenant);
  const premier = taux.valeur[0] as TauxLegal;
  const ensuite = changementDeTaux(taux.valeur);

  const periode = lisse.statut === 'refuse' ? null : lisse.valeur.periode;
  const journees = periode === null ? 0
    : moisEntre(periode.du, periode.au).reduce((t, m) => t + moisEnChiffres(faits, m).joursTravailles, 0);
  const depenses = periode === null ? euros(0) : periode.composition.depenses;
  const depensesParJour = euros(journees > 0 ? depenses / journees : 0);
  const cfeParJour = euros(journees > 0 && periode !== null ? periode.composition.cfe / journees : 0);

  const decomposer = (tjm: Euros, t: TauxLegal): DecompositionDeJournee => {
    const impot = t.impot === null ? null : euros(tjm * t.impot);
    const cotisations = euros(tjm * t.cotisations);
    const formation = euros(tjm * t.formation);
    const avantImpot = euros(tjm - cotisations - formation - cfeParJour - depensesParJour);
    return {
      mois: t.mois, tjm, cotisations, formation, impot, cfe: cfeParJour, depenses: depensesParJour,
      avantImpot, reste: euros(avantImpot - (impot ?? 0))
    };
  };

  const annee = String(maintenant.getFullYear());
  return comme(lisse.statut === 'refuse' ? taux : pire(lisse, taux), {
    missions: missions.map((m) => ({
      missionId: m.id,
      libelle: m.description !== '' ? m.description : m.clientNom,
      clientNom: m.clientNom,
      fin: m.fin,
      tjm: m.tjm,
      maintenant: decomposer(m.tjm, premier),
      ensuite: ensuite === null ? null : decomposer(m.tjm, ensuite)
    })),
    taux: premier,
    tauxEnsuite: ensuite,
    depensesParJour,
    cfeParJour,
    journees,
    depenses,
    cfeSansAvis: !faits.echeances.some((e) => e.nature === 'cfe' && e.echeanceLe.startsWith(annee))
  });
}
