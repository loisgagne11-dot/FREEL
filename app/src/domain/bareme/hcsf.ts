/**
 * Le taux d'effort maximal du crédit immobilier des ménages (HCSF).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE LA RÈGLE VISE, ET CE QU'ELLE NE VISE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le Haut Conseil de stabilité financière plafonne à 35 % des revenus nets
 * AVANT impôt du foyer l'ensemble des mensualités, assurance comprise, d'un
 * crédit immobilier PERSONNEL. Elle ne dit rien d'un prêt professionnel. Et
 * l'appliquer à un revenu APRÈS impôt est faux : la maquette de la Synthèse
 * le faisait (35 % × 2 710 € nets d'impôt ≈ 950 €), et sous-estimait d'autant
 * ce qu'une banque regarde — l'erreur interdite par l'avis du lot 70.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI `hypothese`, ET JAMAIS `publie`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le texte de la décision n'a pas pu être relu dans la session qui l'a
 * saisi : les pages officielles refusaient un client automatique. La valeur
 * et sa référence viennent de la demande du lot, pas d'une lecture de la
 * source. Une valeur qu'on n'a pas relue ne se publie pas : elle reste
 * `hypothese`, et l'écran le marque. Relue un jour sur la décision, la
 * période passera en `publie` en remplissant `verifieLe`.
 */

import { type DateISO, type Mois, type Resolution, dateISO, mois } from '../types';

export interface PeriodeHcsf {
  readonly du: Mois;
  readonly au: Mois | null;
  /** Le taux d'effort maximal, entre 0 et 1, toutes mensualités et assurance comprises. */
  readonly tauxEffortMax: number;
  /**
   * La durée de crédit au plus, en années (lot 72). La même décision la fixe :
   * la version banque calculait un montant empruntable sur une durée choisie à
   * la main, et 30 ans donnaient un montant qu'aucune banque n'accorderait.
   */
  readonly dureeMaxAnnees: number;
  readonly source: string;
  /** `null` tant que la décision n'a pas été relue sur sa source : la valeur reste une hypothèse. */
  readonly verifieLe: DateISO | null;
  /** La date à laquelle la valeur a été saisie, sans relecture : ce que dit une hypothèse. */
  readonly saisieLe: DateISO;
}

export const PERIODES_HCSF: readonly PeriodeHcsf[] = [
  {
    // Recommandation devenue juridiquement contraignante au 1ᵉʳ janvier 2022.
    du: mois('2022-01'),
    au: null,
    tauxEffortMax: 0.35,
    dureeMaxAnnees: 25,
    source: 'décision du HCSF n° D-HCSF-2021-7 du 29/09/2021 (taux d’effort 35 %, assurance comprise ; durée 25 ans au plus)',
    verifieLe: null,
    saisieLe: dateISO('2026-12-14')
  }
];

/**
 * Le taux d'effort maximal en vigueur au mois `m`.
 *
 * Refusé avant la première période : la règle n'était pas contraignante, et
 * une année passée ne s'extrapole pas. Au-delà, le taux en vigueur le reste
 * jusqu'à une nouvelle décision — comme les autres barèmes.
 */
export function tauxEffortHcsf(m: Mois): Resolution<number> {
  const couvrante = PERIODES_HCSF.find((p) => m >= p.du && (p.au === null || m <= p.au));
  if (couvrante === undefined) {
    return { statut: 'refuse', motif: `Aucun taux d’effort du HCSF connu pour ${m}.` };
  }
  if (couvrante.verifieLe !== null) {
    return { statut: 'publie', valeur: couvrante.tauxEffortMax, source: couvrante.source, verifieLe: couvrante.verifieLe };
  }
  return {
    statut: 'hypothese',
    valeur: couvrante.tauxEffortMax,
    source: `${couvrante.source} — non relue sur la source`,
    verifieLe: couvrante.saisieLe,
    depuis: couvrante.du
  };
}

/**
 * La durée de crédit au plus, en années, au mois `m` : la même période que le
 * taux, donc la même source et le même statut. Une hypothèse tant que la
 * décision n'est pas relue — le montant qu'elle borne l'est aussi.
 */
export function dureeMaxHcsf(m: Mois): Resolution<number> {
  const couvrante = PERIODES_HCSF.find((p) => m >= p.du && (p.au === null || m <= p.au));
  if (couvrante === undefined) {
    return { statut: 'refuse', motif: `Aucune durée maximale du HCSF connue pour ${m}.` };
  }
  if (couvrante.verifieLe !== null) {
    return { statut: 'publie', valeur: couvrante.dureeMaxAnnees, source: couvrante.source, verifieLe: couvrante.verifieLe };
  }
  return {
    statut: 'hypothese',
    valeur: couvrante.dureeMaxAnnees,
    source: `${couvrante.source} — non relue sur la source`,
    verifieLe: couvrante.saisieLe,
    depuis: couvrante.du
  };
}

/** Les anomalies de la table : trou, chevauchement, taux hors de ]0, 1[, source absente. */
export function verifierIntegriteHcsf(periodes: readonly PeriodeHcsf[] = PERIODES_HCSF): readonly string[] {
  const anomalies: string[] = [];
  periodes.forEach((p, i) => {
    if (!(p.tauxEffortMax > 0 && p.tauxEffortMax < 1)) anomalies.push(`${p.du} : taux ${p.tauxEffortMax} hors de ]0, 1[`);
    if (!(Number.isInteger(p.dureeMaxAnnees) && p.dureeMaxAnnees > 0)) anomalies.push(`${p.du} : durée ${p.dureeMaxAnnees} ans invalide`);
    if (p.source.trim() === '') anomalies.push(`${p.du} : source absente`);
    const suivante = periodes[i + 1];
    if (suivante !== undefined && p.au === null) anomalies.push(`${p.du} : période ouverte suivie d’une autre`);
    if (suivante !== undefined && p.au !== null && suivante.du <= p.au) anomalies.push(`${suivante.du} chevauche ${p.du}`);
  });
  return anomalies;
}
