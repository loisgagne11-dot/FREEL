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
 * l'encours, les obligations. Une page qu'on montre à une banque et qui dirait
 * un autre bénéfice que l'Analyse ouverte à côté ne vaudrait plus rien
 * (invariant 4). Ce module ne fait que trois choses à lui : diviser par des
 * mois ENTIERS, dire quand une comparaison n'a pas de sens, et poser le repère
 * du HCSF sur la bonne assiette.
 *
 * Chargé avec l'écran, jamais réexporté par `selecteurs` : il tire la
 * provision d'impôt et la projection, que l'entrée n'a pas à porter.
 */
import { decalerMois } from '../domain/calculs/periode';
import { type Etape, type Obligation, dateDeLEtape } from '../domain/calculs/obligations';
import { recouvrementDe } from '../domain/calculs/recouvrement';
import { autonomieMois } from '../domain/calculs/tresorerie';
import { tauxEffortHcsf } from '../domain/bareme/hcsf';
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
import { obligationsEntre } from './selecteurs.obligations';
import { type SeuilDeLAnnee, type SeuilsDeLAnnee, seuilsDeLAnnee, tresorerieDouzeMois } from './selecteurs.tresorerie';
import { facturesSuivies } from './selecteurs.suivi';

/* ─────────────────────────────────────────────────────────────────────────
   Les trois règles propres à la page
   ───────────────────────────────────────────────────────────────────────── */

/** Un résultat ramené au mois, et ce qu'il faut en dire. */
export interface ParMois {
  readonly benefice: BeneficeNet;
  readonly parMois: Euros;
  /**
   * L'impôt au barème y est la part d'un impôt annuel (le taux de l'année ×
   * l'encaissé) : le résultat d'un mois au barème est une répartition, et
   * porte ◇ même quand le statut est `publie`.
   */
  readonly auBareme: boolean;
}

/**
 * Le résultat de `du` à `au` ramené au mois, sur des mois ENTIERS.
 *
 * Le mois en cours n'en est jamais : au 10 juin, il n'a ni ses encaissements
 * ni ses dépenses. La maquette divisait 18 077 € par six mois (3 013 €) dans
 * une carte et par 5,3 dans son tableau — deux « par mois » pour la même
 * année, et aucun juste. Le numérateur et le diviseur viennent du même objet
 * (`beneficeNetEntre(...).mois`) : ils ne peuvent pas désigner deux périodes.
 *
 * Le mois de création compte comme les autres : c'est la règle du mois
 * ordinaire (`moisDUnMoisOrdinaire`), que la page ne redéfinit pas.
 */
export function resultatParMoisEntier(
  faits: Faits, du: Mois, maintenant: Date
): Resolution<ParMois> {
  const au = decalerMois(moisCourant(maintenant), -1);
  if (au < du) {
    return { statut: 'refuse', motif: 'Pas encore un mois entier sur cette période : le résultat par mois se lira le mois prochain.' };
  }
  return resultatParMois(faits, du, au, maintenant);
}

/** Le résultat de `du` à `au`, mois que l'appelant garantit entiers, ramené au mois. */
function resultatParMois(faits: Faits, du: Mois, au: Mois, maintenant: Date): Resolution<ParMois> {
  const r = beneficeNetEntre(faits, du, au, maintenant);
  if (r.statut === 'refuse') return r;
  const auBareme = recettesEncaissees(faits)
    .some((x) => x.encaisseeLe.slice(0, 7) >= du && x.encaisseeLe.slice(0, 7) <= au && !vlAu(faits, x.encaisseeLe.slice(0, 7) as Mois));
  return { ...r, valeur: { benefice: r.valeur, parMois: euros(r.valeur.composition.benefice / r.valeur.mois), auBareme } };
}

/**
 * Un résultat ramené au mois porte ◇ quand il est une hypothèse — ou quand il
 * est publié mais que son impôt est au barème : la part d'un impôt annuel
 * répartie sur des mois reste une répartition, même sur un taux publié.
 */
export function porteLeLosange(r: Resolution<ParMois>): boolean {
  return r.statut === 'hypothese' || (r.statut === 'publie' && r.valeur.auBareme);
}

export interface RepereHcsf {
  /** Le taux d'effort maximal, du barème daté. */
  readonly taux: number;
  /** Le revenu mensuel de l'activité AVANT impôt sur le revenu, sur mois entiers. */
  readonly revenuAvantImpot: Euros;
  readonly mensualite: Euros;
}

/**
 * La mensualité au plus, selon le repère du HCSF, sur le revenu de l'activité.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AVANT IMPÔT, JAMAIS APRÈS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La règle porte sur les revenus nets AVANT impôt du foyer. Le bénéfice de
 * l'Analyse est, lui, net de l'impôt — versement libératoire ou barème. Lui
 * appliquer 35 % donnait 950 € sur la maquette, là où la règle en autorise
 * davantage : l'impôt est donc rajouté (`composition.impot`) avant le taux.
 * Quand l'impôt ne se calcule pas, le bénéfice est déjà « avant impôt »
 * (`avantImpot`) et se prend tel quel.
 *
 * Toujours une hypothèse : la banque retient les avis d'imposition et le
 * revenu du foyer entier, que l'application ne connaît pas.
 */
export function repereHcsf(base: Resolution<ParMois>, taux: Resolution<number>): Resolution<RepereHcsf> {
  if (base.statut === 'refuse') return base;
  if (taux.statut === 'refuse') return taux;
  const c = base.valeur.benefice.composition;
  const mois = base.valeur.benefice.mois;
  const revenuAvantImpot = (c.benefice + (c.impot ?? 0)) / mois;
  if (revenuAvantImpot <= 0) {
    return { statut: 'refuse', motif: 'Ton activité ne dégage pas de revenu sur ces mois : aucun repère à en tirer.' };
  }
  return {
    statut: 'hypothese',
    valeur: { taux: taux.valeur, revenuAvantImpot: euros(revenuAvantImpot), mensualite: euros(revenuAvantImpot * taux.valeur) },
    source: `${taux.source} ; revenu de l’activité seule, avant impôt`,
    verifieLe: taux.verifieLe,
    depuis: base.valeur.benefice.du
  };
}

/** Où en sont les déclarations ; `null` quand on ne peut pas le dire. */
export type EtatDesDeclarations =
  | { readonly statut: 'a_jour' }
  | { readonly statut: 'en_retard'; readonly nombre: number };

/** Les dossiers qui sont des déclarations ou des impôts — pas une pièce à renouveler. */
const DOSSIERS_DECLARES: ReadonlySet<Obligation['dossier']> = new Set(['urssaf', 'tva', 'des', 'impot', 'revenus', 'cfe']);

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
  const enRetard = declarees.filter((o) => o.declaration?.etat === 'en_retard' || o.paiement?.etat === 'en_retard');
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
 * Une ligne de « Sur deux ans » : l'année passée (close), l'année en cours sur
 * ses mois entiers, la même projetée au 31 décembre, puis toute la vision.
 * L'écran en tire le libellé ; le projeté porte ◇, et ses montants ≈.
 */
export interface LigneDesAnnees {
  readonly nature: 'close' | 'en_cours' | 'projete' | 'vision';
  readonly annee: number;
  /** L'année close est celle de la création (commencée après janvier) ; la vision remonte à la création. */
  readonly creation: boolean;
  readonly resultat: Resolution<ParMois>;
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
  /** Les mois d'activité, celui-ci compris : sous 24, la page le dit en tête. */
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
  readonly disponible: Euros;
  /** Refusé quand le foyer fiscal manque : le tenable comptait l'impôt pour zéro. */
  readonly tenable: Resolution<Euros>;
  readonly autonomie: number | null;
  readonly seuils: readonly SeuilDeLAnnee[];
  /**
   * Depuis quand la TVA est due — la même règle que la phrase de la
   * Trésorerie. Passé la franchise, la jauge à « 193 % » ne mesurait plus
   * rien : la Synthèse dit la date à la place (audit du 19/12).
   */
  readonly tva: SeuilsDeLAnnee['seuils']['assujettissementTva'];
  readonly annees: readonly LigneDesAnnees[];
  readonly moisReels: readonly MoisDuResultat[];
  readonly moyenneReelle: Resolution<ParMois>;
  /** Le taux du barème, à part du repère : la phrase de la règle se dit même quand le repère s'abstient. */
  readonly tauxHcsf: Resolution<number>;
  readonly hcsf: Resolution<RepereHcsf>;
}

/** Combien de mois la vision « sur deux ans » remonte, au plus. */
const MOIS_DE_LA_VISION = 24;

export function synthese(faits: Faits, maintenant: Date = new Date()): Synthese {
  const aujourdhui = dateDuJour(maintenant);
  const m0 = moisCourant(maintenant);
  const annee = Number(m0.slice(0, 4));
  const premier = premierMoisConnu(faits);
  const janvier = `${annee}-01` as Mois;
  const duAnnee = premier !== null && premier > janvier ? premier : janvier;
  const moisDActivite = premier === null || premier > m0 ? 0 : moisEntre(premier, m0).length;

  const re = realiseEtEncaisse(faits, maintenant);
  const comparaison = comparaisonAnPasse(faits, maintenant);
  const anPasse = comparaison.statut === 'refuse'
    ? []
    : realiseEtEncaisse(faits, maintenant, { du: `${annee - 1}-01` as Mois, au: `${annee - 1}-12` as Mois }).mois.map((x) => x.encaisse);

  const douze = tresorerieDouzeMois(faits, maintenant);
  const carnet = etatDuCarnet(faits, maintenant);
  const seuils = seuilsDeLAnnee(faits, maintenant);

  /* La vision : les vingt-quatre derniers mois ENTIERS, bornés au début. */
  const dernierEntier = decalerMois(m0, -1);
  const debutVision = premier !== null && premier > decalerMois(m0, -MOIS_DE_LA_VISION) ? premier : decalerMois(m0, -MOIS_DE_LA_VISION);
  const moisReels: MoisDuResultat[] = premier === null || debutVision > dernierEntier ? [] : moisEntre(debutVision, dernierEntier).map((m) => ({
    mois: m,
    // Un mois isolé répartit la CFE et l'impôt au barème : la règle de l'Analyse.
    resultat: beneficeNetEntre(faits, m, m, maintenant, 'repartie'),
    auBareme: recettesEncaissees(faits).some((x) => x.encaisseeLe.startsWith(m) && !vlAu(faits, m))
  }));

  const annees: LigneDesAnnees[] = [];
  const projete = beneficeNetProjete(faits, maintenant);
  if (premier !== null) {
    const precedente = annee - 1;
    if (premier <= `${precedente}-12`) {
      const du = premier > `${precedente}-01` ? premier : `${precedente}-01` as Mois;
      annees.push({
        nature: 'close',
        annee: precedente,
        creation: du === premier && premier.slice(5) !== '01',
        // Une année close : tous ses mois sont entiers.
        resultat: resultatParMois(faits, du, `${precedente}-12` as Mois, maintenant)
      });
    }
  }
  const parMoisAnnee = resultatParMoisEntier(faits, duAnnee, maintenant);
  annees.push({ nature: 'en_cours', annee, creation: duAnnee === premier && premier.slice(5) !== '01', resultat: parMoisAnnee });
  annees.push({
    nature: 'projete',
    annee,
    creation: false,
    resultat: projete.statut === 'refuse' ? projete : {
      statut: 'hypothese',
      valeur: {
        benefice: {
          du: duAnnee, au: `${annee}-12` as Mois, mois: projete.valeur.mois,
          composition: projete.valeur.composition, avantImpot: projete.valeur.avantImpot
        },
        parMois: euros(projete.valeur.composition.benefice / projete.valeur.mois),
        auBareme: false
      },
      source: projete.source,
      verifieLe: projete.verifieLe,
      depuis: m0
    }
  });
  const moyenneReelle = premier === null
    ? { statut: 'refuse' as const, motif: 'Aucune activité encore.' }
    : resultatParMoisEntier(faits, debutVision, maintenant);
  annees.push({ nature: 'vision', annee, creation: premier !== null && premier >= debutVision, resultat: moyenneReelle });

  const resteADate: Resolution<BeneficeNet> = premier === null
    ? { statut: 'refuse', motif: `Aucune activité en ${annee}.` }
    : beneficeNetEntre(faits, duAnnee, m0, maintenant);

  const obligations = obligationsEntre(faits, '1970-01-01' as DateISO, `${annee + 1}-12-31` as DateISO, aujourdhui);
  const prochaines = prochainesDeclarations(obligations, `${annee}-12-31` as DateISO);

  return {
    aujourdhui,
    annee,
    moisCourant: m0,
    premierMois: premier,
    moisDActivite,
    caADate: re.encaisseADate,
    projete,
    resteADate,
    parMoisAnnee,
    prochaineDeclaration: prochaines.prochaine,
    declarationsSansDate: prochaines.sansDate,
    declarations: etatDesDeclarations(obligations, aujourdhui),
    caParMois: re.mois,
    comparaison,
    progression: comparaison.statut === 'refuse' ? null : progressionSurLAnPasse(comparaison.valeur),
    anPasseParMois: anPasse,
    clients: poidsParClientEntre(faits, duAnnee, m0),
    carnet: carnet.carnet,
    visibilite: carnet.visibilite,
    /* La règle du Facturier (`recouvrementDe`), sur TOUTES les factures suivies :
       le Facturier la lit sur sa période, la Synthèse sur l'activité entière —
       un banquier demande comment les clients paient, pas en juin. */
    delaiMedian: recouvrementDe(facturesSuivies(faits, maintenant)).delaiMedian,
    creances: encoursParAnciennete(faits, maintenant),
    disponible: douze.tresorerie.dispo,
    tenable: douze.foyerIncomplet !== null
      ? { statut: 'refuse', motif: 'À compléter : ton foyer fiscal' }
      : { statut: 'publie', valeur: douze.versementTenable, source: 'Trésorerie', verifieLe: aujourdhui },
    autonomie: douze.foyerIncomplet !== null ? null : autonomieMois(douze.tresorerie.versable, faits.besoinMensuel),
    seuils: seuils.lignes,
    tva: seuils.seuils.assujettissementTva,
    annees,
    moisReels,
    moyenneReelle,
    tauxHcsf: tauxEffortHcsf(m0),
    hcsf: repereHcsf(moyenneReelle, tauxEffortHcsf(m0))
  };
}
