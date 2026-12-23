import { estATraiter } from '../domain/calculs/banque.etat';
import type { EcritureRapprochable, MouvementBancaire } from '../domain/calculs/banque';
import type { NatureDette } from '../domain/calculs/provisions';
import { type LigneATrancher, lecteurDeLignes } from '../state/selecteurs.classement';
import { type PropositionGroupee, lignesReunies, propositionsGroupees } from '../state/selecteurs.regroupements';
import type { Faits } from '../state/schema';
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
  const { mouvement, candidats, facture, periodeUrssaf, demande, autreMontant, recurrente, partage } = ligne;
  const debite = auCentime(Math.abs(mouvement.montant));
  const premier = candidats[0];
  if (groupe !== null) return questionDuGroupe(groupe);
  if (premier !== undefined) return candidats.length === 1 ? `${nomDuCandidat(premier)} ?` : 'Laquelle ?';
  if (facture !== null) return `${facture.libelle}, encaissée ?`;
  if (autreMontant !== null) {
    return autreMontant.montantConnu && Math.abs(autreMontant.montant + mouvement.montant) >= 0.005
      ? `${autreMontant.libelle}, ${debite} au lieu de ${auCentime(autreMontant.montant)} ?` : `${autreMontant.libelle}, ${debite} ?`;
  }
  if (recurrente !== null) {
    const { libelle, montantTtc, variable } = recurrente.recurrente;
    return variable || Math.abs(montantTtc + mouvement.montant) < 0.005 ? `${libelle}, comme d’habitude ?`
      : `${libelle}, ${debite} au lieu de ${auCentime(montantTtc)} ?`;
  }
  if (partage !== null) return `${auCentime(partage.pourToi)} pour toi, ${auCentime(partage.impot)} pour l’impôt ?`;
  switch (demande.question) {
    case 'urssaf': return periodeUrssaf === null ? 'Une cotisation URSSAF ?' : `Ta cotisation URSSAF, ${periodeUrssaf.libelle} ?`;
    case 'perso': return 'Vers ton compte perso ?';
    case 'repas': return 'Un repas ?';
    case 'assurance': return 'Ton assurance RC Pro ?';
    case 'achat': return 'Un achat ?';
    default: return mouvement.montant < 0 ? 'C’est quoi ?' : 'D’où vient cet argent ?';
  }
}

/** Les lignes du relevé en attente, chacune avec la proposition qui la réunit à d'autres. */
export interface VueDesQuestions {
  /** Deux virements pour trois prélèvements ne posent qu'une question. */
  readonly nombre: number;
  readonly questions: readonly QuestionDuReleve[];
}

/**
 * Du plus grand montant au plus petit (règle du propriétaire, 22/12). `max` :
 * les premières seulement. Un relevé de sept cents lignes jamais classé en
 * cherchait sept cents réponses pour en montrer trois, et la Trésorerie mettait
 * 800 ms à s'ouvrir.
 */
export function vueDesQuestions(faits: Faits, maintenant: Date = new Date(), max = Infinity): VueDesQuestions {
  const attente = faits.mouvementsBancaires.filter(estATraiter);
  if (attente.length === 0) return { nombre: 0, questions: [] };
  const propositions = propositionsGroupees(faits, maintenant);
  const groupeDe = new Map(propositions.flatMap((p) => p.lignes.map((m) => [m.id, p] as const)));
  const lire = lecteurDeLignes(faits, maintenant);
  const poids = (m: MouvementBancaire): number => Math.abs(somme(groupeDe.get(m.id)?.lignes ?? [m]));
  return {
    nombre: attente.length - lignesReunies(propositions),
    questions: attente
      .filter((m) => { const p = groupeDe.get(m.id); return p === undefined || p.lignes[0]?.id === m.id; })
      .sort((a, b) => poids(b) - poids(a) || b.date.localeCompare(a.date))
      .slice(0, max)
      .map((m) => {
        const ligne = lire(m);
        const groupe = groupeDe.get(m.id) ?? null;
        return { ligne, groupe, question: questionDe(ligne, groupe) };
      })
  };
}

export const questionsDuReleve = (faits: Faits, maintenant: Date = new Date(), max = Infinity): readonly QuestionDuReleve[] =>
  vueDesQuestions(faits, maintenant, max).questions;

/**
 * Les échéances à payer dont le débit attend déjà au relevé : « À faire » disait
 * « Payer » la CFE le matin où elle venait d'être prélevée, et la payer de là
 * l'aurait payée deux fois. Même recherche que la question : seulement quand
 * l'échéance est la seule écriture possible, ou qu'une proposition tombe juste.
 */
export function echeancesAuReleve(faits: Faits, maintenant: Date = new Date()): ReadonlySet<string> {
  const attente = faits.mouvementsBancaires.filter((m) => m.montant < 0 && estATraiter(m));
  if (attente.length === 0) return new Set();
  const dues = new Set(faits.echeances.filter((e) => e.payeeLe === null).map((e) => e.id));
  const montants = new Set(faits.echeances.filter((e) => dues.has(e.id)).map((e) => Math.round(e.montant * 100)));
  const lire = lecteurDeLignes(faits, maintenant);
  return new Set([
    ...attente.filter((m) => montants.has(Math.round(-m.montant * 100))).flatMap((m) => {
      const { candidats } = lire(m);
      const seul = candidats.length === 1 ? candidats[0] : undefined;
      return seul?.nature === 'echeance' && seul.aPayer === true ? [seul.id] : [];
    }),
    ...propositionsGroupees(faits, maintenant).filter((p) => p.exacte).flatMap((p) => p.ecritures.map((e) => e.id)).filter((id) => dues.has(id))
  ]);
}
