import type { Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import type { FactureSuivie } from '../domain/calculs/facturier';
import type { Faits, Recette } from './schema';
import { dateDuJour } from './selecteurs';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import type { PlafondDeLAnnee } from './selecteurs.tresorerie';

/**
 * Ce qui fait passer le seuil de chiffre d'affaires, si la prévision se réalise
 * (décision 43) : « indiquer quelle(s) dernière(s) facture(s) fait dépasser ».
 *
 * ─────────────────────────────────────────────────────────────────────────
 * C'EST LA DATE DU PAIEMENT QUI RANGE UNE FACTURE DANS UNE ANNÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les recettes d'un BNC se comptent l'année où elles sont encaissées
 * (BOI-BNC-BASE-20-10-10). Décaler, c'est donc décaler un PAIEMENT ; la date
 * écrite sur la facture n'y change rien.
 *
 * On retire en partant de la fin, jusqu'à repasser sous le seuil : d'abord les
 * journées pas encore facturées — rien n'est parti chez le client, c'est le plus
 * simple à décaler —, puis les factures, de la dernière attendue à la première.
 * Un dépassement déjà ENCAISSÉ ne se retire pas : `null`.
 */
export interface Depassement {
  /** De combien la prévision passe le seuil. */
  readonly montant: Euros;
  readonly en: Mois | null;
  /** Les journées signées, pas encore facturées, attendues d'ici décembre ; zéro si elles n'y sont pour rien. */
  readonly journees: Euros;
  /** Les factures à décaler, par date de paiement attendue. */
  readonly factures: readonly FactureSuivie<Recette>[];
  /** La prévision sans elles. */
  readonly projeteSans: Euros;
}

/** Les factures dont le paiement est attendu d'ici le 31 décembre, un retard compris. */
export function facturesAttenduesDansLAnnee(
  faits: Faits, annee: number, maintenant: Date = new Date()
): readonly FactureSuivie<Recette>[] {
  return facturesAEncaisser(faits, dateDuJour(maintenant))
    .filter((f) => f.echeanceLe === null || f.echeanceLe <= `${annee}-12-31`);
}

export function depassementDuSeuil(faits: Faits, p: PlafondDeLAnnee, maintenant: Date = new Date()): Depassement | null {
  if (p.projete <= p.plafond || p.encaisse > p.plafond) return null;
  let projete: number = p.projete;
  const journees = p.attenduPlanning;
  projete -= journees;
  const aDecaler: FactureSuivie<Recette>[] = [];
  const attendues = [...facturesAttenduesDansLAnnee(faits, p.annee, maintenant)];
  while (projete > p.plafond) {
    const derniere = attendues.pop();
    if (derniere === undefined) break;
    aDecaler.unshift(derniere);
    projete -= derniere.recette.montant;
  }
  return {
    montant: euros(p.projete - p.plafond),
    en: p.depasseEn,
    journees,
    factures: aDecaler,
    projeteSans: euros(Math.round(projete * 100) / 100)
  };
}
