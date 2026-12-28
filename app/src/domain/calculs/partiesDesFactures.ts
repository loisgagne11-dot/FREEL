/**
 * Où en est chaque facture, en trois réponses — un souci, un paiement attendu,
 * réglé — et ce qu'elles font ensemble (lot 95).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TROIS PARTIES QUI SE RÉADDITIONNENT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La liste portait cinq filtres d'état et quatre tuiles : « en retard » se
 * comptait dans « à encaisser », « encaissée sans TVA » dans « encaissées », et
 * rien ne disait, sans additionner de tête, ce qui allait et ce qui n'allait
 * pas. Ici chaque facture est dans UNE partie : la barre et les montants ne
 * peuvent pas se contredire.
 *
 * Un brouillon n'est pas facturé, une facture annulée ne l'est plus : ils ont
 * leur partie, hors des totaux, pour garder leurs gestes.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA PÉRIODE EST CELLE DU PAIEMENT (lot 124)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran rangeait par date d'ÉMISSION, et disait « Payé » des factures émises
 * dans l'année et payées depuis. Deux factures de l'an dernier payées en
 * janvier manquaient à ce montant et pas à l'Analyse : deux nombres pour ce que
 * l'utilisateur lisait comme une seule chose, et le premier n'a aucun sens en
 * micro-entreprise, qui compte à l'encaissement. Une facture payée est donc
 * dans la période où l'argent est arrivé ; celle qui ne l'est pas se voit
 * toujours, quelle que soit la période : elle se réclame aujourd'hui.
 */

import { type Euros, type Mois, euros } from '../types';
import { joursEntre } from '../dates';
import { estAEncaisser, type FactureSuivie, type RecetteSuivie } from './facturier';
import { type EcartAvecLePlanning, cleDuNom } from './lignesFacturation';
import { type Periode, dansLaPeriode } from './periode';
import { recouvrementDe } from './recouvrement';
import { partsDe } from './tvaEnDedans';

export type Partie = 'souci' | 'attente' | 'regle' | 'brouillon' | 'annulee';

/** Une facture, sa partie, et ce qui l'y a mise. */
export interface FactureRangee<R extends RecetteSuivie = RecetteSuivie> {
  readonly facture: FactureSuivie<R>;
  readonly partie: Partie;
  /** La TVA à ta charge qui reste à fixer (lot 69 bis), ou `null`. */
  readonly tvaDue: Euros | null;
  /** L'écart avec le planning, quand il se corrige ici, ou `null`. */
  readonly ecart: EcartAvecLePlanning | null;
  /** Les missions qu'elle couvre ; vide quand aucune ne la reconnaît. */
  readonly missions: readonly string[];
  /** Le mois qu'elle couvre, ou `null` pour un brouillon qui ne le dit pas. */
  readonly mois: Mois | null;
}

/**
 * Payée, et jamais datée : une reprise de l'ancienne version, le plus souvent.
 *
 * Sans date d'émission, elle se lisait « brouillon » : hors de l'encaissé d'ici,
 * dans celui de l'Analyse, et son geste offrait de la supprimer alors que son
 * argent est au livre des recettes.
 */
export const sansEmission = (r: Pick<RecetteSuivie, 'emiseLe' | 'encaisseeLe' | 'annuleEcriture'>): boolean =>
  r.emiseLe === null && r.encaisseeLe !== null && typeof r.annuleEcriture !== 'string';

/**
 * La partie d'une facture.
 *
 * Payée ne veut pas dire sans souci : encaissée sans TVA après le passage, ou
 * d'un autre montant que le planning, elle demande encore un geste. Rangée
 * dans « réglé », personne n'y retournerait.
 */
export function partieDe(
  f: FactureSuivie, souci: { readonly tvaDue: Euros | null; readonly ecart: EcartAvecLePlanning | null }
): Partie {
  if (sansEmission(f.recette)) return 'souci';
  if (f.statut === 'brouillon') return 'brouillon';
  if (f.statut === 'annulee' || f.statut === 'annulation') return 'annulee';
  if (f.statut === 'en_retard' || souci.tvaDue !== null || (souci.ecart !== null && souci.ecart.montant !== 0)) return 'souci';
  return f.statut === 'encaissee' ? 'regle' : 'attente';
}

/**
 * Le hors-taxes d'une facture : celui du chiffre d'affaires. Une TVA prise à
 * ta charge en sort — sans quoi la ligne, qui montre le hors-taxes, ne ferait
 * pas la somme de sa partie.
 */
export const horsTaxesDe = (r: RecetteSuivie): Euros => partsDe(r).ht;

/**
 * Payée combien de jours avant (négatif) ou après (positif) son échéance ;
 * zéro, le jour même. L'échéance est celle que la page affiche, une seule
 * source : deux échéances donneraient « 4 jours en avance » à côté d'une date
 * qui dit le contraire.
 *
 * `null` quand la question ne se pose pas : pas encore payée, sans échéance, ou
 * annulée — le jour d'un remboursement n'est pas un paiement du client.
 */
export function ecartDePaiement(f: FactureSuivie): number | null {
  const { encaisseeLe } = f.recette;
  if (encaisseeLe === null || f.echeanceLe === null || f.statut !== 'encaissee') return null;
  return joursEntre(f.echeanceLe, encaisseeLe);
}

export interface Ponctualite {
  readonly enAvance: number;
  readonly leJourPrevu: number;
  readonly enRetard: number;
}

/** Combien de paiements en avance, à l'heure, en retard : la somme des rangées, pas un second calcul. */
export function ponctualiteDe(factures: readonly FactureRangee[]): Ponctualite {
  const ecarts = factures.map((x) => ecartDePaiement(x.facture)).filter((e) => e !== null);
  return {
    enAvance: ecarts.filter((e) => e < 0).length,
    leJourPrevu: ecarts.filter((e) => e === 0).length,
    enRetard: ecarts.filter((e) => e > 0).length
  };
}

const somme = (l: readonly FactureRangee[]): Euros =>
  euros(l.reduce((t, x) => t + horsTaxesDe(x.facture.recette), 0));

/**
 * Un brouillon oublié ne se retrouve plus, une facture impayée se réclame le
 * 2 janvier comme le 30 décembre : les deux se montrent quelle que soit la
 * période. Les autres sont à la date où l'argent est arrivé ; une facture
 * annulée avant d'être payée n'en a pas, elle garde celle de son émission.
 */
export const dansLaListe = (x: FactureRangee, p: Periode): boolean => {
  const r = x.facture.recette;
  return x.partie === 'brouillon' || estAEncaisser(x.facture) || dansLaPeriode(r.encaisseeLe ?? r.emiseLe, p);
};

/** Le filtre choisi : un client par la clé de son nom, une mission par son identifiant. */
export interface FiltreFactures {
  readonly client: string | null;
  /** Un identifiant, ou `SANS_MISSION`. */
  readonly mission: string | null;
}

export const SANS_MISSION = 'sans';
export const AUCUN_FILTRE: FiltreFactures = { client: null, mission: null };

export function retenue(x: FactureRangee, f: FiltreFactures): boolean {
  if (f.client !== null && cleDuNom(x.facture.recette.clientNom) !== f.client) return false;
  if (f.mission === null) return true;
  return f.mission === SANS_MISSION ? x.missions.length === 0 : x.missions.includes(f.mission);
}

export interface Groupe<R extends RecetteSuivie = RecetteSuivie> {
  readonly partie: Partie;
  readonly total: Euros;
  readonly factures: readonly FactureRangee<R>[];
}

export interface Bilan<R extends RecetteSuivie = RecetteSuivie> {
  readonly groupes: Readonly<Record<Partie, Groupe<R>>>;
  /** Hors taxes, brouillons et annulées exclus : la somme des trois premières parties. */
  readonly total: Euros;
  /**
   * L'argent arrivé dans la période, hors taxes : l'encaissé de l'Analyse
   * (`caEncaisseAnnee`), au centime. Une facture payée puis annulée l'année
   * suivante y compte, et son avoir compte dans la sienne.
   */
  readonly encaisse: { readonly nombre: number; readonly total: Euros };
  /** Tout ce qui n'est pas payé, quelle que soit la période. */
  readonly aEncaisser: { readonly nombre: number; readonly total: Euros };
  readonly sansEmission: number;
  readonly enRetard: { readonly nombre: number; readonly total: Euros };
  readonly tvaDue: { readonly nombre: number; readonly total: Euros };
  readonly ecarts: number;
  /** Le délai habituel : la médiane, en jours. */
  readonly delai: number | null;
  /** La moyenne, seulement quand elle s'écarte d'un tiers de la médiane : un dossier traîne. */
  readonly delaiQuiTraine: number | null;
}

const date = (x: FactureRangee): string => x.facture.recette.encaisseeLe ?? x.facture.recette.emiseLe ?? '';
const recentes = (a: FactureRangee, b: FactureRangee): number => date(b).localeCompare(date(a));

/*
 * Le retard d'abord : c'est l'argent qui manque. Dans l'attente, la prochaine
 * rentrée en tête — la plus récente facture est celle qui arrivera en dernier.
 * Ailleurs, le dernier paiement en tête.
 */
const ORDRES: Readonly<Partial<Record<Partie, (a: FactureRangee, b: FactureRangee) => number>>> = {
  souci: (a, b) => b.facture.joursDeRetard - a.facture.joursDeRetard || recentes(a, b),
  attente: (a, b) => (a.facture.echeanceLe ?? '9').localeCompare(b.facture.echeanceLe ?? '9') || recentes(a, b)
};

export function bilanDe<R extends RecetteSuivie>(rangees: readonly FactureRangee<R>[]): Bilan<R> {
  const groupe = (partie: Partie): Groupe<R> => {
    const factures = rangees.filter((x) => x.partie === partie).sort(ORDRES[partie] ?? recentes);
    // Une facture annulée et son avoir s'annulent : « 0 € » ne dirait pas de
    // combien. La partie dit ce qui a été annulé.
    return { partie, factures, total: somme(partie === 'annulee' ? factures.filter((x) => x.facture.statut === 'annulee') : factures) };
  };
  const groupes = {
    souci: groupe('souci'), attente: groupe('attente'), regle: groupe('regle'),
    brouillon: groupe('brouillon'), annulee: groupe('annulee')
  };
  const comptees = [...groupes.souci.factures, ...groupes.attente.factures, ...groupes.regle.factures];
  const payees = comptees.filter((x) => x.facture.recette.encaisseeLe !== null);
  const dues = comptees.filter((x) => estAEncaisser(x.facture));
  const retards = comptees.filter((x) => x.facture.statut === 'en_retard');
  const sansTva = comptees.filter((x) => x.tvaDue !== null);
  const { delaiMedian, delaiMoyen } = recouvrementDe(comptees.map((x) => x.facture));
  return {
    groupes, total: somme(comptees),
    encaisse: { nombre: payees.length, total: somme(rangees.filter((x) => x.facture.recette.encaisseeLe !== null)) },
    aEncaisser: { nombre: dues.length, total: somme(dues) },
    sansEmission: comptees.filter((x) => sansEmission(x.facture.recette)).length,
    enRetard: { nombre: retards.length, total: somme(retards) },
    tvaDue: { nombre: sansTva.length, total: euros(sansTva.reduce((t, x) => t + (x.tvaDue ?? 0), 0)) },
    ecarts: comptees.filter((x) => x.ecart !== null && x.ecart.montant !== 0).length,
    delai: delaiMedian,
    delaiQuiTraine: delaiMoyen !== null && delaiMedian !== null && delaiMedian > 0 && delaiMoyen > delaiMedian * 1.3
      ? delaiMoyen : null
  };
}

/** Un client au filtre : ce qui lui est facturé, puis ses missions. */
export interface ClientAuFiltre {
  readonly cle: string;
  readonly nom: string;
  readonly montant: Euros;
  readonly missions: readonly { readonly id: string; readonly montant: Euros }[];
}

/**
 * Les choix du filtre, du plus grand montant au plus petit.
 *
 * Une facture qui couvre deux missions compte dans les deux : son montant ne se
 * partage pas, la facture ne dit pas ce qui revient à chacune.
 */
export function choixDuFiltre(rangees: readonly FactureRangee[]): readonly ClientAuFiltre[] {
  const clients = new Map<string, { nom: string; montant: number; missions: Map<string, number> }>();
  for (const x of rangees) {
    const r = x.facture.recette;
    if (x.partie === 'annulee' || r.clientNom.trim() === '') continue;
    const montant = x.partie === 'brouillon' ? 0 : horsTaxesDe(r);
    const c = clients.get(cleDuNom(r.clientNom)) ?? { nom: r.clientNom.trim(), montant: 0, missions: new Map<string, number>() };
    clients.set(cleDuNom(r.clientNom), c);
    c.montant += montant;
    for (const m of x.missions.length === 0 ? [SANS_MISSION] : x.missions) {
      c.missions.set(m, (c.missions.get(m) ?? 0) + montant);
    }
  }
  return [...clients].map(([cle, c]) => ({
    cle, nom: c.nom, montant: euros(c.montant),
    missions: [...c.missions].map(([id, montant]) => ({ id, montant: euros(montant) }))
      .sort((a, b) => b.montant - a.montant)
  })).sort((a, b) => b.montant - a.montant || a.nom.localeCompare(b.nom, 'fr'));
}
