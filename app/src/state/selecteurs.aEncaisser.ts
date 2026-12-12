/**
 * Les factures qui attendent leur règlement.
 *
 * Sorti de `selecteurs.pipeline` au lot 69 bis : le pipeline est dans l'entrée
 * (la provision d'impôt lit l'attendu de l'année), et cette liste n'est lue que
 * par des écrans différés — l'entrée dépassait son budget de 0,04 Ko avec la
 * TVA à ta charge.
 */

import type { DateISO } from '../domain/types';
import type { FactureSuivie, StatutFacture } from '../domain/calculs/facturier';
import type { Faits, Recette } from './schema';
import { dateDuJour } from './selecteurs';
import { suivreAu } from './selecteurs.pipeline';

/** Les statuts d'une facture qui attend encore son argent. */
const A_ENCAISSER: ReadonlySet<StatutFacture> = new Set(['emise', 'envoyee', 'en_retard']);

/**
 * Les factures émises qui attendent leur règlement — la plus ancienne échéance
 * d'abord.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SEULE LISTE POUR LE FLUX ET POUR LE PANNEAU QUI LA POINTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le flux du mois comptait « en attente » toute recette émise sans date
 * d'encaissement. Une facture annulée par un avoir en était une, et son
 * écriture d'annulation aussi : le total retombait juste, les deux se
 * compensant, mais la colonne affichait le client deux fois — dont une fois
 * avec un montant négatif « en attente ». Le panneau d'encaissement, lui, ne
 * peut proposer de pointer ni l'une ni l'autre. Deux règles, et l'écran
 * aurait dit « 3 en attente » au-dessus d'un panneau qui en liste deux.
 *
 * L'ORDRE EST CELUI DE L'URGENCE : par échéance croissante. Une échéance
 * passée précède toujours une échéance à venir, donc les retards viennent en
 * tête, le plus ancien d'abord — c'est celui qu'on cherche des yeux quand un
 * virement arrive, et celui qu'il faut relancer s'il n'arrive pas.
 */
export function facturesAEncaisser(
  faits: Faits,
  aujourdhui: DateISO = dateDuJour()
): readonly FactureSuivie<Recette>[] {
  return suivreAu(faits, aujourdhui)
    .filter((f) => A_ENCAISSER.has(f.statut))
    .sort((a, b) => (a.echeanceLe ?? '').localeCompare(b.echeanceLe ?? '')
      || a.recette.numero.localeCompare(b.recette.numero));
}

