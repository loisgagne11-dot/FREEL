import type { DateISO, Euros, Mois, Resolution } from '../types';

/**
 * Les seuils de l'année, franchis par ce qui est DÉJÀ émis et signé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX DATES DE FRANCHISSEMENT, PARCE QU'ELLES RÉPONDENT À DEUX QUESTIONS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le rythme de l'encaissé, prolongé jusqu'en décembre (`allure`), répond à
 * « si l'année continue comme elle a commencé ». Il ignore ce qu'on sait déjà
 * de la suite : la mission signée qui démarre en septembre, la grosse facture
 * émise hier et due dans quarante-cinq jours. Un indépendant qui démarre une
 * mission à 650 € par jour en octobre franchit la franchise de TVA en
 * novembre, quand le rythme de janvier à juin annonçait « non atteint d'ici le
 * 31 décembre ».
 *
 * Celui-ci ne prolonge rien : il additionne l'encaissé et l'attendu — les
 * factures émises à leur échéance, le planning signé au délai de paiement du
 * client (`encaissementsAttendusParMois`, la même source que la projection de
 * trésorerie). Aucun prospect, aucune tendance : un seuil n'est pas franchi
 * par un devis.
 */
export type FranchissementPipeline =
  | { readonly statut: 'depasse' }
  | { readonly statut: 'prevu'; readonly mois: Mois }
  | { readonly statut: 'non_atteint' };

/**
 * Le mois où l'encaissé de l'année, augmenté de l'attendu mois par mois,
 * atteint le seuil — la comparaison de `franchissementPrevu`, à l'euro près :
 * deux définitions du franchissement donneraient deux mois pour un même seuil,
 * côte à côte sur la même jauge.
 *
 * `attendus` ne porte que les mois de l'année regardée, dans l'ordre : ce
 * qui s'encaisse en janvier compte pour l'année suivante.
 */
export function franchissementParLePipeline(
  encaisse: Euros,
  seuil: Euros,
  attendus: readonly { readonly mois: Mois; readonly montant: Euros }[]
): FranchissementPipeline {
  if (encaisse >= seuil) return { statut: 'depasse' };
  let cumul: number = encaisse;
  for (const a of attendus) {
    cumul += a.montant;
    if (cumul >= seuil) return { statut: 'prevu', mois: a.mois };
  }
  return { statut: 'non_atteint' };
}

/** Ce que les deux comptes de jours reçoivent : un seuil, ce qui y compte déjà, les tarifs signés. */
interface CompteDeJours {
  readonly seuil: Euros;
  readonly dejaCompte: Euros;
  /** Le tarif de chaque mission signée de l'année ; un tarif nul n'est pas un tarif. */
  readonly tjms: readonly Euros[];
  readonly mois: Mois;
  readonly aujourdhui: DateISO;
  /**
   * Ce que des jours posés peuvent encore retirer de `dejaCompte` : le planning
   * à venir payé avant la fin de l'année. Les factures déjà envoyées n'en sont
   * pas — on ne « pose » pas une journée déjà facturée. Absent : tout l'est.
   */
  readonly amovible?: Euros;
}

/** Le tarif moyen des missions signées — celui par lequel les jours se comptent ; `null` sans tarif. */
export function tarifMoyen(tjms: readonly Euros[]): number | null {
  const tarifs = tjms.filter((t) => t > 0);
  return tarifs.length === 0 ? null : tarifs.reduce<number>((s, t) => s + t, 0) / tarifs.length;
}

const SANS_TARIF = 'aucune mission signée de l’année ne porte de tarif journalier';
/** Le motif que l'écran reconnaît pour dire « poser des jours n'y suffit pas ». */
export const HORS_DE_PORTEE = 'le dépassement vient de factures déjà envoyées : aucun jour posé ne le retire';
const auTarif = (moyen: number): string => `au tarif moyen des missions signées de l’année, ${Math.round(moyen)} € par jour`;

/**
 * Combien de jours on peut encore facturer avant le seuil, au tarif moyen des
 * missions signées de l'année.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AU TARIF DES CONTRATS, PAS À UN TARIF DEVINÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le nombre ne vaut que son tarif. Sans mission signée qui en porte un, il n'y
 * a pas de « jour » à compter : on s'abstient, avec le motif, plutôt que de
 * diviser par un tarif inventé — « encore 37 500 jours » à 1 € ne dirait rien,
 * « encore 75 jours » à 500 € devinés dirait faux. Arrondi à l'inférieur : 28,4
 * jours, c'est 28 jours facturables, le vingt-neuvième franchit.
 *
 * « Déjà compté » est l'année PROJETÉE depuis le lot 50 — l'encaissé plus ce
 * qui s'encaissera avant le 31 décembre —, pour la Trésorerie comme pour
 * l'Analyse : un jour « encore facturable » que le planning signé a déjà
 * réservé n'est plus libre. Les deux écrans disaient 122 et 83 jours pour le
 * même plafond.
 */
export function joursFacturablesAvantSeuil(c: CompteDeJours): Resolution<number> {
  const moyen = tarifMoyen(c.tjms);
  if (moyen === null) return { statut: 'refuse', motif: SANS_TARIF };
  return {
    statut: 'hypothese',
    valeur: Math.max(0, Math.floor((c.seuil - c.dejaCompte) / moyen)),
    source: auTarif(moyen),
    verifieLe: c.aujourdhui,
    depuis: c.mois
  };
}

/**
 * L'autre sens : combien de jours retirer de l'année pour repasser sous le
 * seuil, quand ce qui y compte déjà le dépasse — zéro sinon. Arrondi au-dessus :
 * 6,2 jours de trop, c'est 7 jours à poser, le sixième ne suffit pas.
 *
 * Refusé quand le dépassement excède ce que des jours posés peuvent retirer
 * (`amovible`). Le cas du propriétaire, le 29/11 : une année projetée au-dessus
 * du plafond par deux factures de septembre et d'octobre pas encore payées,
 * aucune journée à venir payée avant janvier — l'écran disait « pose 9 jours »,
 * et ces neuf jours, posés en décembre, n'auraient rien retiré de l'année :
 * leur paiement serait tombé en janvier de toute façon.
 */
export function joursAPoserSousLeSeuil(c: CompteDeJours): Resolution<number> {
  const moyen = tarifMoyen(c.tjms);
  if (moyen === null) return { statut: 'refuse', motif: SANS_TARIF };
  const exces = c.dejaCompte - c.seuil;
  if (c.amovible !== undefined && exces > c.amovible) {
    return { statut: 'refuse', motif: HORS_DE_PORTEE };
  }
  return {
    statut: 'hypothese',
    valeur: Math.max(0, Math.ceil((c.dejaCompte - c.seuil) / moyen)),
    source: auTarif(moyen),
    verifieLe: c.aujourdhui,
    depuis: c.mois
  };
}
