import { type Mois, type TypeActivite, type Euros, euros, mois as moisDe } from '../domain/types';
import { champsDuFoyerManquants, type FoyerFiscalImpot } from '../domain/calculs/provisionImpotRevenu';
import type { EntreesImpotFoyer } from '../domain/calculs/impotDuFoyer.detail';
import type { FoyerFiscal } from '../domain/calculs/comparateurVl';
import type { Faits } from './schema';
import { caDeLAnnee } from './selecteurs.pipeline';
import { foyerDe } from './selecteurs.foyer';

/**
 * Ce que les quatre simulateurs partagent : le revenu d'une année, rempli avec
 * les faits, et ce qu'on essaie par-dessus.
 *
 * Chaque simulateur tenait ses propres champs : on corrigeait ses parts dans
 * l'un, et l'autre répondait encore pour l'ancien foyer. Un seul jeu de
 * saisies, tenu par l'écran, par année — celles de 2025 ne valent pas pour 2026.
 */
export type ChampFoyer = 'ca' | 'autres' | 'per' | 'pensions' | 'reductions' | 'credits';
export type Situation = 'seul' | 'commune' | '';
export interface SaisiesImpot extends Partial<Record<ChampFoyer, string>> {
  readonly parts?: number;
  readonly situation?: Situation;
}

/** « 79 680 », « 79680,5 » : un nombre. Vide n'est pas zéro. */
export function lireNombre(texte: string): number | null {
  if (texte.trim() === '') return null;
  const n = Number(texte.replace(/[\s\u202f\u00a0]/gu, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export interface RevenuDUneAnnee {
  readonly annee: number;
  readonly mois: Mois;
  readonly type: TypeActivite;
  /** `null` : rien d'encaissé ni d'attendu, et rien de saisi. */
  readonly ca: number | null;
  /** La part déjà encaissée du chiffre d'affaires des faits. */
  readonly caEncaisse: number;
  /** La part prévue du chiffre d'affaires des faits : factures à recevoir et planning. */
  readonly caPrevu: number;
  /** Ce qu'est `ca` : un montant essayé, l'encaissé d'une année close, celui à ce jour, ou le projeté au 31 décembre. */
  readonly natureDuCa: 'essai' | 'clos' | 'encaisse' | 'projete';
  readonly foyer: FoyerFiscalImpot;
  /** Les champs du foyer que ni Réglages ni l'essai ne donnent. */
  readonly manquants: readonly string[];
  /** Les entrées du calcul, ce qui manque compté à zéro, une part, situation inconnue. */
  readonly entrees: EntreesImpotFoyer;
}

/**
 * Le chiffre d'affaires de l'année en cours est celui de la provision d'impôt :
 * encaissé, plus les encaissements attendus d'ici décembre. Une seconde
 * projection ici aurait affiché un impôt que le Pilote ne provisionne pas.
 */
export function revenuDeLAnnee(
  faits: Faits, annee: number, saisies: SaisiesImpot = {}, maintenant: Date = new Date()
): RevenuDUneAnnee {
  const { encaisse, attendu: caPrevu, projete } = caDeLAnnee(faits, annee, maintenant);
  const caDesFaits = Math.round(projete);
  const base = foyerDe(faits, annee);
  const ou = (cle: ChampFoyer, fait: Euros | null): Euros | null => {
    const s = saisies[cle];
    if (s === undefined) return fait;
    const n = lireNombre(s);
    return n === null ? null : euros(n);
  };
  const foyer: FoyerFiscalImpot = {
    partsFiscales: saisies.parts ?? base.partsFiscales,
    impositionCommune: saisies.situation === undefined ? base.impositionCommune
      : saisies.situation === '' ? null : saisies.situation === 'commune',
    autresRevenusFoyer: ou('autres', base.autresRevenusFoyer),
    versementPerDeductible: ou('per', base.versementPerDeductible),
    pensionsAlimentaires: ou('pensions', base.pensionsAlimentaires),
    reductionsImpot: ou('reductions', base.reductionsImpot),
    creditsImpot: ou('credits', base.creditsImpot)
  };
  const ca = saisies.ca === undefined ? (caDesFaits > 0 ? caDesFaits : null) : lireNombre(saisies.ca);
  const parts = foyer.partsFiscales !== null && foyer.partsFiscales > 0 ? foyer.partsFiscales : 1;
  return {
    annee, mois: moisDe(`${annee}-12`), type: faits.entreprise.typeActivite,
    ca, caEncaisse: Math.round(encaisse), caPrevu: Math.round(caPrevu),
    natureDuCa: saisies.ca !== undefined ? 'essai' : annee < maintenant.getFullYear() ? 'clos' : caPrevu > 0 ? 'projete' : 'encaisse', foyer, manquants: champsDuFoyerManquants(foyer),
    entrees: {
      ca: ca ?? 0, parts, impositionCommune: foyer.impositionCommune,
      autresRevenus: foyer.autresRevenusFoyer ?? 0, per: foyer.versementPerDeductible ?? 0,
      pensions: foyer.pensionsAlimentaires ?? 0, reductions: foyer.reductionsImpot ?? 0, credits: foyer.creditsImpot ?? 0
    }
  };
}

/** Les mêmes entrées, dans la forme que lisent les deux comparateurs. */
export const foyerDuComparateur = (e: EntreesImpotFoyer): FoyerFiscal => ({
  parts: e.parts, autresRevenus: euros(e.autresRevenus), impositionCommune: e.impositionCommune,
  deductions: e.per + e.pensions, reductions: e.reductions, credits: e.credits
});
