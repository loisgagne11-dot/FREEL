/**
 * La Synthèse (lot 70, planche `synthese.html` validée le 14/12) : la
 * situation de l'entreprise lisible en une minute, par l'entrepreneur ou par
 * son banquier.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AUCUN CALCUL NEUF : UNE COMPOSITION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Chaque nombre est lu au sélecteur qui le montre déjà ailleurs — le bénéfice
 * de l'Analyse, les seuils et le tenable de la Trésorerie, le carnet,
 * l'encours, les obligations. Une page qui dirait un autre bénéfice que
 * l'Analyse ouverte à côté ne vaudrait plus rien (invariant 4). Ce module ne
 * fait que deux choses à lui : diviser par des mois ENTIERS, et dire quand une
 * comparaison n'a pas de sens. La mensualité au plus vit dans « Emprunter »,
 * et là seulement : elle se lisait 1 382 € ici et 1 033 € là-bas.
 *
 * Chargé avec l'écran, jamais réexporté par `selecteurs` : il tire la
 * provision d'impôt et la projection, que l'entrée n'a pas à porter.
 */
import { decalerMois } from '../domain/calculs/periode';
import { type Etape, type Obligation, dateDeLEtape } from '../domain/calculs/obligations';
import { recouvrementDe } from '../domain/calculs/recouvrement';
import { autonomieMois } from '../domain/calculs/tresorerie';
import { revenuApresAbattement } from '../domain/bareme/abattement';
import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import type { Faits } from './schema';
import { dateDuJour, moisCourant, recettesEncaissees, vlAu } from './selecteurs';
import { premierMoisConnu } from './selecteurs.debut';
import { type PoidsClient, poidsParClientEntre } from './selecteurs.activite';
import {
  type BeneficeNet, type BeneficeProjete, type ComparaisonAnPasse, type MoisRealiseEncaisse, type TrancheDEncours,
  beneficeNetEntre, beneficeNetProjete, comparaisonAnPasse, encoursParAnciennete, moisEntre, progressionSurLAnPasse,
  realiseEtEncaisse
} from './selecteurs.analyse';
import { type EtatDuCarnet, etatDuCarnet } from './selecteurs.carnet';
import { type MissionBanque, type PlanningBanque, missionsEnCours, moisRevolus, planningDe } from './selecteurs.synthese.missions';
import { obligationsEntre } from './selecteurs.obligations';
import { type SeuilDeLAnnee, type SeuilsDeLAnnee, seuilsDeLAnnee, tresorerieDouzeMois } from './selecteurs.tresorerie';
import { facturesSuivies } from './selecteurs.suivi';

/* ─────────────────────────────────────────────────────────────────────────
   Les trois règles propres à la page
   ───────────────────────────────────────────────────────────────────────── */

/** Un résultat ramené au mois, et ce qu'il faut en dire. */
/* La règle des mois entiers vit avec le bénéfice (`selecteurs.analyse`) :
   l'Analyse et la Synthèse la lisent toutes deux (lot 78). */
export { type ParMois, resultatParMois, resultatParMoisEntier } from './selecteurs.analyse';
import { type ParMois, resultatParMois, resultatParMoisEntier } from './selecteurs.analyse';

/**
 * Un résultat ramené au mois porte ◇ quand il est une hypothèse — ou quand il
 * est publié mais que son impôt est au barème : la part d'un impôt annuel
 * répartie sur des mois reste une répartition, même sur un taux publié.
 */
export function porteLeLosange(r: Resolution<ParMois>): boolean {
  return r.statut === 'hypothese' || (r.statut === 'publie' && r.valeur.auBareme);
}

/** Où en sont les déclarations ; `null` quand on ne peut pas le dire. */
export type EtatDesDeclarations =
  | { readonly statut: 'a_jour' }
  | { readonly statut: 'en_retard'; readonly nombre: number };

/** Les dossiers qui sont des déclarations ou des impôts — pas une pièce à renouveler. */
const DOSSIERS_DECLARES: ReadonlySet<Obligation['dossier']> = new Set(['urssaf', 'tva', 'des', 'impot', 'revenus', 'cfe']);

/** Les déclarations et impôts dont une étape est passée sans être faite. */
export const declarationsEnRetard = (obligations: readonly Obligation[]): readonly Obligation[] =>
  obligations.filter((o) => DOSSIERS_DECLARES.has(o.dossier)
    && (o.declaration?.etat === 'en_retard' || o.paiement?.etat === 'en_retard'));

/**
 * « Déclarations à jour » — ou rien.
 *
 * Un retard se dit toujours : c'est un fait. Mais « à jour » est une
 * affirmation, et elle se tait dès qu'un dossier ÉCHU s'abstient — une étape
 * `non_suivi` (passée avant que l'application ne sache la noter : on ne sait
 * pas), une limite ou un montant refusés. Un banquier qui lit « à jour ✓ »
 * d'une page où la CA12 de l'an passé n'a jamais été notée lit un mensonge.
 *
 * Seule une étape échue peut faire taire : « à jour » ne dit rien de
 * l'avenir. La CFE de décembre sans avis, une CA3 de l'automne dont le jour
 * ne se sait pas encore, faisaient taire la page en juin — une incertitude
 * sur ce qui n'est pas dû ne rend pas douteux ce qui l'est.
 */
export function etatDesDeclarations(obligations: readonly Obligation[], aujourdhui: DateISO): EtatDesDeclarations | null {
  const declarees = obligations.filter((o) => DOSSIERS_DECLARES.has(o.dossier));
  const enRetard = declarationsEnRetard(obligations);
  if (enRetard.length > 0) return { statut: 'en_retard', nombre: enRetard.length };
  const etapesDe = (o: Obligation): readonly Etape[] => [o.declaration, o.paiement].filter((e) => e !== undefined);
  const sAbstient = declarees.some((o) => {
    const echues = etapesDe(o).filter((e) => estEchue(e, aujourdhui));
    return echues.some((e) => e.etat === 'non_suivi' || e.limite.statut === 'refuse')
      || (echues.length > 0 && o.montant?.statut === 'refuse');
  });
  return sAbstient ? null : { statut: 'a_jour' };
}

/**
 * Une étape dont la limite est passée. Le jour d'une limite refusée ne se
 * sait pas, mais son mois si : dès qu'il a commencé, la limite PEUT être
 * passée — et dans le doute, « à jour » se tait plutôt que d'affirmer.
 */
function estEchue(e: Etape, aujourdhui: DateISO): boolean {
  return e.limite.statut === 'refuse' ? `${e.mois}-01` <= aujourdhui : e.limite.valeur <= aujourdhui;
}

/**
 * La prochaine déclaration à faire, et à part celles dont le jour manque.
 *
 * « La prochaine » se choisit parmi les étapes DATÉES : une limite refusée
 * (le jour de dépôt d'une CA3 dépend de l'initiale du nom, non saisi) n'a pas
 * de place dans un ordre de dates. Elle se rangeait à la fin de son mois, et la
 * démonstration au 10 juin annonçait « ≈ 14 € de TVA sur un achat hors de
 * France » comme la prochaine déclaration, au lieu de l'URSSAF du trimestre
 * (≈ 1 970 €, le 31 juillet) — le seul montant qui pèse. Une étape sans date
 * se signale à côté, elle ne prend pas la place d'une autre ; si aucune n'est
 * datée, la première sans date reste « la prochaine » plutôt que « rien à
 * déclarer ».
 *
 * Les étapes sans date s'arrêtent à `finAnnee`, la prochaine non. La phrase
 * renvoie aux Obligations, qui s'ouvrent sur l'année : au 10 juin 2026, la
 * démonstration disait « et 2 autres » quand la page n'en montrait qu'une de
 * plus — la troisième était la déclaration des revenus de mai 2027, dont le
 * jour n'est pas encore publié, et que rien sur la page de 2026 ne permettait
 * de « préciser ». La prochaine, elle, doit pouvoir franchir le 31 décembre :
 * en décembre, l'URSSAF du trimestre tombe en janvier.
 */
export interface ProchainesDeclarations {
  readonly prochaine: Obligation | null;
  /** Les déclarations à faire dont la date limite est inconnue, hors `prochaine`. */
  readonly sansDate: readonly Obligation[];
}

export function prochainesDeclarations(obligations: readonly Obligation[], finAnnee: DateISO): ProchainesDeclarations {
  const aFaire = obligations
    .filter((o) => DOSSIERS_DECLARES.has(o.dossier) && o.declaration !== undefined
      && (o.declaration.etat === 'a_venir' || o.declaration.etat === 'a_faire' || o.declaration.etat === 'en_retard'));
  const limite = (o: Obligation) => (o.declaration as NonNullable<Obligation['declaration']>).limite;
  const datees = aFaire
    .filter((o) => limite(o).statut !== 'refuse')
    .sort((a, b) => {
      const la = limite(a), lb = limite(b);
      const da = la.statut === 'refuse' ? '' : la.valeur;
      const db = lb.statut === 'refuse' ? '' : lb.valeur;
      return da < db ? -1 : da > db ? 1 : 0;
    });
  const sansDate = aFaire
    .filter((o) => limite(o).statut === 'refuse')
    .sort((a, b) => {
      const ma = (a.declaration as NonNullable<Obligation['declaration']>).mois;
      const mb = (b.declaration as NonNullable<Obligation['declaration']>).mois;
      return ma < mb ? -1 : ma > mb ? 1 : 0;
    });
  const prochaine = datees[0] ?? sansDate[0] ?? null;
  return {
    prochaine,
    sansDate: sansDate.filter((o) => o !== prochaine && dateDeLEtape(o.declaration as Etape) <= finAnnee)
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   La page
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Une ligne d'« Année par année » : l'année en cours projetée au 31 décembre,
 * la même à ce jour, les années closes, puis tout ce que la page compte.
 * L'écran en tire le libellé ; un projeté porte ≈.
 */
export interface LigneDesAnnees {
  readonly nature: 'close' | 'en_cours' | 'projete' | 'vision';
  readonly annee: number;
  /** L'année close est celle de la création (commencée après janvier) ; la vision remonte à la création. */
  readonly creation: boolean;
  /** Tous les encaissements de la période, mois en cours compris. */
  readonly resultat: Resolution<BeneficeNet>;
  /** Le « par mois » sur les seuls mois entiers. */
  readonly parMois: Resolution<ParMois>;
  readonly imposable: Resolution<Euros>;
}

export interface MoisDuResultat {
  readonly mois: Mois;
  readonly resultat: Resolution<BeneficeNet>;
  readonly auBareme: boolean;
}

export interface Synthese {
  readonly aujourdhui: DateISO;
  readonly annee: number;
  readonly moisCourant: Mois;
  readonly premierMois: Mois | null;
  readonly debutActivite: DateISO | null;
  /** Les mois d'activité révolus. */
  readonly moisDActivite: number;
  /** Encaissé hors taxes du 1ᵉʳ janvier (ou du début) à aujourd'hui. */
  readonly caADate: Euros;
  readonly projete: Resolution<BeneficeProjete>;
  /** Le résultat de l'année à ce jour, mois en cours compris. */
  readonly resteADate: Resolution<BeneficeNet>;
  /** Le même, ramené au mois sur les seuls mois entiers. */
  readonly parMoisAnnee: Resolution<ParMois>;
  readonly prochaineDeclaration: Obligation | null;
  readonly declarationsSansDate: readonly Obligation[];
  readonly declarations: EtatDesDeclarations | null;
  /** De janvier de l'an passé (ou du début) à décembre de cette année. */
  readonly caParMois: readonly MoisRealiseEncaisse[];
  readonly comparaison: Resolution<ComparaisonAnPasse>;
  readonly progression: number | null;
  /** L'encaissé hors taxes de l'an passé, mois par mois — vide quand la comparaison est refusée. */
  readonly anPasseParMois: readonly Euros[];
  readonly clients: readonly PoidsClient[];
  readonly carnet: EtatDuCarnet['carnet'];
  readonly visibilite: EtatDuCarnet['visibilite'];
  readonly delaiMedian: number | null;
  readonly creances: readonly TrancheDEncours[];
  readonly missions: readonly MissionBanque[];
  readonly planning: PlanningBanque;
  readonly solde: Euros;
  /** Ce qui est dû sur ce solde : « Ce qui est dû » de la Trésorerie. */
  readonly dues: Euros;
  readonly disponible: Euros;
  /** Refusé quand le foyer fiscal manque : le tenable comptait l'impôt pour zéro. */
  readonly tenable: Resolution<Euros>;
  readonly autonomie: number | null;
  readonly seuils: readonly SeuilDeLAnnee[];
  /** L'encaissé de l'année et ce qu'elle attend : ce que la jauge vise au 31 décembre. */
  readonly projeteSeuils: Euros;
  /**
   * Depuis quand la TVA est due — la même règle que la phrase de la
   * Trésorerie. Passé la franchise, la jauge à « 193 % » ne mesurait plus
   * rien : la Synthèse dit la date à la place (audit du 19/12).
   */
  readonly tva: SeuilsDeLAnnee['seuils']['assujettissementTva'];
  readonly annees: readonly LigneDesAnnees[];
  readonly moisReels: readonly MoisDuResultat[];
  readonly moyenneReelle: Resolution<ParMois>;
}

/** Les années closes du tableau, au plus : au-delà, il ne tient plus au téléphone. */
const ANNEES_CLOSES = 2;

export function synthese(faits: Faits, maintenant: Date = new Date()): Synthese {
  const aujourdhui = dateDuJour(maintenant);
  const m0 = moisCourant(maintenant);
  const annee = Number(m0.slice(0, 4));
  const premier = premierMoisConnu(faits);
  const janvier = `${annee}-01` as Mois;
  const duAnnee = premier !== null && premier > janvier ? premier : janvier;
  const moisDActivite = premier === null || premier > m0 ? 0
    : moisRevolus(faits.entreprise.debutActivite ?? `${premier}-01` as DateISO, aujourdhui);

  const re = realiseEtEncaisse(faits, maintenant);
  const comparaison = comparaisonAnPasse(faits, maintenant);
  const anPasse = comparaison.statut === 'refuse'
    ? []
    : realiseEtEncaisse(faits, maintenant, { du: `${annee - 1}-01` as Mois, au: `${annee - 1}-12` as Mois }).mois.map((x) => x.encaisse);

  const douze = tresorerieDouzeMois(faits, maintenant);
  const carnet = etatDuCarnet(faits, maintenant);
  const depuis = (a: number): Mois => (premier !== null && premier > `${a}-01` ? premier : `${a}-01` as Mois);
  const dessines = realiseEtEncaisse(faits, maintenant, { du: depuis(annee - 1) > m0 ? janvier : depuis(annee - 1), au: `${annee}-12` as Mois });
  const seuils = seuilsDeLAnnee(faits, maintenant);

  /* Les barres du bénéfice : les mois ENTIERS, depuis janvier de l'an passé. */
  const dernierEntier = decalerMois(m0, -1);
  const debutDessine = depuis(annee - 1);
  const moisReels: MoisDuResultat[] = premier === null || debutDessine > dernierEntier ? [] : moisEntre(debutDessine, dernierEntier).map((m) => ({
    mois: m,
    // Un mois isolé répartit la CFE et l'impôt au barème : la règle de l'Analyse.
    resultat: beneficeNetEntre(faits, m, m, maintenant, 'repartie'),
    auBareme: recettesEncaissees(faits).some((x) => x.encaisseeLe.startsWith(m) && !vlAu(faits, m))
  }));

  const projete = beneficeNetProjete(faits, maintenant);
  const imposableDe = (r: Resolution<{ readonly composition: { readonly encaisse: Euros } }>, a: number): Resolution<Euros> =>
    (r.statut === 'refuse' ? r : revenuApresAbattement(r.valeur.composition.encaisse, `${a}-12` as Mois, faits.entreprise.typeActivite));
  const parMoisAnnee = resultatParMoisEntier(faits, duAnnee, maintenant);
  const sansActivite = { statut: 'refuse' as const, motif: 'Aucune activité encore.' };
  const moyenneReelle = premier === null ? sansActivite : resultatParMoisEntier(faits, debutDessine, maintenant);
  const resteADate: Resolution<BeneficeNet> = premier === null
    ? { statut: 'refuse', motif: `Aucune activité en ${annee}.` }
    : beneficeNetEntre(faits, duAnnee, m0, maintenant);

  const annees: LigneDesAnnees[] = [];
  if (projete.statut !== 'refuse') {
    const benefice: BeneficeNet = {
      du: duAnnee, au: `${annee}-12` as Mois, mois: projete.valeur.mois,
      composition: projete.valeur.composition, avantImpot: projete.valeur.avantImpot, tauxEstime: projete.valeur.tauxEstime
    };
    const cadre = { statut: 'hypothese' as const, source: projete.source, verifieLe: projete.verifieLe, depuis: m0 };
    annees.push({
      nature: 'projete', annee, creation: false, resultat: { ...cadre, valeur: benefice },
      parMois: { ...cadre, valeur: { benefice, parMois: euros(benefice.composition.benefice / benefice.mois), auBareme: false } },
      imposable: imposableDe(projete, annee)
    });
  } else {
    annees.push({ nature: 'projete', annee, creation: false, resultat: projete, parMois: projete, imposable: projete });
  }
  annees.push({
    nature: 'en_cours', annee, creation: duAnnee === premier && premier.slice(5) !== '01',
    resultat: resteADate, parMois: parMoisAnnee, imposable: imposableDe(resteADate, annee)
  });
  const closes: LigneDesAnnees[] = [];
  for (let a = annee - 1; premier !== null && a >= annee - ANNEES_CLOSES && premier <= `${a}-12`; a -= 1) {
    const du = depuis(a);
    // Une année close : tous ses mois sont entiers.
    const parMois = resultatParMois(faits, du, `${a}-12` as Mois, maintenant);
    const resultat: Resolution<BeneficeNet> = parMois.statut === 'refuse' ? parMois : { ...parMois, valeur: parMois.valeur.benefice };
    closes.push({ nature: 'close', annee: a, creation: du === premier && !premier.endsWith('-01'), resultat, parMois, imposable: imposableDe(resultat, a) });
  }
  annees.push(...closes);
  if (premier !== null && closes.length > 0) {
    const du = depuis(annee - ANNEES_CLOSES);
    /* L'abattement a un plancher et un taux par année : le total est la somme
       des années, pas l'abattement du total. */
    const lues = [resteADate, ...closes.map((c) => c.resultat)].map((r, i) => imposableDe(r, annee - i));
    const refus = lues.find((r) => r.statut === 'refuse');
    const [tete] = lues;
    const somme = lues.reduce((t, r) => t + (r.statut === 'refuse' ? 0 : r.valeur), 0);
    annees.push({
      nature: 'vision', annee: annee - ANNEES_CLOSES, creation: premier >= du,
      resultat: beneficeNetEntre(faits, du, m0, maintenant),
      parMois: resultatParMoisEntier(faits, du, maintenant),
      imposable: refus ?? (tete === undefined || tete.statut === 'refuse' ? sansActivite : { ...tete, valeur: euros(somme) })
    });
  }

  const obligations = obligationsEntre(faits, '1970-01-01' as DateISO, `${annee + 1}-12-31` as DateISO, aujourdhui);
  const prochaines = prochainesDeclarations(obligations, `${annee}-12-31` as DateISO);

  return {
    aujourdhui,
    annee,
    moisCourant: m0,
    debutActivite: faits.entreprise.debutActivite,
    premierMois: premier,
    moisDActivite,
    caADate: re.encaisseADate,
    projete,
    resteADate,
    parMoisAnnee,
    prochaineDeclaration: prochaines.prochaine,
    declarationsSansDate: prochaines.sansDate,
    declarations: etatDesDeclarations(obligations, aujourdhui),
    caParMois: dessines.mois,
    comparaison,
    progression: comparaison.statut === 'refuse' ? null : progressionSurLAnPasse(comparaison.valeur),
    anPasseParMois: anPasse,
    clients: poidsParClientEntre(faits, duAnnee, m0),
    carnet: carnet.carnet,
    visibilite: carnet.visibilite,
    missions: missionsEnCours(faits, aujourdhui),
    planning: planningDe(faits, m0, maintenant, carnet),
    /* La règle du Facturier (`recouvrementDe`), sur TOUTES les factures suivies :
       le Facturier la lit sur sa période, la Synthèse sur l'activité entière —
       un banquier demande comment les clients paient, pas en juin. */
    delaiMedian: recouvrementDe(facturesSuivies(faits, maintenant)).delaiMedian,
    creances: encoursParAnciennete(faits, maintenant),
    solde: douze.tresorerie.solde,
    dues: douze.tresorerie.provisions,
    disponible: douze.tresorerie.dispo,
    tenable: douze.foyerIncomplet !== null
      ? { statut: 'refuse', motif: 'À compléter : ton foyer fiscal' }
      : { statut: 'publie', valeur: douze.versementTenable, source: 'Trésorerie', verifieLe: aujourdhui },
    autonomie: douze.foyerIncomplet !== null ? null : autonomieMois(douze.tresorerie.versable, faits.besoinMensuel),
    seuils: seuils.lignes,
    projeteSeuils: seuils.projete,
    tva: seuils.seuils.assujettissementTva,
    annees,
    moisReels,
    moyenneReelle
  };
}
