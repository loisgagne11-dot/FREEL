/**
 * Le carnet de commandes, lu sur les faits (lot 48) : l'onglet Missions
 * d'Activité, et la Synthèse, qui n'en refait pas le compte.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES JOURS VIENNENT DU PLANNING, ET DE LUI SEUL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Jours faits », « jours à venir » et « jours signés par mois » se lisent sur
 * `planningsDuMois` — le planning dont sortent déjà le CRA, la prévision et la
 * facture du mois. Un second compte, même juste aujourd'hui, finirait par dire
 * 28,5 jours faits sur la liste des missions et 27 sur le compte rendu qu'on
 * envoie au client. Les règles (signée, préavis, reste, visibilité) sont dans
 * `calculs/carnetDeCommandes`.
 *
 * Chargé avec l'onglet, à la demande : l'entrée n'a pas la place (79,53 /
 * 80 Ko au début du lot), et rien ici ne sert au premier écran.
 */

import {
  type CarnetSigne, type EtatDeMission, type FinAnnoncee, type FinDeVisibilite,
  carnetSigne, courtJusquA, echeanceEnCours, estSignee, etatDeLaMission, finAnnoncee,
  finDeVisibilite, joursSignesDesMois, resteAProduire, travailAcheve, valeurDuReste
} from '../domain/calculs/carnetDeCommandes';
import { calendrierDuMois } from '../domain/calculs/activite';
import { decalerMois } from '../domain/calculs/periode';
import { quotitePrevue } from '../domain/calculs/planning';
import { previsionDuMois } from '../domain/calculs/prevision';
import { type DateISO, type Euros, type Mois, type Resolution, euros, moisDe } from '../domain/types';
import { type ClientOperationnel, type Faits, type Mission, zoneFeriesDe } from './schema';
import { dateDuJour } from './selecteurs';
import { congesPris, lignesDeMission, moisEnChiffres } from './selecteurs.activite';
import { rattacherFactures } from '../domain/calculs/rattachementFactures';
import { planningsDuMois } from './selecteurs.prevision';

/** Une mission, et tout ce que la liste en dit. */
export interface LigneDuCarnet {
  readonly mission: Mission;
  readonly nom: string;
  /** Jours retenus au planning jusqu'à aujourd'hui inclus ; `null` pour un prospect ou une perdue. */
  readonly joursFaits: number | null;
  readonly joursCommandes: number | null;
  /** `null` hors d'une mission signée : il n'y a rien à produire. */
  readonly reste: Resolution<number> | null;
  readonly echeance: DateISO | null;
  readonly finAnnoncee: FinAnnoncee | null;
  readonly facture: Euros;
  readonly encaisse: Euros;
  readonly resteARentrer: Euros;
  /** Voir `LigneMission.missionsQuiPartagent` : au-delà de 1, montants du client. */
  readonly missionsQuiPartagent: number;
  readonly aFacturer: Euros;
  readonly etat: EtatDeMission;
  /** Ce que vaut `reste`, comme le total du carnet le compte ; `null` quand le reste ne se dit pas. */
  readonly valeurDuReste: Euros | null;
  /** Le dernier jour posé au planning, passé ou à venir : au-delà, la mission est ouverte et vide. */
  readonly dernierJour: DateISO | null;
  /** Les suites de mois où elle a des jours : du premier au dernier jour posé de chacune. */
  readonly suites: readonly SuiteDeJours[];
  /** Ses jours à venir au planning, année par année ; vide hors d'une mission signée. */
  readonly parAnnee: readonly ResteDUneAnnee[];
  /** Ce qui l'attend au planning chez chaque client final, dans l'ordre de `mission.entites`. */
  readonly parClient: readonly { readonly entite: ClientOperationnel; readonly jours: number; readonly valeur: Euros }[];
}

/**
 * Les jours à venir d'une mission dans une année civile, congés retirés.
 *
 * « 229 jours » sans date ni année : le propriétaire ne savait pas si c'était
 * tout 2027, ni si ses congés y étaient encore (28/12). Tout ce qui répond est ici.
 */
export interface ResteDUneAnnee {
  readonly annee: number;
  readonly jours: number;
  readonly valeur: number;
  /** Retirés des jours : la part des congés de Réglages qui n'est pas encore posée. */
  readonly congesAPoser: number;
  /** Déjà absents du planning : des congés posés sur des jours où elle se travaillait. */
  readonly congesPoses: number;
  readonly du: DateISO;
  readonly au: DateISO;
}

export interface SuiteDeJours { readonly du: DateISO; readonly au: DateISO }

export interface EtatDuCarnet {
  readonly aujourdhui: DateISO;
  readonly lignes: readonly LigneDuCarnet[];
  readonly carnet: CarnetSigne;
  readonly visibilite: FinDeVisibilite;
  /** Les douze mois à venir, celui-ci compris. */
  readonly mois: readonly Mois[];
  /** Les jours signés de chacun : `null` (« — ») au-delà de tout contrat. */
  readonly joursSignes: readonly (number | null)[];
  /** Le dernier jour posé d'une mission signée, aujourd'hui ou plus tard ; `null` quand plus rien ne l'est. */
  readonly dernierJour: DateISO | null;
  /** Ce qu'ont facturé les missions closes : une facture partagée entre deux n'y compte qu'une fois. */
  readonly factureDesCloses: Euros;
}

/** Le nom d'une mission dans une liste — comme l'ancienne, le client à défaut. */
export const nomDeMission = (m: Mission): string =>
  m.description || m.clientNom || 'Mission sans description';

/** Au-delà, l'horizon ne s'allonge plus : un contrat jusqu'en 2099 ne doit pas planifier soixante-dix ans. */
const HORIZON_MAX_MOIS = 120;

interface JoursDeMission {
  faits: number;
  valeurFaite: number;
  aVenir: number;
  valeurAVenir: number;
  readonly parMois: Map<Mois, number>;
  /** Le premier et le dernier jour posé de chaque mois qui en a. */
  readonly bornes: Map<Mois, SuiteDeJours>;
  readonly parClient: Map<string, { jours: number; valeur: number }>;
  readonly parAnnee: Map<number, ResteDUneAnnee>;
}

const aucunJour = (): JoursDeMission => ({
  faits: 0, valeurFaite: 0, aVenir: 0, valeurAVenir: 0, parMois: new Map(), bornes: new Map(), parClient: new Map(), parAnnee: new Map()
});

/**
 * Les suites de mois sans trou. Une barre d'un seul tenant, du premier au
 * dernier jour, dirait « rempli » d'une mission suspendue tout un trimestre.
 */
function suitesDe(bornes: ReadonlyMap<Mois, SuiteDeJours>): readonly SuiteDeJours[] {
  const suites: { du: DateISO; au: DateISO }[] = [];
  let attendu: Mois | null = null;
  for (const [mois, b] of [...bornes].sort(([a], [c]) => a.localeCompare(c))) {
    const enCours = suites.at(-1);
    if (enCours !== undefined && mois === attendu) enCours.au = b.au;
    else suites.push({ ...b });
    attendu = decalerMois(mois, 1);
  }
  return suites;
}

/** Le premier mois où une mission signée ou terminée a quelque chose au planning. */
function premierMoisDuPlanning(missions: readonly Mission[], plancher: Mois): Mois | null {
  let premier: string | null = null;
  for (const m of missions) {
    if (m.statut !== 'active' && m.statut !== 'terminee') continue;
    const dates = [
      ...(m.debut === null ? [] : [m.debut]),
      ...m.entites.flatMap((e) => [...e.rythmes.map((r) => r.du), ...Object.keys(e.ajustements)])
    ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    for (const d of dates) if (premier === null || d < premier) premier = d;
  }
  if (premier === null) return null;
  const mois = premier.slice(0, 7) as Mois;
  return mois < plancher ? plancher : mois;
}

/**
 * La part d'un mois à venir qui se travaillera : ses jours ouvrés, moins un
 * douzième des congés de Réglages pas encore posés cette année-là.
 *
 * Le planning ne connaît que les congés POSÉS. Une mission au rythme plein
 * annonçait 254 jours pour une année où l'on en travaille 229 : vingt-cinq
 * jours de vacances vendus au client. La règle est celle du prévu de l'Analyse
 * et du dossier de la banque, qui disaient déjà 229 — un congé posé consomme
 * le nombre de l'année, il ne se retire pas deux fois.
 */
function partTravaillee(faits: Faits): (m: Mois) => number {
  const zone = zoneFeriesDe(faits);
  const poses = new Map<string, number>();
  const posesDuMois = new Map<string, number>();
  for (const c of congesPris(faits, zone)) {
    poses.set(c.date.slice(0, 4), (poses.get(c.date.slice(0, 4)) ?? 0) + c.quotite);
    posesDuMois.set(c.date.slice(0, 7), (posesDuMois.get(c.date.slice(0, 7)) ?? 0) + c.quotite);
  }
  return (m) => {
    // Les congés posés n'en sont plus : dix jours posés en août, et les quinze autres n'en retiraient que 14,4.
    const ouvres = calendrierDuMois(m, [], zone).filter((j) => j.nature === 'ouvrable').length - (posesDuMois.get(m) ?? 0);
    const aPoser = Math.max(0, faits.joursDeReposParAn - (poses.get(m.slice(0, 4)) ?? 0));
    return ouvres <= 0 ? 0 : Math.max(0, 1 - aPoser / 12 / ouvres);
  };
}

/**
 * Les jours de chaque mission, du premier mois de planning à l'horizon : faits
 * (jusqu'à aujourd'hui inclus), valorisés au tarif de leur date, à venir
 * (jusqu'à l'échéance ; douze mois quand il n'y en a pas, pour que la fin
 * lointaine d'une autre mission n'allonge pas celle-ci), congés encore à poser
 * retirés (`partTravaillee`), et par mois — là, le planning tel qu'il est posé.
 *
 * Aujourd'hui compte parmi les jours faits : le planning le dit travaillé, et
 * le compter « à venir » le ferait disparaître du reste le soir venu.
 */
function joursDesMissions(
  faits: Faits, aujourdhui: DateISO, horizon: Mois
): ReadonlyMap<string, JoursDeMission> {
  const parMission = new Map<string, JoursDeMission>();
  const courant = moisDe(aujourdhui);
  const dansDouzeMois = decalerMois(courant, 11);
  const debut = premierMoisDuPlanning(faits.missions, decalerMois(courant, -HORIZON_MAX_MOIS * 2));
  if (debut === null) return parMission;
  const echeances = new Map(faits.missions.map((m) => [m.id, echeanceEnCours(m, aujourdhui)]));
  const travaillee = partTravaillee(faits);

  for (let m = debut; m <= horizon; m = decalerMois(m, 1)) {
    for (const { mission, entite, planning } of planningsDuMois(faits, m)) {
      const acc = parMission.get(mission.id) ?? aucunJour();
      parMission.set(mission.id, acc);
      const echeance = echeances.get(mission.id) ?? null;
      const passes = planning.filter((j) => j.date <= aujourdhui);
      acc.faits += passes.reduce((s, j) => s + j.retenu, 0);
      acc.valeurFaite += previsionDuMois(m, passes, entite.rythmes, mission.tjm).montantRetenu;
      const aVenir = planning
        .filter((j) => j.date > aujourdhui && (echeance === null ? m <= dansDouzeMois : j.date <= echeance));
      // Un volume commandé reste dû en entier : les congés le décalent, ils ne l'entament pas.
      // Le mois en cours non plus : son planning est posé, « 12,7 jours » d'ici au 30 n'y dirait rien.
      const part = aVenir.length === 0 || m === courant || mission.joursCommandes != null ? 1 : travaillee(m);
      const jours = aVenir.reduce((s, j) => s + j.retenu, 0) * part;
      const valeur = previsionDuMois(m, aVenir, entite.rythmes, mission.tjm).montantRetenu * part;
      acc.aVenir += jours;
      acc.valeurAVenir += valeur;
      const travailles = aVenir.filter((j) => j.retenu > 0);
      const du = travailles[0]?.date;
      const au = travailles.at(-1)?.date;
      // `prevu` a déjà perdu le congé : c'est au rythme de la semaine qu'il se mesure.
      const congesPoses = aVenir.reduce((n, j) => n + (j.conge === 0 || j.ferie || j.ajuste ? 0
        : quotitePrevue(j.date, entite.rythmes) - j.prevu), 0);
      const annee = Number(m.slice(0, 4));
      const deja = acc.parAnnee.get(annee);
      // Un mois entier de congés posés n'a plus de jour : il ne date rien, mais ses congés se disent.
      if (du !== undefined && au !== undefined || deja !== undefined) {
        acc.parAnnee.set(annee, {
          annee,
          jours: (deja?.jours ?? 0) + jours,
          valeur: (deja?.valeur ?? 0) + valeur,
          congesAPoser: (deja?.congesAPoser ?? 0) + aVenir.reduce((n, j) => n + j.retenu, 0) * (1 - part),
          congesPoses: (deja?.congesPoses ?? 0) + congesPoses,
          du: [deja?.du, du].filter((d) => d !== undefined).sort()[0] as DateISO,
          au: [deja?.au, au].filter((d) => d !== undefined).sort().at(-1) as DateISO
        });
      }
      const chez = acc.parClient.get(entite.id);
      acc.parClient.set(entite.id, { jours: (chez?.jours ?? 0) + jours, valeur: (chez?.valeur ?? 0) + valeur });
      /* Après l'échéance, un rythme resté trop long n'est plus couvert par rien :
         « planifié jusqu'au » dirait un mois que personne n'a signé. */
      const poses = planning.filter((j) => j.retenu > 0
        && (echeance === null || (mission.reconduction?.dureeMois ?? 0) >= 1 || j.date <= echeance));
      const premier = poses[0];
      const dernier = poses.at(-1);
      if (premier !== undefined && dernier !== undefined) {
        const bornes = acc.bornes.get(m);
        acc.bornes.set(m, {
          du: bornes !== undefined && bornes.du < premier.date ? bornes.du : premier.date,
          au: bornes !== undefined && bornes.au > dernier.date ? bornes.au : dernier.date
        });
      }
      acc.parMois.set(m, (acc.parMois.get(m) ?? 0) + planning.reduce((s, j) => s + j.retenu, 0));
    }
  }
  return parMission;
}

/**
 * L'horizon du calcul : douze mois, la plus lointaine échéance signée, ou la fin
 * du dernier rythme déclaré. Sans lui, un planning posé sur deux ans se dirait
 * « planifié » jusqu'au bout des douze mois, et pas un jour plus loin.
 */
function horizonDu(faits: Faits, aujourdhui: DateISO): Mois {
  const courant = moisDe(aujourdhui);
  let horizon = decalerMois(courant, 11);
  const plafond = decalerMois(courant, HORIZON_MAX_MOIS);
  for (const m of faits.missions) {
    if (!estSignee(m)) continue;
    const bouts = [echeanceEnCours(m, aujourdhui), ...m.entites.flatMap((e) => e.rythmes.map((r) => r.au))];
    for (const e of bouts) {
      if (e === null) continue;
      const mois = moisDe(e);
      if (mois > horizon) horizon = mois > plafond ? plafond : mois;
    }
  }
  return horizon;
}

/**
 * L'état de l'onglet Missions, à la date du jour.
 *
 * Les douze mois commencent au mois COURANT : le carnet regarde devant, et le
 * mois qu'on vit est le premier qu'il faut remplir.
 */
export function etatDuCarnet(faits: Faits, maintenant: Date = new Date()): EtatDuCarnet {
  const aujourdhui = dateDuJour(maintenant);
  const courant = moisDe(aujourdhui);
  const jours = joursDesMissions(faits, aujourdhui, horizonDu(faits, aujourdhui));
  const produits = new Map(lignesDeMission(faits).map((l) => [l.mission.id, l]));

  const lignes = faits.missions.map((mission): LigneDuCarnet => {
    const j = jours.get(mission.id);
    const produit = produits.get(mission.id);
    const facture = produit?.facture ?? euros(0);
    const resteARentrer = produit?.resteARentrer ?? euros(0);
    const signee = estSignee(mission);
    const joursFaits = mission.statut === 'active' || mission.statut === 'terminee' ? j?.faits ?? 0 : null;
    /* Ce qui attend sa facture : le travail fait, valorisé comme le brouillon
       du mois, moins le facturé — sur une mission achevée seulement. */
    const aFacturer = signee && travailAcheve(mission, joursFaits ?? 0, aujourdhui)
      ? euros(Math.max(0, (j?.valeurFaite ?? 0) - facture))
      : euros(0);
    const reste = signee ? resteAProduire(mission, j?.faits ?? 0, j?.aVenir ?? 0, aujourdhui) : null;
    const suites = suitesDe(j?.bornes ?? new Map());
    return {
      mission,
      nom: nomDeMission(mission),
      joursFaits,
      joursCommandes: mission.joursCommandes ?? null,
      reste,
      echeance: echeanceEnCours(mission, aujourdhui),
      finAnnoncee: finAnnoncee(mission, aujourdhui),
      facture,
      encaisse: produit?.encaisse ?? euros(0),
      resteARentrer,
      missionsQuiPartagent: produit?.missionsQuiPartagent ?? 1,
      aFacturer,
      etat: etatDeLaMission(mission, { aujourdhui, aFacturer, facture, resteARentrer }),
      valeurDuReste: reste?.statut !== 'publie' ? null : euros(valeurDuReste(
        { tjm: mission.tjm, auPlanning: { jours: j?.aVenir ?? 0, valeur: j?.valeurAVenir ?? 0 } }, reste.valeur)),
      dernierJour: suites.at(-1)?.au ?? null,
      suites,
      parAnnee: signee ? [...(j?.parAnnee.values() ?? [])].sort((a, b) => a.annee - b.annee) : [],
      parClient: mission.entites.map((entite) => {
        const chez = j?.parClient.get(entite.id);
        return { entite, jours: chez?.jours ?? 0, valeur: euros(chez?.valeur ?? 0) };
      })
    };
  });

  const mois = Array.from({ length: 12 }, (_, i) => decalerMois(courant, i));
  /* Toute mission au planning — signée, ou terminée dans le mois : ce sont
     les jours que l'occupation du même mois compte, et les deux se lisent
     l'une sous l'autre. Un prospect n'a pas de planning (`planningsDuMois` ne
     le lit pas) : il n'y entre jamais. */
  const signesParMois = new Map<Mois, number>();
  for (const j of jours.values()) {
    for (const [mm, n] of j.parMois) signesParMois.set(mm, (signesParMois.get(mm) ?? 0) + n);
  }

  const closes = new Set(faits.missions
    .filter((m) => m.statut === 'terminee' || m.statut === 'perdue').map((m) => m.id));
  const rattachees = rattacherFactures(faits.missions, faits.recettes);

  return {
    aujourdhui,
    lignes,
    dernierJour: lignes
      .flatMap((l) => (l.mission.statut === 'active' && l.dernierJour !== null && l.dernierJour >= aujourdhui ? [l.dernierJour] : []))
      .sort().at(-1) ?? null,
    factureDesCloses: euros(faits.recettes
      .filter((r) => rattachees.get(r.id)?.some((id) => closes.has(id)) === true)
      .reduce<number>((s, r) => s + r.montant, 0)),
    carnet: carnetSigne(lignes.flatMap((l) => (l.reste === null ? [] : [{
      statut: l.mission.statut, nom: l.nom, tjm: l.mission.tjm, reste: l.reste,
      auPlanning: { jours: jours.get(l.mission.id)?.aVenir ?? 0, valeur: jours.get(l.mission.id)?.valeurAVenir ?? 0 }
    }]))),
    visibilite: finDeVisibilite(faits.missions, aujourdhui),
    mois,
    joursSignes: joursSignesDesMois(mois, signesParMois, courtJusquA(faits.missions, aujourdhui))
  };
}

/** Un mois de la carte « Douze mois » : ses jours, et la part des jours ouvrés, congés retirés. */
export interface MoisDuCarnet {
  readonly mois: Mois;
  /** `null` (« — ») au-delà de tout contrat. */
  readonly jours: number | null;
  readonly occupation: number | null;
  /** Aucun planning ce mois-là : les jours sont déduits des factures, et se disent « environ ». */
  readonly estime: boolean;
  /** Parmi ces jours, ceux d'aujourd'hui et d'avant. */
  readonly faits: number;
}

/** Douze mois de suite à partir de `premier`, comme `moisEnChiffres` les compte pour le Planning. */
export function douzeMois(faits: Faits, premier: Mois, aujourdhui: DateISO): readonly MoisDuCarnet[] {
  const jusqua = courtJusquA(faits.missions, aujourdhui);
  const courant = moisDe(aujourdhui);
  /* Le mois en cours a des jours faits et des jours à faire. Déduits des
     factures, faute de planning, ils sont tous faits : une facture les porte. */
  const aFaireCeMois = (): number => planningsDuMois(faits, courant)
    .reduce((s, p) => s + p.planning.reduce((n, j) => n + (j.date > aujourdhui ? j.retenu : 0), 0), 0);
  return Array.from({ length: 12 }, (_, i): MoisDuCarnet => {
    const mois = decalerMois(premier, i);
    const c = moisEnChiffres(faits, mois);
    const rien = mois > courant && c.joursTravailles === 0 && jusqua !== 'toujours' && (jusqua === null || mois > jusqua);
    return {
      mois,
      jours: rien ? null : c.joursTravailles,
      occupation: rien ? null : c.occupation,
      estime: c.source !== 'planning' && c.joursTravailles > 0,
      faits: mois > courant ? 0
        : mois < courant || c.source !== 'planning' ? c.joursTravailles : c.joursTravailles - aFaireCeMois()
    };
  });
}

/** Le calcul écrit sous les mois : du planning de l'année à ce qu'il en reste à produire. */
export interface TotalDeLAnnee {
  readonly annee: number;
  readonly planning: number;
  readonly faits: number;
  readonly congesAPoser: number;
  /** Posés, mais dans aucun reste : au-delà des douze mois d'une mission sans fin, ou après la fin d'une autre. */
  readonly horsCompte: number;
  readonly aProduire: number;
  readonly valeur: number;
}

/**
 * Planning − faits − congés à poser − hors compte = à produire.
 *
 * La carte montrait 254 jours et la fiche 229, sans un mot entre les deux. Le
 * dernier nombre est la somme des fiches, pas un second calcul.
 */
export function totalDeLAnnee(etat: EtatDuCarnet, mois: readonly MoisDuCarnet[]): TotalDeLAnnee {
  const annee = Number(mois[0]?.mois.slice(0, 4));
  const parts = etat.lignes.flatMap((l) => l.parAnnee.filter((a) => a.annee === annee));
  const somme = (f: (a: ResteDUneAnnee) => number): number => parts.reduce((s, a) => s + f(a), 0);
  const planning = mois.reduce((s, m) => s + (m.jours ?? 0), 0);
  const faits = mois.reduce((s, m) => s + m.faits, 0);
  const congesAPoser = somme((a) => a.congesAPoser);
  const aProduire = somme((a) => a.jours);
  return {
    annee, planning, faits, congesAPoser, aProduire, valeur: somme((a) => a.valeur),
    horsCompte: Math.max(0, planning - faits - congesAPoser - aProduire)
  };
}
