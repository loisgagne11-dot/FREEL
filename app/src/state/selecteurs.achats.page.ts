import type { ResumeDepenses } from '../domain/calculs/depenses';
import { resumerDepenses } from '../domain/calculs/depenses';
import { BILLET, type CategorieDepense } from '../domain/calculs/depenses.categories';
import { type Periode, dansLaPeriode, decalerMois, periodeCourante } from '../domain/calculs/periode';
import { type Mois, mois as enMois } from '../domain/types';
import type { EcritureRapprochable } from '../domain/calculs/banque';
import { type EtatAchats, type LigneDepense, etatAchats } from './selecteurs.achats';
import { type FiltreCompte, TOUS_LES_COMPTES } from './selecteurs.achats.compte';
import { type PropositionDepense, suiviRapprochement, tuilesAchats } from './selecteurs.achats.suivi';
import { type CeQuiRevient, ceQuiRevient } from './selecteurs.achats.revient';
import { type CategorieLue, type LecteurDeCategories, achatsQuiReviennent, lecteurDeCategories } from './selecteurs.categories';
import type { LigneATrancher } from './selecteurs.classement';
import type { Faits } from './schema';
import { dateDuJour } from './selecteurs';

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

export interface Poste {
  /** `null` : les achats non classés. */
  readonly categorie: CategorieDepense | null;
  readonly montant: number;
  /** Ce qui, là-dedans, revient ; le reste est ponctuel. */
  readonly revient: number;
}

/** Un mois du graphe : ce qui est revenu, ce qui a été ponctuel. */
export interface MoisDAchats {
  readonly mois: Mois;
  readonly revient: number;
  readonly ponctuel: number;
}

export interface GrapheAchats {
  readonly mois: readonly MoisDAchats[];
  /** Sur les mois déjà commencés, depuis le premier achat noté : janvier à venir ne coûte pas zéro. `null` : aucun. */
  readonly moyenne: number | null;
}

export interface LigneAchat extends LigneDepense {
  readonly recurrente: boolean;
  /** Sa catégorie, dite ou devinée, et pourquoi. */
  readonly lue: CategorieLue;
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
  readonly nombreRecurrents: number;
  /** Ce qui revient en ce moment, quelle que soit la période : du plus cher par an au moins cher. */
  readonly reviennent: readonly CeQuiRevient[];
  /** Tous les achats de la période, du plus récent au plus ancien. */
  readonly lignes: readonly LigneAchat[];
  readonly graphe: (poste: FiltrePoste) => GrapheAchats;
  /** La TVA autoliquidée qui coûte vraiment : due en franchise, sans rien à déduire. */
  readonly tvaDueSansDeduction: number;
  /** Celle d'un redevable, due et déduite sur la même déclaration. */
  readonly tvaDueEtDeduite: number;
  /** Du plus gros au plus petit. */
  readonly postes: readonly Poste[];
  readonly sansDate: readonly LigneAchat[];
  readonly piece: readonly LigneAchat[];
  readonly aVerifier: readonly LigneAchat[];
  readonly enOrdre: readonly LigneAchat[];
  readonly aNoter: readonly PaiementANoter[];
  /** Les lignes en attente qui ne sont pas des achats : on y répond dans Trésorerie. */
  readonly autresLignes: number;
  readonly trouver: EtatAchats['trouver'];
  readonly lire: LecteurDeCategories;
}

/**
 * « SNCF » sur un achat jamais classé : un billet, sans doute, et sa TVA ne se
 * récupère pas. Le mot ne suffit pas à la retirer ; il suffit à le demander,
 * avant de promettre une TVA que la loi exclut.
 */
export const billetSuppose = (l: LigneAchat): boolean =>
  l.depense.categorie == null && l.lue.categorie === BILLET && l.regimeTva !== 'franchise' && l.depense.tauxTva > 0;

/** Un achat est-il de cette catégorie, dite ou devinée ? */
export const duPoste = (filtre: FiltrePoste, categorie: CategorieDepense | null): boolean =>
  filtre === TOUS_LES_POSTES || (filtre === SANS_POSTE ? categorie === null : categorie === filtre);

/** Les postes d'une liste d'achats, du plus gros au plus petit. */
export function postesDe(lignes: readonly LigneAchat[]): readonly Poste[] {
  const total = new Map<CategorieDepense | null, Poste>();
  for (const { depense: d, lue: { categorie }, recurrente } of lignes) {
    const p = total.get(categorie) ?? { categorie, montant: 0, revient: 0 };
    total.set(categorie, { ...p, montant: p.montant + d.montantTtc, revient: p.revient + (recurrente ? d.montantTtc : 0) });
  }
  return [...total.values()].sort((a, b) => b.montant - a.montant);
}

/**
 * Les douze mois autour de la période : son année, ou les douze derniers mois
 * pour « Tout ». Un mois seul ferait un graphe d'une barre, qui ne compare rien.
 */
function grapheDe(lignes: readonly LigneAchat[], periode: Periode, courant: Mois): GrapheAchats {
  const premier = periode.du === null ? decalerMois(courant, -11) : enMois(`${periode.du.slice(0, 4)}-01`);
  const mois = Array.from({ length: 12 }, (_, i) => {
    const m = decalerMois(premier, i);
    const siens = lignes.filter((l) => l.depense.payeeLe?.startsWith(m));
    const somme = (revient: boolean): number => siens.filter((l) => l.recurrente === revient).reduce((s, l) => s + l.depense.montantTtc, 0);
    return { mois: m, revient: somme(true), ponctuel: somme(false) };
  });
  const debut = lignes.reduce<string>((m, l) => (l.depense.payeeLe !== null && l.depense.payeeLe < m ? l.depense.payeeLe : m), '9999').slice(0, 7);
  const ecoules = mois.filter((m) => m.mois >= debut && m.mois <= courant);
  return { mois, moyenne: ecoules.length === 0 ? null : ecoules.reduce((s, m) => s + m.revient + m.ponctuel, 0) / ecoules.length };
}

export function pageAchats(
  faits: Faits,
  periode: Periode = periodeCourante('tout', new Date()),
  compte: FiltreCompte = TOUS_LES_COMPTES,
  maintenant: Date = new Date()
): PageAchats {
  const etat = etatAchats(faits, maintenant, periodeCourante('tout', maintenant), compte);
  const suivi = suiviRapprochement(faits, periode, maintenant, compte);
  const lire = lecteurDeCategories(faits);
  const recurrentes = achatsQuiReviennent(faits, lire);
  const attendues = new Map(suivi.depenses.map((p) => [p.depense.id, p]));
  const habiller = (l: LigneDepense): LigneAchat => ({
    ...l, recurrente: recurrentes.has(l.depense.id), lue: lire(l.depense), attendue: attendues.get(l.depense.id) ?? null
  });

  // Toutes, puis celles de la période : le graphe montre l'année autour d'un mois.
  const toutes = etat.lignes.map(habiller);
  const lignes = toutes.filter((l) => dansLaPeriode(l.depense.payeeLe, periode));
  const jour = dateDuJour(maintenant);
  const duCompte = new Set(toutes.map((l) => l.depense.id));
  const parId = new Map(lignes.map((l) => [l.depense.id, l]));
  const resume = resumerDepenses(lignes.map((l) => l.depense), (d) => ({
    regimeTva: parId.get(d.id)?.regimeTva ?? 'franchise', banqueSynchronisee: etat.banqueReliee
  }));
  const tuiles = tuilesAchats({ ...etat, lignes, resume }, suivi, recurrentes);
  const autoliquidee = (regime: LigneDepense['regimeTva']): number =>
    lignes.reduce((s, l) => s + (l.regimeTva === regime ? l.tva.aAutoliquider : 0), 0);

  const datees = lignes.filter((l) => l.depense.payeeLe !== null);
  const avecPiece = datees.filter((l) => l.depense.justificatifId !== null);
  const reste = (l: LigneAchat): boolean => l.attendue !== null || billetSuppose(l) || l.tva.motifNonRecuperable === 'a_preciser' || l.tva.motifNonRecuperable === 'taux_a_confirmer';
  const achats = suivi.operations.filter((p) => p.action.type === 'creer');

  return {
    periode, resume, trouver: etat.trouver, lire,
    banqueReliee: etat.banqueReliee,
    nombre: lignes.length,
    sansPiece: tuiles.justificatifsManquants,
    recurrentTtc: tuiles.recurrentTtc,
    nombreRecurrents: lignes.filter((l) => l.recurrente).length,
    reviennent: ceQuiRevient(faits, lire, recurrentes, jour, (d) => duCompte.has(d.id)),
    lignes,
    graphe: (poste) => grapheDe(toutes.filter((l) => duPoste(poste, l.lue.categorie)), periode, enMois(jour.slice(0, 7))),
    tvaDueSansDeduction: autoliquidee('franchise'),
    tvaDueEtDeduite: autoliquidee('assujetti'),
    postes: postesDe(lignes),
    // Hors période, volontairement : un achat sans date n'est dans aucune, et le
    // taire hors de « Tout » le laissait sans exercice ni TVA, sans que rien le dise.
    sansDate: etat.sansDateDePaiement.map(habiller),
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
