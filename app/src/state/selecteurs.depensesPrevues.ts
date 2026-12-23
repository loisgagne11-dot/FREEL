import type { Depense } from '../domain/calculs/depenses';
import { type DepenseRecurrente, estUneDesSiennes, occurrencesAttendues } from '../domain/calculs/depenses.prevues';
import { depensesMensuellesMoyennes, depensesRestantesDuMois } from '../domain/calculs/projectionSolde';
import { type DateISO, type Euros, type Mois, dateISO, euros } from '../domain/types';
import type { Faits } from './schema';
import { moisDUnMoisOrdinaire } from './selecteurs.debut';
import { finDuMoisISO } from './selecteurs.pipeline';

/**
 * Ce que les mois à venir dépenseront : la seule réponse, lue par la
 * Trésorerie, l'Analyse et la Synthèse.
 *
 * Deux parts (lot 111). Les dépenses qui REVIENNENT tombent à leur date et à
 * leur montant : elles se comptent là. Les autres — un repas, un ordinateur —
 * n'ont pas de date connue : la moyenne d'un mois ordinaire. Tout laisser dans
 * la moyenne étalait une assurance annuelle de 600 € sur douze mois, et janvier,
 * où elle est prélevée, ne la montrait pas. Compter l'une ET l'autre la ferait
 * payer deux fois : la moyenne écarte ce qui revient.
 */

export type CoutDeDepense = (d: Depense) => number;
/** Au TTC : c'est ce qui sort du compte. */
const auTtc: CoutDeDepense = (d) => d.montantTtc;

export interface OccurrencePrevue {
  readonly recurrente: DepenseRecurrente;
  readonly le: DateISO;
  /** Sur la base demandée : le TTC pour le compte, le coût réel pour le bénéfice. */
  readonly montant: number;
}

export interface DepensesPrevues {
  /** La moyenne de ce qui ne revient pas ; `null` : aucun historique. */
  readonly ordinaires: Euros | null;
  /** Un mois moyen, tout compris : une assurance annuelle y compte pour un douzième. `null` : rien n'est connu. */
  readonly mensuelles: Euros | null;
  /** Ce que ce mois attend encore : le mois en cours a déjà payé une part, les autres non. */
  readonly duMois: (m: Mois) => Euros;
  readonly occurrences: (m: Mois) => readonly OccurrencePrevue[];
}

const revient = (faits: Faits, d: Depense): boolean => faits.depensesRecurrentes.some((r) => estUneDesSiennes(d, r));

const payeesDuMois = (depenses: readonly Depense[], m: Mois, cout: CoutDeDepense): Euros =>
  euros(depenses.filter((d) => d.payeeLe !== null && d.payeeLe.startsWith(m)).reduce<number>((s, d) => s + cout(d), 0));

/**
 * Les dépenses payées d'un mois, quelle que soit leur date dans le mois.
 *
 * Toute la date de paiement compte, même après aujourd'hui : le solde dérivé
 * (`soldeDerive`) retire une dépense dès qu'elle est saisie payée. N'en
 * compter ici que la part passée rouvrirait le double compte que
 * `depensesRestantesDuMois` ferme — une dépense datée du 28, déjà au solde,
 * serait encore attendue.
 */
export const depensesPayeesDuMois = (faits: Faits, m: Mois, cout: CoutDeDepense = auTtc): Euros =>
  payeesDuMois(faits.depenses, m, cout);

/**
 * La moyenne d'un mois ordinaire (`moisDUnMoisOrdinaire`), hors ce qui revient
 * — ou `null` si l'historique est trop court.
 *
 * Au TTC par défaut : la Trésorerie projette le compte. Le bénéfice passe
 * `cout`, le coût réel de l'Analyse — une dépense dont on récupère la TVA ne
 * coûte pas son TTC. Une fenêtre, deux bases.
 *
 * Des mois à zéro ne sont pas un historique : sans AUCUNE dépense enregistrée,
 * on ne sait pas ce que coûte le mois — on ne sait pas non plus qu'il ne coûte
 * rien. Moyenner des zéros répondrait « zéro » à une question sans réponse.
 */
export function depensesMoyennesRecentes(faits: Faits, m0: Mois, cout: CoutDeDepense = auTtc): Euros | null {
  if (faits.depenses.length === 0) return null;
  const autres = faits.depensesRecurrentes.length === 0 ? faits.depenses : faits.depenses.filter((d) => !revient(faits, d));
  return depensesMensuellesMoyennes(moisDUnMoisOrdinaire(faits, m0).map((m) => payeesDuMois(autres, m, cout)));
}

const PAR_MOIS: Readonly<Record<DepenseRecurrente['rythme'], number>> = { mois: 1, trimestre: 3, an: 12 };

export function depensesPrevues(faits: Faits, m0: Mois, cout: CoutDeDepense = auTtc): DepensesPrevues {
  const ordinaires = depensesMoyennesRecentes(faits, m0, cout);
  /* Le coût d'une fois à venir se lit comme celui de la dernière : sans pièce,
     la TVA ne se récupère pas, et la supposer récupérée gonflerait le bénéfice. */
  const coutDe = (r: DepenseRecurrente, le: DateISO): number => {
    const derniere = faits.depenses.filter((d) => d.payeeLe !== null && estUneDesSiennes(d, r))
      .reduce<Depense | null>((x, d) => (x === null || (d.payeeLe ?? '') > (x.payeeLe ?? '') ? d : x), null);
    return cout({
      id: `prevue-${r.id}-${le}`, libelle: r.libelle, fournisseur: r.fournisseur, provenance: r.provenance,
      montantTtc: r.montantTtc, tauxTva: r.tauxTva, payeeLe: le, justificatifId: derniere?.justificatifId ?? null,
      lienPiece: derniere?.lienPiece ?? null, rapprochement: derniere?.rapprochement ?? 'en_attente', compteId: null, categorie: r.categorie
    });
  };
  const occurrences = (m: Mois): readonly OccurrencePrevue[] => faits.depensesRecurrentes.flatMap((recurrente) =>
    occurrencesAttendues(recurrente, faits.depenses, dateISO(`${m}-01`), finDuMoisISO(m))
      .map((le) => ({ recurrente, le, montant: coutDe(recurrente, le) })))
    .sort((a, b) => a.le.localeCompare(b.le));
  const premierJour = dateISO(`${m0}-01`);
  const enCours = faits.depensesRecurrentes.filter((r) => r.jusquAu === null || r.jusquAu >= premierJour);
  const parMois = enCours.reduce((s, r) => s + coutDe(r, premierJour) / PAR_MOIS[r.rythme], 0);
  /* Seul le mois en cours a déjà payé une part : le départ de la projection la
     porte, la retirer encore la compterait deux fois. */
  const resteDesOrdinaires = (): number => ordinaires === null ? 0
    : depensesRestantesDuMois(ordinaires, payeesDuMois(faits.depenses.filter((d) => !revient(faits, d)), m0, cout));
  return {
    ordinaires,
    mensuelles: ordinaires === null && enCours.length === 0 ? null : euros((ordinaires ?? 0) + parMois),
    duMois: (m) => euros((m === m0 ? resteDesOrdinaires() : ordinaires ?? 0) + occurrences(m).reduce((s, o) => s + o.montant, 0)),
    occurrences
  };
}
