/**
 * Le suivi des factures émises : leur statut dérivé à une date.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN MODULE À PART DU PIPELINE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le brouillon de facture lit les factures émises pour savoir ce qui couvre
 * déjà son mois ; depuis le lot 70, le pipeline lit le brouillon pour ne pas
 * compter deux fois un mois déjà facturé. Le suivi vivait dans le pipeline :
 * brouillon et pipeline s'importaient l'un l'autre, et l'ordre d'évaluation
 * d'un tel cycle décide seul qui voit l'autre encore indéfini. Le suivi n'a
 * besoin ni de l'un ni de l'autre ; il vit ici, en amont des deux.
 */

import type { DateISO } from '../domain/types';
import { type FactureSuivie, suivre } from '../domain/calculs/facturier';
import { FORMULE_PAR_DEFAUT, echeanceDe } from '../domain/calculs/delaiPaiement';
import type { Faits, Recette } from './schema';
import { dateDuJour } from './selecteurs';

/**
 * Toutes les factures, avec leur statut dérivé à la date du jour.
 *
 * Le délai de paiement vient du carnet ; à défaut de client rattaché, le délai
 * légal supplétif. Retenir zéro afficherait « en retard » dès l'émission.
 */
export function facturesSuivies(faits: Faits, maintenant: Date = new Date()) {
  return suivreAu(faits, dateDuJour(maintenant));
}

export function suivreAu(faits: Faits, aujourdhui: DateISO): readonly FactureSuivie<Recette>[] {
  /* Secours : l'échéance manque sur la recette (bloc écrit à la main, jeu
     d'essai). On la reconstruit depuis les conditions actuelles du client —
     faute de mieux, et sans l'écrire nulle part. */
  const formules = new Map(faits.clients.map((c) => [c.nom, c.delaiPaiement]));
  const secours = (nom: string, emiseLe: DateISO) =>
    echeanceDe(emiseLe, formules.get(nom) ?? FORMULE_PAR_DEFAUT);
  return suivre(faits.recettes, secours, aujourdhui);
}
