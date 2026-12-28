/**
 * Ce que le relevé dit des faits (lot 126, décision 76) : lesquels il porte
 * déjà, lesquels il aurait dû montrer, lesquels il ne peut pas encore connaître.
 * `soldeDerive` et l'écran le lisent ici, et nulle part ailleurs.
 */

import { ajouterJours, joursEntre } from '../dates';
import { type DateISO, type Euros, euros } from '../types';
import type { MouvementBancaire } from './banque';
import { estATraiter } from './banque.etat';
import { type Regroupement, ecrituresDeLaLigne, regroupementDe } from './banque.regroupements';

/** Un fait qui a dû faire bouger le compte. `montant` est signé. */
export interface FaitDate {
  readonly id: string;
  readonly le: DateISO;
  readonly montant: number;
  readonly compteId: string | null;
}

export interface Periode { readonly du: DateISO; readonly au: DateISO }

export interface LectureDuReleve {
  /** Les lignes qui comptent dans le solde. */
  readonly lignes: readonly MouvementBancaire[];
  /** Les périodes que le relevé couvre, dans l'ordre. */
  readonly periodes: readonly Periode[];
  /** Notés payés, et que le relevé aurait dû montrer. */
  readonly absents: ReadonlySet<string>;
  /** Ce fait compte-t-il lui-même, plutôt que par une ligne ? */
  readonly compte: (id: string) => boolean;
  /**
   * Les rentrées sans réponse, moins celles qu'un fait déjà noté explique. Leur
   * argent est sur le compte, mais personne n'a dit à qui il est : 12 000 €
   * d'une facture pas encore confirmée portent la TVA et les cotisations.
   */
  readonly sansReponse: Euros;
  /** Ce que la banque compte en plus du solde : lignes ignorées et virements vers l'autre compte. Signé. */
  readonly horsSolde: Euros;
  /** Le net des faits comptés dans les trous du relevé : la banque les a vus, ses fichiers manquent. */
  readonly dansLesTrous: Euros;
}

/** Au-delà, un mois entier manque : le relevé ne dit rien de ce trou, et les faits y comptent. */
const TROU = 31;
/** Un paiement par carte passe au compte quelques jours après : trop tôt pour dire qu'il manque. */
const DELAI = 7;
/** Une ligne du même montant, à moins de ça, est probablement celle du fait. */
const FENETRE = 45;

/**
 * Les périodes couvertes. La première part de la date du solde de départ quand
 * la première ligne la suit de moins d'un mois.
 *
 * Sans le trou, importer janvier puis novembre faisait disparaître du solde
 * tout ce qui avait été noté entre les deux.
 */
function periodesCouvertes(lignes: readonly MouvementBancaire[], depuis: DateISO | null): readonly Periode[] {
  const periodes: { du: DateISO; au: DateISO }[] = [];
  for (const date of lignes.map((m) => m.date).filter((d) => depuis === null || d > depuis).sort()) {
    const derniere = periodes.at(-1);
    if (derniere !== undefined && joursEntre(derniere.au, date) <= TROU) derniere.au = date;
    else periodes.push({ du: derniere === undefined && depuis !== null && joursEntre(depuis, date) <= TROU ? ajouterJours(depuis, 1) : date, au: date });
  }
  return periodes;
}

export function lireLeReleve(
  { depuis, lignes, regroupements, faits }: {
    readonly depuis: DateISO | null; readonly lignes: readonly MouvementBancaire[];
    readonly regroupements: readonly Regroupement[]; readonly faits: readonly FaitDate[];
  },
  absentsConnus: ReadonlySet<string> | null = null
): LectureDuReleve {
  const apres = lignes.filter((m) => depuis === null || m.date > depuis);
  const versLAutre = (m: MouvementBancaire): boolean => regroupementDe(m, regroupements)?.nature === 'autre_compte';
  // Sans date, aucun fait ne compte, les échéances payées là-bas non plus : le virement, lui, est bien parti.
  const comptees = apres.filter((m) => !m.ignoree && (depuis === null || !versLAutre(m)));
  const payesAilleurs = new Set(regroupements.filter((g) => g.nature === 'autre_compte').flatMap((g) => g.ecritures));
  const relies = new Set(lignes.filter((m) => !versLAutre(m)).flatMap((m) => ecrituresDeLaLigne(m, regroupements)));

  const periodes = periodesCouvertes(apres, depuis);
  const comptes = new Set(apres.map((m) => m.compteId ?? null).filter((c) => c !== null));
  const attente = comptees.filter(estATraiter);
  const prises = new Set<string>();
  const doubles = new Set<string>();
  const absents = new Set<string>();
  const dansUnTrou: FaitDate[] = [];
  for (const f of faits) {
    if ((depuis !== null && f.le <= depuis) || payesAilleurs.has(f.id) || relies.has(f.id)) continue;
    const jumelle = attente.find((m) => !prises.has(m.id) && Math.abs(m.montant - f.montant) < 0.005 && Math.abs(joursEntre(m.date, f.le)) <= FENETRE);
    if (jumelle !== undefined) { prises.add(jumelle.id); doubles.add(f.id); continue; }
    /* Un compte dont aucun relevé n'est importé n'a rien à montrer. Une seule ligne
       sans compte suffisait à le croire couvert : son achat quittait le solde. */
    if (f.compteId !== null && comptes.size > 0 && !comptes.has(f.compteId)) continue;
    if (periodes.length > 1 && f.le < (periodes.at(-1) as Periode).du) dansUnTrou.push(f);
    if (absentsConnus?.has(f.id) ?? periodes.some((p) => f.le >= p.du && joursEntre(f.le, p.au) >= DELAI)) absents.add(f.id);
  }
  const dedans = new Set(comptees);
  const somme = (l: readonly { readonly montant: number }[]): Euros => euros(Math.round(l.reduce<number>((s, m) => s + m.montant, 0) * 100) / 100);
  return {
    lignes: comptees, periodes, absents,
    compte: (id) => payesAilleurs.has(id) || !(relies.has(id) || doubles.has(id) || absents.has(id)),
    sansReponse: somme(attente.filter((m) => m.montant > 0 && !prises.has(m.id))),
    dansLesTrous: somme(dansUnTrou.filter((f) => !absents.has(f.id))),
    horsSolde: somme(apres.filter((m) => !dedans.has(m)))
  };
}
