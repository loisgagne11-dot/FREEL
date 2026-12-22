/**
 * La Trésorerie à douze mois (lot 49) : ce que le compte a fait, ce qu'il
 * fera, et les seuils de l'année. Chargé avec l'écran, jamais au premier
 * rendu.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SEULE PROJECTION, LUE DE TROIS FAÇONS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les mois à venir viennent tous de `etatProjection` — le versement tenable,
 * le disponible, le solde prévu, ce qui entre et ce qui sort. La vue « douze
 * mois », la vue « année » et les deux « et si » la lisent ; aucune n'en
 * refait une. Un « et si » ne la recopie pas non plus : il change les FAITS
 * qu'elle lit (`faitsDuScenario`), en mémoire, et elle refait le même calcul.
 */

import { cfeAuDouzieme, cfeDueSansReference } from './selecteurs.cfe';
import { type DateISO, type Euros, type Mois, type Resolution, euros } from '../domain/types';
import { type NatureDette, type VentilationProvisions, estPayee } from '../domain/calculs/provisions';
import type { ResultatTresorerie } from '../domain/calculs/tresorerie';
import type { SortieDeCharge } from '../domain/calculs/sortiesDeCharges';
import { decalerMois } from '../domain/calculs/periode';
import { versementRestantDuMois } from '../domain/calculs/projectionSolde';
import { type Franchissement, franchissementPrevu } from '../domain/calculs/allure';
import {
  type FranchissementPipeline, franchissementParLePipeline, joursAPoserSousLeSeuil, joursFacturablesAvantSeuil,
  tarifDuCompte
} from '../domain/calculs/seuilsPipeline';
import { plafondMicro } from '../domain/bareme/plafonds';
import type { Faits, Mission } from './schema';
import { estATraiter } from '../domain/calculs/banque.etat';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import { caEncaisseAnnee, dateDuJour, echeancesDuComptePro, moisCourant, recettesEncaissees, solde, tvaDesDepensesPayees, vlAu } from './selecteurs';
import { etatPilote } from './selecteurs.pilote';
import { impotAMettreDeCote, remunerationDuMois } from './selecteurs.flux';
import { moisDeclares } from '../domain/calculs/declarations.declarees';
import { type EtatProjection, type EtatSeuils, depensesPayeesDuMois, etatArgent, etatProjection } from './selecteurs.argent';
import { encaissementsAttendusDetailles, finDuMoisISO } from './selecteurs.pipeline';
import { tarifDesContrats } from './selecteurs.activite';
import { facturesSuivies } from './selecteurs.suivi';

/* ─────────────────────────────────────────────────────────────────────────
   Les « et si » : des faits changés en mémoire, jamais enregistrés
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Un « et si » de l'écran. ÉTAT D'ÉCRAN, jamais un fait : rien de ceci n'est
 * persisté, et quitter l'écran le remet à zéro.
 */
export interface ScenarioTresorerie {
  /** Compter les prospects comme signés — en entier. */
  readonly prospects: boolean;
  /** Arrêter une mission signée à une date : son planning d'après disparaît. */
  readonly arret: { readonly missionId: string; readonly le: DateISO } | null;
}

export const SANS_SCENARIO: ScenarioTresorerie = { prospects: false, arret: null };

export const scenarioActif = (s: ScenarioTresorerie): boolean => s.prospects || s.arret !== null;

/**
 * Les faits tels que le « et si » les suppose.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN PROSPECT COMPTE EN ENTIER, OU PAS DU TOUT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Si signé » : le prospect devient une mission signée, son planning entre
 * au pipeline tel qu'il est. Pas pondéré par sa probabilité — 40 % d'une
 * mission de 12 000 € n'arrive jamais sur un compte : ce sont 12 000 € ou
 * rien. Un montant pondéré ferait dessiner une courbe qu'aucun avenir ne
 * suivra.
 *
 * L'arrêt coupe les plages de rythme et les journées ajustées après la date —
 * c'est le planning qui fait le pipeline, pas la date de fin de la fiche. Les
 * factures déjà émises restent : elles sont parties.
 */
export function faitsDuScenario(faits: Faits, s: ScenarioTresorerie): Faits {
  if (!scenarioActif(s)) return faits;
  const arreter = (m: Mission, le: DateISO): Mission => ({
    ...m,
    fin: m.fin === null || m.fin > le ? le : m.fin,
    entites: m.entites.map((e) => ({
      ...e,
      rythmes: e.rythmes.filter((r) => r.du <= le).map((r) => (r.au > le ? { ...r, au: le } : r)),
      ajustements: Object.fromEntries(Object.entries(e.ajustements).filter(([d]) => d <= le))
    }))
  });
  return {
    ...faits,
    missions: faits.missions.map((m) => {
      const signee = s.prospects && m.statut === 'prospect' ? { ...m, statut: 'active' as const } : m;
      return s.arret !== null && s.arret.missionId === m.id ? arreter(signee, s.arret.le) : signee;
    })
  };
}

/** Les missions qu'un « et si » peut arrêter : signées et pas finies. */
export function missionsArretables(faits: Faits, aujourdhui: DateISO): readonly Mission[] {
  return faits.missions.filter((m) => m.statut === 'active' && (m.fin === null || m.fin > aujourdhui));
}

/* ─────────────────────────────────────────────────────────────────────────
   Le passé : le disponible d'une fin de mois, reconstitué depuis les faits
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Les faits tels qu'ils étaient connus le soir de `d`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE DISPONIBLE D'UN MOIS PASSÉ SE RECALCULE, IL NE SE STOCKE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le solde d'une fin de mois est un fait (`soldeAuDernierJourDe`). Le dû de
 * ce jour-là aussi, à condition de ne lire que ce qui existait : un
 * encaissement d'après n'était pas encaissé, une échéance payée après ne
 * l'était pas, une déclaration faite après n'était pas faite. La même règle
 * du dû, appliquée à ces faits-là, donne le dû de ce soir-là — et le
 * disponible qu'on lisait. Aucun nombre n'est gardé de mois en mois : il
 * aurait cessé d'être juste à la première facture corrigée.
 *
 * Ce que les faits ne datent pas reste tel qu'aujourd'hui : une déclaration
 * sans date est réputée faite, une échéance compte dès sa date — ou dès la
 * déclaration qui l'a appelée. C'est dit dans l'aide de la courbe.
 */
export function faitsAu(faits: Faits, d: DateISO): Faits {
  const apres = (x: DateISO | null | undefined): boolean => x != null && x > d;
  const declarees = faits.periodesDeclarees.filter((p) => !apres(p.declareeLe));
  const moisDeclares = new Set(declarees.filter((p) => p.nature === 'urssaf').map((p) => p.periode));
  const appelee = (periode: string | null | undefined): boolean => typeof periode === 'string'
    && (/T\d$/u.test(periode)
      ? [0, 1, 2].every((k) => moisDeclares.has(
        `${periode.slice(0, 4)}-${String((Number(periode.slice(6)) - 1) * 3 + 1 + k).padStart(2, '0')}`))
      : moisDeclares.has(periode));
  return {
    ...faits,
    recettes: faits.recettes
      .filter((r) => !(apres(r.emiseLe) && (r.encaisseeLe === null || apres(r.encaisseeLe))))
      .map((r) => (apres(r.encaisseeLe) ? { ...r, encaisseeLe: null, modeReglement: null } : r)),
    depenses: faits.depenses.map((x) => (apres(x.payeeLe) ? { ...x, payeeLe: null } : x)),
    echeances: faits.echeances
      .filter((e) => !apres(e.echeanceLe) || (e.payeeLe !== null && !apres(e.payeeLe)) || appelee(e.periode))
      .map((e) => (apres(e.payeeLe) ? { ...e, payeeLe: null, montantPaye: null } : e)),
    periodesDeclarees: declarees,
    mouvementsBancaires: faits.mouvementsBancaires.filter((m) => !apres(m.date))
  };
}

/** Midi le jour dit, à l'heure de la personne : `moisCourant` lit l'heure locale. */
const midi = (d: DateISO): Date => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), 12);

/**
 * Le disponible et le solde à la fin d'un mois passé, ou `null` quand le mois
 * s'achève avant le solde de départ : rien n'y est connu.
 */
function finDeMoisConstatee(faits: Faits, m: Mois): { readonly disponible: Euros; readonly solde: Euros } | null {
  const fin = finDuMoisISO(m);
  if (faits.soldeInitialAu !== null && fin <= faits.soldeInitialAu) return null;
  const alors = faitsAu(faits, fin);
  const t = etatPilote(alors, alors.echeances, midi(fin)).tresorerie;
  return { disponible: t.dispo, solde: t.solde };
}

/* ─────────────────────────────────────────────────────────────────────────
   Un mois de trésorerie, constaté ou prévu
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Une part d'un mois : ce qui est ARRIVÉ (écrit au relevé, aux factures, aux
 * échéances payées) ou ce qui est ATTENDU (la projection).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES CHARGES DE L'ACTIVITÉ NE COMPTENT JAMAIS « POUR TOI »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les barres de sorties additionnaient le versé (ou le versement tenable)
 * aux cotisations et aux dépenses : chaque mois portait « d'énormes
 * dépenses » qui n'étaient que le salaire qu'on se verse — une décision, pas
 * un coût de l'activité. `chargesActivite` n'en porte que les coûts :
 * URSSAF, impôt (payé ou mis de côté), TVA, CFE, dépenses, autres débits.
 * `pourToi` reste à part : la courbe du disponible le retire, le détail le dit.
 */
export interface PartDuMois {
  /** Ce qui entre sur le compte, TVA comprise chez un redevable. */
  readonly entrees: Euros;
  /** Dont les factures échues et impayées, ramenées au mois courant : en retard, pas attendues. */
  readonly enRetard: Euros;
  /** Le dû qui quitte le compte, ligne par ligne. */
  readonly charges: readonly SortieDeCharge[];
  readonly depenses: Euros;
  /** La part d'impôt des virements vers le compte personnel : mise de côté. */
  readonly impotMisDeCote: Euros;
  /** Les débits du relevé de motif « autre ». */
  readonly autresSorties: Euros;
  /** Charges + dépenses + impôt mis de côté + autres débits — jamais `pourToi`. */
  readonly chargesActivite: Euros;
  readonly pourToi: Euros;
  /**
   * Les débits du relevé que personne n'a classés, à côté des totaux et jamais
   * dedans : on ignore encore s'ils doublent une échéance ou une dépense déjà
   * comptée (en-tête de `solde.ts`). Les taire faisait lire « Rien n'est
   * sorti » sur un mois dont le relevé portait trois prélèvements.
   */
  readonly aClasser: { readonly nombre: number; readonly montant: Euros };
}

export interface MoisDeTresorerie {
  readonly mois: Mois;
  /** `constate` : un mois clos, lu dans les faits ; `prevu` : la projection. */
  readonly nature: 'constate' | 'prevu';
  /**
   * Ce qui entre sur le compte : encaissé (constaté) ou attendu (prévu), TVA
   * comprise chez un redevable (lot 50). Hors taxes, un mois qui reversait sa
   * TVA à la CA3 se lisait plus pauvre que le relevé, et le solde prévu
   * baissait d'une TVA qu'aucune entrée n'avait apportée.
   */
  readonly entrees: Euros;
  /** Prévu : la part des factures émises, à leur échéance, TVA comprise — de l'attendu seul, même au mois courant. */
  readonly entreesFactures: Euros;
  /** Prévu : la part du planning signé, au délai de paiement du client, TVA comprise. */
  readonly entreesPlanning: Euros;
  /** Le dû qui quitte le compte ce mois-ci, ligne par ligne. */
  readonly charges: readonly SortieDeCharge[];
  /** Ce qui sort pour toi : versé (constaté), versement tenable (prévu), les deux au mois courant. */
  readonly pourToi: Euros;
  /**
   * Dépenses payées (constaté), moyenne d’un mois ordinaire, douze mois entiers
   * au plus (prévu, voir `moisDUnMoisOrdinaire`) ; au mois courant, le payé
   * plus ce qui reste de la moyenne (`depensesRestantesDuMois`).
   */
  readonly depenses: Euros;
  /** Constaté : les autres débits du relevé (mis de côté pour l'impôt, autre). */
  readonly autres: Euros;
  /**
   * Tout ce qui quitte le compte, versement à soi compris : la balance du
   * rapport, le tableau et « Net du mois » la lisent. Le graphe des flux, non
   * (voir `chargesActivite`).
   */
  readonly sorties: Euros;
  /** Ce qui est arrivé : le mois clos en entier, le mois courant jusqu'à ce jour ; `null` pour un mois à venir. */
  readonly arrive: PartDuMois | null;
  /** Ce qui est attendu : la projection ; `null` pour un mois clos. */
  readonly attendu: PartDuMois | null;
  /**
   * Les sorties que le graphe dessine : arrivé et attendu, sans « pour toi ».
   * Chaque mois, mois courant compris : `sorties − pourToi`.
   */
  readonly chargesActivite: Euros;
  /** Le disponible à la fin du mois — versement tenable pris, pour un mois prévu. `null` : inconnu. */
  readonly disponible: Euros | null;
  /** Prévu : le disponible sans rien te verser. */
  readonly disponibleSansVersement: Euros | null;
  /** Le solde du compte à la fin du mois. */
  readonly solde: Euros | null;
}

const somme = (xs: readonly number[]): Euros => euros(xs.reduce((t, x) => t + x, 0));

/**
 * Ce que les faits ont écrit d'un mois, sans son disponible de fin de mois :
 * le mois courant le lit aussi, et reconstituer un disponible (`faitsAu`,
 * `etatPilote`) pour un mois pas fini ne servirait à rien.
 */
function arriveDuMois(faits: Faits, m: Mois): PartDuMois {
  const dans = (d: DateISO | null | undefined): boolean => d != null && d.startsWith(m);
  // La TVA encaissée avec : le solde la compte (`soldeDerive`), l'entrée aussi.
  const entrees = somme(recettesEncaissees(faits).filter((r) => dans(r.encaisseeLe)).map((r) => r.montant + (r.tva ?? 0)));
  const charges: SortieDeCharge[] = echeancesDuComptePro(faits)
    .filter((e) => estPayee(e) && dans(e.payeeLe))
    .map((e) => ({
      nature: e.nature, le: e.payeeLe as DateISO, montant: e.montantPaye ?? e.montant, origine: 'du'
    }));
  const depenses = depensesPayeesDuMois(faits, m);
  const enAttente = faits.mouvementsBancaires.filter((mv) => estATraiter(mv) && dans(mv.date) && mv.montant < 0);
  const duMois = faits.mouvementsBancaires.filter((mv) => !mv.ignoree && dans(mv.date) && mv.montant < 0);
  const impotMisDeCote = somme(duMois.map((mv) => partsDuVirement(mv).impot));
  const autresSorties = somme(duMois.filter((mv) => mv.sansContrepartie === 'autre').map((mv) => -mv.montant));
  return {
    entrees,
    enRetard: euros(0),
    charges,
    depenses,
    impotMisDeCote,
    autresSorties,
    chargesActivite: somme([...charges.map((c) => c.montant), depenses, impotMisDeCote, autresSorties]),
    pourToi: remunerationDuMois(faits, m),
    aClasser: { nombre: enAttente.length, montant: somme(enAttente.map((mv) => -mv.montant)) }
  };
}

/** Un mois clos, tel que les faits le disent. */
export function moisConstate(faits: Faits, m: Mois): MoisDeTresorerie {
  const a = arriveDuMois(faits, m);
  const autres = euros(a.impotMisDeCote + a.autresSorties);
  const fin = finDeMoisConstatee(faits, m);
  return {
    mois: m,
    nature: 'constate',
    entrees: a.entrees,
    entreesFactures: euros(0),
    entreesPlanning: euros(0),
    charges: a.charges,
    pourToi: a.pourToi,
    depenses: a.depenses,
    autres,
    sorties: somme([...a.charges.map((c) => c.montant), a.pourToi, a.depenses, autres]),
    arrive: a,
    attendu: null,
    chargesActivite: a.chargesActivite,
    disponible: fin?.disponible ?? null,
    disponibleSansVersement: null,
    solde: fin?.solde ?? null
  };
}

/**
 * Les douze mois de la projection, lus mois par mois. Le premier est le mois
 * courant : il porte aussi ce qui est déjà arrivé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MOIS COURANT : ARRIVÉ + ATTENDU, SANS RIEN COMPTER DEUX FOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La projection part du disponible d'aujourd'hui : ses entrées et ses
 * échéances du mois courant ne sont que ce qui reste à venir — l'encaissé et
 * le payé sont déjà au solde. Le 14 décembre, le graphe ne montrait donc de
 * décembre que la fin, et le lisait comme un mois entier.
 *
 * Les dépenses suivent la même règle, prise à la projection elle-même : un
 * mois ordinaire à 300 € dont 250 € sont déjà sortis en attend 50, pas 300
 * (`depensesRestantesDuMois`). L'attendu dessiné et ce que retire la courbe
 * du disponible sont donc le même nombre, `m.depenses` — aucun `max` ici.
 *
 * Les totaux du mois courant (`entrees`, `sorties`, `depenses`, `autres`,
 * `pourToi`, `charges`) additionnent l'arrivé et l'attendu : le tableau écrivait en
 * sorties de décembre l'attendu seul, plus la moyenne entière des dépenses —
 * le payé du mois manquait d'un côté et comptait deux fois de l'autre.
 */
function moisPrevus(faits: Faits, p: EtatProjection, maintenant: Date): readonly MoisDeTresorerie[] {
  const v = p.projection.versementMensuel;
  const m0 = moisCourant(maintenant);
  const dejaArrive = arriveDuMois(faits, m0);
  // Une seule règle du retard, celle du facturier : une facture `en_retard`
  // est échue, et la projection la ramène au mois courant.
  const enRetard = somme(facturesSuivies(faits, maintenant)
    .filter((f) => f.statut === 'en_retard')
    .map((f) => f.recette.montant + (f.recette.tvaCollectee ?? 0)));
  return p.projection.mois.map((m, i) => {
    const charges = p.sorties[i] ?? [];
    const courant = m.mois === m0;
    const attendu: PartDuMois = {
      entrees: euros(m.encaissements + m.tva),
      enRetard: courant ? enRetard : euros(0),
      charges,
      depenses: m.depenses,
      impotMisDeCote: euros(0),
      autresSorties: euros(0),
      chargesActivite: somme([m.chargesPayees, m.depenses]),
      // Le mois courant n'attend que le reste du tenable : le versé est
      // « arrivé », et la projection l'a déjà retiré du départ.
      pourToi: courant ? versementRestantDuMois(v, dejaArrive.pourToi) : v,
      aClasser: { nombre: 0, montant: euros(0) }
    };
    const arrive = courant ? dejaArrive : null;
    const autres = arrive === null ? euros(0) : euros(arrive.impotMisDeCote + arrive.autresSorties);
    const pourToi = euros(attendu.pourToi + (arrive?.pourToi ?? 0));
    const chargesActivite = euros(attendu.chargesActivite + (arrive?.chargesActivite ?? 0));
    return {
      mois: m.mois,
      nature: 'prevu',
      // Même base que `sorties` : le tableau les écrit côte à côte. L'attendu
      // seul laissait juin à 1 200 € d'entrées quand 4 160 étaient déjà
      // arrivés, en face de sorties qui, elles, les comptaient.
      entrees: euros(attendu.entrees + (arrive?.entrees ?? 0)),
      entreesFactures: p.attendus[i]?.factures ?? euros(0),
      entreesPlanning: p.attendus[i]?.planning ?? euros(0),
      charges: arrive === null ? charges : [...arrive.charges, ...charges],
      pourToi,
      depenses: euros(m.depenses + (arrive?.depenses ?? 0)),
      autres,
      sorties: euros(chargesActivite + pourToi),
      arrive,
      attendu,
      chargesActivite,
      disponible: m.avecVersement,
      disponibleSansVersement: m.sansVersement,
      solde: m.solde
    };
  });
}

/* ─────────────────────────────────────────────────────────────────────────
   Les douze mois à venir — la vue par défaut
   ───────────────────────────────────────────────────────────────────────── */

/** Combien de mois constatés précèdent aujourd'hui, pour le contexte (maquette). */
export const MOIS_CONSTATES = 3;

export interface ResumeDeProjection {
  readonly versementTenable: Euros;
  readonly moisContraignant: Mois | null;
  readonly pointBas: { readonly mois: Mois; readonly montant: Euros } | null;
  /** Le disponible de chaque mois prévu, ce versement pris chaque mois. */
  readonly disponibles: readonly Euros[];
}

/**
 * Une ligne de « Ce qui est dû » : une charge telle qu'on la paie — l'URSSAF
 * et la formation ensemble, puisqu'elles partent ensemble.
 */
export interface LigneDuDu {
  readonly cle: 'urssaf' | 'impot' | 'tva' | 'cfe';
  readonly natures: readonly NatureDette[];
  readonly montant: Euros;
  /** Le prochain jour où une part en sort ; `null` quand rien n'est daté. */
  readonly prochaine: DateISO | null;
  /** Le jour de `prochaine` est inconnu : seul son mois se dit. */
  readonly jourInconnu: boolean;
  /** URSSAF : le premier mois encaissé et pas encore déclaré. */
  readonly depuis: Mois | null;
  /** Impôt : payé avec l'URSSAF (versement libératoire au mois courant). */
  readonly avecUrssaf: boolean;
  /** TVA : une part vient d'un achat autoliquidé. */
  readonly autoliquidee: boolean;
  /** CFE : les douzièmes de l'avis de l'an passé mis de côté (◇), `null` sans provision au douzième. */
  readonly douziemesCfe: number | null;
  /** CFE : due cette année, sans avis de l'an passé pour la provisionner. */
  readonly cfeDueSansReference: boolean;
}

export interface TresorerieDouzeMois extends ResumeDeProjection {
  readonly aujourdhui: DateISO;
  readonly moisCourant: Mois;
  readonly disponible: Euros;
  readonly solde: Euros;
  readonly reserve: Euros;
  /** Le solde d'aujourd'hui découpé — dû, disponible, réserve, à te verser : celui du Pilote. */
  readonly tresorerie: ResultatTresorerie;
  /** Le foyer fiscal incomplet au barème : ce qui manque, ou `null` (voir `EtatPilote`). */
  readonly foyerIncomplet: readonly string[] | null;
  /** Ce qu'on s'est versé ce mois-ci, lu au relevé. */
  readonly verseCeMois: Euros;
  /** Trois mois constatés, puis le mois courant et les onze suivants, prévus. */
  readonly mois: readonly MoisDeTresorerie[];
  readonly depensesMensuelles: Euros | null;
  readonly tauxDeCharges: number | null;
  /**
   * Ce que le dû prend en plus du taux sur les douze mois (lot 50) : l'impôt
   * sur le revenu au barème, la TVA d'un redevable. L'hypothèse « le dû grandit
   * de 15 % » les tairait sinon.
   */
  readonly impotAVenir: Euros;
  readonly tvaAVenir: Euros;
  /** Voir `EtatProjection.passageTvaPrevu` : une hypothèse, que « Voir en tableau » dit. */
  readonly passageTvaPrevu: Mois | null;
  /** Le dernier mois prévu, dans les deux scénarios — « Dans un an : … ». */
  readonly dansUnAn: { readonly sansVersement: Euros; readonly avecVersement: Euros; readonly verseCumule: Euros } | null;
  /** Ce qui est dû, par charge, avec ses dates — dans l'ordre de la maquette. */
  readonly du: readonly LigneDuDu[];
  /** Dont l'impôt à mettre de côté sur le compte personnel ; `null` sous versement libératoire. */
  readonly impotAMettreDeCote: Euros | null;
}

const resume = (p: EtatProjection): ResumeDeProjection => ({
  versementTenable: p.projection.versementMensuel,
  moisContraignant: p.projection.moisContraignant,
  pointBas: p.projection.pointBas,
  disponibles: p.projection.mois.map((m) => m.avecVersement)
});

export function tresorerieDouzeMois(faits: Faits, maintenant: Date = new Date()): TresorerieDouzeMois {
  const m0 = moisCourant(maintenant);
  const p = etatProjection(faits, maintenant);
  const pilote = etatPilote(faits, faits.echeances, maintenant);
  const constates = Array.from({ length: MOIS_CONSTATES }, (_, i) => moisConstate(faits, decalerMois(m0, i - MOIS_CONSTATES)));
  const dernier = p.projection.mois[p.projection.mois.length - 1];
  return {
    ...resume(p),
    aujourdhui: dateDuJour(maintenant),
    moisCourant: m0,
    disponible: p.projection.depart,
    solde: p.solde,
    reserve: faits.reserve,
    tresorerie: pilote.tresorerie,
    foyerIncomplet: pilote.foyerIncomplet,
    verseCeMois: remunerationDuMois(faits, m0),
    mois: [...constates, ...moisPrevus(faits, p, maintenant)],
    depensesMensuelles: p.depensesMensuelles,
    tauxDeCharges: p.tauxDeCharges,
    impotAVenir: somme(p.projection.mois.map((m) => m.impot)),
    tvaAVenir: somme(p.projection.mois.map((m) => m.tva)),
    passageTvaPrevu: p.passageTvaPrevu,
    dansUnAn: dernier === undefined ? null : {
      sansVersement: dernier.sansVersement, avecVersement: dernier.avecVersement, verseCumule: dernier.verseCumule
    },
    du: lignesDuDu(faits, p, pilote.provisionsParNature, maintenant),
    impotAMettreDeCote: impotAMettreDeCote(pilote)
  };
}

/**
 * La même projection, sur les faits d'un « et si » — `null` sans « et si ».
 * Séparée de `tresorerieDouzeMois` : basculer un « et si » ne refait pas le
 * passé ni le dû, qui n'en dépendent pas.
 */
export function projectionDuScenario(
  faits: Faits, scenario: ScenarioTresorerie, maintenant: Date = new Date()
): ResumeDeProjection | null {
  return scenarioActif(scenario) ? resume(etatProjection(faitsDuScenario(faits, scenario), maintenant)) : null;
}

/**
 * Les quatre lignes de « Ce qui est dû », chacune avec ce qui la date. Les
 * montants viennent de la ventilation du dû (`provisionsParNature`), les dates
 * du même dû posé à ses échéances : la ligne et la marche du solde prévu
 * lisent le même calcul.
 */
function lignesDuDu(
  faits: Faits, p: EtatProjection, parNature: VentilationProvisions, maintenant: Date
): readonly LigneDuDu[] {
  const declares = new Set(moisDeclares(faits.periodesDeclarees, faits.echeances));
  const nonDeclares = recettesEncaissees(faits)
    .map((r) => r.encaisseeLe.slice(0, 7) as Mois)
    .filter((m) => !declares.has(m))
    .sort();
  const ligne = (cle: LigneDuDu['cle'], natures: readonly NatureDette[]): LigneDuDu => {
    const datees = p.duDate.filter((s) => natures.includes(s.nature)).sort((a, b) => (a.le < b.le ? -1 : a.le > b.le ? 1 : 0));
    const dates = datees.map((s) => s.le);
    return {
      cle,
      natures,
      montant: somme(natures.map((n) => parNature[n])),
      /* La plus proche, en retard comprise : un trimestre dont la limite est
         passée presse plus que le suivant. Le jeu d'essai l'a montré — le
         troisième trimestre, non déclaré au 15 décembre, se cachait derrière
         « à payer le 1ᵉʳ février ». */
      prochaine: dates[0] ?? null,
      jourInconnu: datees[0]?.jourInconnu === true,
      depuis: cle === 'urssaf' ? nonDeclares[0] ?? null : null,
      avecUrssaf: cle === 'impot' && vlAu(faits, moisCourant(maintenant)),
      autoliquidee: cle === 'tva' && tvaDesDepensesPayees(faits).autoliquidee > 0,
      douziemesCfe: cle === 'cfe' ? cfeAuDouzieme(faits, maintenant)?.douziemes ?? null : null,
      cfeDueSansReference: cle === 'cfe' && cfeDueSansReference(faits, maintenant)
    };
  };
  return [ligne('urssaf', ['urssaf', 'cfp']), ligne('impot', ['impot']), ligne('tva', ['tva']), ligne('cfe', ['cfe'])];
}

/* ─────────────────────────────────────────────────────────────────────────
   L'année civile — pour relire le passé
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Les douze mois d'une année civile : clos, ils sont constatés ; à venir, ils
 * sont ceux de la projection — la même, pas une seconde. Au-delà de ses douze
 * mois, rien n'est prévu, et le mois reste vide plutôt que de prolonger une
 * fiction : `null` partout.
 */
export function tresorerieDeLAnnee(
  faits: Faits,
  annee: number,
  maintenant: Date = new Date()
): readonly MoisDeTresorerie[] {
  const m0 = moisCourant(maintenant);
  const moisAnnee = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}` as Mois);
  const prevus = moisAnnee.some((m) => m >= m0) ? moisPrevus(faits, etatProjection(faits, maintenant), maintenant) : [];
  const parMois = new Map(prevus.map((x) => [x.mois, x]));
  return moisAnnee.map((m) => {
    if (m < m0) return moisConstate(faits, m);
    return parMois.get(m) ?? {
      mois: m, nature: 'prevu', entrees: euros(0), entreesFactures: euros(0), entreesPlanning: euros(0),
      charges: [], pourToi: euros(0), depenses: euros(0), autres: euros(0), sorties: euros(0),
      arrive: null, attendu: null, chargesActivite: euros(0),
      disponible: null, disponibleSansVersement: null, solde: null
    };
  });
}

/** Le solde et le disponible d'aujourd'hui : le point « aujourd'hui » des deux vues. */
export function aujourdhuiDeTresorerie(faits: Faits, maintenant: Date = new Date()): { readonly disponible: Euros; readonly solde: Euros } {
  return { disponible: etatPilote(faits, faits.echeances, maintenant).tresorerie.dispo, solde: solde(faits) };
}

/* ─────────────────────────────────────────────────────────────────────────
   Les seuils de l'année
   ───────────────────────────────────────────────────────────────────────── */

export interface SeuilDeLAnnee {
  readonly nom: 'plafond' | 'franchise' | 'majore';
  readonly seuil: Euros;
  readonly encaisse: Euros;
  /** Franchi par ce qui est émis et signé, encaissé à son échéance. */
  readonly parLePipeline: FranchissementPipeline;
  /** Franchi au rythme de l'encaissé depuis janvier, prolongé — la source d'avant, inchangée. */
  readonly auRythme: Franchissement;
  /** Les jours encore facturables avant le seuil, après l'année PROJETÉE (encaissé + attendu). */
  readonly joursFacturables: Resolution<number>;
  /** Les jours à poser pour que l'année projetée repasse sous le seuil ; zéro si elle y est. */
  readonly joursAPoser: Resolution<number>;
}

export interface SeuilsDeLAnnee {
  readonly annee: number;
  readonly seuils: EtatSeuils;
  /** Ce qui s'encaissera d'ici le 31 décembre : les factures envoyées, à leur échéance… */
  readonly attenduFactures: Euros;
  /** … et le planning signé, au délai de paiement de chaque client. */
  readonly attenduPlanning: Euros;
  /** L'encaissé de l'année plus l'attendu : l'année projetée. */
  readonly projete: Euros;
  /** Le tarif moyen des missions signées de l'année, par lequel les jours se comptent. */
  readonly tjms: readonly Euros[];
  /** Le TJM moyen de l'année, pondéré par les jours au planning ; `null` sans planning. */
  readonly tarifPondere: Euros | null;
  readonly lignes: readonly SeuilDeLAnnee[];
}

/**
 * Les trois seuils de l'année — plafond du régime, franchise de TVA, seuil
 * majoré —, chacun avec ses deux dates de franchissement et les jours
 * facturables qui restent. Les montants des seuils et l'encaissé viennent de
 * `etatArgent` : la jauge et ses dates lisent la même assiette.
 *
 * Les jours se comptent sur l'année projetée — l'encaissé plus l'attendu
 * d'ici le 31 décembre (lot 50). L'Analyse lit le plafond ICI
 * (`plafondDeLAnnee`) : une notion, un nombre, sur les deux écrans.
 */
export function seuilsDeLAnnee(faits: Faits, maintenant: Date = new Date()): SeuilsDeLAnnee {
  const etat = etatArgent(faits, faits.echeances, maintenant);
  const aujourdhui = dateDuJour(maintenant);
  const m0 = moisCourant(maintenant);
  const annee = etat.annee;
  const reste = Array.from({ length: 13 - Number(m0.slice(5, 7)) }, (_, i) => decalerMois(m0, i));
  const { factures, planning } = encaissementsAttendusDetailles(faits, reste, maintenant);
  const attendus = reste.map((m) => ({ mois: m, montant: euros((factures.get(m) ?? 0) + (planning.get(m) ?? 0)) }));
  const somme = (m: Map<Mois, number>): Euros => euros([...m.values()].reduce((t, v) => t + v, 0));
  const debut = `${annee}-01-01`;
  const finAnnee = `${annee}-12-31`;
  const tjms = faits.missions
    .filter((m) => (m.statut === 'active' || m.statut === 'terminee')
      && (m.debut === null || m.debut <= finAnnee) && (m.fin === null || m.fin >= debut))
    .map((m) => m.tjm);
  const tarifPondere = tarifDesContrats(faits, annee);
  const encaisse = etat.seuils.caEncaisse;
  const projete = euros(encaisse + attendus.reduce((t, a) => t + a.montant, 0));
  const ligne = (nom: SeuilDeLAnnee['nom'], seuil: Euros): SeuilDeLAnnee => ({
    nom, seuil, encaisse,
    parLePipeline: franchissementParLePipeline(encaisse, seuil, attendus),
    auRythme: franchissementPrevu(encaisse, seuil, aujourdhui),
    joursFacturables: joursFacturablesAvantSeuil({ seuil, dejaCompte: projete, tjms, tarifPondere, mois: m0, aujourdhui }),
    joursAPoser: joursAPoserSousLeSeuil({ seuil, dejaCompte: projete, tjms, tarifPondere, mois: m0, aujourdhui, amovible: somme(planning) })
  });
  const { plafondMicro, franchiseTva } = etat.seuils;
  return {
    annee,
    seuils: etat.seuils,
    attenduFactures: somme(factures),
    attenduPlanning: somme(planning),
    projete,
    tjms,
    tarifPondere,
    lignes: [
      ...(plafondMicro.statut === 'refuse' ? [] : [ligne('plafond', plafondMicro.valeur)]),
      ...(franchiseTva.statut === 'refuse' ? [] : [
        ligne('franchise', franchiseTva.valeur.franchise), ligne('majore', franchiseTva.valeur.majore)
      ])
    ]
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   Le plafond de la micro-entreprise, pour l'Analyse
   ───────────────────────────────────────────────────────────────────────── */

/**
 * `aucune` : sous le plafond. `cette_annee` : l'année projetée le dépasse, une
 * première fois — rien ne change encore. `annee_precedente` : l'an passé l'a
 * dépassé, celle-ci pas encore. `deux_annees` : les deux — sortie du régime au
 * 1ᵉʳ janvier suivant.
 */
export type AlerteDuPlafond = 'aucune' | 'cette_annee' | 'annee_precedente' | 'deux_annees';

export interface PlafondDeLAnnee {
  readonly annee: number;
  readonly plafond: Euros;
  readonly encaisse: Euros;
  readonly attenduFactures: Euros;
  readonly attenduPlanning: Euros;
  readonly projete: Euros;
  /** Le mois où l'attendu fait passer le plafond ; `null` s'il ne passe pas, ou s'il est déjà passé. */
  readonly depasseEn: Mois | null;
  readonly joursFacturables: Resolution<number>;
  readonly joursAPoser: Resolution<number>;
  /** Le tarif par lequel les jours se comptent : la moyenne des missions signées de l'année. */
  readonly tarifMoyen: Euros | null;
  /** L'an passé, s'il y avait déjà une activité : son encaissé et SON plafond, prorata compris. */
  readonly anneePrecedente: {
    readonly annee: number;
    readonly encaisse: Euros;
    readonly plafond: Resolution<Euros>;
    readonly depasse: boolean;
  } | null;
  readonly alerte: AlerteDuPlafond;
}

/**
 * Le plafond de la micro-entreprise de l'année, l'année projetée en face, et
 * l'an passé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX ANNÉES DE SUITE, PAS UNE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le régime reste acquis en N si les recettes de N-1 OU de N-2 sont sous le
 * plafond (`bareme/plafonds`) : un dépassement seul ne fait sortir de rien. La
 * sortie tombe au 1ᵉʳ janvier N+1 après DEUX années consécutives au-dessus —
 * l'alerte que le propriétaire a demandée (décision 27) : « une alerte si j'ai
 * dépassé l'année N-1, et donc changement de statut ».
 *
 * L'an passé se compare à SON plafond, prorata compris l'année de création :
 * 5 720 € en 2025 pour un début en octobre se lisent contre 19 585 €, pas
 * contre 77 700 € — un début d'activité en novembre à 30 000 € a dépassé.
 */
export function plafondDeLAnnee(
  faits: Faits, maintenant: Date = new Date(), annee: number = maintenant.getFullYear()
): Resolution<PlafondDeLAnnee> {
  if (annee < maintenant.getFullYear()) return plafondDUnExerciceClos(faits, annee);
  const s = seuilsDeLAnnee(faits, maintenant);
  const { plafondMicro: plafond } = s.seuils;
  const ligne = s.lignes.find((l) => l.nom === 'plafond');
  if (plafond.statut === 'refuse' || ligne === undefined) {
    return plafond.statut === 'refuse' ? plafond : { statut: 'refuse', motif: 'Aucun plafond connu pour l’année.' };
  }
  const precedente = s.annee - 1;
  const debut = faits.entreprise.debutActivite;
  const premierEncaisse = recettesEncaissees(faits).map((r) => r.encaisseeLe).sort()[0];
  const debutConnu = debut ?? premierEncaisse ?? null;
  const anneePrecedente = debutConnu === null || Number(debutConnu.slice(0, 4)) > precedente ? null : (() => {
    return exerciceCompare(faits, precedente);
  })();
  const auDessus = s.projete > plafond.valeur;
  const alerte: AlerteDuPlafond = anneePrecedente?.depasse === true
    ? (auDessus ? 'deux_annees' : 'annee_precedente')
    : (auDessus ? 'cette_annee' : 'aucune');
  return {
    ...plafond,
    valeur: {
      annee: s.annee,
      plafond: plafond.valeur,
      encaisse: ligne.encaisse,
      attenduFactures: s.attenduFactures,
      attenduPlanning: s.attenduPlanning,
      projete: s.projete,
      depasseEn: auDessus && ligne.parLePipeline.statut === 'prevu' ? ligne.parLePipeline.mois : null,
      joursFacturables: ligne.joursFacturables,
      joursAPoser: ligne.joursAPoser,
      tarifMoyen: (() => { const t = tarifDuCompte(s); return t === null ? null : euros(Math.round(t.valeur)); })(),
      anneePrecedente,
      alerte
    }
  };
}

/** Un exercice, son encaissé et SON plafond (prorata de l'année de création compris). */
function exerciceCompare(faits: Faits, annee: number): NonNullable<PlafondDeLAnnee['anneePrecedente']> {
  const encaisse = caEncaisseAnnee(faits, annee);
  const p = plafondMicro(`${annee}-01` as Mois, faits.entreprise.typeActivite, faits.entreprise.debutActivite);
  return { annee, encaisse, plafond: p, depasse: p.statut !== 'refuse' && encaisse > p.valeur };
}

/**
 * Le seuil d'un exercice clos, quand l'Analyse en choisit un (lot 52 quater).
 *
 * On ne contrefait pas `maintenant` au 31 décembre de cette année-là : les
 * attendus se recalculeraient depuis une date fictive, sur des factures
 * encaissées depuis. Un exercice clos n'attend plus rien — son projeté est son
 * encaissé, et il n'y a plus de jour à facturer ni à poser.
 */
function plafondDUnExerciceClos(faits: Faits, annee: number): Resolution<PlafondDeLAnnee> {
  const ici = exerciceCompare(faits, annee);
  if (ici.plafond.statut === 'refuse') return ici.plafond;
  const debut = faits.entreprise.debutActivite;
  const anneePrecedente = debut === null || Number(debut.slice(0, 4)) > annee - 1 ? null : exerciceCompare(faits, annee - 1);
  const clos = { statut: 'refuse' as const, motif: 'Exercice clos : plus rien à facturer sur cette année.' };
  const alerte: AlerteDuPlafond = anneePrecedente?.depasse === true
    ? (ici.depasse ? 'deux_annees' : 'annee_precedente')
    : (ici.depasse ? 'cette_annee' : 'aucune');
  return {
    ...ici.plafond,
    valeur: {
      annee, plafond: ici.plafond.valeur, encaisse: ici.encaisse,
      attenduFactures: euros(0), attenduPlanning: euros(0), projete: ici.encaisse, depasseEn: null,
      joursFacturables: clos, joursAPoser: clos, tarifMoyen: null, anneePrecedente, alerte
    }
  };
}

