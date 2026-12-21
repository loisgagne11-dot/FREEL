/**
 * Ce que je gagne vraiment (lot 50) — les calculs d'Activité › Analyse.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TROIS CHIFFRES VOISINS, AUCUN QUI RÉPONDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Résultat projeté ~33 900 € après cotisations », « ce qu'il te reste,
 * charges déduites : 288 € par jour », le versable : aucun ne répondait à la
 * question qu'un indépendant se pose le plus — combien je gagne, net de tout,
 * et combien de jours il me faut pour vivre (`AUDIT-PRODUIT-ET-INTERFACE.md`,
 * F5 et §5).
 *
 * Le bénéfice net après impôt n'est pas un résultat fiscal : c'est de
 * l'argent compté en trésorerie — l'encaissé hors taxes, moins ce qu'il fait
 * naître de cotisations, de formation et d'impôt, moins la CFE et les dépenses
 * payées. Le bénéfice de la déclaration retire, lui, un abattement forfaitaire
 * de 34 % : deux nombres qui portent le même mot et ne se ressemblent pas.
 * Il s'est appelé « net de poche » jusqu'au 29/11 ; le propriétaire : « ça
 * veut rien dire » (décision 27). Le calcul n'a pas changé, le mot si.
 *
 * Chaque terme se lit sur la source qui le compte déjà ailleurs :
 *
 *  · cotisations, formation, versement libératoire : `voletAProvisionner`, la
 *    règle du dû, au taux légal du mois d'encaissement — sans quoi le
 *    bénéfice et le dû diraient deux cotisations pour le même encaissement ;
 *  · impôt sur le revenu au barème : la provision de l'année (`provisionIrDe`),
 *    au taux de l'année et jamais au taux du solde ;
 *  · CFE : les avis saisis, à leur date ;
 *  · dépenses : payées, TVA récupérable retirée et TVA autoliquidée d'un
 *    franchisé ajoutée — `coutReelDeDepense`, que le détail par poste lit
 *    aussi.
 *
 * Rien n'est stocké : tout se recalcule depuis les faits. Chargé avec l'écran
 * qui le lit, jamais au premier rendu.
 */

import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import { type RecetteEncaissee, voletAProvisionner } from '../domain/calculs/provisions';
import type { Depense } from '../domain/calculs/depenses';
import { tvaDeDepense } from '../domain/calculs/depenses.tva';
import { decalerMois } from '../domain/calculs/periode';
import type { Faits } from './schema';
import { moisDUnMoisOrdinaire, premierMoisConnu } from './selecteurs.debut';
import { type Periode, bornesDeLaPeriode } from './selecteurs.periode';
import { dateDuJour, moisCourant, periodesUrssafEffectives, recettesEncaissees, regimeTvaLe, soldeEstSuivi, sousAcreLe, tauxImpotAu, vlAu } from './selecteurs';
import { provisionIrDe } from './selecteurs.pilote';
import { moisEnChiffres, planningDuMois, tauxCotisationsAu } from './selecteurs.activite';
import { depensesMoyennesRecentes, depensesRestantesDuMoisCourant } from './selecteurs.argent';
import { encaissementsAttendusDetailles, facturesSuivies } from './selecteurs.pipeline';

/* ─────────────────────────────────────────────────────────────────────────
   Le bénéfice net après impôt
   ───────────────────────────────────────────────────────────────────────── */

/** Chaque terme du bénéfice, pour l'afficher au clic : un total seul ne se vérifie pas. */
export interface CompositionDuBenefice {
  /** Encaissé hors taxes : la TVA collectée n'est pas à soi. */
  readonly encaisse: Euros;
  readonly cotisations: Euros;
  /** La contribution à la formation professionnelle, payée avec l'URSSAF. */
  readonly formation: Euros;
  /**
   * Versement libératoire et impôt sur le revenu au barème attribuable à
   * l'activité. `null` — et non zéro — quand l'impôt ne se calcule pas : le
   * bénéfice est alors « avant impôt », et le dit.
   */
  readonly impot: Euros | null;
  /** Les avis de CFE saisis sur la période ; zéro sans avis. */
  readonly cfe: Euros;
  readonly depenses: Euros;
  /**
   * Le bénéfice au sens comptable (décision 38, 21/12) : l'encaissé hors
   * taxes moins les cotisations, la CFP, la CFE et les dépenses. L'impôt sur
   * le revenu n'y entre pas — c'est celui du foyer, pas une charge de
   * l'entreprise. Calculé ici une fois : la Synthèse le refaisait à la main
   * (`benefice + impot`), et deux additions du même nombre finissent par
   * diverger d'un centime.
   */
  readonly beneficeAvantImpot: Euros;
  /**
   * Le bénéfice après impôt sur le revenu : `beneficeAvantImpot − impot`,
   * au centime. Égal à `beneficeAvantImpot` quand l'impôt ne se calcule pas
   * (`impot` nul) — le motif est alors dans `BeneficeNet.avantImpot`.
   */
  readonly benefice: Euros;
}

export interface BeneficeNet {
  readonly du: Mois;
  readonly au: Mois;
  /** Les mois comptés, bornes comprises. */
  readonly mois: number;
  readonly composition: CompositionDuBenefice;
  /** Pourquoi l'impôt n'y est pas ; `null` quand il y est. */
  readonly avantImpot: string | null;
  /**
   * Un barème de la période — cotisations, impôt — n'est pas encore publié :
   * le calcul reprend le dernier connu. Le résultat est alors une hypothèse,
   * comme quand l'impôt ne se calcule pas (`avantImpot`) ; mais seul ce cas-ci
   * se dit « un taux n'est pas encore publié ». Lire le statut seul faisait
   * écrire cette phrase sous un bénéfice sans parts fiscales, où aucun taux
   * ne manque.
   */
  readonly tauxEstime: boolean;
}

/* Le premier mois connu vit à part (`selecteurs.debut`) : la case Activité du
   Pilote le lit, et l'importer d'ici tirait toute l'Analyse dans son lot. */
export { premierMoisConnu };

/** Les mois de `du` à `au`, bornes comprises. */
export function moisEntre(du: Mois, au: Mois): readonly Mois[] {
  const liste: Mois[] = [];
  for (let m = du; m <= au; m = decalerMois(m, 1)) liste.push(m);
  return liste;
}

/**
 * Le taux de l'impôt au barème d'une année, attribuable à l'activité : celui
 * de la provision — l'impôt de l'année projetée sur son chiffre d'affaires
 * projeté. L'année en cours lit le pipeline ; une année close, son encaissé
 * seul. `null` sous le versement libératoire toute l'année.
 */
export function tauxImpotBareme(faits: Faits, annee: number, maintenant: Date): Resolution<number> | null {
  const close = annee < maintenant.getFullYear();
  const p = close
    ? provisionIrDe(faits, new Date(annee, 11, 31, 12), euros(0))
    : provisionIrDe(faits, maintenant);
  if (p === null || p.statut === 'refuse') return p;
  const taux = p.valeur.assiette > 0 ? p.valeur.impotAnneeProjetee / p.valeur.assiette : 0;
  return { ...p, valeur: taux };
}

/**
 * Ce qu'une dépense a coûté vraiment : son TTC, moins la TVA qu'on récupère,
 * plus la TVA qu'un franchisé doit sur un achat hors de France — la règle de
 * `tvaDesDepensesPayees`. Une seule fonction pour le bénéfice et pour son
 * détail par poste : deux lectures du coût d'un abonnement Adobe auraient
 * fait mentir l'une des deux de 14 €.
 */
export function coutReelDeDepense(
  faits: Faits, d: Depense
): { readonly cout: number; readonly tvaDue: number } {
  if (d.payeeLe === null) return { cout: 0, tvaDue: 0 };
  const regimeTva = regimeTvaLe(faits, d.payeeLe);
  const tva = tvaDeDepense(d, { regimeTva, banqueSynchronisee: soldeEstSuivi(faits) });
  const tvaDue = regimeTva === 'franchise' ? tva.aAutoliquider : 0;
  return { cout: d.montantTtc - tva.recuperable + tvaDue, tvaDue };
}

/** Ce que le bénéfice retire, une fois l'assiette posée. */
interface Assiette {
  readonly recettes: readonly RecetteEncaissee[];
  readonly depenses: number;
  readonly cfe: number;
  readonly mois: readonly Mois[];
}

/**
 * Le calcul lui-même, commun au bénéfice constaté et au projeté : la même
 * règle sur deux assiettes. Le projeté recopié à part aurait fini par oublier
 * la formation ou le taux de l'année — c'est arrivé au « résultat projeté »
 * qu'il remplace, qui ignorait l'impôt au barème.
 */
function composer(
  faits: Faits, a: Assiette, maintenant: Date
): Resolution<{ readonly composition: CompositionDuBenefice; readonly avantImpot: string | null; readonly tauxEstime: boolean }> {
  const v = voletAProvisionner(a.recettes, { mois: [] }, {
    typeActivite: faits.entreprise.typeActivite,
    sousAcreLe: sousAcreLe(faits),
    debutActivite: faits.entreprise.debutActivite,
    tauxImpotEtContributions: tauxImpotAu(faits),
    periodesUrssaf: periodesUrssafEffectives(faits)
  });
  const premierRefus = v.nonCalculables[0];
  if (premierRefus !== undefined) return { statut: 'refuse', motif: premierRefus.motif };

  /* L'impôt au barème, année par année : le taux de l'année appliqué à son
     encaissé hors versement libératoire. */
  let impotBareme = 0;
  let avantImpot: string | null = null;
  let hypothese = false;
  for (const annee of new Set(a.mois.map((m) => Number(m.slice(0, 4))))) {
    const assiette = a.recettes
      .filter((r) => r.encaisseeLe.startsWith(String(annee)) && !vlAu(faits, r.encaisseeLe.slice(0, 7) as Mois))
      .reduce((t, r) => t + r.montant, 0);
    if (assiette === 0) continue;
    const taux = tauxImpotBareme(faits, annee, maintenant);
    if (taux === null) continue;
    if (taux.statut === 'refuse') { avantImpot = taux.motif; continue; }
    if (taux.statut === 'hypothese') hypothese = true;
    impotBareme += assiette * taux.valeur;
  }

  const encaisse = a.recettes.reduce((t, r) => t + r.montant, 0);
  const impot = avantImpot === null ? euros(v.parNature.impot + impotBareme) : null;
  /* L'après-impôt se déduit de l'avant-impôt et de l'impôt AFFICHÉ, au
     centime : « 54 589 − 10 265 = 44 324 » doit tomber juste à l'écran.
     Soustraire l'impôt non arrondi pouvait laisser un centime d'écart entre
     les trois nombres d'une même carte. */
  const beneficeAvantImpot = euros(encaisse - v.parNature.urssaf - v.parNature.cfp - a.cfe - a.depenses);
  const composition: CompositionDuBenefice = {
    encaisse: euros(encaisse),
    cotisations: v.parNature.urssaf,
    formation: v.parNature.cfp,
    impot,
    cfe: euros(a.cfe),
    depenses: euros(a.depenses),
    beneficeAvantImpot,
    benefice: euros(beneficeAvantImpot - (impot ?? 0))
  };

  const taux = a.mois.map((m) => tauxCotisationsAu(faits, m));
  if (taux.some((t) => t.statut === 'hypothese')) hypothese = true;
  const reference = taux.find((t): t is Exclude<typeof t, { statut: 'refuse' }> => t.statut !== 'refuse');
  const valeur = { composition, avantImpot, tauxEstime: hypothese };
  const source = 'encaissements, dépenses et avis saisis ; cotisations et impôt au barème de chaque mois'
    + (avantImpot === null ? '' : ' ; avant impôt sur le revenu');
  const verifieLe = reference?.verifieLe ?? dateDuJour(maintenant);
  return hypothese || avantImpot !== null
    ? { statut: 'hypothese', valeur, source, verifieLe, depuis: a.mois[0] as Mois }
    : { statut: 'publie', valeur, source, verifieLe };
}

/** Les dépenses payées de `du` à `au`, à leur coût réel. */
function depensesEntre(faits: Faits, du: Mois, au: Mois): number {
  return faits.depenses
    .filter((d) => d.payeeLe !== null && d.payeeLe.slice(0, 7) >= du && d.payeeLe.slice(0, 7) <= au)
    .reduce((t, d) => t + coutReelDeDepense(faits, d).cout, 0);
}

/** Les avis de CFE dont l'échéance tombe de `du` à `au`, au montant payé s'il diffère. */
function cfeEntre(faits: Faits, du: Mois, au: Mois): number {
  return faits.echeances
    .filter((e) => e.nature === 'cfe' && e.echeanceLe.slice(0, 7) >= du && e.echeanceLe.slice(0, 7) <= au)
    .reduce((t, e) => t + (e.montantPaye ?? e.montant), 0);
}

/**
 * La CFE d'une période plus courte qu'un exercice, RÉPARTIE au prorata de
 * l'encaissé : la CFE de chaque année × la part de son encaissé tombée dans
 * la période.
 *
 * Imputée à son mois d'échéance, toute la CFE de l'année tombait sur décembre
 * (ou novembre) : un résultat de décembre amputé de 500 €, onze mois qui n'en
 * portaient rien. La CFE est un impôt annuel ; sur un mois ou un trimestre,
 * elle ne peut être qu'une répartition, et l'écran la dit en hypothèse.
 */
function cfeRepartie(faits: Faits, recettes: readonly RecetteEncaissee[], du: Mois, au: Mois): number {
  let total = 0;
  for (const annee of new Set(moisEntre(du, au).map((m) => Number(m.slice(0, 4))))) {
    const cfe = cfeEntre(faits, `${annee}-01` as Mois, `${annee}-12` as Mois);
    if (cfe === 0) continue;
    const deLAnnee = recettesEncaissees(faits).filter((r) => r.encaisseeLe.startsWith(String(annee)))
      .reduce((t, r) => t + r.montant, 0);
    const deLaPeriode = recettes.filter((r) => r.encaisseeLe.startsWith(String(annee)))
      .reduce((t, r) => t + r.montant, 0);
    if (deLAnnee > 0) total += cfe * deLaPeriode / deLAnnee;
  }
  return total;
}

/**
 * Le bénéfice net après impôt de `du` à `au`, mois entiers.
 *
 * Refusé quand une cotisation ne se calcule pas : un bénéfice sans
 * cotisations serait d'un quart trop haut. Une hypothèse quand un barème
 * l'est, ou quand l'impôt ne se calcule pas (parts non saisies) — jamais un
 * impôt deviné.
 *
 * `cfe: 'repartie'` (un trimestre, un mois de l'Analyse) répartit la CFE au
 * prorata de l'encaissé au lieu de l'imputer à son échéance — et le résultat
 * devient une hypothèse dès qu'il en porte.
 */
export function beneficeNetEntre(
  faits: Faits, du: Mois, au: Mois, maintenant: Date = new Date(), cfe: 'echeance' | 'repartie' = 'echeance'
): Resolution<BeneficeNet> {
  const mois = moisEntre(du, au);
  const recettes = recettesEncaissees(faits)
    .filter((r) => r.encaisseeLe.slice(0, 7) >= du && r.encaisseeLe.slice(0, 7) <= au);
  const montantCfe = cfe === 'echeance' ? cfeEntre(faits, du, au) : cfeRepartie(faits, recettes, du, au);
  const r = composer(faits, { recettes, mois, depenses: depensesEntre(faits, du, au), cfe: montantCfe }, maintenant);
  if (r.statut === 'refuse') return r;
  const valeur = { du, au, mois: mois.length, ...r.valeur };
  /* Sur un trimestre ou un mois, l'impôt au barème est la part d'un impôt
     annuel (le taux de l'exercice × l'encaissé), comme la CFE : une
     répartition, jamais un fait (planche `analyse-periodes.html`, question 4). */
  const auBareme = recettes.some((x) => !vlAu(faits, x.encaisseeLe.slice(0, 7) as Mois));
  if (r.statut === 'publie' && cfe === 'repartie' && (montantCfe > 0 || auBareme)) {
    return { statut: 'hypothese', valeur, source: `${r.source} ; impôt au barème et CFE répartis au prorata de l’encaissé`, verifieLe: r.verifieLe, depuis: du };
  }
  return { ...r, valeur };
}

/** Du 1ᵉʳ janvier — ou du début d'activité — au mois courant, ou à décembre d'une année close. */
function bornesDeLAnnee(faits: Faits, annee: number, maintenant: Date): { du: Mois; au: Mois } | null {
  return bornesDeLaPeriode(faits, { pas: 'exercice', debut: `${annee}-01` as Mois }, maintenant);
}

/**
 * Le bénéfice net d'une année civile, du 1ᵉʳ janvier à aujourd'hui pour
 * l'année en cours. Refusé pour une année d'avant l'activité.
 */
export function beneficeNetDeLAnnee(
  faits: Faits, annee: number, maintenant: Date = new Date()
): Resolution<BeneficeNet> {
  const b = bornesDeLAnnee(faits, annee, maintenant);
  if (b === null) return { statut: 'refuse', motif: `Aucune activité en ${annee}.` };
  return beneficeNetEntre(faits, b.du, b.au, maintenant);
}

/**
 * Le résultat net de la période choisie dans l'Analyse : le héros ET le volet
 * de ses parts le lisent ici, pour qu'un clic sur la part de juin n'ouvre pas
 * l'année. Sur un trimestre ou un mois, la CFE se répartit (`cfeRepartie`).
 */
export function beneficeNetDeLaPeriode(
  faits: Faits, p: Periode, maintenant: Date = new Date()
): Resolution<BeneficeNet> {
  const b = bornesDeLaPeriode(faits, p, maintenant);
  if (b === null) return { statut: 'refuse', motif: 'Aucune activité sur cette période.' };
  return beneficeNetEntre(faits, b.du, b.au, maintenant, p.pas === 'trimestre' || p.pas === 'mois' ? 'repartie' : 'echeance');
}

/**
 * Les années dont on peut lire le bénéfice : du début d'activité à l'année en
 * cours. La commande de l'écran n'offre pas une année vide — « Aucune activité
 * en 2024 » sous un bouton qu'on vient de toucher n'apprend rien.
 */
export function anneesDuBenefice(faits: Faits, maintenant: Date = new Date()): readonly number[] {
  const premier = premierMoisConnu(faits);
  const courante = maintenant.getFullYear();
  const depuis = premier === null ? courante : Math.min(courante, Number(premier.slice(0, 4)));
  return Array.from({ length: courante - depuis + 1 }, (_, i) => depuis + i);
}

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
 * Lot 78 : l'Analyse divisait l'année par douze, décembre entamé compté
 * entier (3 694 € au 15/12 sur le jeu d'essai), la Synthèse par onze mois
 * entiers (4 049 €) — deux « par mois » pour la même année. Une règle, ici.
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
export function resultatParMois(faits: Faits, du: Mois, au: Mois, maintenant: Date): Resolution<ParMois> {
  const r = beneficeNetEntre(faits, du, au, maintenant);
  if (r.statut === 'refuse') return r;
  const auBareme = recettesEncaissees(faits)
    .some((x) => x.encaisseeLe.slice(0, 7) >= du && x.encaisseeLe.slice(0, 7) <= au && !vlAu(faits, x.encaisseeLe.slice(0, 7) as Mois));
  return { ...r, valeur: { benefice: r.valeur, parMois: euros(r.valeur.composition.benefice / r.valeur.mois), auBareme } };
}

/* ─────────────────────────────────────────────────────────────────────────
   Le bénéfice projeté au 31 décembre
   ───────────────────────────────────────────────────────────────────────── */

export interface BeneficeProjete {
  readonly annee: number;
  /** Encaissé à ce jour, hors taxes. */
  readonly encaisse: Euros;
  /** Ce qui s'encaissera d'ici le 31 décembre : les factures envoyées, à leur échéance. */
  readonly attenduFactures: Euros;
  /** … et le planning signé, au délai de paiement de chaque client. */
  readonly attenduPlanning: Euros;
  /** La composition sur l'encaissé ET l'attendu — la même règle que le bénéfice de l'année. */
  readonly composition: CompositionDuBenefice;
  /** Les mois de l'année comptés, de janvier (ou du début) à décembre. */
  readonly mois: number;
  /** Les dépenses qui restent à l’année : le reste du mois en cours, puis ses mois entiers à la moyenne de la Trésorerie ; `null` sans historique. */
  readonly depensesAVenir: Euros | null;
  /** Aucun avis de CFE pour l'année : la CFE n'est pas comptée, et l'écran le dit. */
  readonly cfeSansAvis: boolean;
  readonly avantImpot: string | null;
  /** Comme `BeneficeNet.tauxEstime` : un barème de l'année n'est pas encore publié. */
  readonly tauxEstime: boolean;
}

/**
 * Le bénéfice net projeté au 31 décembre de l'année en cours.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA MÊME RÈGLE, SUR CE QUI S'ENCAISSERA D'ICI LÀ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'encaissé de l'année plus ce que la Trésorerie attend avant le 31 décembre
 * (`encaissementsAttendusDetailles`) : les factures envoyées à leur échéance,
 * le planning signé au délai de paiement du client — aucun prospect, aucune
 * tendance prolongée. Chaque euro attendu paie les cotisations et la formation
 * au taux légal de SON mois d'encaissement : un encaissement de novembre, ACRE
 * finie en septembre, en paie le double d'un encaissement de juillet. L'impôt
 * au taux de l'année ; les dépenses payées, plus celles des mois entiers qui
 * restent à la moyenne de la Trésorerie, et pour le mois en cours ce que la
 * moyenne n'a pas encore payé (`depensesRestantesDuMois`).
 *
 * La CFE n'est comptée que si un avis existe pour l'année : la deviner, c'est
 * inventer un montant qui dépend de la commune. Sans avis, `cfeSansAvis` le
 * dit, et le projeté est trop haut d'autant — l'écran l'écrit à côté.
 */
export function beneficeNetProjete(faits: Faits, maintenant: Date = new Date()): Resolution<BeneficeProjete> {
  const annee = maintenant.getFullYear();
  const b = bornesDeLAnnee(faits, annee, maintenant);
  if (b === null) return { statut: 'refuse', motif: `Aucune activité en ${annee}.` };
  const m0 = moisCourant(maintenant);
  const reste = moisEntre(m0, `${annee}-12` as Mois);
  const { factures, planning } = encaissementsAttendusDetailles(faits, reste, maintenant);
  const attendus: RecetteEncaissee[] = reste.map((m) => ({
    id: `attendu-${m}`,
    montant: euros((factures.get(m) ?? 0) + (planning.get(m) ?? 0)),
    encaisseeLe: `${m}-15` as DateISO
  })).filter((r) => r.montant !== 0);
  const encaissees = recettesEncaissees(faits).filter((r) => r.encaisseeLe.slice(0, 7) >= b.du && r.encaisseeLe.slice(0, 7) <= b.au);

  // Au coût réel, comme les dépenses déjà payées qu'elle prolonge : au TTC,
  // un assujetti aurait compté deux fois la TVA qu'il récupère.
  const cout = (d: Faits['depenses'][number]): number => coutReelDeDepense(faits, d).cout;
  const moyenne = depensesMoyennesRecentes(faits, m0, cout);
  const moisRestants = 12 - Number(m0.slice(5, 7));
  // Le mois en cours garde ses dépenses payées ET ce qu'il attend encore : la
  // règle de la Trésorerie. Le 3 du mois, rien payé, le mois comptait zéro.
  const resteDuMois = depensesRestantesDuMoisCourant(faits, m0, moyenne, cout);
  const depensesAVenir = moyenne === null ? null : euros(moyenne * moisRestants + (resteDuMois ?? 0));
  const fin = `${annee}-12` as Mois;
  const cfe = cfeEntre(faits, b.du, fin);
  const cfeSansAvis = !faits.echeances.some((e) => e.nature === 'cfe' && e.echeanceLe.startsWith(String(annee)));

  const r = composer(faits, {
    recettes: [...encaissees, ...attendus],
    mois: moisEntre(b.du, fin),
    depenses: depensesEntre(faits, b.du, b.au) + (depensesAVenir ?? 0),
    cfe
  }, maintenant);
  if (r.statut === 'refuse') return r;
  const somme = (m: Map<Mois, number>): Euros => euros([...m.values()].reduce((t, v) => t + v, 0));
  return {
    ...r,
    valeur: {
      annee,
      encaisse: euros(encaissees.reduce((t, x) => t + x.montant, 0)),
      attenduFactures: somme(factures),
      attenduPlanning: somme(planning),
      composition: r.valeur.composition,
      mois: moisEntre(b.du, fin).length,
      depensesAVenir,
      cfeSansAvis,
      avantImpot: r.valeur.avantImpot,
      tauxEstime: r.valeur.tauxEstime
    }
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   Le mois lissé et le taux de prélèvement — le socle de « ce qu'il te faut »
   ───────────────────────────────────────────────────────────────────────── */

/** Le bénéfice ramené au mois, sur les douze derniers mois entiers. */
export interface MoisLisse {
  /** Le bénéfice des mois comptés — leur composition se lit au clic. */
  readonly periode: BeneficeNet;
  /** Le bénéfice ÷ les mois comptés. */
  readonly parMois: Euros;
}

/**
 * Le mois lissé : le bénéfice des douze derniers mois ENTIERS, divisé par les
 * mois comptés. Il ne s'affiche plus (décision 27) ; il reste la mesure des
 * dépenses et de la CFE d'un mois ordinaire, que « ce qu'il te faut » et « sur
 * une journée facturée » retirent.
 *
 * Douze mois, parce qu'un mois seul ne dit rien — l'URSSAF trimestrielle, la
 * CFE de décembre, un client qui paie en retard le font sauter d'un tiers.
 * Entiers, parce que le mois en cours n'a encore ni ses encaissements ni ses
 * dépenses : le compter tirerait la moyenne vers le bas tous les débuts de
 * mois. Bornés au début de l'activité : une démonstration qui commence en
 * octobre se divise par huit, pas par douze — sinon quatre mois qui n'ont pas
 * existé compteraient pour zéro.
 */
export function moisLisse(faits: Faits, maintenant: Date = new Date()): Resolution<MoisLisse> {
  const fenetre = moisDUnMoisOrdinaire(faits, moisCourant(maintenant));
  const du = fenetre[0];
  const au = fenetre[fenetre.length - 1];
  if (du === undefined || au === undefined) {
    return { statut: 'refuse', motif: 'Pas encore un mois entier d’activité : un mois ordinaire se lira le mois prochain.' };
  }
  const periode = beneficeNetEntre(faits, du, au, maintenant);
  if (periode.statut === 'refuse') return periode;
  return {
    ...periode,
    valeur: { periode: periode.valeur, parMois: euros(periode.valeur.composition.benefice / periode.valeur.mois) }
  };
}

/**
 * Le taux de prélèvement : (cotisations + formation + impôt + CFE) ÷ encaissé
 * — les « 15,2 % prélevés » de la répartition.
 *
 * Les dépenses n'y sont pas : elles ne dépendent pas de ce qu'on encaisse, et
 * les mêler au taux ferait croire qu'un mois de plus en coûte autant. Refusé
 * sans encaissement — zéro sur zéro n'est pas un taux. « Avant impôt » quand
 * l'impôt manque, comme le bénéfice.
 */
export function tauxDePrelevement(n: Resolution<BeneficeNet>): Resolution<number> {
  if (n.statut === 'refuse') return n;
  const c = n.valeur.composition;
  if (c.encaisse <= 0) return { statut: 'refuse', motif: 'Rien d’encaissé sur la période : aucun taux à lire.' };
  return { ...n, valeur: (c.cotisations + c.formation + (c.impot ?? 0) + c.cfe) / c.encaisse };
}

/* ─────────────────────────────────────────────────────────────────────────
   Réalisé et encaissé, mois par mois
   ───────────────────────────────────────────────────────────────────────── */

export interface MoisRealiseEncaisse {
  readonly mois: Mois;
  /** Ce que les journées du mois ont produit (`moisEnChiffres.realise`). */
  readonly realise: Euros;
  /** Un mois à venir : son réalisé est celui du planning signé, prévu. */
  readonly realisePrevu: boolean;
  /** Arrivé sur le compte ce mois-là, hors taxes ; zéro pour un mois à venir. */
  readonly encaisse: Euros;
  /** Ce qui doit encore arriver ce mois-là : factures envoyées et planning signé. */
  readonly attendu: Euros;
}

export interface RealiseEtEncaisse {
  readonly annee: number;
  readonly moisCourant: Mois;
  readonly mois: readonly MoisRealiseEncaisse[];
  /** Réalisé de janvier au mois courant. */
  readonly realiseADate: Euros;
  readonly encaisseADate: Euros;
  /** Ce qui s'encaissera d'ici le 31 décembre — l'attendu du plafond et du projeté. */
  readonly aEncaisser: Euros;
}

/**
 * Les deux notions du propriétaire (décision 27), mois par mois sur l'année en
 * cours : « le réalisé (produit sur le mois) et l'encaissé (reçu sur le compte
 * bancaire sur le mois) ». L'encaissé à venir est celui de la Trésorerie, au
 * même mois : l'écart entre les deux séries est le délai de paiement, et c'est
 * ce qu'on vient y lire.
 */
export function realiseEtEncaisse(
  faits: Faits, maintenant: Date = new Date(), bornes: { readonly du: Mois; readonly au: Mois } | null = null
): RealiseEtEncaisse {
  const annee = maintenant.getFullYear();
  const m0 = moisCourant(maintenant);
  // Les mois de la période de l'Analyse (`moisDessines`), l'année en cours sans elle.
  const tous = bornes === null ? moisEntre(`${annee}-01` as Mois, `${annee}-12` as Mois) : moisEntre(bornes.du, bornes.au);
  const reste = tous.filter((m) => m >= m0);
  const { factures, planning } = encaissementsAttendusDetailles(faits, reste, maintenant);
  const encaissees = recettesEncaissees(faits);
  const mois = tous.map((m) => ({
    mois: m,
    realise: moisEnChiffres(faits, m).realise,
    realisePrevu: m > m0,
    encaisse: euros(m > m0 ? 0 : encaissees.filter((r) => r.encaisseeLe.startsWith(m)).reduce((t, r) => t + r.montant, 0)),
    attendu: euros((factures.get(m) ?? 0) + (planning.get(m) ?? 0))
  }));
  const somme = (f: (x: MoisRealiseEncaisse) => number, garder: (x: MoisRealiseEncaisse) => boolean) =>
    euros(mois.filter(garder).reduce((t, x) => t + f(x), 0));
  return {
    annee,
    moisCourant: m0,
    mois,
    realiseADate: somme((x) => x.realise, (x) => x.mois <= m0),
    encaisseADate: somme((x) => x.encaisse, () => true),
    aEncaisser: somme((x) => x.attendu, () => true)
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'encours par ancienneté
   ───────────────────────────────────────────────────────────────────────── */

export type Anciennete = 'non_echue' | 'retard_1_30' | 'retard_31_60' | 'retard_au_dela';

export interface TrancheDEncours {
  readonly anciennete: Anciennete;
  readonly montant: Euros;
  readonly nombre: number;
}

/**
 * Les factures non réglées, rangées par retard : non échues, 1 à 30 jours,
 * 31 à 60, au-delà.
 *
 * Mêmes factures que le reste à encaisser (`encoursDe` : émises, envoyées, en
 * retard), et la somme des tranches retombe sur lui. Un montant total ne dit
 * pas si l'argent est en route ou perdu : 6 000 € dont 5 000 non échus sont la
 * respiration d'un délai de paiement ; 6 000 € à soixante jours, une relance
 * qu'on aurait dû faire.
 */
export function encoursParAnciennete(faits: Faits, maintenant: Date = new Date()): readonly TrancheDEncours[] {
  const aujourdhui = Date.parse(dateDuJour(maintenant));
  const tranches = new Map<Anciennete, { montant: number; nombre: number }>(
    (['non_echue', 'retard_1_30', 'retard_31_60', 'retard_au_dela'] as const).map((a) => [a, { montant: 0, nombre: 0 }])
  );
  for (const f of facturesSuivies(faits, maintenant)) {
    if (f.statut !== 'emise' && f.statut !== 'envoyee' && f.statut !== 'en_retard') continue;
    const retard = f.statut === 'en_retard' && f.echeanceLe !== null
      ? Math.round((aujourdhui - Date.parse(f.echeanceLe)) / 86_400_000)
      : 0;
    const cle: Anciennete = retard <= 0 ? 'non_echue'
      : retard <= 30 ? 'retard_1_30'
        : retard <= 60 ? 'retard_31_60'
          : 'retard_au_dela';
    const t = tranches.get(cle) as { montant: number; nombre: number };
    t.montant += f.recette.montant;
    t.nombre += 1;
  }
  return [...tranches.entries()].map(([anciennete, t]) => ({ anciennete, montant: euros(t.montant), nombre: t.nombre }));
}

/* ─────────────────────────────────────────────────────────────────────────
   L'an passé, à la même date
   ───────────────────────────────────────────────────────────────────────── */

export interface PeriodeComparee {
  readonly du: DateISO;
  readonly au: DateISO;
  /** Encaissé hors taxes. */
  readonly encaisse: Euros;
  /** Journées retenues au planning, la source du compte rendu et de la facture du mois. */
  readonly jours: number;
  /**
   * Le premier jour d'activité quand il tombe DANS la période, `null` sinon.
   * L'an passé d'un créateur ne commence pas au 1ᵉʳ janvier : « 41 760 contre
   * 7 440 » comparait six mois à trois sans le dire, et se lisait comme une
   * activité multipliée par cinq.
   */
  readonly debutActivite: DateISO | null;
}

export interface ComparaisonAnPasse {
  readonly cetteAnnee: PeriodeComparee;
  readonly anPasse: PeriodeComparee;
}

/** « octobre 2026 » : un motif se lit, il ne se décode pas. */
const enLettres = (m: Mois): string => new Date(`${m}-01T00:00:00Z`)
  .toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Douze mois d'historique : en deçà, l'an passé à la même date n'existe pas. */
export const MOIS_MINIMUM_COMPARAISON = 12;

/**
 * Cette année du 1ᵉʳ janvier à aujourd'hui, face à l'an passé du 1ᵉʳ janvier
 * à la même date : l'encaissé et les jours travaillés. Avec une période de
 * l'Analyse (lot 52 quater), la période face à la même un an plus tôt — juin
 * 2026 contre juin 2025, coupée au même jour si elle est en cours.
 *
 * La même période, et non l'année passée entière : à la mi-juin, comparer six
 * mois à douze dirait « deux fois moins » d'une année qui va peut-être mieux.
 * Le 29 février d'une année bissextile se compare au 28. Refusé sous douze
 * mois d'historique.
 */
export function comparaisonAnPasse(
  faits: Faits, maintenant: Date = new Date(), periode: Periode | null = null
): Resolution<ComparaisonAnPasse> {
  if (periode?.pas === 'creation') {
    return { statut: 'refuse', motif: 'Sans objet depuis la création : il n’y a pas d’an passé à toute ton activité.' };
  }
  const premier = premierMoisConnu(faits);
  const m0 = moisCourant(maintenant);
  const anciennete = premier === null ? 0 : moisEntre(premier, m0).length - 1;
  if (anciennete < MOIS_MINIMUM_COMPARAISON) {
    const quand = premier === null ? null : decalerMois(premier, MOIS_MINIMUM_COMPARAISON);
    return {
      statut: 'refuse',
      motif: `Il faut douze mois d’activité pour te comparer à l’an passé${quand === null ? '' : ` : la comparaison viendra en ${enLettres(quand)}`}.`
    };
  }
  const au = dateDuJour(maintenant);
  const annee = maintenant.getFullYear();
  const jourAnPasse = au.slice(5) === '02-29' ? '02-28' : au.slice(5);
  /* Le début et la fin, en « MM-JJ » : du 1ᵉʳ janvier à aujourd'hui sans
     période ; sinon du premier jour de la période à son dernier, ou à
     aujourd'hui si elle est en cours. */
  const debutMj = periode === null ? '01-01' : `${periode.debut.slice(5)}-01`;
  const finPeriode = periode === null ? null : decalerMois(periode.debut, periode.pas === 'exercice' ? 11 : periode.pas === 'trimestre' ? 2 : 0);
  const enCours = finPeriode === null || finPeriode >= m0;
  const finMj = enCours ? au.slice(5) : (() => {
    const f = finPeriode as Mois;
    return `${f.slice(5)}-${String(new Date(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}`;
  })();
  const anneeDeLaPeriode = periode === null ? annee : Number(periode.debut.slice(0, 4));
  const finAnPasse = finMj === '02-29' ? '02-28' : finMj;
  const debut = [faits.entreprise.debutActivite, ...recettesEncaissees(faits).map((r) => r.encaisseeLe)]
    .filter((d): d is DateISO => d !== null).sort()[0] ?? null;
  const tranche = (a: number, fin: string): PeriodeComparee => {
    const du = `${a}-${debutMj}` as DateISO;
    const jusqua = `${a}-${fin}` as DateISO;
    const encaisse = recettesEncaissees(faits)
      .filter((r) => r.encaisseeLe >= du && r.encaisseeLe <= jusqua)
      .reduce((t, r) => t + r.montant, 0);
    const jours = moisEntre(du.slice(0, 7) as Mois, jusqua.slice(0, 7) as Mois)
      .flatMap((m) => planningDuMois(faits, m).jours)
      .filter((j) => j.date <= jusqua)
      .reduce((t, j) => t + j.retenu, 0);
    return { du, au: jusqua, encaisse: euros(encaisse), jours, debutActivite: debut !== null && debut > du && debut <= jusqua ? debut : null };
  };
  return {
    statut: 'publie',
    valeur: periode === null
      ? { cetteAnnee: tranche(annee, au.slice(5)), anPasse: tranche(annee - 1, jourAnPasse) }
      : { cetteAnnee: tranche(anneeDeLaPeriode, finMj), anPasse: tranche(anneeDeLaPeriode - 1, finAnPasse) },
    source: 'encaissements et planning saisis',
    verifieLe: au
  };
}

/**
 * La progression sur l'an passé, en part ; `null` quand elle ne se dit pas.
 *
 * Pas de pourcentage quand l'an passé est une année de création : « + 300 % »
 * de qui a commencé en octobre compare neuf mois à trois et se lirait comme
 * une activité quadruplée. Les deux montants restent, côte à côte. Pas non
 * plus de pourcentage sur un an passé à zéro : il n'y a rien à diviser.
 *
 * Ici, à côté de la comparaison, et non dans la Synthèse qui l'a vue naître :
 * le Pilote la lit aussi (« Ton année »), et l'importer de la Synthèse lui
 * aurait fait charger la projection et le repère du HCSF pour une division.
 */
export function progressionSurLAnPasse(c: ComparaisonAnPasse): number | null {
  if (c.anPasse.debutActivite !== null || c.anPasse.encaisse <= 0) return null;
  return (c.cetteAnnee.encaisse - c.anPasse.encaisse) / c.anPasse.encaisse;
}
