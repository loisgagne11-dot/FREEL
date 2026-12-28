/**
 * Ce que tu avais prévu d'encaisser, et d'où vient l'écart (planche
 * `analyse-propositions.html`, validée le 22/12).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE PRÉVU, C'EST TON RYTHME MOINS TES CONGÉS THÉORIQUES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le rythme de chaque mission, au tarif de chaque date, payé à l'échéance de
 * son client. Sans les congés, il promettait une année sans un jour d'arrêt :
 * 101 160 € prévus au jeu d'essai, et un écart de 21 480 € dont la moitié
 * n'était que des vacances (propriétaire, 22/12 : « une somme de jours de
 * congés théorique sur une année qui sera soustraite dans la prévision »).
 *
 * Le nombre est celui de Réglages › Objectifs de l’année (`joursDeReposParAn`), déjà lu par
 * l'objectif du Pilote et le TJM plancher : un second champ aurait fini par
 * dire autre chose. Un douzième par mois, comme `joursVises` ; en PART des
 * jours ouvrés du mois, parce que cinq semaines d'arrêt n'enlèvent que vingt
 * journées à qui travaille quatre jours par semaine.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES CONGÉS THÉORIQUES COUVRENT D'ABORD LES JOURS NON TRAVAILLÉS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un congé posé consomme le nombre de l'année ; ce qui en reste couvre les
 * jours en moins. Seul ce qui dépasse est une cause d'écart. Compter à part
 * « 17 congés pas pris » et « 42 jours en moins » aurait mis deux lignes qui
 * se contredisent : ce sont souvent les mêmes jours, jamais posés au planning.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN JOUR POSÉ SANS RYTHME EST PRÉVU LUI AUSSI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une mission dont les jours sont posés un par un n'a pas de rythme : elle
 * valait zéro ici, 3 769 € prévus au lieu de 91 107 € au jeu d'essai, et tout
 * son travail passait en « factures hors de ton planning » (propriétaire,
 * 28/12 : « ça ne prend pas en compte la mission »). Ces jours ne perdent pas de
 * congés théoriques : on ne les pose pas pendant ses vacances.
 */

import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import { calendrierDuMois } from '../domain/calculs/activite';
import { joursDuMois, joursFeries } from '../domain/calculs/calendrier';
import { planifier, rythmePour } from '../domain/calculs/planification';
import { previsionDuMois } from '../domain/calculs/prevision';
import { partsDe } from '../domain/calculs/tvaEnDedans';
import { type Faits, zoneFeriesDe } from './schema';
import { dateDuJour } from './selecteurs';
import { moisEntre, type RealiseEtEncaisse } from './selecteurs.analyse';
import { brouillonsDeFacture } from './selecteurs.brouillon';
import { echeanceDuTravail, facturesSuivies } from './selecteurs.pipeline';

export type CleCause = 'jours_en_moins' | 'non_facture' | 'jours_en_plus' | 'conges_en_plus' | 'conges_restants' | 'factures';

export interface CauseDEcart {
  readonly cle: CleCause;
  /** `null` : la cause ne se compte pas en jours. */
  readonly jours: number | null;
  readonly montant: Euros;
  /** Les mois TRAVAILLÉS qui pèsent le plus, dans l'ordre du calendrier. */
  readonly mois: readonly Mois[];
}

export interface MoisPrevu {
  readonly mois: Mois;
  /** À encaisser ce mois-là si tout s'était passé comme prévu. */
  readonly prevu: Euros;
  /** Ce mois a encaissé nettement moins que prévu, et pourquoi ; `null` sinon. */
  readonly alerte: { readonly jours: number; readonly enRetard: Euros } | null;
}

/** Ce qu'une mission met dans le prévu de la période, avant tes congés. */
export interface MissionPrevue {
  readonly missionId: string;
  readonly nom: string;
  readonly clientNom: string;
  readonly jours: number;
  readonly montant: Euros;
}

/** Des factures de la période qu'aucun planning n'annonçait. */
export interface TravailSansPlanning {
  readonly clientNom: string;
  /** La mission à compléter ; `null` quand aucune n'est à ce nom. */
  readonly missionId: string | null;
  /** Les mois facturés, dans l'ordre. */
  readonly mois: readonly Mois[];
  readonly factures: number;
  readonly montant: Euros;
}

/** D'où vient le prévu : les missions moins les congés FONT le prévu. */
export interface CompositionDuPrevu {
  /** Le premier et le dernier mois TRAVAILLÉS que la période paie. */
  readonly du: Mois;
  readonly au: Mois;
  /** De la plus grosse à la plus petite. */
  readonly missions: readonly MissionPrevue[];
  readonly conges: { readonly jours: number; readonly montant: Euros };
  readonly sansPlanning: readonly TravailSansPlanning[];
}

export interface PrevuEtEncaisse {
  readonly composition: CompositionDuPrevu;
  readonly mois: readonly MoisPrevu[];
  readonly prevu: Euros;
  /** L'encaissé et ce qui doit encore arriver. */
  readonly projection: Euros;
  readonly ecart: Euros;
  /** À la fin du dernier mois fini ; `null` quand aucun ne l'est, ou que tous le sont. */
  readonly ecartADate: Euros | null;
  readonly causes: readonly CauseDEcart[];
}

/** Aucune formule de paiement ne dépasse trois mois : au-delà, le travail est déjà payé. */
const MOIS_DE_RECUL = 4;
/** Sous 15 % du prévu, l'écart d'un mois est un jour ou deux : le signaler partout ne signalerait rien. */
const PART_SIGNALEE = 0.15;

const reculer = (m: Mois, n: number): Mois =>
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 - n, 1)).toISOString().slice(0, 7) as Mois;

/** Le travail d'un mois : ce que le rythme annonçait, et ce qui en est sorti. */
interface Travail {
  readonly mois: Mois;
  readonly brut: number;
  readonly joursBruts: number;
  /** Les congés théoriques que ce mois porte. */
  readonly repos: number;
  /** Les congés posés sur des jours que le rythme prévoyait. */
  readonly conges: number;
  /** Ce que chaque payeur devait recevoir en facture au rythme, et ce qu'il a reçu. */
  readonly ecarts: ReadonlyMap<string, number>;
  /** Un mois fini que rien n'a facturé, par payeur : il n'arrivera pas tout seul. */
  readonly nonFactures: ReadonlyMap<string, number>;
  readonly paiements: ReadonlyMap<Mois, number>;
  readonly parMission: readonly { readonly missionId: string; readonly paye: Mois; readonly jours: number; readonly brut: number; readonly repos: number }[];
}

function travailDuMois(faits: Faits, m: Mois, formules: Parameters<typeof echeanceDuTravail>[2], courant: Mois): Travail {
  const zone = zoneFeriesDe(faits);
  const feries = new Set<string>(joursFeries(Number(m.slice(0, 4)), zone));
  const poses = Object.fromEntries(faits.conges.map((c) => [c.date, c.quotite]));
  const dates = joursDuMois(m);
  const ouvres = calendrierDuMois(m, [], zone).filter((j) => j.nature === 'ouvrable').length;
  const part = ouvres === 0 ? 0 : Math.min(1, faits.joursDeReposParAn / 12 / ouvres);
  const paiements = new Map<Mois, number>();
  const nets = new Map<string, number>();
  const parMission: Travail['parMission'][number][] = [];
  let brut = 0; let joursBruts = 0; let net = 0; let repos = 0;
  for (const mission of faits.missions) {
    if (mission.statut !== 'active' && mission.statut !== 'terminee') continue;
    /* Le 28, pas le 31 : trente jours après le 31 janvier tombent en mars, et
       la courbe du prévu sautait février pour compter double en mars. */
    const paye = echeanceDuTravail(`${m}-28` as DateISO, mission, formules).slice(0, 7) as Mois;
    for (const entite of mission.entites) {
      const selon = (conges: Readonly<Record<string, number>>) => previsionDuMois(
        m, planifier(dates, { rythmes: entite.rythmes, ajustements: {}, feries, conges }), entite.rythmes, mission.tjm
      );
      const poseSeul = previsionDuMois(m, planifier(dates, { rythmes: [], ajustements: entite.ajustements, feries, conges: {} })
        .map((j) => ({ ...j, prevu: rythmePour(j.date, entite.rythmes) === undefined ? j.retenu : 0 })), entite.rythmes, mission.tjm);
      const auRythme = selon({});
      const sansConge = {
        montantPrevu: auRythme.montantPrevu + poseSeul.montantPrevu, joursPrevus: auRythme.joursPrevus + poseSeul.joursPrevus
      };
      const avecConges = { montantPrevu: selon(poses).montantPrevu + poseSeul.montantPrevu };
      const enRepos = auRythme.montantPrevu * part;
      brut += sansConge.montantPrevu; joursBruts += sansConge.joursPrevus;
      net += avecConges.montantPrevu;
      nets.set(mission.clientNom, (nets.get(mission.clientNom) ?? 0) + avecConges.montantPrevu);
      paiements.set(paye, (paiements.get(paye) ?? 0) + sansConge.montantPrevu - enRepos);
      repos += enRepos;
      if (sansConge.montantPrevu > 0) {
        parMission.push({ missionId: mission.id, paye, jours: sansConge.joursPrevus, brut: sansConge.montantPrevu, repos: enRepos });
      }
    }
  }
  /* La facture émise dit ce qui a été fait ; à défaut, le planning. Un mois à
     neuf journées facturées sur dix-huit planifiées se lisait « comme prévu ». */
  const ecarts = new Map([...nets].map(([c, v]) => [c, -v]));
  const nonFactures = new Map<string, number>();
  for (const b of brouillonsDeFacture(faits, m)) {
    const oublie = b.dejaEmise === null && m < courant;
    ecarts.set(b.clientNom, (ecarts.get(b.clientNom) ?? 0) + b.total + (b.ecart?.montant ?? 0));
    if (oublie) nonFactures.set(b.clientNom, (nonFactures.get(b.clientNom) ?? 0) + b.total);
  }
  return {
    mois: m, brut, joursBruts, repos, parMission,
    conges: brut - net, ecarts, nonFactures, paiements
  };
}

/** Un mois travaillé, une fois ses factures rapprochées de son rythme. */
interface Bilan { readonly mois: Mois; readonly ecart: number; readonly nonFacture: number }

/**
 * Une facture de mai peut couvrir avril : sans la rapprocher, avril se lisait
 * « jamais facturé » et mai « travaillé en plus », deux causes pour une seule
 * mission de cinq semaines. Le surplus d'un payeur solde donc d'abord ses mois
 * restés sans facture ; ce qui n'est pas couvert est du travail en moins.
 */
function rapprocher(travaux: readonly Travail[]): readonly Bilan[] {
  const bilans = travaux.map((t) => ({ mois: t.mois, ecart: [...t.ecarts.values()].reduce((a, b) => a + b, 0), nonFacture: 0 }));
  const payeurs = new Set(travaux.flatMap((t) => [...t.nonFactures.keys()]));
  for (const c of payeurs) {
    let attente: { i: number; reste: number; entame: boolean }[] = [];
    travaux.forEach((t, i) => {
      const oublie = t.nonFactures.get(c) ?? 0;
      if (oublie > 0) { attente.push({ i, reste: oublie, entame: false }); return; }
      let surplus = Math.max(0, t.ecarts.get(c) ?? 0);
      for (const a of attente) {
        const pris = Math.min(surplus, a.reste);
        if (pris <= 0) continue;
        surplus -= pris; a.reste -= pris; a.entame = true;
        (bilans[i] as { ecart: number }).ecart -= pris;
      }
      for (const a of attente.filter((x) => x.entame)) (bilans[a.i] as { ecart: number }).ecart -= a.reste;
      attente = attente.filter((x) => !x.entame);
    });
    for (const a of attente) (bilans[a.i] as { nonFacture: number }).nonFacture += a.reste;
  }
  return bilans;
}

/** Les deux ou trois mois qui font l'essentiel d'une cause, dans l'ordre du temps. */
function pesent<T extends { readonly mois: Mois }>(travaux: readonly T[], poids: (t: T) => number): readonly Mois[] {
  return [...travaux].filter((t) => poids(t) > 0.5).sort((a, b) => poids(b) - poids(a)).slice(0, 3).map((t) => t.mois).sort();
}

const cleDe = (nom: string): string => nom.trim().toLowerCase();

/** Ce que la période met dans le prévu, mission par mission, et ce qui y manque. */
function composer(faits: Faits, travaux: readonly Travail[], premier: Mois, dernier: Mois, enJours: (v: number) => number): CompositionDuPrevu {
  const missions = new Map(faits.missions.map((m) => [m.id, m]));
  const lignes = travaux.flatMap((t) => t.parMission.filter((x) => x.paye >= premier && x.paye <= dernier).map((x) => ({ ...x, mois: t.mois })));
  const parId = new Map<string, { jours: number; montant: number }>();
  for (const l of lignes) {
    const x = parId.get(l.missionId) ?? { jours: 0, montant: 0 };
    parId.set(l.missionId, { jours: x.jours + l.jours, montant: x.montant + l.brut });
  }
  const mois = lignes.map((l) => l.mois).sort();
  const repos = lignes.reduce((t, l) => t + l.repos, 0);
  return {
    du: mois[0] ?? premier, au: mois[mois.length - 1] ?? dernier,
    missions: [...parId].map(([missionId, x]) => {
      const m = missions.get(missionId);
      const clientNom = m?.clientNom ?? '';
      return { missionId, nom: m === undefined || m.description === '' ? clientNom : m.description, clientNom, jours: x.jours, montant: euros(Math.round(x.montant)) };
    }).sort((a, b) => b.montant - a.montant),
    conges: { jours: enJours(repos), montant: euros(Math.round(repos)) },
    sansPlanning: travailSansPlanning(faits, travaux, premier, dernier)
  };
}

/**
 * Les clients qui ont payé la période sans qu'aucun jour ne l'annonce. Une
 * facture du 3 juin pour mai se lit contre mai : le mois d'avant suffit.
 */
function travailSansPlanning(faits: Faits, travaux: readonly Travail[], premier: Mois, dernier: Mois): readonly TravailSansPlanning[] {
  const missions = new Map(faits.missions.map((m) => [m.id, m]));
  const planifies = new Set(travaux.flatMap((t) => t.parMission.flatMap((x) => {
    const m = missions.get(x.missionId);
    if (m === undefined) return [];
    // Une plage peut se facturer à un autre que le payeur de la mission.
    return [m.clientNom, ...m.entites.flatMap((e) => e.rythmes.map((r) => r.facturerA ?? ''))].map((n) => `${t.mois}|${cleDe(n)}`);
  })));
  const oublis = new Map<string, { clientNom: string; mois: Set<Mois>; factures: number; montant: number }>();
  for (const { recette: r, statut } of facturesSuivies(faits)) {
    const paye = r.encaisseeLe?.slice(0, 7);
    if (statut !== 'encaissee' || r.reprise === true || r.montant <= 0 || paye === undefined || paye < premier || paye > dernier) continue;
    const m = (r.moisFacture ?? r.emiseLe?.slice(0, 7) ?? paye) as Mois;
    const cle = cleDe(r.clientNom);
    if (planifies.has(`${m}|${cle}`) || planifies.has(`${reculer(m, 1)}|${cle}`)) continue;
    const x = oublis.get(cle) ?? { clientNom: r.clientNom, mois: new Set<Mois>(), factures: 0, montant: 0 };
    x.mois.add(m); x.factures += 1; x.montant += partsDe(r).ht;
    oublis.set(cle, x);
  }
  return [...oublis].map(([cle, x]) => ({
    clientNom: x.clientNom.trim() === '' ? 'Sans client' : x.clientNom,
    missionId: faits.missions.find((m) => cleDe(m.clientNom) === cle && m.statut !== 'perdue')?.id ?? null,
    mois: [...x.mois].sort(), factures: x.factures, montant: euros(Math.round(x.montant))
  })).sort((a, b) => b.montant - a.montant);
}

/**
 * Le prévu des mois de `r`, son écart avec l'encaissé projeté, et les causes de
 * cet écart. Leur somme EST l'écart : ce que les jours n'expliquent pas — une
 * facture hors planning, un avoir, un paiement passé d'une année à l'autre —
 * reste une ligne, jamais un reste caché.
 *
 * `null` sans jour ni facture à expliquer sur la période ; un prévu à zéro, sans
 * causes, quand des factures y sont payées sans planning.
 */
export function prevuEtEncaisse(faits: Faits, r: RealiseEtEncaisse, maintenant: Date = new Date()): PrevuEtEncaisse | null {
  const premier = r.mois[0]?.mois;
  const dernier = r.mois[r.mois.length - 1]?.mois;
  if (premier === undefined || dernier === undefined) return null;
  const courant = r.moisCourant;
  const formules = new Map(faits.clients.map((c) => [c.nom, c.delaiPaiement]));
  const travaux = moisEntre(reculer(premier, MOIS_DE_RECUL), dernier).map((m) => travailDuMois(faits, m, formules, courant));
  const bilans = rapprocher(travaux);
  const prevuDe = (m: Mois): number => travaux.reduce((t, x) => t + (x.paiements.get(m) ?? 0), 0);
  const prevu = r.mois.reduce((t, m) => t + prevuDe(m.mois), 0);
  if (prevu <= 0) {
    /* Rien de prévu, mais des factures payées : sans prévu il n'y a pas d'écart,
       et c'est justement là qu'il faut dire quelle mission n'a pas ses jours. */
    const composition = composer(faits, travaux, premier, dernier, () => 0);
    return composition.sansPlanning.length === 0 ? null
      : { composition, mois: [], prevu: euros(0), projection: euros(0), ecart: euros(0), causes: [], ecartADate: null };
  }
  const projection = r.mois.reduce((t, m) => t + m.encaisse + m.attendu, 0);

  /* La part d'un mois travaillé qui se paie dans la période : deux clients,
     deux délais, et novembre se paie pour moitié en décembre. */
  const lus = travaux.flatMap((t, i) => {
    const tout = [...t.paiements.values()].reduce((a, b) => a + b, 0);
    const ici = [...t.paiements].reduce((a, [m, v]) => a + (m >= premier && m <= dernier ? v : 0), 0);
    const b = bilans[i];
    if (tout <= 0 || ici <= 0 || b === undefined) return [];
    const k = ici / tout;
    return [{
      mois: t.mois, brut: t.brut * k, jours: t.joursBruts * k, repos: t.repos * k, conges: t.conges * k,
      ecart: b.ecart * k, nonFacture: b.nonFacture * k
    }];
  });
  const somme = (f: (t: typeof lus[number]) => number): number => lus.reduce((s, t) => s + f(t), 0);
  const tarif = somme((t) => t.brut) / somme((t) => t.jours);
  const enJours = (montant: number): number => Math.round((Math.abs(montant) / tarif) * 2) / 2;
  const enPlus = somme((t) => Math.max(0, t.ecart));
  const enMoins = somme((t) => Math.max(0, -t.ecart));
  const repos = somme((t) => t.repos);
  const conges = somme((t) => t.conges);
  const disponibles = Math.max(0, repos - conges);
  const couverts = Math.min(disponibles, enMoins);
  const ecart = Math.round(projection) - Math.round(prevu);
  const enCompte = (cle: CleCause, montant: number, mois: readonly Mois[]): CauseDEcart =>
    ({ cle, jours: enJours(montant), montant: euros(Math.round(montant)), mois });
  const lignes = [
    enCompte('jours_en_moins', couverts - enMoins, pesent(lus, (t) => -t.ecart)),
    enCompte('non_facture', -somme((t) => t.nonFacture), pesent(lus, (t) => t.nonFacture)),
    enCompte('jours_en_plus', enPlus, pesent(lus, (t) => t.ecart)),
    enCompte('conges_en_plus', Math.min(0, repos - conges), pesent(lus, (t) => t.conges)),
    enCompte('conges_restants', disponibles - couverts, [])
  ];
  const reste = ecart - lignes.reduce((s, c) => s + c.montant, 0);
  const causes = [...lignes, { cle: 'factures' as const, jours: null, montant: euros(reste), mois: [] }]
    .filter((c) => Math.abs(c.montant) > 2)
    .sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));

  /* Le repère d'un mois se lit sur le TRAVAIL qu'il devait payer, pas sur le
     reçu : une facture payée le 28 au lieu du 2 déplaçait un trou d'un mois à
     l'autre, sans qu'il ne manque rien. */
  const jour = dateDuJour(maintenant);
  const retards = facturesSuivies(faits, maintenant).filter((f) => f.statut === 'en_retard' && f.echeanceLe !== null && f.echeanceLe < jour);
  const mois = r.mois.map((m): MoisPrevu => {
    const p = prevuDe(m.mois);
    const manque = travaux.reduce((t, x, i) => {
      const v = x.paiements.get(m.mois) ?? 0;
      const b = bilans[i];
      if (v <= 0 || b === undefined) return t;
      const tout = [...x.paiements.values()].reduce((a, y) => a + y, 0);
      return t + (v / tout) * (x.conges + b.nonFacture - b.ecart - x.repos);
    }, 0);
    const enRetard = retards.filter((f) => f.echeanceLe?.startsWith(m.mois)).reduce((t, f) => t + f.recette.montant, 0);
    const jours = manque > p * PART_SIGNALEE ? enJours(manque) : 0;
    return {
      mois: m.mois, prevu: euros(p),
      alerte: m.mois > courant || (jours === 0 && enRetard === 0) ? null : { jours, enRetard: euros(enRetard) }
    };
  });
  const finis = r.mois.filter((m) => m.mois < courant);
  return {
    composition: composer(faits, travaux, premier, dernier, enJours),
    mois, prevu: euros(prevu), projection: euros(projection), ecart: euros(ecart), causes,
    ecartADate: finis.length === 0 || finis.length === r.mois.length ? null
      : euros(finis.reduce((t, m) => t + m.encaisse - prevuDe(m.mois), 0))
  };
}
