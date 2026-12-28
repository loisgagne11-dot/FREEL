import type { EcritureRapprochable } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import type { NatureDette } from '../domain/calculs/provisions';
import type { DateISO } from '../domain/types';
import { type LigneATrancher, lecteurDeLignes } from '../state/selecteurs.classement';
import { type Doute, type Rangement, rangements } from '../state/selecteurs.rangement';
import { type PropositionGroupee, dettesDuLibelle } from '../state/selecteurs.regroupements';
import type { Faits } from '../state/schema';
import { dateDuJour } from '../state/selecteurs';
import { suivreAu } from '../state/selecteurs.pipeline';
import { echeanceDite } from './components/AvertirEcheance';
import { auCentime, dateCourte } from './format';

/**
 * Les questions que pose le relevé, pour tous ceux qui les comptent ou les citent.
 *
 * Une seule liste et un seul texte par question (invariant 4) : le Pilote annonce
 * « 2 questions » et cite « Un repas ? » ; s'il les calculait à part, la page où
 * l'on répond finirait par en poser une autre, ou trois.
 */
export interface QuestionDuReleve {
  /** La ligne qui pose la question ; à plusieurs, la plus récente. */
  readonly ligne: LigneATrancher;
  /** Plusieurs lignes, ou plusieurs écritures, pour une seule réponse (décision 63). */
  readonly groupe: PropositionGroupee | null;
  readonly doute: Doute;
  readonly question: string;
}

export const enumerer = (noms: readonly string[]): string => new Intl.ListFormat('fr', { type: 'conjunction' }).format(noms);
export const somme = (l: readonly { readonly montant: number }[]): number => Math.round(l.reduce((s, x) => s + x.montant, 0) * 100) / 100;

const NOM_DETTE: Readonly<Record<NatureDette, string>> = { urssaf: 'URSSAF', cfp: 'formation', tva: 'TVA', impot: 'impôt', cfe: 'CFE' };
const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/** Ce qu'une proposition règle, en noms courts : « URSSAF, TVA et CFE », « 2026-011 et 2026-012 ». */
export function nomsDesEcritures(ecritures: readonly EcritureRapprochable[]): string {
  const noms = ecritures.map((e) => ('dette' in e ? NOM_DETTE[e.dette as NatureDette] : e.libelle || 'sans libellé'));
  return majuscule(enumerer([...new Set(noms)]));
}

/** Ce que serait la ligne, si c'est cette écriture : « CFE, échéance du 15 déc. ». */
export const nomDuCandidat = (c: EcritureRapprochable): string =>
  (c.nature === 'echeance' ? echeanceDite(c) : `${c.libelle || 'Sans libellé'} — ${dateCourte(c.date)}`);

function questionDuGroupe({ nature, lignes, ecritures, exacte }: PropositionGroupee): string {
  if (nature === 'autre_compte') return exacte ? `${nomsDesEcritures(ecritures)}, depuis ton autre compte ?` : 'Vers ton autre compte pro ?';
  if (ecritures[0]?.nature === 'recette') return `Tes factures ${enumerer(ecritures.map((e) => e.libelle))} ?`;
  return lignes.length > 1 ? `${nomsDesEcritures(ecritures)}, en ${lignes.length} fois ?` : `${nomsDesEcritures(ecritures)}, en un prélèvement ?`;
}

/** Dans l'ordre où le Relevé tranche : les écritures du même montant passent avant ce que dit le libellé. */
export function questionDe(ligne: LigneATrancher, groupe: PropositionGroupee | null = null): string {
  const { mouvement, candidats, facture, factures, periodeUrssaf, demande, autreMontant, recurrente, partage, tvaAbsente } = ligne;
  const debite = auCentime(Math.abs(mouvement.montant));
  const premier = candidats[0];
  if (groupe !== null) return questionDuGroupe(groupe);
  if (premier !== undefined) return candidats.length === 1 ? `${nomDuCandidat(premier)} ?` : 'Laquelle ?';
  if (facture !== null) return `${facture.libelle}, encaissée ?`;
  if (factures.length > 1) return 'Quelle facture ?';
  if (tvaAbsente !== null) return `Facture ${tvaAbsente.numero || tvaAbsente.libelle}, payée avec sa TVA ?`;
  if (autreMontant !== null) {
    return autreMontant.montantConnu && Math.abs(autreMontant.montant + mouvement.montant) >= 0.005
      ? `${autreMontant.libelle}, ${debite} au lieu de ${auCentime(autreMontant.montant)} ?` : `${autreMontant.libelle}, ${debite} ?`;
  }
  if (recurrente !== null) {
    const { libelle, montantTtc, variable } = recurrente.recurrente;
    return variable || Math.abs(montantTtc + mouvement.montant) < 0.005 ? `${libelle}, comme d’habitude ?`
      : `${libelle}, ${debite} au lieu de ${auCentime(montantTtc)} ?`;
  }
  if (partage !== null) return `${auCentime(partage.impot)} d’impôt dedans ?`;
  if (mouvement.montant < 0 && (dettesDuLibelle(mouvement.libelle)?.size ?? 0) > 2) return 'TVA, impôt ou CFE ?';
  switch (demande.question) {
    case 'urssaf': return periodeUrssaf === null ? 'Une cotisation URSSAF ?' : `Ta cotisation URSSAF, ${periodeUrssaf.libelle} ?`;
    case 'perso': return 'Vers ton compte perso ?';
    case 'repas': return 'Un repas ?';
    case 'assurance': return 'Ton assurance RC Pro ?';
    case 'achat': return 'Un achat ?';
    default: return mouvement.montant < 0 ? 'C’est quoi ?' : 'D’où vient cet argent ?';
  }
}

/** Ce que le relevé demande, et ce qu'il a déjà rangé en attendant d'être rapproché. */
export interface VueDesQuestions {
  /** Deux virements pour trois prélèvements ne posent qu'une question. */
  readonly nombre: number;
  /** Ce qu'elles pèsent, sans signe : un crédit et un débit inconnus ne s'annulent pas. */
  readonly aExpliquer: number;
  readonly questions: readonly QuestionDuReleve[];
  /** Rangées sans doute possible : une seule touche les enregistre toutes. */
  readonly rangees: readonly Rangement[];
}

/**
 * Seuls les doutes se demandent (décision 64). Chaque ligne en attente posait sa
 * question : 57 pour une année, et « ça reste compliqué à mettre à jour ».
 *
 * Du plus grand montant au plus petit (règle du propriétaire, 22/12). `max` :
 * les premières seulement.
 */
export function vueDesQuestions(
  faits: Faits, maintenant: Date = new Date(), max = Infinity, ranges: readonly Rangement[] = rangements(faits, maintenant)
): VueDesQuestions {
  if (ranges.length === 0) return { nombre: 0, aExpliquer: 0, questions: [], rangees: [] };
  const rangees = ranges.filter((x) => x.doute === null);
  const lire = lecteurDeLignes(faits, maintenant, ecrituresPrises(rangees));
  const doutes = ranges.filter((x) => x.doute !== null && (x.groupe === null || x.groupe.lignes[0]?.id === x.mouvement.id));
  const poids = (x: Rangement): number => Math.abs(somme(x.groupe?.lignes ?? [x.mouvement]));
  return {
    nombre: doutes.length, rangees, aExpliquer: doutes.reduce((s, x) => s + poids(x), 0),
    questions: [...doutes].sort((a, b) => poids(b) - poids(a) || b.mouvement.date.localeCompare(a.mouvement.date)).slice(0, max)
      .map((x) => {
        const ligne = lire(x.mouvement);
        return { ligne, groupe: x.groupe, doute: x.doute ?? 'premiere_fois', question: questionDe(ligne, x.groupe) };
      })
  };
}

/** Les écritures que les lignes rangées règlent : elles ne se proposent plus à une autre. */
const ecrituresPrises = (rangees: readonly Rangement[]): ReadonlySet<string> => new Set(rangees.flatMap((x) => x.ecritures.map((e) => e.id)));

export const questionsDuReleve = (faits: Faits, maintenant: Date = new Date(), max = Infinity): readonly QuestionDuReleve[] =>
  vueDesQuestions(faits, maintenant, max).questions;

/** Ce que le relevé répond à une ligne d'« À faire ». `regle` : tout l'est ; elle ne demande plus qu'à être vérifiée. */
export interface VuAuReleve { readonly texte: string; readonly regle: boolean }

/** La ligne d'« À faire » qui demande de relancer (`aTraiter`). */
const RELANCE = 'factures-en-retard';

/**
 * Ce qu'« À faire » demanderait à tort : payer une échéance dont le débit attend
 * au relevé — le matin de son prélèvement, la CFE se payait deux fois —, ou
 * relancer un client dont le virement y est déjà. Par échéance, et par sujet.
 */
export function vusAuReleve(faits: Faits, maintenant: Date = new Date()): ReadonlyMap<string, VuAuReleve> {
  const vus = new Map<string, VuAuReleve>();
  const ranges = rangements(faits, maintenant);
  const dues = new Set(faits.echeances.filter((e) => e.payeeLe === null).map((e) => e.id));
  for (const id of ranges.filter((x) => x.doute === null || x.doute === 'echeance_en_face').flatMap((x) => x.ecritures.map((e) => e.id))) {
    if (dues.has(id)) vus.set(id, { texte: 'déjà prélevée ? une ligne du même montant est sur ton relevé', regle: true });
  }
  const recues = ecrituresPrises(ranges.filter((x) => x.doute === null));
  const retards = suivreAu(faits, dateDuJour(maintenant)).filter((x) => x.statut === 'en_retard').map((x) => x.recette);
  const siennes = retards.filter((r) => recues.has(r.id));
  if (siennes.length > 0) {
    const noms = enumerer(siennes.map((r) => r.numero || r.libelle));
    vus.set(RELANCE, { regle: siennes.length === retards.length, texte: `${siennes.length === retards.length ? '' : 'dont '}${noms}, reçue${siennes.length > 1 ? 's' : ''} d’après ton relevé` });
  }
  return vus;
}

/** Une ou plusieurs factures qu'un virement rangé règle : ce que le Pilote propose de marquer payé d'un clic. */
export interface FactureTrouvee {
  readonly mouvementId: string;
  /** « Facture 2026-011 », « Factures 2026-011 et 2026-012 ». */
  readonly titre: string;
  readonly plusieurs: boolean;
  readonly client: string;
  readonly le: DateISO;
  /** Ce que la banque a reçu, TTC. */
  readonly montant: number;
}

export function facturesTrouvees(faits: Faits, rangees: readonly Rangement[]): readonly FactureTrouvee[] {
  const recettes = new Map(faits.recettes.map((r) => [r.id, r]));
  const vus = new Set<string>();
  return rangees.flatMap((x): readonly FactureTrouvee[] => {
    const siennes = x.ecritures.flatMap((e) => (e.nature === 'recette' && e.aPayer === true ? recettes.get(e.id) ?? [] : []));
    const premiere = siennes[0];
    if (premiere === undefined || vus.has(premiere.id)) return [];
    for (const r of siennes) vus.add(r.id);
    const plusieurs = siennes.length > 1;
    return [{
      mouvementId: x.mouvement.id, plusieurs, client: premiere.clientNom, le: x.mouvement.date, montant: somme(x.groupe?.lignes ?? [x.mouvement]),
      titre: `${plusieurs ? 'Factures' : 'Facture'} ${enumerer(siennes.map((r) => r.numero || r.libelle))}`
    }];
  }).sort((a, b) => b.montant - a.montant);
}

/** « 1 ligne sans réponse, 42 €, déjà comptée » ; rien quand tout est répondu. */
export function dejaComptees(faits: Faits): string | undefined {
  const lignes = faits.mouvementsBancaires.filter((m) => estATraiter(m) && (faits.soldeInitialAu === null || m.date > faits.soldeInitialAu));
  if (lignes.length === 0) return undefined;
  const total = lignes.reduce((s, m) => s + Math.abs(m.montant), 0);
  return lignes.length === 1 ? `1 ligne sans réponse, ${auCentime(total)}, déjà comptée` : `${lignes.length} lignes sans réponse, déjà comptées`;
}
