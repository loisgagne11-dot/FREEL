import type { Euros, Mois, Ratio, Resolution, TypeActivite } from '../types';
import { euros } from '../types';
import {
  type BaremeIR, baremeIR, situationDecote, situationDecoteDecisive, surcroitDImpot, tauxVersementLiberatoire
} from '../bareme/impot';
import { revenuApresAbattement } from '../bareme/abattement';

/**
 * Versement libératoire ou barème progressif ?
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE SEUL ARBITRAGE DU PROJET QUI PORTE UNE DATE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'option pour le versement libératoire s'exerce avant le **30 septembre**
 * de l'année N pour s'appliquer à l'année N+1. Passée cette date, le choix
 * est fait pour douze mois, quel que soit ce qu'on découvre ensuite.
 *
 * C'est la raison d'être de ce module : mettre les deux montants côte à côte
 * pendant qu'il est encore temps de choisir.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QU'IL COMPARE, ET CE QU'IL NE SAIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le versement libératoire est un pourcentage du CHIFFRE D'AFFAIRES : il se
 * paie même sans bénéfice, et il ignore la situation du foyer. Le barème
 * s'applique au revenu APRÈS abattement, dans un foyer qui a ses propres
 * revenus et ses propres parts.
 *
 * On ne peut donc pas comparer « l'impôt de l'activité » d'un côté à un taux
 * de l'autre : il faut mesurer ce que l'activité AJOUTE à l'impôt du foyer —
 * l'impôt avec elle, moins l'impôt sans elle. C'est ce surcroît qui se
 * compare aux 2,2 %.
 *
 * La décote est appliquée — elle l'est des deux côtés du surcroît, voir
 * `surcroitDImpot`. Elle était écartée au motif qu'elle « surestime le barème
 * en bas de l'échelle » ; c'est faux dans la zone où elle s'éteint, où elle
 * renchérit au contraire chaque euro gagné de 45,25 %. Son plafond dépend de
 * la situation du foyer : inconnue, c'est le cas le moins favorable qui est
 * retenu, et `situationDecisive` dit quand la réponse changerait le résultat.
 *
 * Deux simplifications restent assumées, et l'écran les dit :
 *
 *   · pas de plafonnement du quotient familial, qui le renchérit pour les
 *     foyers aisés à plusieurs parts — le barème est donc SOUS-estimé en
 *     haut ;
 *   · aucune réduction ni crédit d'impôt.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE CONDITION QUE CE MODULE NE VÉRIFIE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'option n'est ouverte que si le revenu fiscal de référence du foyer, deux
 * ans plus tôt, ne dépasse pas un plafond. Ce plafond est un nombre officiel
 * daté que l'application ne porte pas — et l'invariant n°1 interdit de
 * l'écrire au jugé. Le comparateur rend donc l'arithmétique, jamais
 * l'éligibilité, et l'écran doit le dire.
 */

export interface FoyerFiscal {
  /** Nombre de parts. 1 pour un célibataire sans enfant, 2 pour un couple… */
  readonly parts: number;
  /**
   * Revenu imposable du foyer HORS cette activité — salaire du conjoint,
   * revenus fonciers…
   *
   * C'est lui qui décide de la tranche où le revenu de l'activité vient
   * s'empiler, et donc du taux réellement supporté. L'ignorer reviendrait à
   * comparer les 2,2 % à un impôt calculé comme si l'activité était le seul
   * revenu du foyer — c'est-à-dire à toujours conclure en faveur du barème.
   */
  readonly autresRevenus: Euros;
  /** Marié ou pacsé (`true`), seul (`false`), ou pas renseigné (`null`). */
  readonly impositionCommune?: boolean | null;
  /**
   * Ce que le foyer déduit de son revenu (PER, pensions alimentaires), et ses
   * réductions et crédits d'impôt : les mêmes entrées que la provision, pour
   * qu'il n'existe qu'un « impôt de l'activité » (lot fiscal). Absents : zéro.
   */
  readonly deductions?: number;
  readonly reductions?: number;
  readonly credits?: number;
}

export interface Comparaison {
  /** Impôt dû au titre de l'activité, en versement libératoire. */
  readonly versementLiberatoire: Euros;
  readonly tauxVl: Ratio;
  /** Surcroît d'impôt du foyer imputable à l'activité, au barème. */
  readonly bareme: Euros;
  /** Revenu de l'activité après abattement, l'assiette du barème. */
  readonly revenuApresAbattement: Euros;
  /**
   * Écart, positif quand le versement libératoire coûte PLUS.
   *
   * Le signe est celui de la question posée — « est-ce que le VL me coûte
   * plus cher ? » — et non l'inverse : une économie affichée en négatif se
   * lit à contresens une fois sur deux.
   */
  readonly ecart: Euros;
  /** Ce qui est le moins cher, ou `null` à égalité stricte. */
  readonly avantage: 'versement_liberatoire' | 'bareme' | null;
  /**
   * La situation du foyer n'est pas connue et elle changerait le montant au
   * barème : le cas le moins favorable a été retenu, l'écran doit le dire.
   */
  readonly situationDecisive: boolean;
}

/**
 * L'impôt de l'activité au barème, dans son foyer : ce que le revenu après
 * abattement AJOUTE à l'impôt du foyer — l'impôt avec l'activité, moins celui
 * sans elle —, décote, plafond du quotient et allègements compris.
 *
 * Une seule règle pour le comparateur et le simulateur d'impôt (lot 73,
 * audit du 19/12) : le simulateur comptait une personne seule sans autre
 * revenu, et disait 7 455 € sous les 9 859 € du comparateur, pour le même
 * chiffre d'affaires sur le même écran.
 */
export function impotDeLActiviteAuBareme(
  revenu: Euros, bareme: BaremeIR, foyer: FoyerFiscal
): { readonly impot: Euros; readonly situationDecisive: boolean } {
  const parts = Math.max(1, foyer.parts);
  const decoteFoyer = { parametres: bareme.decote, situation: situationDecote(parts, foyer.impositionCommune ?? null) };
  const deduction = foyer.deductions ?? 0;
  const allegements = {
    plafondDemiPart: bareme.plafondDemiPart, reductions: foyer.reductions ?? 0, credits: foyer.credits ?? 0
  };
  return {
    impot: surcroitDImpot(revenu, foyer.autresRevenus, deduction, parts, bareme.tranches, decoteFoyer, allegements),
    situationDecisive: situationDecoteDecisive(revenu, foyer.autresRevenus, deduction, parts, bareme.tranches, decoteFoyer, allegements)
  };
}

/**
 * Compare les deux régimes sur un chiffre d'affaires annuel.
 *
 * Rend un `Resolution` : si le barème ou le taux ne couvrent pas la période,
 * on REFUSE plutôt que d'avancer un chiffre. Un arbitrage qui engage douze
 * mois ne se prend pas sur une extrapolation silencieuse.
 */
export function comparerRegimes(
  caAnnuel: Euros,
  m: Mois,
  type: TypeActivite,
  foyer: FoyerFiscal
): Resolution<Comparaison> {
  const tauxR = tauxVersementLiberatoire(m, type);
  if (tauxR.statut === 'refuse') return tauxR;

  const revenuR = revenuApresAbattement(caAnnuel, m, type);
  if (revenuR.statut === 'refuse') return revenuR;

  const tranchesR = baremeIR(m);
  if (tranchesR.statut === 'refuse') return tranchesR;

  const vl = euros(caAnnuel * tauxR.valeur);
  const { impot: bareme, situationDecisive } = impotDeLActiviteAuBareme(revenuR.valeur, tranchesR.valeur, foyer);

  const ecart = euros(vl - bareme);
  const valeur: Comparaison = {
    versementLiberatoire: vl,
    tauxVl: tauxR.valeur,
    bareme,
    revenuApresAbattement: revenuR.valeur,
    ecart,
    avantage: ecart === 0 ? null : (ecart > 0 ? 'bareme' : 'versement_liberatoire'),
    situationDecisive
  };

  // L'hypothèse se propage : si l'un des trois éléments est extrapolé, le
  // résultat l'est. Le taire ferait passer une projection pour un fait.
  const hypothese = [tauxR, revenuR, tranchesR].find((r) => r.statut === 'hypothese');
  if (hypothese !== undefined && hypothese.statut === 'hypothese') {
    return {
      statut: 'hypothese',
      valeur,
      source: hypothese.source,
      verifieLe: hypothese.verifieLe,
      depuis: hypothese.depuis
    };
  }

  return {
    statut: 'publie', valeur, source: tauxR.source, verifieLe: tauxR.verifieLe
  };
}
