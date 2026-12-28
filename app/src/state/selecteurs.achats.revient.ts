import type { Depense } from '../domain/calculs/depenses';
import type { CategorieDepense } from '../domain/calculs/depenses.categories';
import { type DepenseRecurrente, type Rythme, estUneDesSiennes, occurrencesAttendues, prochaineApres } from '../domain/calculs/depenses.prevues';
import { TOLERANCE_RECURRENCE_EUROS, normaliserFournisseur } from '../domain/calculs/depenses.recurrence';
import { decaler } from '../domain/calculs/calendrier';
import { joursEntre } from '../domain/dates';
import type { DateISO } from '../domain/types';
import type { Faits } from './schema';
import type { LecteurDeCategories } from './selecteurs.categories';

/** « Ce qui revient », fournisseur par fournisseur (lot 135) : ce que l'utilisateur suit, et ce que ses achats montrent. */
export interface CeQuiRevient {
  readonly cle: string;
  readonly nom: string;
  readonly categorie: CategorieDepense | null;
  readonly rythme: Rythme;
  readonly montant: number;
  readonly parAn: number;
  readonly prochaine: DateISO | null;
  /** Le montant change à chaque fois : un écart d'un mois à l'autre n'y est pas une hausse. */
  readonly variable: boolean;
  /** Payée deux fois au moins : une seule fois ne dit pas si le prix a bougé. */
  readonly comparable: boolean;
  readonly changement: { readonly ecart: number; readonly depuis: DateISO } | null;
  /** La dépense suivie, que l'écran sait modifier ; `null` : seulement repérée dans les achats. */
  readonly suivie: DepenseRecurrente | null;
}

const FOIS_PAR_AN: Readonly<Record<Rythme, number>> = { mois: 12, trimestre: 4, an: 1 };
/** Un mois et demi sans elle : l'abonnement repéré n'est plus en cours. */
const JOURS_EN_COURS = 45;

type Paye = Depense & { readonly payeeLe: DateISO };
const payes = (ds: readonly Depense[]): readonly Paye[] =>
  ds.filter((d): d is Paye => d.payeeLe !== null).sort((a, b) => a.payeeLe.localeCompare(b.payeeLe));

/** La dernière fois que le prix a bougé, dans l'année. */
function changementDe(paiements: readonly Paye[], jour: DateISO): CeQuiRevient['changement'] {
  const dernier = paiements.at(-1);
  if (dernier === undefined) return null;
  let i = paiements.length - 1;
  while (i > 0 && Math.abs((paiements[i - 1]?.montantTtc ?? 0) - dernier.montantTtc) < 0.005) i -= 1;
  const avant = paiements[i - 1];
  const depuis = paiements[i]?.payeeLe;
  if (avant === undefined || depuis === undefined || joursEntre(depuis, jour) > 365) return null;
  return { ecart: dernier.montantTtc - avant.montantTtc, depuis };
}

export function ceQuiRevient(
  faits: Faits, lire: LecteurDeCategories, reviennent: ReadonlySet<string>, jour: DateISO,
  retenu: (d: Depense) => boolean = () => true
): readonly CeQuiRevient[] {
  const enCours = faits.depensesRecurrentes.filter((r) => r.jusquAu === null || r.jusquAu >= jour);
  const suivies = enCours.flatMap((r): readonly CeQuiRevient[] => {
    const siennes = payes(faits.depenses.filter((d) => estUneDesSiennes(d, r)));
    // Filtrée par compte : une dépense jamais payée n'est encore sur aucun, elle reste.
    if (siennes.length > 0 && !siennes.some(retenu)) return [];
    const dernier = siennes.at(-1);
    return [{
      cle: r.id, nom: r.libelle, categorie: r.categorie ?? (dernier === undefined ? null : lire(dernier).categorie), rythme: r.rythme,
      montant: r.montantTtc, parAn: r.montantTtc * FOIS_PAR_AN[r.rythme],
      prochaine: occurrencesAttendues(r, faits.depenses, decaler(jour, -7), decaler(jour, 400))[0] ?? null,
      variable: r.variable, comparable: siennes.length > 1, changement: r.variable ? null : changementDe(siennes, jour), suivie: r
    }];
  });

  const parNom = new Map<string, Paye[]>();
  for (const d of payes(faits.depenses)) {
    // Une dépense arrêtée garde ses achats : les repérer ici la ferait revenir.
    if (!reviennent.has(d.id) || !retenu(d) || faits.depensesRecurrentes.some((r) => estUneDesSiennes(d, r))) continue;
    const nom = normaliserFournisseur(d.fournisseur);
    parNom.set(nom, [...(parNom.get(nom) ?? []), d]);
  }
  const reperees = [...parNom].flatMap(([nom, siennes]): readonly CeQuiRevient[] => {
    const recentes = siennes.filter((d) => joursEntre(d.payeeLe, jour) <= JOURS_EN_COURS);
    /* Deux abonnements chez le même fournisseur, à deux prix : le dernier de chacun. Même prix
       ou même mois passé, c'est le même. */
    const derniers = recentes.filter((d, i) => !recentes.slice(i + 1).some((x) =>
      Math.abs(x.montantTtc - d.montantTtc) <= TOLERANCE_RECURRENCE_EUROS || x.payeeLe.slice(0, 7) !== d.payeeLe.slice(0, 7)));
    return derniers.map((d) => ({
      cle: `${nom}|${d.id}`, nom: d.fournisseur, categorie: lire(d).categorie, rythme: 'mois' as const,
      montant: d.montantTtc, parAn: d.montantTtc * 12, prochaine: prochaineApres({ depuis: d.payeeLe, rythme: 'mois' }, d.payeeLe),
      variable: false, comparable: derniers.length === 1, changement: derniers.length === 1 ? changementDe(siennes, jour) : null, suivie: null
    }));
  });
  return [...suivies, ...reperees].sort((a, b) => b.parAn - a.parAn || a.nom.localeCompare(b.nom, 'fr'));
}
