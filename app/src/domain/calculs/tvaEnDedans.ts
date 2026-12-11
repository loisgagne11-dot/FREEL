/**
 * La TVA « à ta charge » (lot 69 bis) : prise en dedans du prix reçu.
 *
 * Une prestation d'après le passage à la TVA, facturée et encaissée sans TVA
 * chez un client en France, la doit quand même (CGI 293 B, III ; rescrit
 * BOI-RES-TVA-000198 du 28/05/2025). Sans facture rectificative (décision 34),
 * le prix reçu s'entend TVA comprise : 1 200 € reçus font 1 000 € hors taxes
 * et 200 € de TVA.
 *
 * Le FAIT stocké est l'annotation (`tvaEnDedans`, son taux et son jour) ; le
 * montant reçu, les lignes et le document envoyé ne bougent pas. Récrire
 * `montant` à 1 000 aurait menti sur le document et levé la garde de l'ajout
 * seul ; une écriture de régularisation au livre aurait stocké une valeur
 * dérivée (−200 / +200) et laissé un avoir orphelin. Les parts se DÉRIVENT,
 * ici et nulle part ailleurs.
 */

import { type DateISO, type Euros, euros } from '../types';

export interface TvaEnDedans {
  /** Le taux pris en dedans, en fraction (0,20). */
  readonly taux: number;
  /** Le jour où le geste a été fait : ce que la facture affiche au détail. */
  readonly le: DateISO;
}

/**
 * Le hors-taxes et la TVA d'une recette. La TVA s'arrondit au centime et le
 * hors-taxes est le reste : arrondis séparément, 1 000,00 + 200,00 pouvaient
 * ne pas retomber sur le reçu d'un montant à trois décimales de division.
 */
export function partsDe(r: {
  readonly montant: Euros;
  readonly tvaCollectee?: Euros | null;
  readonly tvaEnDedans?: TvaEnDedans | null;
}): { readonly ht: Euros; readonly tva: Euros | null } {
  const d = r.tvaEnDedans;
  if (d == null) return { ht: r.montant, tva: r.tvaCollectee ?? null };
  const tva = Math.round(r.montant * d.taux / (1 + d.taux) * 100) / 100;
  return { ht: euros(Math.round((r.montant - tva) * 100) / 100), tva: euros(tva) };
}
