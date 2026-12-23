/**
 * Le filtre par compte d'Achats et du relevé (lot 39).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * FILTRER CE QUI SORT, PAS CE QUI SERT À CALCULER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La première version restreignait les FAITS (dépenses et opérations du compte)
 * puis laissait `etatAchats` calculer dessus. Contre-exemple : une dépense
 * déclarée sur le compte B, rapprochée depuis le relevé d'une opération SANS
 * compte (d'avant le schéma 32). Sous le filtre « B », l'opération disparaissait
 * des faits : la dépense n'était plus « reliée », s'affichait « en attente » et
 * gonflait la tuile « À rapprocher » — un état que la vue « Tous » ne montrait
 * pas. Même défaut côté candidats : une dépense du compte B ne retrouvait pas
 * une opération sans compte.
 *
 * Les rapprochements, les candidats et les états se calculent donc sur les
 * faits ENTIERS ; le filtre ne retient, à la fin, que les lignes à afficher
 * (`retientCompte`). Les tuiles et le registre restent d'accord parce qu'ils
 * lisent les mêmes lignes retenues.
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

/** Le filtre retient-il une ligne de ce compte (`null` : non précisé) ? */
/**
 * Le filtre qu'on applique vraiment : un compte qui n'existe plus (retiré ici,
 * ou depuis un autre appareil) vaut « Tous ». Le remettre dans le gestionnaire du
 * clic ne couvrirait que le retrait fait sur cet écran ; calculé à l'affichage,
 * il couvre aussi la synchronisation — sinon la liste serait vide, sans un mot.
 */
export const filtreEffectif = (filtre: FiltreCompte, comptes: readonly { readonly id: string }[]): FiltreCompte =>
  filtre === TOUS_LES_COMPTES || filtre === SANS_COMPTE || comptes.some((c) => c.id === filtre) ? filtre : TOUS_LES_COMPTES;

export const retientCompte = (filtre: FiltreCompte, compte: string | null | undefined): boolean =>
  filtre === TOUS_LES_COMPTES || (filtre === SANS_COMPTE ? (compte ?? null) === null : compte === filtre);

/**
 * Reste-t-il des dépenses ou des opérations sans compte ? C'est ce qui décide
 * d'offrir « Non précisé » : un choix qui ne montrerait jamais rien serait du
 * bruit, et le jour où des lignes d'avant les comptes existent, il est le seul
 * moyen de les retrouver pour les rattacher.
 */
export function aDesLignesSansCompte(faits: Faits): boolean {
  const rapproches = comptesDesRapprochements(faits.mouvementsBancaires, faits.regroupements);
  return faits.mouvementsBancaires.some((m) => (m.compteId ?? null) === null)
    || faits.depenses.some((d) => compteDeDepense(d.id, d.compteId, rapproches) === null);
}
