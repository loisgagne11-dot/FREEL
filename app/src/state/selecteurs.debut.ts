import type { DateISO, Mois } from '../domain/types';
import { decalerMois } from '../domain/calculs/periode';
import type { Faits } from './schema';

/**
 * Le premier mois dont on sait quelque chose : le début d'activité, sinon le
 * premier encaissement. Un mois d'avant l'activité compté pour zéro ferait
 * lire un bénéfice moyen d'un tiers trop bas à qui a commencé en octobre.
 */
export function premierMoisConnu(faits: Faits): Mois | null {
  const dates = [
    faits.entreprise.debutActivite,
    ...faits.recettes.map((r) => r.encaisseeLe)
  ].filter((d): d is DateISO => d !== null).sort();
  return (dates[0]?.slice(0, 7) as Mois | undefined) ?? null;
}

/**
 * Les mois d'un « mois ordinaire » : les douze derniers ENTIERS, bornés au
 * début de l'activité. Vide avant le premier mois entier.
 *
 * La seule fenêtre de ce qu'un mois coûte. La Trésorerie moyennait six mois,
 * l'Analyse douze : une assurance annuelle de 600 € pesait 100 € par mois sur
 * l'une quand elle tombait dans les six derniers mois, rien du tout sinon, et
 * les deux écrans disaient deux « dépenses d'un mois » selon le jour où on les
 * ouvrait. Douze, parce que l'URSSAF trimestrielle, la CFE de décembre et les
 * abonnements annuels y passent tous une fois ; entiers, parce que le mois en
 * cours n'a pas encore ses dépenses ; bornés, parce qu'un mois d'avant
 * l'activité compté pour zéro tirerait la moyenne vers le bas.
 */
export function moisDUnMoisOrdinaire(faits: Faits, m0: Mois): readonly Mois[] {
  const au = decalerMois(m0, -1);
  const premier = premierMoisConnu(faits);
  const douze = decalerMois(m0, -12);
  const liste: Mois[] = [];
  for (let m = premier !== null && premier > douze ? premier : douze; m <= au; m = decalerMois(m, 1)) liste.push(m);
  return liste;
}
