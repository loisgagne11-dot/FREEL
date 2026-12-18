/**
 * Le rapport de synthèse (lot 66, planche `rapport-synthese.html` validée le
 * 8/12, décisions 30 et 31) : une page que l'utilisateur garde pour lui.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AUCUN CHIFFRE NEUF, SAUF LA BALANCE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Chaque ligne est lue au sélecteur qui la montre déjà à l'écran — le tableau
 * « D'où vient chaque ligne » de la planche. Un rapport qui recalculerait son
 * bénéfice à sa façon dirait, un jour, un autre nombre que l'Analyse ouverte
 * à côté (invariant 4) : l'ancienne version l'a fait, son PDF comptait le CA
 * TTC quand l'écran le comptait hors taxes.
 *
 * La balance est la seule somme écrite ici, et elle n'additionne que la
 * source de la Trésorerie, mois par mois (`moisConstate`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CHAQUE BLOC A SA PORTÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un rapport du deuxième trimestre 2025 imprimé en décembre 2026 ne peut pas
 * dire « 2 factures en retard » au 30 juin 2025 : l'application ne garde pas
 * l'état d'une facture à une date passée. Les créances, les obligations et le
 * versable se lisent donc AUJOURD'HUI, et le disent ; les seuils, sur l'année
 * civile de la période — une franchise de TVA ne se juge pas sur un trimestre.
 */
import { decalerMois } from '../domain/calculs/periode';
import { obligationsATraiter, type Obligation } from '../domain/calculs/obligations';
import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import type { Faits } from './schema';
import { dateDuJour } from './selecteurs';
import { etatPilote } from './selecteurs.pilote';
import { type ActiviteDeLAnnee, activiteDeLAnnee } from './selecteurs.activite.annee';
import { poidsParClientEntre } from './selecteurs.activite';
import {
  type BeneficeNet, type TrancheDEncours, beneficeNetDeLaPeriode, encoursParAnciennete, realiseEtEncaisse
} from './selecteurs.analyse';
import { resteASortir } from './selecteurs.dette';
import { obligationsEntre } from './selecteurs.obligations';
import { type Bornes, type Periode, bornesDeLaPeriode, exerciceDeLaPeriode, moisDessines } from './selecteurs.periode';
import { type SeuilsDeLAnnee, moisConstate, seuilsDeLAnnee } from './selecteurs.tresorerie';

/**
 * Entrées moins sorties du compte professionnel, des mois `du` à `au`
 * (décision 31 : « Balance » de l'exercice).
 *
 * La somme des mois de la Trésorerie, et rien d'autre : TVA comprise, comme
 * le relevé — c'est le compte, pas le chiffre d'affaires. Le mois en cours
 * compte ce qui est déjà daté : un paiement d'aujourd'hui y est, un prévu de
 * demain n'y est pas.
 */
export function balanceDuComptePro(faits: Faits, du: Mois, au: Mois): { readonly entrees: Euros; readonly sorties: Euros; readonly balance: Euros } {
  let entrees = 0;
  let sorties = 0;
  for (let m = du; m <= au; m = decalerMois(m, 1)) {
    const c = moisConstate(faits, m);
    entrees += c.entrees;
    sorties += c.sorties;
  }
  return { entrees: euros(entrees), sorties: euros(sorties), balance: euros(entrees - sorties) };
}

/** La borne de l'écran Obligations : le 31 décembre, ou 366 jours devant si c'est plus loin. */
function finDesObligations(aujourdhui: DateISO): DateISO {
  const d = new Date(`${aujourdhui}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 366);
  return [`${aujourdhui.slice(0, 4)}-12-31`, d.toISOString().slice(0, 10)].sort().at(-1) as DateISO;
}

export interface RapportDeSynthese {
  readonly periode: Periode;
  /** Les mois lus ; `null` quand la période n'a aucun mois d'activité. */
  readonly bornes: Bornes | null;
  readonly aujourdhui: DateISO;
  /** Le héros de l'Analyse : réalisé à date, encaissé hors taxes (`CarteMois`). */
  readonly realise: Euros;
  readonly encaisse: Euros;
  /** « Ce que tu gagnes vraiment » : le résultat net, impôt compris quand il se calcule. */
  readonly benefice: Resolution<BeneficeNet>;
  readonly balance: ReturnType<typeof balanceDuComptePro> | null;
  /** Les clients qui ont payé sur la période : les lignes de « CA encaissé par client ». */
  readonly clients: number;
  /** La case Activité du Pilote : occupation et fin des jours signés, à ce jour. */
  readonly activite: ActiviteDeLAnnee;
  readonly creances: readonly TrancheDEncours[];
  /** Les obligations qui demandent un geste, comme le titre d'Obligations. */
  readonly obligations: readonly Obligation[];
  readonly resteASortir: Euros;
  /** « Tu peux te verser », le versable du Pilote ; `refuse` si le foyer fiscal manque. */
  readonly versable: Resolution<Euros>;
  /** Le disponible : négatif, il n'y a rien à verser. */
  readonly disponible: Euros;
  /** Les seuils de l'année civile de la période ; `close` : une année finie, sans projection. */
  readonly seuils: SeuilsDeLAnnee;
  readonly anneeClose: boolean;
}

export function rapportDeSynthese(faits: Faits, periode: Periode, maintenant: Date = new Date()): RapportDeSynthese {
  const aujourdhui = dateDuJour(maintenant);
  const bornes = bornesDeLaPeriode(faits, periode, maintenant);
  const re = realiseEtEncaisse(faits, maintenant, moisDessines(faits, periode, maintenant));
  const pilote = etatPilote(faits, faits.echeances, maintenant);
  const annee = exerciceDeLaPeriode(periode) ?? maintenant.getFullYear();
  const anneeClose = annee < maintenant.getFullYear();
  return {
    periode,
    bornes,
    aujourdhui,
    realise: bornes === null ? euros(0) : re.realiseADate,
    encaisse: bornes === null ? euros(0) : re.encaisseADate,
    benefice: beneficeNetDeLaPeriode(faits, periode, maintenant),
    balance: bornes === null ? null : balanceDuComptePro(faits, bornes.du, bornes.au),
    clients: bornes === null ? 0 : poidsParClientEntre(faits, bornes.du, bornes.au).length,
    activite: activiteDeLAnnee(faits, maintenant),
    creances: encoursParAnciennete(faits, maintenant),
    // La plage de l'écran Obligations (fin d'année ou un an devant) : le
    // décompte « en retard » est alors celui de son titre par construction.
    obligations: obligationsATraiter(obligationsEntre(faits, '1970-01-01' as DateISO, finDesObligations(aujourdhui), aujourdhui), aujourdhui),
    resteASortir: resteASortir(faits, maintenant).total,
    versable: pilote.foyerIncomplet !== null
      ? { statut: 'refuse', motif: 'À compléter : ton foyer fiscal' }
      : { statut: 'publie', valeur: pilote.tresorerie.versable, source: 'Pilote', verifieLe: aujourdhui },
    disponible: pilote.tresorerie.dispo,
    // Une année close se lit au 31 décembre : son encaissé entier, sans
    // rien d'attendu qui la prolonge.
    seuils: seuilsDeLAnnee(faits, anneeClose ? new Date(annee, 11, 31, 12) : maintenant),
    anneeClose
  };
}

