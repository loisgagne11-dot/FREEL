import { estATraiter } from '../domain/calculs/banque.etat';
import type { EcritureRapprochable } from '../domain/calculs/banque';
import { type LigneATrancher, lecteurDeLignes } from '../state/selecteurs.classement';
import type { Faits } from '../state/schema';
import { echeanceDite } from './components/AvertirEcheance';
import { dateCourte } from './format';

/**
 * Les questions que pose le relevé, pour tous ceux qui les comptent ou les citent.
 *
 * Une seule liste et un seul texte par question (invariant 4) : le Pilote annonce
 * « 2 questions » et cite « Un repas ? » ; s'il les calculait à part, la page où
 * l'on répond finirait par en poser une autre, ou trois.
 */
export interface QuestionDuReleve {
  readonly ligne: LigneATrancher;
  readonly question: string;
}

/** Ce que serait la ligne, si c'est cette écriture : « CFE, échéance du 15 déc. ». */
export const nomDuCandidat = (c: EcritureRapprochable): string =>
  (c.nature === 'echeance' ? echeanceDite(c) : `${c.libelle || 'Sans libellé'} — ${dateCourte(c.date)}`);

/** Dans l'ordre où le Relevé tranche : les écritures du même montant passent avant ce que dit le libellé. */
export function questionDe({ mouvement, candidats, facture, periodeUrssaf, demande }: LigneATrancher): string {
  const premier = candidats[0];
  if (premier !== undefined) return candidats.length === 1 ? `${nomDuCandidat(premier)} ?` : 'Laquelle ?';
  if (facture !== null) return `${facture.libelle}, encaissée ?`;
  switch (demande.question) {
    case 'urssaf': return periodeUrssaf === null ? 'Une cotisation URSSAF ?' : `Ta cotisation URSSAF, ${periodeUrssaf.libelle} ?`;
    case 'perso': return 'Vers ton compte perso ?';
    case 'repas': return 'Un repas ?';
    case 'assurance': return 'Ton assurance RC Pro ?';
    default: return mouvement.montant < 0 ? 'C’est quoi ?' : 'D’où vient cet argent ?';
  }
}

/** Leur nombre, sans chercher les réponses : la recherche passe tout le relevé par ligne. */
export const nombreDeQuestions = (faits: Faits): number => faits.mouvementsBancaires.filter(estATraiter).length;

/**
 * Les lignes en attente, du plus grand montant au plus petit (règle du
 * propriétaire, 22/12). `max` : les premières seulement. Un relevé de sept
 * cents lignes jamais classé en cherchait sept cents réponses pour en montrer
 * trois, et la Trésorerie mettait 800 ms à s'ouvrir.
 */
export function questionsDuReleve(faits: Faits, maintenant: Date = new Date(), max = Infinity): readonly QuestionDuReleve[] {
  const lire = lecteurDeLignes(faits, maintenant);
  return faits.mouvementsBancaires.filter(estATraiter)
    .sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant) || b.date.localeCompare(a.date))
    .slice(0, max)
    .map((m) => { const ligne = lire(m); return { ligne, question: questionDe(ligne) }; });
}
