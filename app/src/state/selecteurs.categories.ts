import { assuranceSansNom, motReconnu } from '../domain/calculs/banque.question';
import { cleDeLibelle } from '../domain/calculs/banque.regles';
import type { Depense } from '../domain/calculs/depenses';
import { type CategorieDepense, DEPLACEMENT_A_PRECISER, REPAS } from '../domain/calculs/depenses.categories';
import { type DepenseRecurrente, estUneDesSiennes } from '../domain/calculs/depenses.prevues';
import { depensesRecurrentes, normaliserFournisseur } from '../domain/calculs/depenses.recurrence';
import type { DateISO } from '../domain/types';
import type { Faits } from './schema';

/**
 * La catégorie d'un achat, et pourquoi (lot 135).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEVINÉE, ELLE SE LIT ; ELLE NE S'ÉCRIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Il me manque de pouvoir classer par catégorie, et que ça se fasse
 * automatiquement » (propriétaire, 28/12). Un achat sans catégorie prend celle
 * de sa dépense qui revient, puis celle du dernier achat chez le même
 * marchand, puis celle qu'un mot dit. Rien de cela n'est enregistré : corriger
 * un seul achat reclasse alors tous ceux du même marchand, et une supposition
 * ne se fait jamais passer pour une réponse.
 *
 * Elle ne touche pas à la TVA, qui se calcule sur ce que l'utilisateur a dit :
 * un mot du libellé n'ouvre aucun droit à déduction.
 */
export type Raison =
  | { readonly de: 'toi' }
  | { readonly de: 'revient' }
  /** Un autre achat chez le même marchand, payé ce jour-là. */
  | { readonly de: 'achat'; readonly le: DateISO }
  | { readonly de: 'mot'; readonly mot: string }
  /** « Assurance » : RC Pro ou mutuelle, on ne choisit pas. */
  | { readonly de: 'doute' }
  | { readonly de: 'rien' };

export interface CategorieLue {
  /** `null` : à classer. */
  readonly categorie: CategorieDepense | null;
  readonly pourquoi: Raison;
}

const marchand = (d: Depense): string | null => {
  const nom = d.fournisseur.trim() === '' ? d.libelle : d.fournisseur;
  return cleDeLibelle(nom) ?? (normaliserFournisseur(nom) || null);
};
const texteDe = (d: Depense): string => `${d.fournisseur} ${d.libelle}`;

export type LecteurDeCategories = (d: Depense) => CategorieLue;

/** Une fois par écran : l'histoire des marchands ne se relit pas à chaque ligne. */
export function lecteurDeCategories(faits: Faits): LecteurDeCategories {
  const histoire = new Map<string, Depense[]>();
  for (const d of [...faits.depenses].sort((a, b) => (b.payeeLe ?? '').localeCompare(a.payeeLe ?? ''))) {
    const cle = marchand(d);
    // « Déplacement » est une question, pas une réponse : la recopier la poserait partout.
    if (cle === null || d.payeeLe === null || d.categorie == null || d.categorie === DEPLACEMENT_A_PRECISER) continue;
    histoire.set(cle, [...(histoire.get(cle) ?? []), d]);
  }
  const seules = new Set(faits.mouvementsBancaires.flatMap((m) => (m.classement === 'seule' && m.rapprocheAvec !== null ? [m.rapprocheAvec] : [])));

  return (d) => {
    const chez = histoire.get(marchand(d) ?? '') ?? [];
    if (d.categorie != null) {
      if (d.recurrenteId != null) return { categorie: d.categorie, pourquoi: { de: 'revient' } };
      // Notée par l'import : ce qui l'a rangée se retrouve ; sinon, c'est une réponse.
      if (seules.has(d.id)) {
        const mot = motReconnu(texteDe(d));
        if (mot?.categorie === d.categorie) return { categorie: d.categorie, pourquoi: { de: 'mot', mot: mot.mot } };
        const avant = chez.find((x) => x.id !== d.id && x.categorie === d.categorie && (x.payeeLe ?? '') < (d.payeeLe ?? ''));
        if (avant?.payeeLe != null) return { categorie: d.categorie, pourquoi: { de: 'achat', le: avant.payeeLe } };
      }
      return { categorie: d.categorie, pourquoi: { de: 'toi' } };
    }
    const suivie = faits.depensesRecurrentes.find((r) => r.categorie !== null && estUneDesSiennes(d, r));
    if (suivie !== undefined) return { categorie: suivie.categorie, pourquoi: { de: 'revient' } };
    const dernier = chez[0];
    if (dernier?.payeeLe != null && dernier.categorie != null) return { categorie: dernier.categorie, pourquoi: { de: 'achat', le: dernier.payeeLe } };
    const mot = motReconnu(texteDe(d));
    if (mot !== null) return { categorie: mot.categorie, pourquoi: { de: 'mot', mot: mot.mot } };
    return { categorie: null, pourquoi: { de: assuranceSansNom(texteDe(d)) ? 'doute' : 'rien' } };
  };
}

/**
 * Les achats qui reviennent : ceux d'une dépense que l'utilisateur suit, et ceux
 * que deux mois voisins montrent. Un seul des deux signes en oubliait : une RC
 * Pro annuelle n'a pas de mois voisin, un abonnement jamais déclaré n'a pas de
 * suivi. Un restaurant n'en est jamais : le même menu le mois suivant n'est pas
 * un abonnement.
 */
export function achatsQuiReviennent(faits: Faits, lire: LecteurDeCategories): ReadonlySet<string> {
  const vus = depensesRecurrentes(faits.depenses);
  const suivies: readonly DepenseRecurrente[] = faits.depensesRecurrentes;
  return new Set(faits.depenses
    .filter((d) => suivies.some((r) => estUneDesSiennes(d, r)) || (vus.has(d.id) && lire(d).categorie !== REPAS))
    .map((d) => d.id));
}
