/**
 * La vue d'Achats restreinte à un compte (lot 39).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * FILTRER LES FAITS, PAS CHAQUE TUILE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le filtre par compte restreint les dépenses ET les opérations du relevé, puis
 * laisse `etatAchats` et `suiviRapprochement` calculer comme d'habitude sur ce
 * sous-ensemble. Les tuiles, le registre, « à rapprocher » et les totaux
 * disent donc tous la même chose : filtrer chaque tuile à part aurait fait
 * afficher « 4 à rapprocher » sous un registre filtré qui en montre deux.
 *
 * Ce que le filtre laisse entier, volontairement : les recettes (elles ne
 * portent pas de compte — l'encaissement se lit sur le relevé) et les
 * mouvements du compte saisis à la main (schéma 30, sans compte non plus).
 */
import { comptesDesRapprochements, compteDeDepense } from '../domain/calculs/comptes';
import type { Faits } from './schema';

/** `tous` : aucun filtre ; `aucun` : « non précisé » ; sinon, l'identifiant d'un compte. */
export type FiltreCompte = string;
export const TOUS_LES_COMPTES: FiltreCompte = 'tous';
export const SANS_COMPTE: FiltreCompte = 'aucun';

const retient = (filtre: FiltreCompte, compte: string | null): boolean =>
  filtre === TOUS_LES_COMPTES || (filtre === SANS_COMPTE ? compte === null : compte === filtre);

export function faitsDuCompte(faits: Faits, filtre: FiltreCompte): Faits {
  if (filtre === TOUS_LES_COMPTES) return faits;
  const rapproches = comptesDesRapprochements(faits.mouvementsBancaires);
  return {
    ...faits,
    depenses: faits.depenses.filter((d) => retient(filtre, compteDeDepense(d.id, d.compteId, rapproches))),
    mouvementsBancaires: faits.mouvementsBancaires.filter((m) => retient(filtre, m.compteId ?? null))
  };
}

/**
 * Reste-t-il des dépenses ou des opérations sans compte ? C'est ce qui décide
 * d'offrir « Non précisé » : un choix qui ne montrerait jamais rien serait du
 * bruit, et le jour où des lignes d'avant les comptes existent, il est le seul
 * moyen de les retrouver pour les rattacher.
 */
export function aDesLignesSansCompte(faits: Faits): boolean {
  const rapproches = comptesDesRapprochements(faits.mouvementsBancaires);
  return faits.mouvementsBancaires.some((m) => (m.compteId ?? null) === null)
    || faits.depenses.some((d) => compteDeDepense(d.id, d.compteId, rapproches) === null);
}
