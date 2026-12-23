import { libelleLisible, sontDesInterets } from '../domain/calculs/banque.libelle';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { type Regroupement, regroupementDe } from '../domain/calculs/banque.regroupements';
import { type DepenseRecurrente, occurrencesEntre } from '../domain/calculs/depenses.prevues';
import type { NatureDette } from '../domain/calculs/provisions';
import { type DateISO, type Mois, dateISO } from '../domain/types';
import type { Faits } from './schema';
import { LIBELLE_NATURE, dateDuJour, echeancesDuComptePro, moisCourant } from './selecteurs';
import { type Attendu, attendus, echeancesAttendues } from './selecteurs.attendus';
import { depensesMoyennesRecentes } from './selecteurs.depensesPrevues';
import { encaissementsAttendusDates, finDuMoisISO, suivreAu } from './selecteurs.pipeline';
import { RUBRIQUE_DE, type Rangement, type Rubrique, rubriqueDeDepense } from './selecteurs.rangement';
import { recuDe } from './selecteurs.rapprochement';

/**
 * Le relevé d'un mois, rubrique par rubrique : ce que FREEL prévoyait, ce qui
 * est passé (décision 64). « Voir si on peut faire un rapprochement par rapport
 * aux prévisions de sorties et de rentrées par mois » (propriétaire, 23/12).
 *
 * Tout ce qui est au relevé ce mois-là y est, une fois : la somme de « passé »
 * est ce que la banque a bougé. Une ligne qui porte un doute se compte donc
 * aussi, dans `a_verifier` — la taire aurait fait mentir le total.
 */
export type RubriqueDuMois = Rubrique | 'a_verifier';

/** Un morceau de ligne dans une rubrique : un virement pour trois prélèvements en fait trois. */
export interface PartDuMois {
  readonly cle: string;
  readonly rubrique: RubriqueDuMois;
  readonly nom: string;
  readonly date: DateISO;
  /** Signé comme au relevé. */
  readonly montant: number;
  readonly banque: string;
  /** `enregistree` : un fait. `rangee` : FREEL propose, « Enregistrer » l'écrit. `notee` : saisie à la main. */
  readonly etat: 'enregistree' | 'rangee' | 'doute' | 'notee';
  /** Les lignes du relevé d'où elle vient ; vide pour une saisie, ou payée avec ce qui restait ailleurs. */
  readonly lignes: readonly string[];
  readonly groupe: string | null;
  /** L'écriture réglée, et l'achat dont la facture manque encore. */
  readonly ecriture: string | null;
  readonly sansPiece: boolean;
  /** Un virement à toi : ce qu'il comprend d'impôt. */
  readonly impot: number;
  /** Une dépense : sa catégorie ; `null` : pas classée. */
  readonly categorie: string | null;
}

export interface PosteDuMois {
  readonly rubrique: RubriqueDuMois;
  /** Positif. `null` : rien n'était prévu, et zéro l'aurait affirmé. */
  readonly prevu: number | null;
  /** Dans le sens de sa section : un remboursement de TVA diminue les sorties. */
  readonly passe: number;
  readonly parts: readonly PartDuMois[];
  /** Ce qui n'est pas encore passé ce mois-ci. */
  readonly attendus: readonly Attendu[];
}

export interface SectionDuMois {
  readonly prevu: number;
  readonly passe: number;
  /** Du plus grand au plus petit ; ce qui est à vérifier en dernier. */
  readonly postes: readonly PosteDuMois[];
}

export interface ReleveDuMois {
  readonly mois: Mois;
  readonly rentrees: SectionDuMois;
  readonly sorties: SectionDuMois;
  /** Écartées par toi : elles ne comptent nulle part. */
  readonly hors: readonly PartDuMois[];
}

const cents = (x: number): number => Math.round(x * 100) / 100;
const total = (l: readonly number[]): number => cents(l.reduce((s, x) => s + x, 0));

type Lecture = {
  readonly depenses: ReadonlyMap<string, Faits['depenses'][number]>;
  readonly echeances: ReadonlyMap<string, Faits['echeances'][number]>;
  readonly recettes: ReadonlyMap<string, Faits['recettes'][number]>;
  readonly saisies: ReadonlyMap<string, Faits['mouvementsDuCompte'][number]>;
  readonly recurrentes: readonly DepenseRecurrente[];
};
type Morceau = Pick<PartDuMois, 'rubrique' | 'nom' | 'montant' | 'ecriture' | 'sansPiece' | 'categorie'>;

/** Ce qu'une écriture réglée dit de sa ligne : sa rubrique, son nom, son montant signé. */
function morceauDe(id: string, l: Lecture): Morceau | null {
  const e = l.echeances.get(id);
  if (e !== undefined) return { rubrique: RUBRIQUE_DE[e.nature], nom: LIBELLE_NATURE[e.nature], montant: -(e.montantPaye ?? e.montant), ecriture: id, sansPiece: false, categorie: null };
  const d = l.depenses.get(id);
  if (d !== undefined) return { ...rubriqueDeDepense(d, l.recurrentes), montant: -d.montantTtc, ecriture: id, sansPiece: d.justificatifId === null && (d.lienPiece ?? null) === null, categorie: d.categorie ?? null };
  const r = l.recettes.get(id);
  if (r !== undefined) return { rubrique: 'rentree', nom: r.numero || r.libelle || r.clientNom, montant: recuDe(r), ecriture: id, sansPiece: false, categorie: null };
  const s = l.saisies.get(id);
  return s === undefined ? null : { rubrique: s.nature === 'versementASoi' ? 'remuneration' : s.nature === 'interets' ? 'interets' : 'banque', nom: s.libelle || 'Noté par toi', montant: s.montant, ecriture: id, sansPiece: false, categorie: null };
}

/** Les parts d'une ligne déjà réglée, seule. */
function partsReglees(m: MouvementBancaire, l: Lecture): PartDuMois {
  const lu = m.rapprocheAvec === null ? null : morceauDe(m.rapprocheAvec, l);
  const impot = m.sansContrepartie === 'remuneration' ? m.impot?.montant ?? 0 : 0;
  const morceau: Morceau = lu ?? {
    rubrique: m.ignoree ? 'hors' : m.sansContrepartie === 'remuneration' ? 'remuneration' : sontDesInterets(m.libelle, m.montant) ? 'interets' : 'banque',
    nom: m.sansContrepartie === 'remuneration' ? 'Versé sur ton compte perso' : libelleLisible(m.libelle) || 'Sans libellé', montant: m.montant, ecriture: null, sansPiece: false, categorie: null
  };
  // Le montant du relevé fait foi : c'est lui que la banque a bougé.
  return { ...morceau, montant: m.montant, cle: m.id, date: m.date, banque: m.libelle, etat: 'enregistree', lignes: [m.id], groupe: null, impot };
}

/**
 * Plusieurs lignes pour plusieurs écritures : chacune des écritures dans sa
 * rubrique, et ce qui dépasse vers l'autre compte. Compter les virements ET ce
 * qu'ils ont payé aurait doublé les sorties.
 */
function partsDuGroupe(cle: string, nature: Regroupement['nature'], lignes: readonly MouvementBancaire[], morceaux: readonly Morceau[], etat: PartDuMois['etat'], groupe: string | null): readonly PartDuMois[] {
  const date = lignes.reduce<DateISO | null>((d, m) => (d === null || m.date > d ? m.date : d), null);
  if (date === null) return [];
  const commun = { date, banque: lignes[0]?.libelle ?? '', etat, lignes: lignes.map((m) => m.id), groupe, impot: 0 };
  const reste = total([...lignes.map((m) => m.montant), ...morceaux.map((x) => -x.montant)]);
  return [
    ...morceaux.map((x): PartDuMois => ({ ...x, ...commun, cle: `${cle}|${x.ecriture ?? x.nom}` })),
    ...(nature === 'autre_compte' && Math.abs(reste) >= 0.005
      ? [{ ...commun, cle: `${cle}|reste`, rubrique: 'autre_compte' as const, montant: reste, ecriture: null, sansPiece: false, categorie: null,
        nom: reste < 0 ? 'Resté sur ton autre compte' : 'Payé avec ce qui y restait' }] : [])
  ];
}

/** Toutes les parts du relevé, tous mois confondus. `garder` : le compte choisi. */
export function partsDuReleve(faits: Faits, ranges: readonly Rangement[], garder: (m: MouvementBancaire) => boolean = () => true, saisies = true): readonly PartDuMois[] {
  const l: Lecture = {
    depenses: new Map(faits.depenses.map((d) => [d.id, d])), echeances: new Map(faits.echeances.map((e) => [e.id, e])),
    recettes: new Map(faits.recettes.map((r) => [r.id, r])), saisies: new Map(faits.mouvementsDuCompte.map((m) => [m.id, m])), recurrentes: faits.depensesRecurrentes
  };
  const groupes = new Map<string, MouvementBancaire[]>();
  const parts: PartDuMois[] = [];
  for (const m of faits.mouvementsBancaires) {
    if (estATraiter(m)) continue;
    const g = regroupementDe(m, faits.regroupements);
    if (g !== null) groupes.set(g.id, [...(groupes.get(g.id) ?? []), m]);
    else if (garder(m)) parts.push(partsReglees(m, l));
  }
  for (const g of faits.regroupements) {
    const lignes = groupes.get(g.id) ?? [];
    if (lignes.some(garder)) parts.push(...partsDuGroupe(g.id, g.nature, lignes, g.ecritures.flatMap((id) => morceauDe(id, l) ?? []), 'enregistree', g.id));
  }
  const vus = new Set<string>();
  for (const x of ranges) {
    const m = x.mouvement;
    if (vus.has(m.id)) continue;
    const etat = x.doute === null ? 'rangee' as const : 'doute' as const;
    if (x.groupe !== null && x.doute === null) {
      for (const y of x.groupe.lignes) vus.add(y.id);
      if (!x.groupe.lignes.some(garder)) continue;
      const signe = m.montant < 0 ? -1 : 1;
      parts.push(...partsDuGroupe(`g|${m.id}`, x.groupe.nature, x.groupe.lignes, x.ecritures.map((e): Morceau => ({
        rubrique: 'dette' in e ? RUBRIQUE_DE[e.dette as NatureDette] : morceauDe(e.id, l)?.rubrique ?? x.rubrique ?? 'ponctuelle',
        nom: e.libelle, montant: signe * Math.abs(e.montant), ecriture: e.id, sansPiece: false, categorie: null
      })), etat, null));
      continue;
    }
    if (!garder(m)) continue;
    /* Un virement à toi reste à toi, même quand sa part d'impôt se demande ; tout
       autre doute attend sa réponse avant d'entrer dans une rubrique. */
    const rubrique: RubriqueDuMois = x.doute === null || x.doute === 'part_impot' ? x.rubrique ?? 'a_verifier' : 'a_verifier';
    parts.push({ cle: m.id, rubrique, nom: x.nom, date: m.date, montant: m.montant, banque: m.libelle, etat, lignes: [m.id], groupe: null, ecriture: x.ecritures[0]?.id ?? null, sansPiece: rubrique === 'ponctuelle' || rubrique === 'revient', impot: x.partage?.impot ?? 0, categorie: x.categorie });
  }
  /* Noté à la main, et pas retrouvé au relevé : c'est passé sur le compte aussi. */
  if (saisies) {
    const reliees = new Set([...faits.mouvementsBancaires.map((m) => m.rapprocheAvec), ...faits.regroupements.flatMap((g) => g.ecritures), ...ranges.filter((x) => x.doute === null).flatMap((x) => x.ecritures.map((e) => e.id))]);
    for (const s of faits.mouvementsDuCompte) {
      const lu = reliees.has(s.id) ? null : morceauDe(s.id, l);
      if (lu !== null) parts.push({ ...lu, cle: s.id, date: s.date, banque: 'noté par toi', etat: 'notee', lignes: [], groupe: null, impot: 0 });
    }
  }
  return parts;
}

/**
 * Ce que le mois devait voir passer.
 *
 * Une facture, une échéance : due ce mois-ci, ou due avant et toujours pas
 * réglée quand il a commencé — c'est bien ce mois-ci qu'on l'attendait. Pour un
 * mois à venir, ce qui est dû ce mois-là seulement : un retard d'aujourd'hui
 * n'est pas un projet pour mars.
 */
function previsions(faits: Faits, mois: Mois, maintenant: Date): ReadonlyMap<Rubrique, number> {
  const aujourdhui = dateDuJour(maintenant);
  const courant = moisCourant(maintenant);
  const debut = dateISO(`${mois}-01`);
  const fin = finDuMoisISO(mois);
  const futur = mois > courant;
  const duMois = (le: DateISO | null, regleLe: DateISO | null): boolean =>
    le !== null && le <= fin && (le >= debut || !futur) && (regleLe === null ? true : regleLe >= debut);
  const prevu = new Map<Rubrique, number>();
  const ajouter = (r: Rubrique, m: number): void => { if (m > 0) prevu.set(r, cents((prevu.get(r) ?? 0) + m)); };

  for (const { recette: r, statut, echeanceLe } of suivreAu(faits, aujourdhui)) {
    if (statut !== 'annulee' && statut !== 'annulation' && statut !== 'brouillon' && r.emiseLe !== null && duMois(echeanceLe, r.encaisseeLe)) ajouter('rentree', recuDe(r));
  }
  if (mois >= courant) {
    for (const e of encaissementsAttendusDates(faits, [mois], maintenant)) {
      if (e.source === 'planning') ajouter('rentree', cents(e.montant + e.tva));
    }
  }
  for (const e of echeancesDuComptePro(faits)) if (duMois(e.echeanceLe, e.payeeLe)) ajouter(RUBRIQUE_DE[e.nature], e.montant);
  for (const e of echeancesAttendues(faits, maintenant)) if (e.estimee && duMois(e.date, null)) ajouter(RUBRIQUE_DE[e.dette], e.montant);
  for (const r of faits.depensesRecurrentes) ajouter('revient', occurrencesEntre(r, debut, fin).length * r.montantTtc);
  ajouter('remuneration', faits.besoinMensuel);
  ajouter('ponctuelle', depensesMoyennesRecentes(faits, mois > courant ? courant : mois) ?? 0);
  return prevu;
}

/** La rubrique d'un attendu : la même que celle de la ligne qui le réglera. */
const rubriqueDeLAttendu = (a: Attendu): Rubrique =>
  (a.type === 'facture' ? 'rentree' : a.type === 'recurrente' ? 'revient' : RUBRIQUE_DE[a.echeance.dette]);

const RENTREES: ReadonlySet<RubriqueDuMois> = new Set(['rentree']);

export function releveDuMois(
  faits: Faits, mois: Mois, ranges: readonly Rangement[], maintenant: Date = new Date(),
  parts: readonly PartDuMois[] = partsDuReleve(faits, ranges)
): ReleveDuMois {
  const courant = moisCourant(maintenant);
  const prevu = previsions(faits, mois, maintenant);
  const prises = new Set(ranges.filter((x) => x.doute === null).flatMap((x) => [...x.ecritures.map((e) => e.id), ...(x.occurrence === null ? [] : [`${x.occurrence.id}|${x.occurrence.le}`])]));
  const aVenir = attendus(faits, maintenant).filter((a) => !prises.has(a.id)
    && (a.date.startsWith(mois) || (mois === courant && a.date < `${mois}-01`)));
  const siennes = parts.filter((p) => p.date.startsWith(mois));
  /* Un intérêt, un remboursement, un apport : la même rubrique existe des deux
     côtés, et son signe dit lequel. */
  const cote = (p: PartDuMois): 'rentrees' | 'sorties' => (RENTREES.has(p.rubrique) || (p.montant > 0 && (p.rubrique === 'banque' || p.rubrique === 'interets' || p.rubrique === 'a_verifier')) ? 'rentrees' : 'sorties');
  const section = (c: 'rentrees' | 'sorties'): SectionDuMois => {
    const signe = c === 'rentrees' ? 1 : -1;
    const ici = siennes.filter((p) => p.rubrique !== 'hors' && cote(p) === c);
    const attendusIci = aVenir.filter((a) => RENTREES.has(rubriqueDeLAttendu(a)) === (c === 'rentrees'));
    const rubriques = new Set<RubriqueDuMois>([
      ...ici.map((p) => p.rubrique), ...attendusIci.map(rubriqueDeLAttendu), ...[...prevu.keys()].filter((r) => RENTREES.has(r) === (c === 'rentrees'))
    ]);
    const postes = [...rubriques].map((rubrique): PosteDuMois => {
      const lesSiennes = ici.filter((p) => p.rubrique === rubrique).sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant) || a.date.localeCompare(b.date));
      return {
        rubrique, prevu: rubrique === 'a_verifier' ? null : prevu.get(rubrique) ?? null, passe: cents(signe * total(lesSiennes.map((p) => p.montant))),
        parts: lesSiennes, attendus: attendusIci.filter((a) => rubriqueDeLAttendu(a) === rubrique)
      };
    }).sort((a, b) => Number(a.rubrique === 'a_verifier') - Number(b.rubrique === 'a_verifier')
      || Math.max(b.passe, b.prevu ?? 0) - Math.max(a.passe, a.prevu ?? 0));
    return { postes, passe: total(postes.map((p) => p.passe)), prevu: total(postes.map((p) => p.prevu ?? 0)) };
  };
  return { mois, rentrees: section('rentrees'), sorties: section('sorties'), hors: siennes.filter((p) => p.rubrique === 'hors') };
}

