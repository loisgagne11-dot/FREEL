import type { MouvementBancaire } from '../domain/calculs/banque';
import { candidatsPour } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { cleDeLibelle, estPrelevementPublic } from '../domain/calculs/banque.regles';
import { type DepenseRecurrente, type Rythme, prochaineApres, recurrenteDuDebit } from '../domain/calculs/depenses.prevues';
import { type DateISO, euros, ratio } from '../domain/types';
import { identifiantDepense } from './ecritures.achats';
import type { Depense, Faits } from './schema';
import { ecrituresRapprochables } from './selecteurs.rapprochement';
import { ecrireFaits, useFaits } from './store';

/** Les écritures des dépenses qui reviennent (lot 111) : les créer, les arrêter, y ranger une ligne du relevé. */

const faitsCourants = (): Faits => useFaits.getState().faits;

export type SaisieRecurrente = Omit<DepenseRecurrente, 'id' | 'cle' | 'jusquAu'>;

export function identifiantRecurrente(existantes: readonly DepenseRecurrente[]): string {
  const connus = new Set(existantes.map((r) => r.id));
  let id = '';
  do { id = `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; } while (connus.has(id));
  return id;
}

/** Créée de toutes pièces, sans attendre qu'une ligne du relevé la montre. */
export function ajouterRecurrente(saisie: SaisieRecurrente): string {
  const actuel = faitsCourants();
  const id = identifiantRecurrente(actuel.depensesRecurrentes);
  ecrireFaits({ ...actuel, depensesRecurrentes: [...actuel.depensesRecurrentes, { ...saisie, id, cle: null, jusquAu: null }] });
  return id;
}

export function modifierRecurrente(id: string, champs: Partial<Omit<DepenseRecurrente, 'id'>>): void {
  const actuel = faitsCourants();
  ecrireFaits({ ...actuel, depensesRecurrentes: actuel.depensesRecurrentes.map((r) => (r.id === id
    // Le formulaire demande le taux : saisi, il n'est plus supposé.
    ? { ...r, ...(champs.tauxTva === undefined ? {} : { tauxSuppose: null }), ...champs } : r)) });
}

/**
 * Arrêtée : plus rien n'est attendu après ce jour. Les achats passés restent au
 * registre, et gardent leur lien — c'est elle qui les a fait naître.
 */
export function arreterRecurrente(id: string, leDernierJour: DateISO): void {
  modifierRecurrente(id, { jusquAu: leDernierJour });
}

/** Créée par erreur : elle s'efface tant qu'aucun achat n'en est né. */
export function supprimerRecurrente(id: string): void {
  const actuel = faitsCourants();
  if (actuel.depenses.some((d) => d.recurrenteId === id)) return;
  ecrireFaits({ ...actuel, depensesRecurrentes: actuel.depensesRecurrentes.filter((r) => r.id !== id) });
}

/**
 * Range une ligne dans une dépense qui revient : la dépense de ce mois-là naît,
 * sans pièce — le registre la réclame —, et la ligne s'y relie. Pur : l'import
 * en range plusieurs en une seule écriture.
 *
 * Le libellé de la banque s'apprend ici : reconnue une fois à sa date et à son
 * montant, elle le sera ensuite même si le montant change.
 */
export function rangee(
  faits: Faits, m: MouvementBancaire, r: DepenseRecurrente, occurrenceLe: DateISO, classement: 'seule' | null
): Faits {
  const depense: Depense = {
    id: identifiantDepense(faits.depenses),
    libelle: r.libelle, fournisseur: r.fournisseur, provenance: r.provenance,
    montantTtc: euros(-m.montant), tauxTva: r.tauxTva, payeeLe: m.date,
    justificatifId: null, rapprochement: 'rapproche', compteId: m.compteId ?? null, categorie: r.categorie,
    recurrenteId: r.id, occurrenceLe, ...(r.tauxSuppose === true ? { tauxSuppose: true } : {})
  };
  const cle = r.cle ?? cleDeLibelle(m.libelle);
  return {
    ...faits,
    depenses: [...faits.depenses, depense],
    depensesRecurrentes: cle === r.cle ? faits.depensesRecurrentes
      : faits.depensesRecurrentes.map((x) => (x.id === r.id ? { ...x, cle } : x)),
    mouvementsBancaires: faits.mouvementsBancaires.map((x) => (x.id !== m.id ? x
      : { ...x, rapprocheAvec: depense.id, sansContrepartie: null, impot: null, ignoree: false, classement }))
  };
}

/** « Oui, 44 € désormais » : la ligne s'y range, et le montant attendu devient celui-là. */
export function rangerDansRecurrente(mouvementId: string, id: string, occurrenceLe: DateISO): void {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  const r = actuel.depensesRecurrentes.find((x) => x.id === id);
  if (m === undefined || r === undefined || !(m.montant < 0)) return;
  const montantTtc = euros(-m.montant);
  const faits = rangee(actuel, m, r, occurrenceLe, null);
  ecrireFaits({
    ...faits,
    depensesRecurrentes: faits.depensesRecurrentes.map((x) => (x.id === id && !x.variable ? { ...x, montantTtc } : x))
  });
}

/**
 * « Elle revient » : la dépense qui revient naît de cette ligne, qui en est la
 * première fois. Les lignes en attente qui la suivent s'y rangent, sauf celles
 * que l'utilisateur a reprises. Rend leur nombre.
 *
 * Elle remplace la règle de classement du même libellé : deux façons de ranger
 * la même ligne se départageraient par leur ordre.
 */
export function creerRecurrenteDepuis(mouvementId: string, saisie: Omit<SaisieRecurrente, 'depuis' | 'montantTtc'>, depenseId?: string, prochaine?: DateISO): number {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined || !(m.montant < 0)) return 0;
  const cle = estPrelevementPublic(m.libelle) ? null : cleDeLibelle(m.libelle);
  const id = identifiantRecurrente(actuel.depensesRecurrentes);
  const ancienne = actuel.depensesRecurrentes.find((r) => r.jusquAu === null && r.cle !== null && r.cle === cle);
  const pareilles = actuel.mouvementsBancaires.filter((x) => x.id !== mouvementId && estATraiter(x) && x.classement !== 'annulee'
    && cle !== null && cleDeLibelle(x.libelle) === cle);
  // Une ligne plus ancienne en attente est aussi une fois : la série part d'elle.
  const depuis = pareilles.filter((x) => saisie.variable || Math.abs(x.montant - m.montant) < 0.005)
    .reduce<DateISO>((d, x) => (x.date < d ? x.date : d), m.date);
  const recurrente: DepenseRecurrente = { ...saisie, id, montantTtc: euros(-m.montant), depuis, jusquAu: null, cle };
  let faits: Faits = {
    ...actuel,
    reglesClassement: actuel.reglesClassement.filter((r) => r.cle !== cle),
    // Le même abonnement dit deux fois : la nouvelle réponse remplace l'ancienne.
    depensesRecurrentes: [...actuel.depensesRecurrentes.filter((r) => r !== ancienne), recurrente],
    depenses: ancienne === undefined ? actuel.depenses : actuel.depenses.map((d) => (d.recurrenteId === ancienne.id ? { ...d, recurrenteId: id } : d))
  };
  if (depenseId === undefined) faits = rangee(faits, m, recurrente, m.date, null);
  else faits = { ...faits, depenses: faits.depenses.map((d) => (d.id === depenseId ? { ...d, recurrenteId: id, occurrenceLe: m.date } : d)) };
  let suivies = 0;
  const ecritures = ecrituresRapprochables(faits);
  for (const x of pareilles) {
    const reconnue = recurrenteDuDebit(x, [recurrente], faits.depenses);
    if (reconnue === null || !reconnue.sure || candidatsPour(x, ecritures).length > 0) continue;
    faits = rangee(faits, x, recurrente, reconnue.occurrenceLe, 'seule');
    suivies += 1;
  }
  // « Prochaine fois » corrigée à la saisie : les suivantes tombent ce jour-là.
  if (prochaine !== undefined && prochaine !== prochaineApres(recurrente, m.date)) {
    faits = { ...faits, depensesRecurrentes: faits.depensesRecurrentes.map((r) => (r.id === id ? { ...r, depuis: prochaine } : r)) };
  }
  ecrireFaits(faits);
  return suivies;
}

/**
 * « Assurance RC Pro » d'un clic.
 *
 * Taux nul : une opération d'assurance est exonérée de TVA (CGI, art. 261 C,
 * 2°) ; ce qu'elle porte est la taxe sur les conventions d'assurance, qui ne se
 * récupère pas.
 */
export const RC_PRO = {
  libelle: 'RC Pro', categorie: 'Assurance RC Pro', tauxTva: ratio(0), provenance: 'france', variable: false
} as const satisfies Partial<SaisieRecurrente>;

export const classerEnAssurance = (mouvementId: string, fournisseur: string, rythme: Rythme = 'mois'): number =>
  creerRecurrenteDepuis(mouvementId, { ...RC_PRO, fournisseur, rythme });
