import { type DateISO, type Euros, type Ratio, dateISO } from '../types';
import { joursEntre } from '../dates';
import { CLE_MAX, cleDeLibelle } from './banque.regles';
import { type CategorieDepense, estCategorieDepense } from './depenses.categories';
import { decaler } from './calendrier';
import type { Depense } from './depenses';
import { normaliserFournisseur } from './depenses.recurrence';

/**
 * Les dépenses qui reviennent, dites par l'utilisateur (schéma 47, décision 63) :
 * sa RC Pro, un abonnement.
 *
 * Un FAIT, à la différence de `depensesRecurrentes`, qui constate après coup
 * que deux achats se ressemblent. Celui-ci annonce : il dit quand la prochaine
 * tombe, et c'est ce qui permet de la reconnaître au relevé et de la compter à
 * sa date dans la prévision, au lieu de la noyer dans une moyenne.
 *
 * Ses occurrences se calculent, elles ne se stockent pas : une liste de douze
 * mensualités écrite d'avance aurait survécu à la résiliation.
 */
export type Rythme = 'mois' | 'trimestre' | 'an';

export interface DepenseRecurrente {
  readonly id: string;
  readonly libelle: string;
  readonly fournisseur: string;
  readonly montantTtc: Euros;
  /** « Le montant change à chaque fois » : le montant n'est alors qu'un ordre de grandeur. */
  readonly variable: boolean;
  readonly rythme: Rythme;
  /** La première occurrence ; les suivantes tombent le même jour. */
  readonly depuis: DateISO;
  /** Arrêtée : plus rien après ce jour. */
  readonly jusquAu: DateISO | null;
  readonly categorie: CategorieDepense | null;
  readonly tauxTva: Ratio;
  /** Reconnue par FREEL dans le relevé, qui ne dit pas la TVA : voir `Depense.tauxSuppose`. */
  readonly tauxSuppose?: boolean | null;
  readonly provenance: 'france' | 'ue' | 'hors_ue';
  /** Le libellé que sa banque lui donne (`cleDeLibelle`), appris de la première ligne reconnue. */
  readonly cle: string | null;
}

const MOIS_PAR_RYTHME: Readonly<Record<Rythme, number>> = { mois: 1, trimestre: 3, an: 12 };

/** La k-ième occurrence : le même jour, ou le dernier du mois quand il n'existe pas. */
function occurrence(r: Pick<DepenseRecurrente, 'depuis' | 'rythme'>, k: number): DateISO {
  const n = Number(r.depuis.slice(0, 4)) * 12 + Number(r.depuis.slice(5, 7)) - 1 + k * MOIS_PAR_RYTHME[r.rythme];
  const an = Math.floor(n / 12);
  const mois = n % 12;
  const dernier = new Date(Date.UTC(an, mois + 1, 0)).getUTCDate();
  const jour = Math.min(Number(r.depuis.slice(8, 10)), dernier);
  return dateISO(`${an}-${String(mois + 1).padStart(2, '0')}-${String(jour).padStart(2, '0')}`);
}

/** Les dates où elle tombe entre deux jours, bornes comprises. */
export function occurrencesEntre(
  r: Pick<DepenseRecurrente, 'depuis' | 'rythme' | 'jusquAu'>, du: DateISO, au: DateISO
): readonly DateISO[] {
  const fin = r.jusquAu !== null && r.jusquAu < au ? r.jusquAu : au;
  const dates: DateISO[] = [];
  const ecart = (Number(du.slice(0, 4)) - Number(r.depuis.slice(0, 4))) * 12 + Number(du.slice(5, 7)) - Number(r.depuis.slice(5, 7));
  for (let k = Math.max(0, Math.floor(ecart / MOIS_PAR_RYTHME[r.rythme])); k < 5000; k++) {
    const le = occurrence(r, k);
    if (le > fin) break;
    if (le >= du) dates.push(le);
  }
  return dates;
}

/** L'occurrence qui suit ce jour. */
export function prochaineApres(r: Pick<DepenseRecurrente, 'depuis' | 'rythme'>, jour: DateISO): DateISO {
  for (let k = 0; ; k++) { const le = occurrence(r, k); if (le > jour) return le; }
}

/**
 * Le rythme que le relevé montre déjà, ou `null`. Une assurance se paie au mois
 * ou à l'année, et une seule ligne ne le dit pas : supposer « chaque mois »
 * annonçait douze fois 310 € de RC Pro annuelle.
 */
export function rythmeVu(
  ligne: { readonly id: string; readonly libelle: string; readonly date: DateISO },
  lignes: readonly { readonly id: string; readonly libelle: string; readonly date: DateISO }[]
): Rythme | null {
  const cle = cleDeLibelle(ligne.libelle);
  if (cle === null) return null;
  const ecart = lignes.filter((x) => x.id !== ligne.id && cleDeLibelle(x.libelle) === cle)
    .map((x) => Math.abs(joursEntre(x.date, ligne.date))).filter((j) => j > 0).sort((a, b) => a - b)[0] ?? 0;
  return ecart >= 25 && ecart <= 36 ? 'mois' : ecart >= 84 && ecart <= 98 ? 'trimestre' : ecart >= 353 && ecart <= 378 ? 'an' : null;
}

/** Un prélèvement tombe un dimanche, passe le mardi : même fenêtre que le relevé. */
export const FENETRE_OCCURRENCE = 7;

/** Même fournisseur ou même libellé : ce qui la désigne quand rien ne la lie encore. */
function memeNom(d: Depense, r: DepenseRecurrente): boolean {
  const noms = [r.fournisseur, r.libelle].map(normaliserFournisseur).filter((x) => x !== '');
  return [d.fournisseur, d.libelle].map(normaliserFournisseur).some((x) => noms.includes(x));
}

/**
 * Cette dépense est-elle l'une des siennes ? Par son lien, sinon par son nom et
 * son montant : les mensualités d'avant sa création n'ont pas de lien, et la
 * moyenne des dépenses ordinaires les compterait en plus d'elle.
 */
export function estUneDesSiennes(d: Depense, r: DepenseRecurrente): boolean {
  if (d.recurrenteId != null) return d.recurrenteId === r.id;
  return memeNom(d, r) && (r.variable || Math.abs(d.montantTtc - r.montantTtc) <= Math.max(1, r.montantTtc * 0.2));
}

/** L'occurrence qu'une dépense a réglée : dite, ou la plus proche à sept jours. */
function regle(d: Depense, r: DepenseRecurrente, le: DateISO): boolean {
  if (d.recurrenteId === r.id && d.occurrenceLe != null) return d.occurrenceLe === le;
  return d.payeeLe !== null && Math.abs(joursEntre(d.payeeLe, le)) <= FENETRE_OCCURRENCE && estUneDesSiennes(d, r);
}

/** Les occurrences que rien ne règle encore, entre deux jours. */
export function occurrencesAttendues(
  r: DepenseRecurrente, depenses: readonly Depense[], du: DateISO, au: DateISO
): readonly DateISO[] {
  return occurrencesEntre(r, du, au).filter((le) => !depenses.some((d) => regle(d, r, le)));
}

export interface ReconnueAuReleve {
  readonly recurrente: DepenseRecurrente;
  readonly occurrenceLe: DateISO;
  /** Deux signes au moins : elle se range seule. Sinon, elle se demande. */
  readonly sure: boolean;
}

/**
 * La dépense qui revient, reconnue sur une ligne du relevé, ou `null`.
 *
 *  · la date à sept jours, et le montant au centime ou, s'il change à chaque
 *    fois, le libellé de la banque : sûre ;
 *  · la date et le libellé, pas le montant : « 44 € au lieu de 42 € ? » se demande ;
 *  · deux dépenses qui reviennent conviennent : rien n'est sûr.
 *
 * Un libellé déjà connu, et différent, l'écarte : 12 € chez un autre marchand
 * le jour de l'abonnement n'est pas l'abonnement.
 */
export function recurrenteDuDebit(
  ligne: { readonly libelle: string; readonly montant: Euros; readonly date: DateISO },
  recurrentes: readonly DepenseRecurrente[], depenses: readonly Depense[]
): ReconnueAuReleve | null {
  if (ligne.montant >= 0) return null;
  const cle = cleDeLibelle(ligne.libelle);
  const mots = cle === null ? '' : ` ${cle} `;
  const debite = -ligne.montant;
  const trouvees = recurrentes.flatMap((r): readonly (ReconnueAuReleve & { readonly rang: number })[] => {
    const nom = normaliserFournisseur(r.fournisseur || r.libelle);
    const memeLibelle = r.cle !== null ? r.cle === cle : nom.length >= 3 && mots.includes(` ${nom} `);
    if (r.cle !== null && !memeLibelle) return [];
    const memeMontant = Math.abs(r.montantTtc - debite) < 0.005;
    if (!memeMontant && !memeLibelle) return [];
    const le = [...occurrencesAttendues(r, depenses, decaler(ligne.date, -FENETRE_OCCURRENCE), decaler(ligne.date, FENETRE_OCCURRENCE))]
      .sort((a, b) => Math.abs(joursEntre(a, ligne.date)) - Math.abs(joursEntre(b, ligne.date)))[0];
    if (le === undefined) return [];
    return [{ recurrente: r, occurrenceLe: le, sure: memeMontant || (r.variable && memeLibelle), rang: (memeLibelle ? 2 : 0) + (memeMontant ? 1 : 0) }];
  }).sort((a, b) => b.rang - a.rang);
  const premiere = trouvees[0];
  if (premiere === undefined) return null;
  const seule = trouvees.length === 1 || premiere.rang > (trouvees[1]?.rang ?? 0);
  return { recurrente: premiere.recurrente, occurrenceLe: premiere.occurrenceLe, sure: premiere.sure && seule };
}

/** Une dépense qui revient, venue d'un fichier, est-elle lisible ? Ses noms viennent souvent d'un libellé de banque. */
export function recurrenteLisible(r: unknown): r is DepenseRecurrente {
  if (typeof r !== 'object' || r === null) return false;
  const o = r as Record<string, unknown>;
  const texte = (v: unknown): v is string => typeof v === 'string' && v.length <= CLE_MAX && !/[\u0000-\u001f\u007f]/u.test(v);
  const jour = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(v);
  return texte(o['id']) && o['id'] !== '' && texte(o['libelle']) && o['libelle'] !== '' && texte(o['fournisseur'])
    && typeof o['montantTtc'] === 'number' && Number.isFinite(o['montantTtc']) && o['montantTtc'] > 0
    && typeof o['variable'] === 'boolean' && (o['rythme'] === 'mois' || o['rythme'] === 'trimestre' || o['rythme'] === 'an')
    && jour(o['depuis']) && (o['jusquAu'] === null || jour(o['jusquAu']))
    && (o['categorie'] === null || estCategorieDepense(o['categorie']))
    && typeof o['tauxTva'] === 'number' && o['tauxTva'] >= 0 && o['tauxTva'] < 1
    && (o['tauxSuppose'] == null || typeof o['tauxSuppose'] === 'boolean')
    && (o['provenance'] === 'france' || o['provenance'] === 'ue' || o['provenance'] === 'hors_ue')
    && (o['cle'] === null || (texte(o['cle']) && cleDeLibelle(o['cle']) === o['cle']));
}
