import type { DateISO, Euros } from '../types';
import { euros } from '../types';
import { reporterAuJourOuvre } from '../calculs/calendrier.ouvres';

/**
 * Cotisation foncière des entreprises (CFE).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE MODULE NE CALCULE PAS LE MONTANT DE LA CFE, ET C'EST VOULU
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La CFE d'un micro-entrepreneur repose sur une **base minimum fixée par sa
 * commune** (art. 1647 D du CGI) à l'intérieur d'une fourchette nationale, puis
 * multipliée par un **taux communal**. Deux valeurs que seule sa commune
 * connaît, et que seul son avis de CFE porte.
 *
 * L'ancienne application affichait pourtant un montant : elle portait une
 * grille en dur (`CFE_SCALE`) que l'audit comptable a jugée non conforme à la
 * structure réelle — mauvaises tranches, plafonds non revalorisés — et un
 * montant plat de 410 € dans l'échéancier, sans rapport avec ce que le
 * simulateur aurait calculé. Deux vérités pour la même dette.
 *
 * Ce module fait donc l'inverse : il porte les **règles**, qui sont stables et
 * vérifiables, et laisse les **montants** venir de l'avis. Concrètement :
 *
 *  · il dit si l'année est exonérée, et à quel titre ;
 *  · il dit si la cotisation minimum est due ;
 *  · il calcule base × taux, frais de gestion compris, quand l'utilisateur a
 *    son avis sous les yeux ;
 *  · il donne le calendrier — avis, paiement, acompte, déclaration initiale.
 *
 * La fourchette nationale de la base minimum vit dans `cfe.base.ts`, datée par
 * année : elle sert à RECONNAÎTRE une base mal recopiée, jamais à en inventer
 * une. Une année absente n'a pas de fourchette, et rien ne la remplace.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA PREMIÈRE ANNÉE N'EST PAS À MOITIÉ PRIX
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ce module divisait la base recopiée par deux la première année d'imposition.
 * Contre-exemple : 832 € × 25 % faisaient 104 €, quand l'avis en réclame 208
 * avant frais. La réduction de moitié (CGI 1478 II) porte sur la valeur
 * locative d'un local ; la base MINIMUM se compare aux bases déjà réduites et
 * les remplace entière (BOI-IF-CFE-20-20-40-10, § 180, 16/12/2026). Et la base
 * qu'on recopie est celle que l'avis porte, toute réduction déjà faite : la
 * diviser encore compterait la réduction deux fois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI LA CFE COMPTE POUR « JE PEUX ME VERSER »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle est annuelle, payable au 15 décembre, et elle n'apparaît nulle part
 * avant novembre. Quelqu'un qui se verse tout son disponible en octobre se
 * verse la CFE de décembre. C'est l'erreur qui va dans le sens dangereux —
 * celle qui invite à se verser de l'argent déjà dû.
 */

/** Le régime CFE d'une année donnée. */
export type RegimeCfe =
  /** Année de création de l'établissement : exonération totale (art. 1478 II CGI). */
  | { readonly type: 'exonere-creation' }
  /**
   * Cotisation minimum non due, le chiffre d'affaires de référence étant au
   * plus égal à 5 000 € (art. 1647 D CGI).
   */
  | { readonly type: 'sous-le-seuil-de-cotisation-minimum' }
  /** Régime de droit commun : base minimum communale × taux communal. */
  | { readonly type: 'droit-commun' };

/**
 * Chiffre d'affaires au plus égal auquel la cotisation minimum n'est pas due.
 *
 * Art. 1647 D du CGI, vérifié le 07/11/2026 :
 * https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038686433.
 * C'est un seuil de **dispense**, pas un abattement : au
 * premier euro au-dessus, la cotisation minimum est due en entier.
 */
export const CA_SANS_COTISATION_MINIMUM = euros(5000);

/**
 * Montant de CFE de l'année précédente à partir duquel un acompte est dû.
 *
 * CGI art. 1679 quinquies, al. 2 et suivants : un acompte est dû par le
 * redevable non mensualisé dont la CFE (et l'IFER) de l'année précédente
 * atteint 3 000 €, seuil apprécié PAR ÉTABLISSEMENT. Lu au BOFiP le
 * 17/11/2026 (BOI-IF-CFE-40-10 du 25/09/2024) — l'article du CGI lui-même
 * n'a pas été ouvert :
 * https://bofip.impots.gouv.fr/bofip/291-PGP.html/identifiant=BOI-IF-CFE-40-10-20240925
 *
 * Un micro-entrepreneur n'atteint presque jamais ce seuil : la règle reste
 * écrite pour qu'un avis exceptionnel ne passe pas sans son acompte, et
 * n'a pas d'écran à elle.
 */
export const CFE_DECLENCHANT_ACOMPTE = euros(3000);

/** Part de la CFE de l'année précédente appelée en acompte : 50 % (même source). */
export const PART_ACOMPTE = 0.5;

/** « 15 décembre », « 17 décembre » : le jour réellement retenu, report compris. */
const jourEnLettres = (d: DateISO, mois: string): string => `${Number(d.slice(8, 10))} ${mois}`;

/**
 * Le régime CFE applicable, pour une année et une entreprise données.
 *
 * `caDeReference` est le chiffre d'affaires qui situe la base minimum : celui
 * de N−2, ou de N−1 pour une création en N−1, ramené à douze mois
 * (`caDeReferenceCfe`, dans `selecteurs.cfe.ts`). Il vaut `null` quand il n'est
 * pas connu — et on ne conclut alors PAS à la dispense : l'inconnu n'est pas
 * zéro euro.
 */
export function regimeCfe(
  debutActivite: DateISO | null,
  annee: number,
  caDeReference: Euros | null
): RegimeCfe {
  if (debutActivite !== null) {
    const anneeCreation = Number(debutActivite.slice(0, 4));
    if (annee === anneeCreation) return { type: 'exonere-creation' };
  }
  if (caDeReference !== null && caDeReference <= CA_SANS_COTISATION_MINIMUM) {
    return { type: 'sous-le-seuil-de-cotisation-minimum' };
  }
  return { type: 'droit-commun' };
}

/** Y a-t-il une CFE à payer cette année ? */
export function cfeDue(regime: RegimeCfe): boolean {
  return regime.type !== 'exonere-creation'
    && regime.type !== 'sous-le-seuil-de-cotisation-minimum';
}

/**
 * Les frais de gestion que l'État ajoute à la CFE : 3 % (CGI 1641 et 1644,
 * BOI-IF-AUT-40, relevé le 22/12/2026). Service-public (F23547) écrit 1 % :
 * c'est l'une des deux parts, pas le total. La taxe pour frais de chambres de
 * commerce n'est pas due par une activité uniquement libérale
 * (BOI-IF-AUT-10, § 90).
 */
export const FRAIS_DE_GESTION_CFE = 0.03;

export interface MontantCfe {
  readonly cotisation: Euros;
  readonly fraisDeGestion: Euros;
  readonly total: Euros;
}

/**
 * Ce que l'avis réclame, à partir des DEUX valeurs qu'il porte : la base
 * minimum et le taux total, jamais devinées.
 *
 * Le total s'arrondit une seule fois, à l'euro, comme l'administration liquide.
 * Les frais en sont la différence : trois arrondis séparés affichaient des
 * lignes dont la somme n'était pas le total.
 */
export function montantCfe(base: Euros, tauxTotal: number): MontantCfe {
  const cotisation = Math.round(base * tauxTotal);
  const total = Math.round(base * tauxTotal * (1 + FRAIS_DE_GESTION_CFE));
  return { cotisation: euros(cotisation), fraisDeGestion: euros(total - cotisation), total: euros(total) };
}

/** Une date du calendrier CFE, et ce qu'elle oblige à faire. */
export interface DateCfe {
  readonly id: string;
  readonly intitule: string;
  readonly date: DateISO;
  /** Combien de jours avant l'échéance il devient utile de la voir venir. */
  readonly preavisJours: number;
}

/**
 * Le paiement du solde : le 15 décembre, reporté au premier jour ouvré quand
 * il tombe un samedi, un dimanche ou un jour férié — CGI ann. IV art. 199-0
 * (« prorogée jusqu'au premier jour ouvrable suivant »), relevé le 17/11/2026 :
 * https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006301997
 *
 * Le 15/12/2029 est un samedi : sans le report, la CFE se serait affichée en
 * retard le lundi 17, jour où elle est encore payable.
 */
export function paiementCfe(annee: number): DateCfe {
  const date = reporterAuJourOuvre(`${annee}-12-15` as DateISO);
  return {
    id: `cfe-paiement-${annee}`,
    intitule: `CFE ${annee} — paiement au ${jourEnLettres(date, 'décembre')}`,
    date,
    // Un mois et demi : l'avis paraît en novembre, et provisionner en octobre
    // suppose de savoir dès octobre qu'il y aura quelque chose à payer.
    preavisJours: 75
  };
}

/**
 * L'acompte de juin, dû quand la CFE de l'année précédente atteint 3 000 €
 * (CGI 1679 quinquies, voir `CFE_DECLENCHANT_ACOMPTE`) : exigible le 31 mai,
 * payable au plus tard le 15 juin, reporté comme le solde (ann. IV 199-0).
 *
 * Rendu `null` en dessous : annoncer un acompte qui n'est pas dû ferait
 * provisionner deux fois la même CFE.
 */
export function acompteCfe(annee: number, cfeAnneePrecedente: Euros): DateCfe | null {
  if (cfeAnneePrecedente < CFE_DECLENCHANT_ACOMPTE) return null;
  const date = reporterAuJourOuvre(`${annee}-06-15` as DateISO);
  return {
    id: `cfe-acompte-${annee}`,
    intitule: `CFE ${annee} — acompte de 50 % au ${jourEnLettres(date, 'juin')}`,
    date,
    preavisJours: 45
  };
}

/**
 * La déclaration initiale 1447-C, et pourquoi elle mérite une échéance à elle.
 *
 * Elle est à souscrire avant le 1er janvier de l'année qui suit la création —
 * donc au plus tard le 31 décembre de l'année de création. C'est elle qui
 * établit la base d'imposition ; ne pas la déposer n'annule pas la CFE, mais
 * fait perdre le bénéfice de l'exonération de première année et expose à une
 * taxation d'office.
 *
 * Rendue `null` hors de l'année de création : une échéance passée qui reste
 * affichée devient un reproche permanent, et on cesse de lire les autres.
 *
 * Le 31 décembre qui tombe un samedi, un dimanche ou un jour férié se reporte
 * au premier jour ouvré : la règle de CGI ann. IV art. 199-0, écrite pour les
 * paiements, que la doctrine étend aux dépôts (BOI-TVA-DECLA-20-20-10-10
 * § 220, relevé le 17/11/2026). Le 31/12/2028 est un dimanche, le 1ᵉʳ janvier
 * férié : la limite passe au mardi 2 janvier 2029. Aucun texte propre à la
 * 1447-C n'a été lu qui le dise ou le contredise — le calendrier fiscal la
 * range au 31 décembre, un jour ouvré en 2026 comme en 2027.
 */
export function declaration1447C(debutActivite: DateISO | null, annee: number): DateCfe | null {
  if (debutActivite === null) return null;
  const anneeCreation = Number(debutActivite.slice(0, 4));
  if (annee !== anneeCreation) return null;
  const date = reporterAuJourOuvre(`${anneeCreation}-12-31` as DateISO);
  const lisible = date.slice(5, 7) === '12'
    ? jourEnLettres(date, 'décembre')
    : `${jourEnLettres(date, 'janvier')} ${date.slice(0, 4)}`;
  return {
    id: `cfe-1447c-${anneeCreation}`,
    intitule: `Déclaration initiale de CFE (1447-C) — au plus tard le ${lisible}${date.slice(5, 7) === '12' ? ` ${anneeCreation}` : ''}`,
    date,
    // Large : c'est une formalité de création, et la découvrir le 20 décembre
    // laisse peu de marge pour réunir les éléments de l'établissement.
    preavisJours: 120
  };
}
