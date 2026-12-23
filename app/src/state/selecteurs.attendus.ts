import { decaler } from '../domain/calculs/calendrier';
import type { EcritureRapprochable, MouvementBancaire } from '../domain/calculs/banque';
import { type DepenseRecurrente, occurrencesAttendues } from '../domain/calculs/depenses.prevues';
import { type Obligation, dateDeLEtape } from '../domain/calculs/obligations';
import { type NatureDette, exerciceDe } from '../domain/calculs/provisions';
import { type DateISO, type Euros, euros } from '../domain/types';
import type { Faits, Recette } from './schema';
import { LIBELLE_NATURE, dateDuJour, echeancesDuComptePro } from './selecteurs';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { obligationsEntre, periodesARegler } from './selecteurs.obligations';
import { recuDe } from './selecteurs.rapprochement';

/**
 * Ce que FREEL attend encore sur le compte (lot 111) : les échéances, celles
 * qu'il calcule avant d'en avoir l'avis, les dépenses qui reviennent, les
 * factures à encaisser.
 *
 * Le relevé ne se comparait qu'aux échéances SAISIES. Une TVA que FREEL estimait
 * à 1 100 € et que l'administration prélevait 1 112 € n'avait aucune écriture en
 * face, alors que l'écran d'à côté l'annonçait depuis deux mois.
 */

/** Le préfixe d'une échéance que FREEL calcule et que rien ne porte encore : la régler l'écrit. */
export const PREVUE = 'prevue:';

export interface EcheanceAttendue extends EcritureRapprochable {
  readonly dette: NatureDette;
  /** Calculée par FREEL : le montant prélevé fera foi. */
  readonly estimee: boolean;
  /** `false` : aucun montant à dire (la CFE avant son avis) ; `montant` vaut alors zéro. */
  readonly montantConnu: boolean;
  readonly jourInconnu: boolean;
  /** Une période URSSAF en cours s'annonce, mais ne se paie pas : elle n'est pas close. */
  readonly reglable: boolean;
  /** L'année des revenus, pour l'impôt : `exerciceDe` d'une échéance saisie. */
  readonly exercice: number;
}

/** Au-delà, une obligation que personne n'a pointée ne s'attend plus : elle est dans Obligations. */
const RECUL_JOURS = 120;
/** Six mois : au-delà, tout est estimation d'estimation. */
export const HORIZON_ATTENDU_JOURS = 190;

const NATURES = new Set<Obligation['nature']>(['urssaf', 'tva', 'impot', 'cfe']);

/** Les échéances que le compte attend, saisies ou calculées, dans l'ordre des dates. */
export function echeancesAttendues(faits: Faits, maintenant: Date = new Date()): readonly EcheanceAttendue[] {
  const aujourdhui = dateDuJour(maintenant);
  const obligations = obligationsEntre(faits, decaler(aujourdhui, -RECUL_JOURS), decaler(aujourdhui, HORIZON_ATTENDU_JOURS), aujourdhui);
  const libelles = new Map(obligations.flatMap((o) => o.saisies.map((e) => [e.id, o.libelle] as const)));
  const saisies = echeancesDuComptePro(faits).filter((e) => e.payeeLe === null).map((e): EcheanceAttendue => ({
    id: e.id, libelle: libelles.get(e.id) ?? LIBELLE_NATURE[e.nature], montant: e.montant, date: e.echeanceLe, nature: 'echeance',
    aPayer: true, dejaRapprochee: false, dette: e.nature, estimee: false, montantConnu: true, jourInconnu: false, reglable: true, exercice: exerciceDe(e)
  }));
  const closes = new Set(periodesARegler(faits, aujourdhui).map((p) => p.id));
  const prevues = obligations.flatMap((o): readonly EcheanceAttendue[] => {
    const p = o.paiement;
    if (o.saisies.length > 0 || p === undefined || !NATURES.has(o.nature) || p.etat === 'fait' || p.etat === 'non_suivi') return [];
    // Refusé, ou sans avis : on attend sans savoir combien. Zéro calculé : rien à attendre.
    const montant = o.montant === null || o.montant.statut === 'refuse' ? null : o.montant.valeur;
    if (montant !== null && montant <= 0) return [];
    // Une période pas finie et sans rien d'encaissé : cinq « montant à venir » d'affilée sur un compte neuf.
    if (montant === null && o.nature === 'urssaf' && !closes.has(o.periode)) return [];
    return [{
      id: `${PREVUE}${o.id}`, libelle: o.libelle, montant: montant ?? euros(0),
      date: dateDeLEtape(p), nature: 'echeance', aPayer: true, dejaRapprochee: false, dette: o.nature as NatureDette,
      estimee: true, montantConnu: montant !== null, jourInconnu: p.limite.statut === 'refuse', reglable: o.nature !== 'urssaf' || closes.has(o.periode),
      exercice: Number(o.periode.slice(0, 4))
    }];
  });
  return [...saisies, ...prevues].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || b.montant - a.montant);
}

/** L'obligation derrière une échéance prévue — `null` si elle a été saisie ou payée entre-temps. */
export function obligationPrevue(faits: Faits, id: string, maintenant: Date = new Date()): Obligation | null {
  if (!id.startsWith(PREVUE)) return null;
  const aujourdhui = dateDuJour(maintenant);
  return obligationsEntre(faits, decaler(aujourdhui, -RECUL_JOURS), decaler(aujourdhui, HORIZON_ATTENDU_JOURS), aujourdhui)
    .find((o) => `${PREVUE}${o.id}` === id && o.saisies.length === 0) ?? null;
}

export type Attendu =
  | { readonly type: 'echeance'; readonly id: string; readonly date: DateISO; readonly echeance: EcheanceAttendue }
  | { readonly type: 'recurrente'; readonly id: string; readonly date: DateISO; readonly recurrente: DepenseRecurrente }
  | { readonly type: 'facture'; readonly id: string; readonly date: DateISO; readonly facture: Recette; readonly montant: Euros };

/** Une occurrence manquée se signale un mois et demi : au-delà, elle n'est plus « pas encore passée ». */
const RETARD_VISIBLE_JOURS = 45;
/** Deux mois d'abonnements d'avance : douze mensualités de la même RC Pro cachaient le reste. */
const AVANCE_RECURRENTE_JOURS = 62;

/** « Pas encore passé » : tout ce que le relevé doit encore montrer, dans l'ordre des dates. */
export function attendus(faits: Faits, maintenant: Date = new Date()): readonly Attendu[] {
  const aujourdhui = dateDuJour(maintenant);
  const annuelles = decaler(aujourdhui, HORIZON_ATTENDU_JOURS);
  return [
    ...echeancesAttendues(faits, maintenant).map((echeance): Attendu =>
      ({ type: 'echeance', id: echeance.id, date: echeance.date ?? aujourdhui, echeance })),
    ...faits.depensesRecurrentes.flatMap((recurrente) =>
      occurrencesAttendues(recurrente, faits.depenses, decaler(aujourdhui, -RETARD_VISIBLE_JOURS),
        recurrente.rythme === 'mois' ? decaler(aujourdhui, AVANCE_RECURRENTE_JOURS) : annuelles)
        .map((date): Attendu => ({ type: 'recurrente', id: `${recurrente.id}|${date}`, date, recurrente }))),
    ...facturesAEncaisser(faits, aujourdhui).map(({ recette, echeanceLe }): Attendu =>
      ({ type: 'facture', id: recette.id, date: (echeanceLe ?? recette.emiseLe ?? aujourdhui) as DateISO, facture: recette, montant: recuDe(recette) }))
  ].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/** Le relevé couvre-t-il ce jour ? Sans cela, « pas vu » accuserait une ligne qu'aucun import n'a encore pu montrer. */
export function releveJusquAu(mouvements: readonly Pick<MouvementBancaire, 'date'>[]): DateISO | null {
  return mouvements.reduce<DateISO | null>((d, m) => (d === null || m.date > d ? m.date : d), null);
}
