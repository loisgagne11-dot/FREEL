/**
 * La capacité de versement mois par mois — ce qui reste de l'ancien pilier
 * « Performance » de l'écran Argent, lu par la vue Année de la Trésorerie.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI EN EST PARTI (lot 50, décision 27)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le « résultat projeté » de l'année et la composition d'un mois (réalisé par
 * mission, encaissé par facture) vivaient ici pour la carte « CA facturé vs
 * encaissé » d'Activité › Analyse. La version 2 de la maquette les retire : le
 * projeté est celui du bénéfice net (`beneficeNetProjete`, la même règle que le
 * bénéfice de l'année, impôt au barème compris — le résultat projeté ne le
 * comptait pas), et le facturé laisse sa place au réalisé. Les garder sans
 * écran, c'était deux calculs d'un même projeté, dont l'un ne se voyait plus.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE MODULE À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ce qui ne sert qu'à un module chargé à la demande voyage avec lui : dans
 * `selecteurs.argent`, la capacité de versement entrait dans le lot de tous les
 * écrans qui lisent la trésorerie. `etatProjection` lui est passé en paramètre —
 * une seule construction du pipeline, et surtout une seule VERSION de ce
 * pipeline.
 */

import { partsDe } from '../domain/calculs/tvaEnDedans';
import { tauxVersementLiberatoire } from '../domain/bareme';
import type { Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import { type CapaciteDuMois, capaciteDuMois } from '../domain/calculs/capaciteVersement';
import type { Faits } from './schema';
import { moisCourant } from './selecteurs';
import { remunerationDuMois } from './selecteurs.flux';
import { tauxDeChargesAu } from './selecteurs.activite';
import { type EtatProjection, etatProjection } from './selecteurs.argent';
import { depensesPayeesDuMois, depensesPrevues } from './selecteurs.depensesPrevues';
import { coutReelDeDepense, tauxImpotBareme } from './selecteurs.analyse';
import { vlAu } from './selecteurs';

/* ─────────────────────────────────────────────────────────────────────────
   Capacité de versement, mois par mois
   ───────────────────────────────────────────────────────────────────────── */

/** Le mois `n` de l'année, au format `YYYY-MM`. */
const moisDeLAnnee = (annee: number, n: number): Mois =>
  `${annee}-${String(n).padStart(2, '0')}` as Mois;

/** Encaissé constaté d'un mois : un fait, pas une projection. */
function encaisseDuMois(faits: Faits, m: Mois): Euros {
  return euros(faits.recettes
    .filter((r) => r.encaisseeLe !== null && r.encaisseeLe.startsWith(m))
    // Hors taxes, TVA à ta charge déduite (lot 69 bis) : le chiffre d'affaires.
    .reduce<number>((s, r) => s + partsDe(r).ht, 0));
}

/**
 * Les dépenses d'un mois au coût du bénéfice : hors TVA récupérable, et la CFE
 * au mois de son échéance. Au TTC et sans la CFE, la moyenne des mois ne
 * retombait pas sur le bénéfice par mois écrit dans l'onglet d'à côté.
 */
function coutDuMois(faits: Faits, m: Mois): number {
  return depensesPayeesDuMois(faits, m, (d) => coutReelDeDepense(faits, d).cout) + cfeDuMois(faits, m);
}

const cfeDuMois = (faits: Faits, m: Mois): number => faits.echeances
  .filter((e) => e.nature === 'cfe' && e.echeanceLe.startsWith(m))
  .reduce<number>((t, e) => t + (e.montantPaye ?? e.montant), 0);

/**
 * La capacité de versement de chaque mois de l'année civile.
 *
 * L'impôt est celui du simulateur (propriétaire, 22/12) : l'année projetée sur
 * sa prévision de chiffre d'affaires, les autres revenus et le PER, au taux
 * moyen — le même que « Bénéfice après impôt ». La moyenne des mois finis est
 * donc le bénéfice par mois, au centime : un seul impôt sur un même écran.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES MOIS PASSÉS SONT DES FAITS, LES MOIS À VENIR SONT LE PIPELINE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un mois écoulé prend son encaissé et ses dépenses tels qu'ils sont. Un mois à
 * venir prend les encaissements attendus de `etatProjection` — factures émises
 * non réglées et revenu prévu au planning — et l'hypothèse de dépenses
 * courantes. Aucun des deux n'extrapole le rythme du passé : c'est le point sur
 * lequel une seconde projection finirait par ne pas tomber d'accord avec la
 * première.
 *
 * La projection est un paramètre plutôt qu'un appel interne : l'écran la
 * calcule déjà pour ses courbes, et la refaire ici coûterait douze passages de
 * planning pour un résultat identique.
 *
 * Un mois dont le taux se dérobe rend une `Resolution` en `refuse` : sa barre
 * ne se dessine pas. Le retirer de la liste aurait décalé les onze autres d'une
 * case.
 */
export function capaciteParMois(
  faits: Faits,
  maintenant: Date = new Date(),
  projection: EtatProjection = etatProjection(faits, maintenant),
  /* L'année relue — la vue Année de la Trésorerie (lot 49) relit aussi le
     passé ; l'année de l'horloge par défaut. */
  annee: number = maintenant.getFullYear()
): readonly Resolution<CapaciteDuMois>[] {
  const m0 = moisCourant(maintenant);
  const attendu = new Map(projection.projection.mois.map((p) => [p.mois, p.encaissements]));
  const impot = tauxImpotBareme(faits, annee, maintenant);
  /* Au coût réel, comme les mois passés : la moyenne de la projection est au
     TTC, parce qu'elle suit le compte. La prendre ici chargeait les mois à
     venir d'une TVA qui se récupère. */
  const prevues = depensesPrevues(faits, m0, (d) => coutReelDeDepense(faits, d).cout);
  /** `null` au barème. Un taux refusé l'est aussi dans `tauxDeChargesAu`, et la capacité avec lui. */
  const liberatoire = (m: Mois): number | null => {
    if (!vlAu(faits, m)) return null;
    const t = tauxVersementLiberatoire(m, faits.entreprise.typeActivite);
    return t.statut === 'refuse' ? null : t.valeur;
  };

  return Array.from({ length: 12 }, (_, i) => {
    const m = moisDeLAnnee(annee, i + 1);
    const futur = m > m0;
    return capaciteDuMois({
      mois: m,
      encaisse: futur ? euros(attendu.get(m) ?? 0) : encaisseDuMois(faits, m),
      // Faute d'historique, zéro dépense projetée : inventer un montant
      // serait pire que de le taire.
      depenses: euros(futur ? prevues.duMois(m) + cfeDuMois(faits, m) : coutDuMois(faits, m)),
      tauxDeCharges: tauxDeChargesAu(faits, m),
      tauxDImpot: vlAu(faits, m) ? null : impot,
      tauxLiberatoire: liberatoire(m),
      verse: remunerationDuMois(faits, m)
    }, m0);
  });
}

