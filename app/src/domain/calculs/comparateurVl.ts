import type { Euros, Mois, Ratio, Resolution, TypeActivite } from '../types';
import { euros } from '../types';
import {
  baremeIR, impotDuFoyer, situationDecote, situationDecoteDecisive, surcroitDImpot, tauxVersementLiberatoire
} from '../bareme/impot';
import { revenuApresAbattement } from '../bareme/abattement';
import { situationRetenue } from './impotDuFoyer.detail';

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
 * On compare donc l'impôt du FOYER dans les deux cas, pas un taux à un autre.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE LIBÉRATOIRE NE LIBÈRE PAS LES AUTRES REVENUS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le comparateur mettait 2,2 % du chiffre d'affaires en face du surcroît
 * d'impôt dû à l'activité, comme si, l'option prise, les autres revenus du
 * foyer restaient imposés au taux qu'ils auraient seuls. C'est faux : ils le
 * sont au TAUX EFFECTIF, calculé avec le revenu de l'activité (CGI 197 C,
 * BOI-BIC-DECLA-10-40-20, § 330-340). Contre-exemple : 79 680 € de chiffre
 * d'affaires, 31 000 € de salaire, deux parts — l'ancien calcul annonçait
 * environ 8 700 € de gain, il n'est que de 5 347 € (5 938 € contre 11 285 €).
 *
 * La décote est appliquée. Son plafond dépend de la situation du foyer :
 * inconnue, c'est le cas le plus coûteux qui est retenu, et
 * `situationDecisive` dit quand la réponse changerait le résultat.
 *
 * Le droit à l'option — le revenu fiscal de référence de N−2 sous un plafond —
 * se lit dans `bareme/plafondVl.ts` ; ce module ne rend que l'arithmétique.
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
  /** Tout l'impôt du foyer au barème. */
  readonly foyerAuBareme: Euros;
  /** Tout l'impôt du foyer avec l'option : le versement, plus les autres revenus au taux effectif. */
  readonly foyerAvecVersement: Euros;
  /** Ce que les autres revenus paient encore, l'option prise. */
  readonly autresRevenusAvecVersement: Euros;
  /** Revenu de l'activité après abattement, l'assiette du barème. */
  readonly revenuApresAbattement: Euros;
  /**
   * Écart des deux impôts du FOYER, positif quand le versement libératoire
   * coûte PLUS.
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

  const b = tranchesR.valeur;
  const vl = euros(caAnnuel * tauxR.valeur);
  const parts = Math.max(1, foyer.parts);
  const deductions = foyer.deductions ?? 0;
  const reductions = foyer.reductions ?? 0;
  const credits = foyer.credits ?? 0;
  const allegements = { plafondDemiPart: b.plafondDemiPart, reductions, credits };
  const commune = foyer.impositionCommune ?? null;
  const decoteFoyer = { parametres: b.decote, situation: situationDecote(parts, commune) };
  const bareme = surcroitDImpot(revenuR.valeur, foyer.autresRevenus, deductions, parts, b.tranches, decoteFoyer, allegements);

  const imposable = Math.max(0, revenuR.valeur + foyer.autresRevenus - deductions);
  const retenue = { parametres: b.decote, situation: situationRetenue(imposable, parts, commune, b).situation };
  const foyerAuBareme = impotDuFoyer(imposable, parts, b.tranches, retenue, allegements);
  // Le taux effectif : l'impôt de tout le revenu, réductions non déduites,
  // rapporté à ce revenu. Les réductions s'imputent ensuite sur ce qui reste dû.
  const theorique = impotDuFoyer(imposable, parts, b.tranches, retenue, { plafondDemiPart: b.plafondDemiPart });
  const autresNets = Math.max(0, foyer.autresRevenus - deductions);
  const surLesAutres = imposable > 0 ? theorique * Math.min(1, autresNets / imposable) : 0;
  const autresRevenusAvecVersement = euros(Math.max(0, surLesAutres - reductions));
  const foyerAvecVersement = euros(vl + autresRevenusAvecVersement - credits);

  const ecart = euros(Math.round((foyerAvecVersement - foyerAuBareme) * 100) / 100);
  const valeur: Comparaison = {
    versementLiberatoire: vl,
    tauxVl: tauxR.valeur,
    bareme,
    foyerAuBareme,
    foyerAvecVersement,
    autresRevenusAvecVersement,
    revenuApresAbattement: revenuR.valeur,
    ecart,
    avantage: ecart === 0 ? null : (ecart > 0 ? 'bareme' : 'versement_liberatoire'),
    situationDecisive: situationDecoteDecisive(
      revenuR.valeur, foyer.autresRevenus, deductions, parts, b.tranches, decoteFoyer, allegements
    )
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
