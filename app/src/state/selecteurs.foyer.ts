import { type Euros, euros } from '../domain/types';
import { baremeIR, impotDuFoyer, situationDecote } from '../domain/bareme/impot';
import type { FoyerFiscalImpot } from '../domain/calculs/provisionImpotRevenu';
import type { Faits, FoyerDeLAnnee } from './schema';

/**
 * Le foyer fiscal d'une année (décision 70).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN SEUL FOYER SERVAIT À TOUTES LES ANNÉES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le salaire de 2025 quitté, ses 9 000 € remplacés par 0 pour 2026 : l'impôt de
 * 2025 perdait ces 9 000 €, et l'avis reçu en août paraissait faux.
 *
 * Une réponse qui manque est reprise de l'année la plus proche, plutôt que de
 * bloquer « reste à te verser » chaque 1ᵉʳ janvier. Prudemment : les parts, la
 * situation et les autres revenus se reprennent ; ce qui BAISSE l'impôt (PER,
 * pensions, réductions, crédits) retombe à zéro, parce qu'un versement de l'an
 * passé n'a pas été refait. `reprisDe` le fait dire à l'écran.
 */
export interface FoyerLu extends FoyerFiscalImpot {
  readonly impotRetenu: Euros | null;
  /** L'année dont une réponse au moins est reprise ; `null` quand tout est de l'année. */
  readonly reprisDe: number | null;
}

/** Les réponses d'une année telles que saisies, sans rien reprendre : ce que l'écran édite. */
export function foyerSaisi(faits: Faits, annee: number): FoyerDeLAnnee {
  const autre = faits.foyersParAnnee?.find((f) => f.annee === annee);
  if (autre !== undefined) return autre;
  // Sans année notée, le foyer vaut pour toutes : un dossier où rien n'a été daté.
  if (faits.foyerAnnee !== undefined && faits.foyerAnnee !== annee) {
    return {
      annee, partsFiscales: null, impositionCommune: null, autresRevenusFoyer: null, impotRetenu: null,
      versementPerDeductible: null, pensionsAlimentaires: null, reductionsImpot: null, creditsImpot: null
    };
  }
  return {
    annee,
    partsFiscales: faits.partsFiscales, impositionCommune: faits.impositionCommune,
    autresRevenusFoyer: faits.autresRevenusFoyer, impotRetenu: faits.impotRetenu ?? null,
    versementPerDeductible: faits.versementPerDeductible, pensionsAlimentaires: faits.pensionsAlimentaires,
    reductionsImpot: faits.reductionsImpot, creditsImpot: faits.creditsImpot
  };
}

export function foyerDe(faits: Faits, annee: number): FoyerLu {
  const ici = foyerSaisi(faits, annee);
  const annees = [...(faits.foyerAnnee === undefined ? [] : [faits.foyerAnnee]), ...(faits.foyersParAnnee ?? []).map((f) => f.annee)]
    .filter((a) => a !== annee)
    // La plus proche ; à égalité, celle d'avant.
    .sort((a, b) => Math.abs(a - annee) - Math.abs(b - annee) || a - b);
  const autres = annees.map((a) => foyerSaisi(faits, a));
  let reprisDe: number | null = null;
  const reprendre = <C extends keyof FoyerFiscalImpot>(cle: C): FoyerFiscalImpot[C] => {
    if (ici[cle] !== null) return ici[cle];
    const source = autres.find((f) => f[cle] !== null);
    if (source === undefined) return ici[cle];
    reprisDe ??= source.annee;
    return source[cle];
  };
  const aZero = (cle: 'versementPerDeductible' | 'pensionsAlimentaires' | 'reductionsImpot' | 'creditsImpot'): Euros | null =>
    (ici[cle] !== null || reprendre(cle) === null ? ici[cle] : euros(0));
  const lu = {
    partsFiscales: reprendre('partsFiscales'), impositionCommune: reprendre('impositionCommune'),
    autresRevenusFoyer: reprendre('autresRevenusFoyer'), impotRetenu: ici.impotRetenu,
    versementPerDeductible: aZero('versementPerDeductible'), pensionsAlimentaires: aZero('pensionsAlimentaires'),
    reductionsImpot: aZero('reductionsImpot'), creditsImpot: aZero('creditsImpot')
  };
  return { ...lu, reprisDe };
}

/**
 * Ce que la retenue à la source a pris de PLUS que l'impôt des autres revenus.
 *
 * L'impôt retenu sur un salaire paie d'abord l'impôt de ce salaire, et la
 * provision ne compte que ce que l'activité AJOUTE. Tout retrancher de la
 * provision aurait effacé 420 € dus par l'activité pour un salaire qui en
 * devait 420. Seul l'excédent paie l'impôt de l'activité.
 */
export function retenuEnTropDe(faits: Faits, annee: number): Euros {
  const f = foyerDe(faits, annee);
  if (f.impotRetenu === null || f.impotRetenu <= 0 || f.partsFiscales === null || f.autresRevenusFoyer === null) return euros(0);
  const b = baremeIR(`${annee}-12` as Parameters<typeof baremeIR>[0]);
  if (b.statut === 'refuse') return euros(0);
  const du = impotDuFoyer(
    Math.max(0, f.autresRevenusFoyer - (f.versementPerDeductible ?? 0) - (f.pensionsAlimentaires ?? 0)), f.partsFiscales, b.valeur.tranches,
    { parametres: b.valeur.decote, situation: situationDecote(f.partsFiscales, f.impositionCommune) },
    { plafondDemiPart: b.valeur.plafondDemiPart, reductions: f.reductionsImpot ?? 0, credits: f.creditsImpot ?? 0 }
  );
  return euros(Math.max(0, Math.round((f.impotRetenu - Math.max(0, du)) * 100) / 100));
}
