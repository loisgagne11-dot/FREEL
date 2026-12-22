import type { Euros, Mois, Resolution, TypeActivite } from '../types';
import { euros } from '../types';
import {
  type BaremeIR, type SituationDecote, baremeIR, brutPlafonne, decote, impotDuFoyer, irParTranches, situationDecote,
  surcroitDImpot
} from '../bareme/impot';
import { revenuApresAbattement, tauxAbattement } from '../bareme/abattement';

/**
 * L'impôt du foyer, ligne à ligne : ce que l'écran Simulateurs dessine en
 * escalier.
 *
 * Aucun calcul concurrent ici : le total sort d'`impotDuFoyer`, la part de
 * l'activité de `surcroitDImpot`, les deux fonctions de la provision et des
 * comparateurs. Ce module ne fait que rendre VISIBLES les étapes qu'elles
 * enchaînent — tranches, quotient plafonné, décote, réductions, crédits — et
 * leur somme est le total, au centime (tenu par un test).
 */

export interface EntreesImpotFoyer {
  readonly ca: number;
  /** Net imposables, hors de l'activité. */
  readonly autresRevenus: number;
  readonly per: number;
  readonly pensions: number;
  readonly reductions: number;
  readonly credits: number;
  readonly parts: number;
  readonly impositionCommune: boolean | null;
}

/** Une marche : le revenu du FOYER qui tombe dans une tranche, et son impôt. */
export interface MarcheImpot {
  readonly taux: number;
  readonly revenu: number;
  readonly impot: number;
}

export interface DetailImpotFoyer {
  readonly tauxAbattement: number;
  /** Le revenu de l'activité après abattement. */
  readonly revenuActivite: Euros;
  readonly imposable: Euros;
  readonly marches: readonly MarcheImpot[];
  /** Ce que le plafond du quotient familial ajoute à la somme des marches. */
  readonly quotientPlafonne: number;
  readonly decote: number;
  readonly reductions: number;
  readonly credits: number;
  /** Négatif quand les crédits dépassent l'impôt : une restitution. */
  readonly impot: Euros;
  /** Ce que l'activité ajoute à cet impôt. */
  readonly impotActivite: Euros;
  /** L'impôt divisé par le revenu imposable ; `null` sans revenu ou sans impôt. */
  readonly tauxMoyen: number | null;
  /** Le revenu fiscal de référence que ces revenus donneraient : versements PER rajoutés (CGI 1417, IV). */
  readonly revenuFiscalDeReference: Euros;
  /** La situation manque et change le montant : la plus coûteuse a été retenue. */
  readonly situationDecisive: boolean;
}

/**
 * La situation à retenir : la vraie, ou la plus coûteuse des deux quand le
 * foyer ne l'a pas dite. Une provision trop haute revient, une trop basse se
 * paie de sa poche.
 */
export function situationRetenue(
  revenu: number, parts: number, impositionCommune: boolean | null, b: BaremeIR
): { readonly situation: SituationDecote; readonly decisive: boolean } {
  const connue = situationDecote(parts, impositionCommune);
  if (connue !== null) return { situation: connue, decisive: false };
  const pour = (situation: SituationDecote): number => impotDuFoyer(
    revenu, parts, b.tranches, { parametres: b.decote, situation }, { plafondDemiPart: b.plafondDemiPart }
  );
  const seul = pour('seul');
  const commune = pour('commune');
  return { situation: seul >= commune ? 'seul' : 'commune', decisive: Math.abs(seul - commune) >= 0.01 };
}

export function detailImpotFoyer(e: EntreesImpotFoyer, m: Mois, type: TypeActivite): Resolution<DetailImpotFoyer> {
  const abattement = tauxAbattement(m, type);
  if (abattement.statut === 'refuse') return abattement;
  const activite = revenuApresAbattement(euros(e.ca), m, type);
  if (activite.statut === 'refuse') return activite;
  const b = baremeIR(m);
  if (b.statut === 'refuse') return b;

  const { tranches, plafondDemiPart } = b.valeur;
  const parts = Math.max(1, e.parts);
  const deductions = e.per + e.pensions;
  const imposable = Math.max(0, activite.valeur + e.autresRevenus - deductions);
  const { situation, decisive } = situationRetenue(imposable, parts, e.impositionCommune, b.valeur);
  const decoteFoyer = { parametres: b.valeur.decote, situation };
  const allegements = { plafondDemiPart, reductions: e.reductions, credits: e.credits };

  const marches = tranches.flatMap((t, i): readonly MarcheImpot[] => {
    const haut = (tranches[i + 1]?.seuil ?? Infinity) * parts;
    const revenu = Math.min(imposable, haut) - t.seuil * parts;
    return revenu > 0 ? [{ taux: t.taux, revenu, impot: revenu * t.taux }] : [];
  });
  const auxTranches = irParTranches(euros(imposable / parts), tranches) * parts;
  const brut = imposable <= 0 ? 0 : brutPlafonne(imposable, parts, tranches, situation, plafondDemiPart);
  const laDecote = decote(brut, situation, b.valeur.decote);
  const impot = impotDuFoyer(imposable, parts, tranches, decoteFoyer, allegements);

  const valeur: DetailImpotFoyer = {
    tauxAbattement: abattement.valeur,
    revenuActivite: activite.valeur,
    imposable: euros(imposable),
    marches,
    quotientPlafonne: Math.max(0, brut - auxTranches),
    decote: laDecote,
    // Elles ne descendent pas l'impôt sous zéro : seule la part utile s'affiche.
    reductions: Math.min(brut - laDecote, e.reductions),
    credits: e.credits,
    impot,
    impotActivite: surcroitDImpot(activite.valeur, e.autresRevenus, deductions, parts, tranches, decoteFoyer, allegements),
    tauxMoyen: imposable > 0 && impot > 0 ? impot / imposable : null,
    revenuFiscalDeReference: euros(Math.max(0, activite.valeur + e.autresRevenus - e.pensions)),
    situationDecisive: decisive
  };
  const hypothese = [b, abattement, activite].find((r) => r.statut === 'hypothese');
  return hypothese !== undefined && hypothese.statut === 'hypothese'
    ? { ...hypothese, source: b.source, verifieLe: b.verifieLe, valeur }
    : { statut: 'publie', valeur, source: b.source, verifieLe: b.verifieLe };
}

/**
 * Le chiffre d'affaires qu'il reste à encaisser avant la tranche du dessus,
 * abattement compris ; `null` dans la dernière tranche ou sans barème.
 *
 * On cherche le revenu où le taux du prochain euro CHANGE, plutôt que de lire
 * le seuil suivant : quotient plafonné, le foyer est taxé comme s'il n'avait
 * que ses parts de base, et sa tranche monte bien avant le seuil multiplié par
 * ses parts. Contre-exemple : seul, 2 parts, 80 000 € imposables — le seuil lu
 * dirait « encore 89 154 € de revenu avant 41 % », alors qu'il en reste 4 577 €.
 *
 * La décote est laissée de côté : elle fait bouger le taux du prochain euro à
 * l'intérieur d'une tranche, et ce n'est pas la question posée.
 */
export function caAvantTrancheSuivante(
  e: EntreesImpotFoyer, m: Mois, type: TypeActivite
): { readonly ca: number; readonly taux: number } | null {
  const b = baremeIR(m);
  const detail = detailImpotFoyer(e, m, type);
  if (b.statut === 'refuse' || detail.statut === 'refuse') return null;
  const parts = Math.max(1, e.parts);
  const { imposable, tauxAbattement: abattement } = detail.valeur;
  const { situation } = situationRetenue(imposable, parts, e.impositionCommune, b.valeur);
  const brut = (r: number): number => brutPlafonne(r, parts, b.valeur.tranches, situation, b.valeur.plafondDemiPart);
  /* Le taux du prochain euro, lu sur dix euros : `euros` arrondit au centime, et
     deux parts en font deux — sur un seul euro, 41 % se lisait 42 %. */
  const tauxA = (r: number): number => {
    const pente = (brut(r + 10) - brut(r)) / 10;
    return b.valeur.tranches.reduce((t, x) => (x.taux <= pente + 0.005 ? x.taux : t), 0);
  };
  const actuel = tauxA(imposable);
  if (actuel >= (b.valeur.tranches.at(-1)?.taux ?? 0)) return null;
  // L'impôt monte droit tant qu'on reste dans la tranche : on cherche où il la quitte.
  const depart = brut(imposable);
  let bas = imposable as number;
  let haut = 1e7;
  while (haut - bas > 0.01) {
    const milieu = (bas + haut) / 2;
    if (brut(milieu) - depart > actuel * (milieu - imposable) + 0.05) haut = milieu; else bas = milieu;
  }
  // Le revenu qui atteint le seuil, repassé avant abattement et déductions.
  const seuil = Math.round(bas);
  const ca = (seuil - e.autresRevenus + e.per + e.pensions) / (1 - abattement) - e.ca;
  return { ca: Math.max(0, ca), taux: tauxA(haut + 1) };
}
