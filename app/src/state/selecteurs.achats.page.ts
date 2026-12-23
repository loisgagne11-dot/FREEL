import type { ResumeDepenses } from '../domain/calculs/depenses';
import { resumerDepenses } from '../domain/calculs/depenses';
import { type CategorieDepense, estCategorieDepense } from '../domain/calculs/depenses.categories';
import { depensesRecurrentes } from '../domain/calculs/depenses.recurrence';
import { type Periode, periodeCourante } from '../domain/calculs/periode';
import type { EcritureRapprochable } from '../domain/calculs/banque';
import { type EtatAchats, type LigneDepense, etatAchats } from './selecteurs.achats';
import { type FiltreCompte, TOUS_LES_COMPTES } from './selecteurs.achats.compte';
import { type PropositionDepense, suiviRapprochement, tuilesAchats } from './selecteurs.achats.suivi';
import type { LigneATrancher } from './selecteurs.classement';
import type { Faits } from './schema';

/**
 * La page Achats, rangée par ce qu'il reste à faire (lot 102).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CHAQUE ACHAT EST DANS UN GROUPE, ET UN SEUL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran d'avant annonçait la même pièce manquante à quatre endroits : le
 * repère, une tuile, un bandeau, la ligne. Quatre fois le même achat, et rien
 * ne disait qu'il n'y en avait qu'un. Ici, le premier manque décide : sans
 * date, puis sans pièce, puis à vérifier (le relevé, ou un billet à préciser).
 * Ce qui reste est en ordre — et ne s'y trouve que si plus rien ne manque.
 *
 * Tout se dérive : aucun de ces rangements n'est un état stocké.
 */

/** `tous` : aucun filtre ; `aucun` : non classé ; sinon, une catégorie. */
export type FiltrePoste = CategorieDepense | 'tous' | 'aucun';
export const TOUS_LES_POSTES = 'tous';
export const SANS_POSTE = 'aucun';

export const estFiltrePoste = (v: string): v is FiltrePoste =>
  v === TOUS_LES_POSTES || v === SANS_POSTE || estCategorieDepense(v);

export interface Poste {
  /** `null` : les achats non classés. */
  readonly categorie: CategorieDepense | null;
  readonly montant: number;
}

export interface LigneAchat extends LigneDepense {
  readonly recurrente: boolean;
  /** L'achat attend une ligne du relevé ; `mouvement` est celle qui lui correspond, s'il y en a une. */
  readonly attendue: PropositionDepense | null;
}

/** Une ligne du relevé qui ressemble à un achat, et l'échéance de même montant s'il y en a une. */
export interface PaiementANoter {
  readonly ligne: LigneATrancher;
  readonly echeance: EcritureRapprochable | null;
}

export interface PageAchats {
  readonly periode: Periode;
  readonly banqueReliee: boolean;
  readonly resume: ResumeDepenses;
  readonly nombre: number;
  readonly sansPiece: number;
  readonly recurrentTtc: number;
  /** La TVA autoliquidée qui coûte vraiment : due en franchise, sans rien à déduire. */
  readonly tvaDueSansDeduction: number;
  /** Celle d'un redevable, due et déduite sur la même déclaration. */
  readonly tvaDueEtDeduite: number;
  /** Du plus gros au plus petit, le filtre par poste ignoré : on y choisit un poste. */
  readonly postes: readonly Poste[];
  readonly sansDate: readonly LigneAchat[];
  readonly piece: readonly LigneAchat[];
  readonly aVerifier: readonly LigneAchat[];
  readonly enOrdre: readonly LigneAchat[];
  readonly aNoter: readonly PaiementANoter[];
  /** Les lignes en attente qui ne sont pas des achats : on y répond dans Trésorerie. */
  readonly autresLignes: number;
  readonly trouver: EtatAchats['trouver'];
}

const duPoste = (filtre: FiltrePoste, categorie: CategorieDepense | null | undefined): boolean =>
  filtre === TOUS_LES_POSTES || (filtre === SANS_POSTE ? (categorie ?? null) === null : categorie === filtre);

/** Les postes d'une liste d'achats, du plus gros au plus petit. */
export function postesDe(lignes: readonly LigneDepense[]): readonly Poste[] {
  const total = new Map<CategorieDepense | null, number>();
  for (const { depense: d } of lignes) {
    const c = d.categorie ?? null;
    total.set(c, (total.get(c) ?? 0) + d.montantTtc);
  }
  return [...total].map(([categorie, montant]) => ({ categorie, montant })).sort((a, b) => b.montant - a.montant);
}

export function pageAchats(
  faits: Faits,
  periode: Periode = periodeCourante('tout', new Date()),
  compte: FiltreCompte = TOUS_LES_COMPTES,
  poste: FiltrePoste = TOUS_LES_POSTES,
  maintenant: Date = new Date()
): PageAchats {
  const etat = etatAchats(faits, maintenant, periode, compte);
  const suivi = suiviRapprochement(faits, periode, maintenant, compte);
  const recurrentes = depensesRecurrentes(faits.depenses);
  const attendues = new Map(suivi.depenses.map((p) => [p.depense.id, p]));
  const habiller = (l: LigneDepense): LigneAchat => ({
    ...l, recurrente: recurrentes.has(l.depense.id), attendue: attendues.get(l.depense.id) ?? null
  });

  const lignes = etat.lignes.filter((l) => duPoste(poste, l.depense.categorie)).map(habiller);
  const parId = new Map(lignes.map((l) => [l.depense.id, l]));
  const resume = resumerDepenses(lignes.map((l) => l.depense), (d) => ({
    regimeTva: parId.get(d.id)?.regimeTva ?? 'franchise', banqueSynchronisee: etat.banqueReliee
  }));
  const tuiles = tuilesAchats({ ...etat, lignes, resume }, suivi, recurrentes);
  const autoliquidee = (regime: LigneDepense['regimeTva']): number =>
    lignes.reduce((s, l) => s + (l.regimeTva === regime ? l.tva.aAutoliquider : 0), 0);

  const datees = lignes.filter((l) => l.depense.payeeLe !== null);
  const avecPiece = datees.filter((l) => l.depense.justificatifId !== null);
  const reste = (l: LigneAchat): boolean => l.attendue !== null || l.tva.motifNonRecuperable === 'a_preciser' || l.tva.motifNonRecuperable === 'taux_a_confirmer';
  const achats = suivi.operations.filter((p) => p.action.type === 'creer');

  return {
    periode, resume, trouver: etat.trouver,
    banqueReliee: etat.banqueReliee,
    nombre: lignes.length,
    sansPiece: tuiles.justificatifsManquants,
    recurrentTtc: tuiles.recurrentTtc,
    tvaDueSansDeduction: autoliquidee('franchise'),
    tvaDueEtDeduite: autoliquidee('assujetti'),
    postes: postesDe(etat.lignes),
    // Hors période, volontairement : un achat sans date n'est dans aucune, et le
    // taire hors de « Tout » le laissait sans exercice ni TVA, sans que rien le dise.
    sansDate: etat.sansDateDePaiement.filter((l) => duPoste(poste, l.depense.categorie)).map(habiller),
    piece: datees.filter((l) => l.depense.justificatifId === null),
    aVerifier: avecPiece.filter(reste),
    enOrdre: avecPiece.filter((l) => !reste(l)),
    // Du plus récent au plus ancien, comme les achats : le relevé suit l'ordre d'import.
    aNoter: [...achats].sort((a, b) => b.mouvement.date.localeCompare(a.mouvement.date)).map((p) => ({ ligne: p.ligne, echeance: etat.echeancesEnFace.get(p.mouvement.id) ?? null })),
    // « relier » n'est pas une autre ligne : son achat est déjà dans un groupe, avec le geste.
    autresLignes: suivi.operations.length - achats.length
      - suivi.operations.filter((p) => p.action.type === 'relier').length
  };
}
