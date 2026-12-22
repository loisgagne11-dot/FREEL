/**
 * Provisions : la somme à garder de côté pour honorer ce qui est dû.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI DEUX VOLETS, ET POURQUOI C'EST LE POINT LE PLUS DÉLICAT DU DOMAINE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'application précédente calculait `provisions()` comme la somme de TOUTES
 * les échéances, y compris celles déjà payées. Le commentaire du code disait
 * l'inverse de ce que faisait le code. Conséquence : l'argent déjà sorti du
 * compte était compté une seconde fois, et `dispo()` — le chiffre le plus
 * important de l'application — était faux.
 *
 * La correction évidente est d'exclure les échéances payées. Elle est juste,
 * mais elle est INCOMPLÈTE, et s'arrêter là recrée le problème inverse :
 *
 *   La dette sociale et fiscale naît à l'ENCAISSEMENT d'une recette, pas à
 *   l'émission d'une échéance par l'URSSAF.
 *
 * Autrement dit : entre le moment où l'argent d'un client arrive et le moment
 * où l'URSSAF émet l'appel du trimestre, la dette existe déjà — elle n'est
 * simplement pas encore matérialisée par une échéance. Ne provisionner que
 * les échéances émises revient à croire, en milieu de trimestre, qu'on peut
 * se verser de l'argent qui est déjà dû. L'erreur grandit tout au long du
 * trimestre et culmine juste avant la déclaration.
 *
 * D'où les deux volets :
 *
 *   VOLET 1 — dettes constatées : échéances émises et non encore payées.
 *   VOLET 2 — charges à provisionner : cotisations et impôt dus sur les
 *             recettes déjà encaissées mais dont la période n'est pas encore
 *             déclarée.
 *
 * Les deux volets sont EXCLUSIFS l'un de l'autre par construction : une fois
 * une période déclarée, ses recettes quittent le volet 2 et la dette
 * correspondante apparaît en volet 1 sous forme d'échéance. C'est le fait
 * « période déclarée » qui opère la bascule, et c'est pour cela qu'il est
 * indispensable — sans lui, on ne peut pas savoir où s'arrête le volet 2 sans
 * compter deux fois.
 */

import {
  type DateISO, type Euros, type Mois, type Resolution, type TypeActivite,
  euros, moisDe
} from '../types';
import { type PeriodeBareme, tauxCotisations } from '../bareme/urssaf';
import { tauxCfp } from '../bareme/impot';

/** Nature d'une somme due. Sert à expliquer un montant, jamais à le calculer. */
export type NatureDette = 'urssaf' | 'tva' | 'impot' | 'cfe' | 'cfp';

/** Une échéance émise : un appel de cotisations, un avis d'impôt, la CFE… */
export interface Echeance {
  readonly id: string;
  readonly nature: NatureDette;
  readonly montant: Euros;
  /** Date à laquelle le paiement est attendu. */
  readonly echeanceLe: DateISO;
  /**
   * Date à laquelle l'argent a QUITTÉ le compte, ou `null` tant qu'il ne l'a
   * pas fait.
   *
   * ───────────────────────────────────────────────────────────────────────
   * UNE DATE, PAS UN BOOLÉEN
   * ───────────────────────────────────────────────────────────────────────
   *
   * La première version portait `payee: boolean`. C'était exactement le défaut
   * reproché à l'ancienne application sur les factures : un statut qu'aucune
   * écriture ne prouve. On exige une date et un mode de règlement pour
   * encaisser une recette ; accepter une case à cocher pour une échéance était
   * incohérent.
   *
   * La date sert à trois choses qu'un booléen ne peut pas rendre : rapprocher
   * le paiement du relevé bancaire, savoir de quel mois la sortie relève, et
   * constater un règlement en retard après coup.
   *
   * Une échéance payée n'est plus une provision : le solde bancaire la reflète
   * déjà.
   */
  readonly payeeLe: DateISO | null;
  /**
   * Montant réellement débité, quand il diffère de celui appelé.
   *
   * Un échéancier annonce un montant ; ce qui part du compte peut différer —
   * régularisation de fin de trimestre, changement de taux, majoration de
   * retard. `null` quand les deux coïncident, ce qui est le cas ordinaire.
   *
   * L'écart n'est pas une erreur à corriger mais une information à garder :
   * c'est lui qui explique un solde qui ne tombe pas juste.
   */
  readonly montantPaye: Euros | null;
  /**
   * L'année des REVENUS que cette échéance règle — pour l'impôt seulement, et
   * seulement quand elle diffère de l'année de l'échéance.
   *
   * ───────────────────────────────────────────────────────────────────────
   * LA DATE NE SUFFIT PAS À DIRE CE QU'UN PRÉLÈVEMENT D'IMPÔT RÈGLE
   * ───────────────────────────────────────────────────────────────────────
   *
   * En septembre, deux prélèvements d'impôt cohabitent : l'acompte du mois,
   * qui règle l'année en cours, et le solde de l'année précédente. Rangés à
   * leur seule date, le second passait pour un acompte de l'année en cours —
   * et rien ne permettait de savoir si le solde de l'an dernier avait été
   * saisi, donc de le garder en provision jusque-là.
   *
   * Absente, l'échéance règle l'année de sa date : c'est le cas de tous les
   * acomptes, et de toutes les échéances saisies avant ce champ. Aucune donnée
   * existante ne change de sens ; une version antérieure de l'application qui
   * relit le compte conserve le champ (les éléments de liste sont recopiés
   * entiers) et retrouve son ancien comportement.
   */
  readonly exercice?: number | undefined;
  /**
   * L'obligation de TVA que ce paiement règle (lot 69 bis) : `ca12-AAAA`,
   * `tva-acompte-AAAA-07|12`, `ca3-AAAA-MM` ou `ca3-AAAA-Tn`. Posé par
   * « Saisir le paiement » depuis le dossier.
   *
   * Rangée au mois de sa date, une échéance allait à TOUTES les obligations
   * dont la limite tombait ce mois-là : le solde de la CA12 2026 et la CA3
   * d'avril 2027 partagent mai 2027, et un paiement les réglait toutes deux ;
   * un solde de CA12 payé en juillet se rangeait sur l'acompte de juillet.
   *
   * Absent, le mois de la date décide, vers UNE obligation (la limite la plus
   * proche). Schéma 36 : une version antérieure rangerait encore le paiement
   * au mois de sa date ; elle refuse le dossier (voir `VERSION_SCHEMA`).
   *
   * Pour l'URSSAF, une seule valeur : `REGULARISATION_URSSAF` (schéma 41), « ce
   * paiement ne règle aucune période ». Sans elle, `periode: null` se lisait
   * « pas encore dit », et la question serait revenue chaque jour.
   */
  readonly obligation?: string | undefined;
  /**
   * La période URSSAF que cet appel règle (schéma 25) : `AAAA-MM` en mensuel,
   * `AAAA-Tn` en trimestriel — l'identifiant de `PeriodeADeclarer`.
   *
   * Un LIEN, et non plus un rapprochement par le mois de la date limite : une
   * limite reportée au jour ouvré change de mois, et deux périodes se
   * disputaient alors les mêmes appels (voir `appelsDeLaPeriode`).
   *
   * Trois états, qui ne se confondent pas :
   *  · une période — l'appel que sa déclaration a créé, ou que la migration a
   *    rattaché par l'ancienne règle ;
   *  · `null` — un appel URSSAF qui ne règle aucune période : saisi à la main
   *    (régularisation, majoration), ou que l'ancienne règle ne rattachait à
   *    rien ;
   *  · absent — une échéance d'une autre nature, ou un appel URSSAF d'avant le
   *    schéma 25 que la migration n'a pas encore vu. `null` et absent ne
   *    sont pas le même fait : seul l'absent se rattache à la migration, et un
   *    appel volontairement sans période ne doit pas se retrouver rattaché
   *    parce qu'un compte a été relu.
   */
  readonly periode?: string | null;
}

/** La réponse « aucune période, une régularisation » (voir `Echeance.obligation`). */
export const REGULARISATION_URSSAF = 'urssaf-regularisation';

/** L'année de revenus qu'une échéance règle : son exercice, sinon l'année de sa date. */
export const exerciceDe = (e: Echeance): number =>
  e.exercice ?? Number(e.echeanceLe.slice(0, 4));

/** Une échéance est payée dès qu'une date de paiement existe. */
export const estPayee = (e: Echeance): boolean => e.payeeLe !== null;

/** Une recette encaissée. Le fait générateur de la dette sociale. */
export interface RecetteEncaissee {
  readonly id: string;
  /** HORS TAXE : l'assiette des cotisations, du chiffre d'affaires et des seuils. */
  readonly montant: Euros;
  /**
   * La TVA encaissée avec elle — zéro en franchise. Elle n'entre dans AUCUNE
   * assiette, mais elle est entrée sur le compte : le solde la compte, et elle
   * reste due tant qu'elle n'est pas reversée (voir `tvaAReverser`).
   */
  readonly tva?: Euros;
  /** Date d'ENCAISSEMENT, pas de facturation. C'est elle qui compte. */
  readonly encaisseeLe: DateISO;
}

/**
 * Périodes dont la déclaration a été faite.
 *
 * Ce fait n'existait nulle part dans l'ancienne application, et c'est
 * précisément ce qui rendait le volet 2 incalculable. Une période déclarée
 * voit ses recettes sortir du volet 2 : leur dette est désormais matérialisée
 * par une échéance, donc portée par le volet 1.
 */
export interface PeriodesDeclarees {
  /** Les mois déjà déclarés, au format 'YYYY-MM'. */
  readonly mois: readonly Mois[];
}

export const estDeclare = (p: PeriodesDeclarees, m: Mois): boolean => p.mois.includes(m);

/** Le taux d'impôt et de contributions d'un mois d'encaissement : voir `ContexteProvisions`. */
export const tauxImpotDuMois = (ctx: ContexteProvisions, m: Mois): number =>
  (typeof ctx.tauxImpotEtContributions === 'number' ? ctx.tauxImpotEtContributions : ctx.tauxImpotEtContributions(m));

export interface ContexteProvisions {
  readonly typeActivite: TypeActivite;
  readonly sousAcreLe: (m: Mois) => boolean;
  /** Le taux d'exonération ACRE dépend de la date de début, pas du mois cotisé. */
  readonly debutActivite: DateISO | null;
  /**
   * Le barème de cotisations à appliquer.
   *
   * Passé en paramètre plutôt que lu directement : l'utilisateur peut ajouter
   * une période sans redéploiement (voir `bareme/urssaf`, `fusionnerPeriodes`),
   * et le calcul doit voir cette table-là, pas seulement celle du code.
   * Omis, il retombe sur le barème livré.
   */
  readonly periodesUrssaf?: readonly PeriodeBareme[];
  /**
   * Part de l'impôt et des contributions à provisionner en plus des
   * cotisations sociales, exprimée en ratio du chiffre d'affaires encaissé.
   *
   * Volontairement passée en paramètre plutôt que calculée ici : elle dépend
   * du régime d'imposition (versement libératoire ou barème), qui est un
   * discriminant exclusif traité par le module `bareme/impot`. Ce module-ci
   * ne doit pas avoir d'opinion sur le régime.
   *
   * ATTENTION : sous le régime du BARÈME, ce taux ne vaut que la CFP — 0,2 %.
   * L'impôt sur le revenu, lui, n'est pas un taux sur les recettes ; il entre
   * par `impotRevenu` ci-dessous.
   *
   * Un taux par MOIS d'encaissement quand l'option a changé : l'option vaut au
   * 1er janvier, et un décembre encore à déclarer garde la sienne. Un nombre
   * seul vaut pour tous les mois.
   */
  readonly tauxImpotEtContributions: number | ((m: Mois) => number);
  /**
   * L'impôt sur le revenu restant à mettre de côté pour l'année, en euros.
   *
   * ───────────────────────────────────────────────────────────────────────
   * UN MONTANT ANNUEL, PAS UN TAUX SUR LES RECETTES
   * ───────────────────────────────────────────────────────────────────────
   *
   * Sous le régime du barème, `tauxImpotEtContributions` rend la CFP seule :
   * la ligne « impôt » du volet 2 valait donc 0,2 % du chiffre d'affaires, et
   * le versable était surévalué de TOUT l'impôt sur le revenu. Quelqu'un qui
   * n'a pas opté pour le versement libératoire se voyait proposer de se
   * verser l'argent de son impôt.
   *
   * L'impôt sur le revenu ne se déduit pas d'un taux appliqué recette par
   * recette : il dépend du foyer, des autres revenus et d'un barème
   * progressif. Il se calcule une fois pour l'année — `provisionImpotRevenu`
   * — et entre ici comme un montant, ACOMPTES DE PAS DÉJÀ RETRANCHÉS. Sans
   * cette soustraction faite en amont, le volet 1 (les acomptes appelés non
   * payés) et ce montant compteraient deux fois la même dette.
   *
   * Omis sous le versement libératoire : l'impôt y est déjà dans le taux, et
   * l'ajouter le compterait deux fois.
   *
   * Passé en `Resolution` et non en nombre : un refus ne doit pas se traduire
   * par un zéro silencieux, qui est indistinguable d'un impôt nul. Le motif
   * remonte jusqu'à l'écran par `DetailProvisions`.
   */
  readonly impotRevenu?: Resolution<Euros> | undefined;
  /**
   * La CFE de l'année, au douzième du dernier avis tant que celui de l'année
   * n'est pas saisi (`cfeAuDouzieme`, lot fiscal). Zéro ou absent : rien.
   */
  readonly cfeAuDouzieme?: number;
  /**
   * La TVA encaissée et pas encore appelée par une échéance, en euros.
   *
   * Encaissée TTC, la TVA n'est pas à soi : elle se reverse. Le solde la
   * compte désormais (il ne comptait que le hors-taxe) ; sans cette ligne, elle
   * passerait donc dans le disponible, puis dans « tu peux te verser ». Les
   * échéances de TVA saisies sont retranchées en amont, comme les acomptes
   * d'impôt : sinon le volet 1 et ce montant compteraient deux fois la même
   * dette. Il comprend la TVA autoliquidée sur les achats à l'Union (lot 13),
   * ajoutée avant ce retranchement.
   */
  readonly tvaAReverser?: Euros;
  /**
   * La part de `tvaAReverser` qui vient d'achats autoliquidés — information
   * pour le détail, JAMAIS ajoutée : elle est déjà dans `tvaAReverser`, et la
   * recompter ici la ferait payer deux fois.
   */
  readonly tvaAutoliquidee?: Resolution<Euros> | null;
}

/**
 * Ce que le total de provision recouvre, nature par nature.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « SUR CETTE SOMME, QUELLE CATÉGORIE »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un total de provision ne dit pas ce qu'il faut en faire. « 6 200 € de côté »
 * et « 4 100 € d'URSSAF, 1 800 € de TVA, 300 € de CFE » ne se pilotent pas
 * pareil : la première formulation ne permet ni de vérifier une provision
 * contre un avis reçu, ni de savoir ce qui se libère après une déclaration.
 *
 * Les deux volets se ventilent différemment, et c'est normal :
 *
 *  - le VOLET 1 se ventile par échéance — chacune porte déjà sa nature ;
 *  - le VOLET 2 se ventile par RÈGLE DE CALCUL, puisqu'aucune échéance
 *    n'existe encore : la part cotisations va en `urssaf`, la part impôt et
 *    contributions en `impot`.
 *
 * La TVA collectée n'apparaît en volet 2 sous aucune forme : elle ne se déduit
 * pas d'un taux appliqué aux recettes, elle se relève sur les factures. Elle
 * n'entre donc dans la ventilation qu'une fois l'échéance émise.
 */
export type VentilationProvisions = Readonly<Record<NatureDette, Euros>>;

/** Les natures, dans l'ordre où on les lit. */
export const NATURES_DETTE: readonly NatureDette[] = ['urssaf', 'tva', 'impot', 'cfe', 'cfp'];

/**
 * Le nom de chaque nature, dit une seule fois.
 *
 * Comme `LIBELLE_STATUT` pour les factures : trois écrans nommaient les mêmes
 * dettes, et rien ne garantissait qu'ils les nomment pareil. Le libellé porte
 * l'interlocuteur autant que la dette — « URSSAF » et « cotisations sociales »
 * sont la même ligne, mais on ne les cherche pas sous le même mot.
 */
export const LIBELLE_NATURE: Readonly<Record<NatureDette, string>> = {
  urssaf: 'URSSAF — cotisations sociales',
  tva: 'TVA due',
  impot: 'Impôt sur le revenu',
  cfe: 'CFE — cotisation foncière',
  cfp: 'CFP — formation professionnelle'
};

const ventilationVide = (): Record<NatureDette, number> =>
  ({ urssaf: 0, tva: 0, impot: 0, cfe: 0, cfp: 0 });

/**
 * Fige une ventilation en euros au centime, de sorte que la somme des parts
 * égale EXACTEMENT `total`, lui-même arrondi au centime.
 *
 * Méthode du plus fort reste. Arrondir chaque part isolément ne retombe pas sur
 * le total arrondi : 0,004 + 0,004 + 0,004 donne trois parts à 0,00 pour un
 * total à 0,01 ; sur de vraies provisions, un à deux centimes d'écart entre la
 * somme des lignes affichées et le total affiché, que l'utilisateur additionne
 * à la calculatrice. Chaque part prend le centime inférieur, puis les centimes
 * manquants vont aux parts dont la fraction perdue est la plus grande ; à
 * égalité, l'ordre de `NATURES_DETTE`, pour que le résultat soit déterministe.
 */
function figer(v: Record<NatureDette, number>, total: number): VentilationProvisions {
  const brut = NATURES_DETTE.map((n) => v[n] * 100);
  const centimes = brut.map((x) => Math.floor(x + 1e-9));
  let manque = Math.round(total * 100) - centimes.reduce((s, x) => s + x, 0);
  // Au-delà d'un centime par part, l'écart n'est plus un arrondi : `total`
  // n'est pas la somme des parts, et le répartir en silence fausserait une
  // ligne pour faire tomber juste une addition. L'arrondi reste alors naïf, et
  // l'écart visible.
  if (Math.abs(manque) > centimes.length) {
    brut.forEach((x, i) => { centimes[i] = Math.round(x); });
    manque = 0;
  }
  // Les plus forts restes d'abord ; le tri est stable, donc à égalité l'ordre
  // de `NATURES_DETTE` décide, et le résultat est déterministe. Un manque
  // négatif retire aux plus petites fractions.
  const ordre = brut.map((_, i) => i)
    .sort((a, b) => (brut[b]! - centimes[b]!) - (brut[a]! - centimes[a]!));
  if (manque < 0) ordre.reverse();
  for (let k = 0; manque !== 0; k = (k + 1) % ordre.length) {
    centimes[ordre[k]!]! += Math.sign(manque);
    manque -= Math.sign(manque);
  }
  return Object.fromEntries(
    NATURES_DETTE.map((n, i) => [n, euros(centimes[i]! / 100)])
  ) as unknown as VentilationProvisions;
}

export interface DetailProvisions {
  /** Échéances émises et non payées. */
  readonly voletConstate: Euros;
  /** Charges dues sur recettes encaissées non encore déclarées. */
  readonly voletAProvisionner: Euros;
  readonly total: Euros;
  /**
   * Le total, ventilé par nature. La somme des parts vaut `total`.
   *
   * Les natures sans montant valent zéro plutôt que d'être absentes : une
   * catégorie qui disparaît de l'écran quand elle tombe à zéro donne à croire
   * qu'elle n'existe pas, alors qu'elle vient d'être soldée.
   */
  readonly parNature: VentilationProvisions;
  /**
   * Recettes encaissées dont le barème ne permet pas de calculer la charge.
   * Non silencieux : le total ci-dessus les EXCLUT, donc il est sous-évalué,
   * et l'appelant doit le dire à l'utilisateur au lieu d'afficher un chiffre
   * qui a l'air complet.
   */
  readonly recettesNonCalculables: readonly { readonly id: string; readonly motif: string }[];
  /**
   * Motif pour lequel l'impôt sur le revenu n'a PAS pu être provisionné, ou
   * `null` quand il l'a été (ou qu'il n'a pas lieu de l'être, sous versement
   * libératoire).
   *
   * Comme ci-dessus, le total est alors SOUS-ÉVALUÉ — de tout l'impôt de
   * l'année, ce qui est la plus grosse des sous-évaluations possibles. Le
   * taire ferait proposer de se verser l'argent de l'impôt.
   */
  readonly impotRevenuNonProvisionne: string | null;
}

/** Volet 1 — les dettes déjà constatées. */
export function voletConstate(echeances: readonly Echeance[]): Euros {
  return euros(
    echeances.reduce((somme, e) => (estPayee(e) ? somme : somme + e.montant), 0)
  );
}

/**
 * Volet 1, ventilé — chaque échéance porte déjà sa nature.
 *
 * Une échéance payée sort de la ventilation comme elle sort du total : le
 * solde bancaire la reflète déjà, et la laisser ferait provisionner deux fois.
 */
export function voletConstateParNature(
  echeances: readonly Echeance[]
): VentilationProvisions {
  const v = ventilationVide();
  for (const e of echeances) {
    if (estPayee(e)) continue;
    v[e.nature] += e.montant;
  }
  return figer(v, euros(Object.values(v).reduce((a, b) => a + b, 0)));
}

/**
 * Volet 2 — les charges à provisionner sur les recettes encaissées dont la
 * période n'est pas encore déclarée.
 *
 * Le taux est résolu au mois d'ENCAISSEMENT de chaque recette, jamais à
 * l'année : le taux de cotisations change en cours d'année (1er juillet 2024
 * et 1er juillet 2026), donc un `CA_annuel × taux` serait faux par
 * construction. Voir `bareme/urssaf.ts`.
 */
export function voletAProvisionner(
  recettes: readonly RecetteEncaissee[],
  declarees: PeriodesDeclarees,
  ctx: ContexteProvisions
): {
  readonly montant: Euros;
  /**
   * La ventilation par RÈGLE DE CALCUL, faute d'échéance à qui la demander :
   * la part cotisations en `urssaf`, la part impôt et contributions en
   * `impot`. Les autres natures restent à zéro — elles n'existent qu'une fois
   * l'appel émis.
   */
  readonly parNature: VentilationProvisions;
  readonly nonCalculables: readonly { readonly id: string; readonly motif: string }[];
  /** Motif du refus de la provision d'impôt sur le revenu, ou `null`. */
  readonly impotRevenuNonProvisionne: string | null;
} {
  let somme = 0;
  const parNature = ventilationVide();
  const nonCalculables: { id: string; motif: string }[] = [];

  for (const r of recettes) {
    const m = moisDe(r.encaisseeLe);
    // Période déjà déclarée : la dette est passée en volet 1, ne pas la
    // compter deux fois.
    if (estDeclare(declarees, m)) continue;

    const taux: Resolution<number> = tauxCotisations(
      m, ctx.typeActivite, ctx.sousAcreLe(m), ctx.periodesUrssaf,
      ctx.debutActivite
    );
    if (taux.statut === 'refuse') {
      nonCalculables.push({ id: r.id, motif: taux.motif });
      continue;
    }
    const impot = tauxImpotDuMois(ctx, m);
    somme += r.montant * (taux.valeur + impot);
    parNature.urssaf += r.montant * taux.valeur;
    // La CFP se paie à l'URSSAF avec la déclaration : rangée en « impôt », elle
    // faisait afficher une ligne URSSAF 0,2 % sous ce que l'URSSAF demande, et
    // une ligne impôt d'autant au-dessus — total juste, répartition fausse,
    // relevée par le propriétaire en déclarant. Le reste du taux (le versement
    // libératoire, s'il y a lieu) demeure de l'impôt. `min` : un taux refusé
    // arrive ici à zéro, et rien ne doit alors être attribué à la CFP.
    const cfp = tauxCfp(m, ctx.typeActivite);
    const partCfp = Math.min(impot, cfp.statut === 'refuse' ? 0 : cfp.valeur);
    parNature.cfp += r.montant * partCfp;
    parNature.impot += r.montant * (impot - partCfp);
  }

  // L'impôt sur le revenu s'ajoute UNE FOIS, pas recette par recette : c'est
  // une dette annuelle du foyer, pas une charge proportionnelle à chaque
  // encaissement. Il rejoint la nature `impot` ; la CFP, elle, a sa propre
  // nature, comptée recette par recette ci-dessus.
  //
  // Il ne dépend pas non plus des périodes déclarées : la déclaration URSSAF
  // ne solde rien de l'impôt. Ce qui l'empêche de doubler le volet 1, ce sont
  // les acomptes de PAS déjà retranchés en amont.
  const impotR = ctx.impotRevenu;
  const impotRevenu = impotR !== undefined && impotR.statut !== 'refuse' ? impotR.valeur : 0;
  somme += impotRevenu;
  parNature.impot += impotRevenu;

  const cfe = Math.max(0, ctx.cfeAuDouzieme ?? 0);
  somme += cfe;
  parNature.cfe += cfe;

  const tva = Math.max(0, ctx.tvaAReverser ?? 0);
  somme += tva;
  parNature.tva += tva;

  const montant = euros(somme);
  return {
    montant,
    parNature: figer(parNature, montant),
    nonCalculables,
    impotRevenuNonProvisionne: impotR !== undefined && impotR.statut === 'refuse'
      ? impotR.motif
      : null
  };
}

/** Les deux volets, et leur total. */
export function provisions(
  echeances: readonly Echeance[],
  recettes: readonly RecetteEncaissee[],
  declarees: PeriodesDeclarees,
  ctx: ContexteProvisions
): DetailProvisions {
  const constate = voletConstate(echeances);
  const aProvisionner = voletAProvisionner(recettes, declarees, ctx);
  const ventileConstate = voletConstateParNature(echeances);

  // Les deux ventilations s'additionnent nature par nature. Elles ne peuvent
  // pas se recouvrir : une période déclarée quitte le volet 2 au moment même
  // où son échéance entre au volet 1.
  const parNature = ventilationVide();
  for (const n of NATURES_DETTE) {
    parNature[n] = ventileConstate[n] + aProvisionner.parNature[n];
  }

  const total = euros(constate + aProvisionner.montant);
  return {
    voletConstate: constate,
    voletAProvisionner: aProvisionner.montant,
    total,
    parNature: figer(parNature, total),
    recettesNonCalculables: aProvisionner.nonCalculables,
    impotRevenuNonProvisionne: aProvisionner.impotRevenuNonProvisionne
  };
}
