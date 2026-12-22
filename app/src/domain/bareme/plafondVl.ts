/**
 * Le plafond de revenu fiscal de référence au-delà duquel le versement
 * libératoire n'est pas ouvert (CGI art. 151-0).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN NOMBRE QUI NE SE RECOPIE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Pour opter en année Y, le revenu fiscal de référence de Y−2 ne doit pas
 * dépasser, pour une part, la limite supérieure de la DEUXIÈME tranche du
 * barème fixé l'année précédant l'option — celui des revenus de Y−2. Majoré de
 * 50 % par demi-part et de 25 % par quart : le plafond vaut cette limite fois
 * le nombre de parts. 29 315 € pour 2026 (barème des revenus 2024), 29 579 €
 * pour 2027 (revenus 2025).
 *
 * Ces montants ne sont écrits nulle part ici : ils se lisent sur les tranches
 * de `PERIODES_IR`. Une copie aurait sa propre date de vérification, et le jour
 * où le barème des revenus 2026 entre dans `impot.ts`, le plafond de 2028 se
 * trouverait sans personne pour le recopier.
 *
 * Un barème PAS ENCORE publié rend une hypothèse, sur le dernier connu : en
 * décembre 2026 on regarde déjà l'option de 2028, dont le barème sort en
 * février. L'écran dit alors « plafond estimé » (planche validée le 22/12) :
 * sans ce mot, quelques centaines d'euros feraient lire un droit qu'on n'a
 * pas. Une année plus ancienne que le premier barème saisi, elle, refuse.
 *
 * Chargé avec le seul comparateur : rien de ceci n'a sa place au premier
 * rendu.
 */

import { type DateISO, type Euros, type Resolution, dateISO, euros, mois } from '../types';
import { baremeIR } from './impot';

export function plafondRfrVersementLiberatoire(annee: number, parts: number | null): Resolution<Euros> {
  const revenus = annee - 2;
  const bareme = baremeIR(mois(`${revenus}-01`));
  if (bareme.statut === 'refuse') return bareme;
  // L'index, et non le taux de 11 % : le texte dit « deuxième tranche », et
  // c'est la deuxième qu'il vise si une loi de finances en change le taux.
  const limite = bareme.valeur.tranches[2]?.seuil;
  if (limite === undefined) return { statut: 'refuse', motif: 'Barème sans troisième tranche.' };
  return {
    ...bareme,
    valeur: euros(limite * (parts ?? 1)),
    source: `CGI art. 151-0 ; limite haute de la deuxième tranche du barème — ${bareme.source}`
  };
}

/** Ce qu'on peut encore demander : l'année où l'option vaudrait, et le dernier jour pour la prendre. */
export interface OptionVlOuverte {
  readonly annee: number;
  readonly limite: DateISO;
}

/**
 * L'option pour le versement libératoire encore ouverte aujourd'hui.
 *
 * Elle se demande « au plus tard le 30 septembre N pour une application
 * l'année suivante », et se dénonce à la même date (relevé le 21/12/2026) :
 * https://www.impots.gouv.fr/professionnel/le-versement-liberatoire
 * — sauf dans les premiers mois d'activité : à la création, elle se demande
 * jusqu'au dernier jour du troisième mois qui suit, et vaut dès le début.
 * Annoncer le plafond de l'an prochain à qui crée en février et peut encore
 * opter pour cette année-ci lui ferait vérifier le mauvais revenu.
 *
 * Passé le 30 septembre, l'année qui vient est FERMÉE : c'est la suivante qui
 * s'ouvre. Le comparateur annonçait encore 2027 en décembre 2026, « avant le
 * 30 septembre de cette année », quand Réglages savait déjà que le changement
 * n'aurait effet qu'en 2028 (lot 80).
 */
export function optionVlOuverte(aujourdhui: DateISO, debutActivite: DateISO | null): OptionVlOuverte {
  if (debutActivite !== null) {
    const a = Number(debutActivite.slice(0, 4));
    // Le premier jour du quatrième mois qui suit celui du début : la fin du
    // troisième en est la veille. Février → 31 mai ; novembre → 28 février.
    const m = Number(debutActivite.slice(5, 7)) + 4;
    const lendemain = new Date(Date.UTC(a, m - 1, 1));
    const limite = dateISO(new Date(lendemain.getTime() - 86_400_000).toISOString().slice(0, 10));
    if (aujourdhui <= limite) return { annee: a, limite };
  }
  const courante = Number(aujourdhui.slice(0, 4));
  const derniere = aujourdhui <= `${courante}-09-30` ? courante : courante + 1;
  return { annee: derniere + 1, limite: dateISO(`${derniere}-09-30`) };
}
