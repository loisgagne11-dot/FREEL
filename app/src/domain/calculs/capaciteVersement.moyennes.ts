import type { Euros, Mois, Resolution } from '../types';
import { euros } from '../types';
import type { CapaciteDuMois } from './capaciteVersement';

/** Une moyenne, ou la raison pour laquelle il n'y en a pas — jamais zéro. */
export type Moyenne =
  | { readonly valeur: Euros; readonly mois: number }
  | { readonly valeur: null; readonly motif: string };

export interface MoyennesDeRemuneration {
  readonly capacite: Moyenne;
  readonly verse: Moyenne;
}

/**
 * La capacité moyenne et le versé moyen d'une période (lot 70, T2 : « il n'y a
 * pas la moyenne »).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES MOIS RÉELS SEULEMENT, ET CHACUNE SUR SES PROPRES MOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Trois sortes de mois faussent une moyenne qui se veut un constat :
 *  - le mois PROJETÉ, qui n'est qu'un attendu ;
 *  - le mois EN COURS, dont l'encaissé est partiel — en juin au 10, la capacité
 *    du mois tire la moyenne vers le bas sans que rien ne soit arrivé ;
 *  - le mois qui S'ABSTIENT (taux non résolu) : le compter pour zéro inventerait
 *    une capacité nulle.
 *
 * Le versé a un piège de plus : `remunerationDuMois` rend zéro sur un mois
 * qu'aucun relevé ne couvre. Diviser par tous les mois réels mélangerait ces
 * zéros inconnus aux zéros constatés, et l'utilisateur qui n'a importé que
 * son relevé d'avril lirait un versé moyen divisé par cinq. Le versé se divise
 * donc par les seuls mois CONNUS (`verseConnu`, fourni par l'appelant, qui
 * sait lire les faits).
 */
export function moyennesDeRemuneration(
  colonnes: readonly { readonly mois: Mois; readonly c: Resolution<CapaciteDuMois> }[],
  moisCourant: Mois,
  verseConnu: (m: Mois) => boolean
): MoyennesDeRemuneration {
  const reels = colonnes.flatMap(({ mois, c }) =>
    (c.statut !== 'refuse' && c.valeur.nature === 'constate' && mois !== moisCourant ? [c.valeur] : []));
  const connus = reels.filter((v) => v.verse !== null && verseConnu(v.mois));
  const moyenne = (valeurs: readonly number[], motif: string): Moyenne =>
    (valeurs.length === 0
      ? { valeur: null, motif }
      : { valeur: euros(valeurs.reduce((s, v) => s + v, 0) / valeurs.length), mois: valeurs.length });
  return {
    capacite: moyenne(reels.map((v) => v.capacite), 'aucun mois terminé n’a de capacité calculée'),
    verse: moyenne(connus.map((v) => v.verse ?? 0), 'aucun mois terminé n’a de versé connu')
  };
}
