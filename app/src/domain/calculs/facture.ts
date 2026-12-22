/**
 * Émission de factures.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE FACTURE INCOMPLÈTE EST UNE FACTURE CONTESTABLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les mentions obligatoires ne sont pas des ornements. Une facture qui en
 * manque une expose à une amende de 15 € par mention et par facture, plafonnée
 * au quart du montant facturé ; surtout, elle donne à un client de mauvaise foi
 * un motif de refuser le paiement, et à l'administration un motif de refuser la
 * déduction chez lui.
 *
 * Ce module ne se contente donc pas d'assembler un document : il CONSTATE ce
 * qui manque, mention par mention, avant émission. L'ancienne application
 * produisait un PDF sans vérifier quoi que ce soit — et son pied de page
 * annonçait une immatriculation au registre du commerce, codée en dur avec
 * une ville : mention qui ne concerne pas un micro-BNC, donc fausse pour
 * tout le monde, et qui exposait au passage le domicile de l'utilisateur.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TROIS MENTIONS QUI DÉPENDENT DU RÉGIME ET DU CLIENT
 * ─────────────────────────────────────────────────────────────────────────
 *
 *  1. **Franchise en base** : « TVA non applicable, article 293 B du CGI ».
 *     L'omettre en facturant sans TVA laisse croire à un oubli de taxe.
 *  2. **Client assujetti d'un autre État membre** : pas de TVA française, et
 *     mention d'autoliquidation. Cette facture déclenche aussi une DES.
 *  3. **Entre professionnels** : pénalités de retard ET indemnité forfaitaire
 *     de recouvrement de 40 €. Les deux sont dues de plein droit, mais ne
 *     peuvent être réclamées que si la facture les annonce.
 */

import { type DateISO, type Euros, type Ratio, euros, ratio } from '../types';
import { estDansLUe } from './des';
import { type FormuleDelai, echeanceDe } from './delaiPaiement';
import { tauxReconnu } from '../bareme/tva.reconnus';

/**
 * Indemnité forfaitaire pour frais de recouvrement.
 *
 * Donnée officielle, donc datée et sourcée comme les taux de cotisations.
 */
export const INDEMNITE_RECOUVREMENT = {
  valeur: euros(40),
  source: 'Code de commerce, art. L441-10 — indemnité forfaitaire de recouvrement',
  verifieLe: '2026-08-12' as DateISO
};

/**
 * Amende encourue par mention manquante.
 *
 * 15 € par mention et par facture, dans la limite du quart du montant facturé.
 */
export const AMENDE_PAR_MENTION = {
  valeur: euros(15),
  plafondPartDuMontant: ratio(0.25),
  source: 'CGI, art. 1737 II — défaut de mention obligatoire sur facture',
  verifieLe: '2026-08-12' as DateISO
};

/** L'émetteur, tel qu'il doit figurer sur la facture. */
export interface Emetteur {
  readonly nom: string;
  readonly siret: string;
  readonly adresse: string;
  readonly codePostal: string;
  readonly ville: string;
  readonly tvaIntracom: string;
  /** `true` si l'entreprise est en franchise en base de TVA. */
  readonly enFranchise: boolean;
  /**
   * Les coordonnées bancaires, telles qu'elles doivent figurer sur la facture.
   *
   * ───────────────────────────────────────────────────────────────────────
   * ELLES MANQUAIENT, ET LA FACTURE ÉTAIT IMPAYABLE
   * ───────────────────────────────────────────────────────────────────────
   *
   * `entreprise.iban` existait dans le schéma et était même repris de
   * l'ancienne application à la migration — mais aucun écran ne le montrait, et
   * le document imprimé ne le portait pas. Le client recevait une facture
   * régulière sur laquelle rien n'indiquait où payer.
   *
   * Ce n'est pas une mention obligatoire au sens de l'article L441-9 : une
   * facture sans IBAN reste valide. Elle est seulement impayable sans un
   * échange de courriels de plus, à chaque fois.
   */
  readonly iban: string;
  readonly bic: string;
  /**
   * Option pour le paiement de la TVA d'après les débits — portée sur la
   * facture quand elle porte de la TVA (lot 46). Facultative : absente, pas
   * d'option, le régime de droit commun des prestations de services.
   */
  readonly optionTvaDebits?: boolean;
}

/** Le destinataire. */
export interface Destinataire {
  readonly nom: string;
  readonly adresse: string;
  readonly siret: string;
  /** Code pays ISO. Vide ou `FR` pour la France. */
  readonly pays: string;
  readonly tvaIntracom: string;
  /**
   * Les conditions de paiement retenues pour CETTE facture.
   *
   * Celles de la mission si elle en a, sinon celles du client. Elles servent à
   * calculer l'échéance une fois, à l'émission — c'est ensuite la date figée
   * dans la recette qui fait foi, parce que c'est elle qui est imprimée.
   */
  readonly delaiPaiement: FormuleDelai;
}

export interface LigneFacture {
  readonly designation: string;
  readonly quantite: number;
  readonly prixUnitaireHt: Euros;
  readonly tauxTva: Ratio;
}

export interface Facture {
  readonly numero: string;
  readonly emiseLe: DateISO;
  readonly emetteur: Emetteur;
  readonly destinataire: Destinataire;
  readonly lignes: readonly LigneFacture[];
  /** La référence de commande du client, quand il en a émis une (lot 46). */
  readonly referenceCommande?: string;
  /**
   * Un AVOIR : la facture qu'il annule, nommée sur le document (lot 73). Une
   * facture rectificative renvoie à la facture initiale ; sans ce renvoi, le
   * client recevait un document négatif qu'il ne pouvait rattacher à rien.
   */
  readonly annule?: { readonly numero: string; readonly emiseLe: DateISO };
}

/* ── Mentions de la réforme 2026-2027 (lot 46) ─────────────────────────── */

/**
 * La mention de franchise en base, DATÉE.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX SOURCES OFFICIELLES QUI NE DISENT PAS LA MÊME CHOSE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La TVA passe du code général des impôts au code des impositions sur les
 * biens et services (CIBS). Relevé le 14/11/2026 :
 *   - impots.gouv.fr (« Je suis micro-entrepreneur… Ai-je des obligations
 *     déclaratives en matière de TVA ? », modifiée le 14/10/2026) : « TVA non
 *     applicable, article L. 223-3 du CIBS », article en vigueur au
 *     01/01/2027 ; « 293 B du CGI » reste la référence d'ici là ;
 *   - service-public (F23208, vérifiée le 07/08/2026) : « art. L. 223 et s.
 *     du CIBS » dès le 01/09/2026, « 293 B du CGI » toléré jusqu'au
 *     31/12/2027.
 *
 * Revérifié le 13/12/2026 (lot 71) : les lectures divergent encore, et sur
 * l'ARTICLE même —
 *   - service-public F23208 (vérifiée le 07/08/2026) : « art. L. 223 et s. du
 *     CIBS » dès le 01/09/2026, « 293 B » toléré jusqu'au 31/12/2027 ;
 *   - LégiFiscal (26/08/2026), citant l'ordonnance n° 2026-671 du 27/07/2026
 *     qui reporte la bascule au 01/01/2027 : « article L. 233-3 du CIBS »,
 *     anciennes références tolérées jusqu'au 30/06/2028 ;
 *   - impots.gouv.fr (relevé du 14/11) : « L. 223-3 ».
 * Légifrance (403) et la page d'impots.gouv.fr (404) ont refusé la lecture.
 *
 * Basculer au 01/01/2027 sur « L. 223-3 » aurait porté, sur des factures qui
 * partent chez le client, un article qu'une des sources contredit. La seule
 * mention juste DANS TOUTES les lectures est « 293 B » jusqu'au 31/12/2027 —
 * tolérée par chacune. La formule CIBS reste une `hypothese`, repoussée au
 * 01/01/2028 : à revérifier sur Légifrance avant (liste de sortie).
 */
export const MENTIONS_FRANCHISE: readonly {
  readonly depuis: DateISO;
  readonly texte: string;
  readonly statut: 'publie' | 'hypothese';
  readonly source: string;
}[] = [
  {
    depuis: '1970-01-01' as DateISO,
    texte: 'TVA non applicable, article 293 B du CGI.',
    statut: 'publie',
    source: 'CGI, art. 293 B ; impots.gouv.fr (14/10/2026) et service-public F23208 (07/08/2026)'
  },
  {
    depuis: '2028-01-01' as DateISO,
    texte: 'TVA non applicable, article L. 223-3 du code des impositions sur les biens et services (CIBS).',
    statut: 'hypothese',
    source: 'impots.gouv.fr, page micro-entrepreneur et TVA, modifiée le 14/10/2026 (« L. 223-3 ») — '
      + 'service-public F23208 écrit « art. L. 223 et s. » et date la bascule au 01/09/2026 — '
      + 'LégiFiscal (ordonnance n° 2026-671) écrit « L. 233-3 » au 01/01/2027'
  }
];

/** La mention de franchise à porter sur une facture émise ce jour-là. */
export function mentionFranchise(le: DateISO): string {
  let retenue = MENTIONS_FRANCHISE[0]?.texte ?? '';
  for (const m of MENTIONS_FRANCHISE) if (le >= m.depuis) retenue = m.texte;
  return retenue;
}

/**
 * Le nom de l'émetteur suivi de « EI ».
 *
 * Depuis le 15/05/2022, l'entrepreneur individuel fait suivre ou précéder son
 * nom de « entrepreneur individuel » ou « EI » sur ses factures (code de
 * commerce, art. R123-237 ; service-public F23208). Un micro-entrepreneur EST
 * un entrepreneur individuel : la mention se dérive, elle ne se saisit pas.
 * Pas de doublon quand le nom la porte déjà.
 */
export function nomAvecStatut(nom: string): string {
  const n = nom.trim();
  if (n === '' || /(^|[\s,(—-])(EI|E\.I\.|entrepreneur individuel)(?=$|[\s,)—-])/i.test(n)) return n;
  return `${n} EI`;
}

/**
 * Le SIREN tiré d'un SIRET, ou `null` s'il n'est pas lisible.
 *
 * Le SIREN du client est l'une des quatre mentions de la réforme. Il se
 * DÉRIVE du SIRET déjà saisi — deux champs à tenir d'accord finiraient par
 * se contredire — et se contrôle par sa clé de Luhn : un chiffre tapé de
 * travers donnerait sur la facture l'identité d'une autre entreprise.
 */
export function sirenDe(siret: string): string | null {
  const chiffres = siret.replace(/\s/g, '');
  if (!/^\d{14}$/.test(chiffres) && !/^\d{9}$/.test(chiffres)) return null;
  const siren = chiffres.slice(0, 9);
  let somme = 0;
  for (let i = 0; i < 9; i++) {
    let c = Number(siren[8 - i]);
    if (i % 2 === 1) { c *= 2; if (c > 9) c -= 9; }
    somme += c;
  }
  return somme % 10 === 0 ? siren : null;
}


/**
 * Ce qu'on peut rééditer d'une facture déjà émise.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UNE RÉÉDITION PEUT ÉCHOUER, ET POURQUOI C'EST VOULU
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une facture émise n'était plus atteignable : le document n'existait qu'à
 * l'instant de l'émission, dans l'écran de rédaction. Passé cet instant, plus
 * moyen de le revoir, de le renvoyer à un client qui dit ne pas l'avoir reçu,
 * ni d'en garder une copie.
 *
 * Le rééditer demande de retrouver ses LIGNES, et la recette ne les conserve
 * pas — elle porte le total HT et la TVA du document, pas leur détail. On les
 * reconstruit donc à partir de ce qui est su : une désignation, le total HT,
 * et le taux qui relie le HT à la TVA enregistrée.
 *
 * Ce taux ne se devine que s'il est UNIQUE. Une facture qui mêlait 20 % et
 * 10 % donne un rapport intermédiaire qui ne correspond à aucun taux légal :
 * imprimer ce rapport comme s'il était un taux mettrait sur un document
 * comptable un chiffre qui n'a jamais existé — sous le même numéro que
 * l'original, donc indiscernable de lui. On refuse, et on dit pourquoi.
 */
export type ReeditionFacture =
  | {
    readonly cas: 'reeditee';
    readonly facture: Facture;
    /**
     * Vrai quand le document vient des lignes conservées (schéma 20) ; faux
     * quand il se rétablit en une seule désignation. L'écran le dit : une
     * facture d'origine à plusieurs lignes ne se présente pas pareil dans les
     * deux cas.
     */
    readonly lignesConservees: boolean;
  }
  | { readonly cas: 'impossible'; readonly motif: string };

/**
 * Reconstruit le document d'une facture déjà émise.
 *
 * La désignation vient du libellé enregistré, en UNE ligne. C'est la forme
 * réelle de ces factures — « Prestation de juin 2026, 18 j » — et non un
 * appauvrissement : le libellé est écrit à l'émission précisément pour que le
 * client sache six mois plus tard à quoi correspondait le virement.
 */
export function factureDepuisRecette(
  recette: {
    readonly numero: string;
    readonly libelle: string;
    readonly montant: Euros;
    readonly emiseLe: DateISO | null;
    readonly tvaCollectee?: Euros | null;
    /** Les lignes du document émis, depuis le schéma 20 ; `null` avant. */
    readonly lignes?: readonly LigneFacture[] | null;
    /** Figée à l'émission (schéma 22) : réimprimée telle quelle. */
    readonly referenceCommande?: string | null;
  },
  emetteur: Emetteur,
  destinataire: Destinataire
): ReeditionFacture {
  const reference = (recette.referenceCommande ?? '').trim();
  const avecReference = reference === '' ? {} : { referenceCommande: reference };
  if (recette.emiseLe === null) {
    return {
      cas: 'impossible',
      motif: 'Cette écriture ne porte pas de date d’émission : ce n’est pas une facture.'
    };
  }

  const tva = recette.tvaCollectee ?? null;
  if (tva === null) {
    return {
      cas: 'impossible',
      motif: 'La TVA de cette facture n’a pas été conservée. La rééditer '
        + 'obligerait à en supposer une, sur un document qui porte le même '
        + 'numéro que l’original.'
    };
  }

  /*
   * LE RÉGIME D'AUJOURD'HUI N'EST PAS CELUI DU JOUR DE L'ÉMISSION.
   *
   * `totaux` met la TVA à zéro quand l'émetteur est en franchise — c'est
   * juste pour une facture qu'on établit maintenant. Mais une facture émise
   * AVANT le passage en franchise en portait une, et la rééditer sous le
   * régime du jour l'effacerait : le document contredirait l'original tout en
   * portant son numéro.
   *
   * Le régime historique n'est pas conservé, et il ne se devine pas. On
   * refuse plutôt que de choisir entre deux documents dont l'un est faux.
   */
  if (tva !== 0 && emetteur.enFranchise) {
    return {
      cas: 'impossible',
      motif: 'Cette facture porte de la TVA alors que ton entreprise est '
        + 'aujourd’hui en franchise. La rééditer sous le régime actuel '
        + 'effacerait cette TVA, sur un document qui porte le même numéro que '
        + 'l’original.'
    };
  }

  /*
   * LES LIGNES CONSERVÉES FONT LE DOCUMENT.
   *
   * Depuis le schéma 20, la facture garde ses lignes : la réédition les rend
   * telles que le client les a reçues, plusieurs taux compris. Elles doivent
   * pourtant retomber sur le montant et la TVA portés au livre — c'est le livre
   * qui fait foi. Si elles s'en écartent (un bloc retouché à la main, un
   * régime qui a changé depuis), on refuse plutôt que d'imprimer un total qui
   * contredit le registre sous le numéro de l'original.
   */
  const conservees = recette.lignes ?? null;
  if (conservees !== null && conservees.length > 0) {
    const facture: Facture = {
      numero: recette.numero, emiseLe: recette.emiseLe, emetteur, destinataire, lignes: conservees,
      ...avecReference
    };
    const t = totaux(facture);
    if (Math.abs(t.totalHt - recette.montant) >= 0.005 || Math.abs(t.totalTva - tva) >= 0.005) {
      return {
        cas: 'impossible',
        motif: 'Les lignes conservées de cette facture ne retombent pas sur le '
          + 'montant et la TVA portés au livre des recettes. La rééditer '
          + 'imprimerait un total qui contredit le registre.'
      };
    }
    return { cas: 'reeditee', facture, lignesConservees: true };
  }

  // Une écriture d'annulation — HT négatif — ne se réédite pas comme une
  // facture : elle porte le numéro de l'original, et un document « FACTURE »
  // à montant négatif sous ce numéro se confondrait avec lui.
  if (recette.montant < 0) {
    return {
      cas: 'impossible',
      motif: 'C’est une écriture d’annulation : elle ne se réédite pas comme '
        + 'une facture, sous le numéro de celle qu’elle annule.'
    };
  }

  // Le taux se lit dans le rapport HT / TVA (`bareme/tva`).
  const taux = tauxReconnu(recette.montant, tva);
  if (taux === null) {
    return {
      cas: 'impossible',
      motif: 'Cette facture mêlait plusieurs taux de TVA, et leur détail n’a '
        + 'pas été conservé. Le rapport entre son total et sa TVA ne '
        + 'correspond à aucun taux légal.'
    };
  }

  return {
    cas: 'reeditee',
    lignesConservees: false,
    facture: {
      numero: recette.numero,
      emiseLe: recette.emiseLe,
      emetteur,
      destinataire,
      ...avecReference,
      lignes: [{
        designation: recette.libelle,
        // Une quantité de 1 au prix du total : le détail « 18 j × 430 € »
        // n'est pas conservé, et le fabriquer par division donnerait un prix
        // unitaire arrondi dont le produit ne retomberait pas sur le total.
        quantite: 1,
        prixUnitaireHt: recette.montant,
        tauxTva: taux as Ratio
      }]
    }
  };
}

/**
 * Les lignes à conserver au livre, à l'émission.
 *
 * Celles que le document imprime ET celles qui pèsent dans son total : une
 * ligne chiffrée sans désignation n'est pas imprimée mais compte dans le
 * montant, et la laisser de côté ferait refuser la réédition pour un écart.
 *
 * Le taux conservé est celui que le document APPLIQUE : zéro en franchise ou
 * en autoliquidation, quel que soit le taux saisi sur la ligne. Le régime peut
 * changer ensuite ; la facture, elle, a été émise sous celui du jour.
 */
export function lignesAConserver(facture: Facture): readonly LigneFacture[] {
  const sansTva = regimeDeLaFacture(facture.emetteur, facture.destinataire) !== 'tva_francaise';
  return facture.lignes
    .filter((l) => l.designation.trim() !== '' || l.quantite * l.prixUnitaireHt !== 0)
    .map((l) => ({
      designation: l.designation,
      quantite: l.quantite,
      prixUnitaireHt: l.prixUnitaireHt,
      tauxTva: sansTva ? ratio(0) : l.tauxTva
    }));
}


/* ── Totaux ────────────────────────────────────────────────────────────── */

export interface TotauxFacture {
  readonly totalHt: Euros;
  readonly totalTva: Euros;
  readonly totalTtc: Euros;
  /** Détail par taux : une facture peut mêler plusieurs taux de TVA. */
  readonly parTaux: readonly { readonly taux: Ratio; readonly base: Euros; readonly tva: Euros }[];
  readonly echeanceLe: DateISO;
}

/**
 * Régime de TVA applicable à CETTE facture.
 *
 * Trois cas, et non deux : la franchise en base et l'autoliquidation aboutissent
 * toutes deux à une facture sans TVA, mais pour des raisons différentes et avec
 * des mentions différentes. Les confondre ferait porter la mauvaise mention.
 */
export type RegimeFacture = 'franchise' | 'autoliquidation_ue' | 'tva_francaise';

export function regimeDeLaFacture(
  emetteur: Emetteur,
  destinataire: Destinataire
): RegimeFacture {
  const pays = destinataire.pays.trim().toUpperCase();
  const horsFrance = pays !== '' && pays !== 'FR';

  // L'autoliquidation l'emporte sur la franchise : une prestation à un
  // assujetti d'un autre État membre sort du champ de la TVA française quel
  // que soit le régime du prestataire, et sa mention est différente.
  if (horsFrance && estDansLUe(pays) && destinataire.tvaIntracom.trim() !== '') {
    return 'autoliquidation_ue';
  }
  return emetteur.enFranchise ? 'franchise' : 'tva_francaise';
}

/**
 * Les totaux d'une facture.
 *
 * La TVA est calculée par taux et arrondie au centime **par groupe de taux**,
 * pas ligne par ligne : arrondir chaque ligne puis sommer produit des écarts
 * d'un ou deux centimes avec le total attendu par le client, et ces écarts
 * font perdre plus de temps en réclamations qu'ils n'en font gagner.
 */
/**
 * Le document d'un AVOIR qui a son numéro (lot 73) : les lignes de la facture
 * annulée, au signe opposé, sous le numéro et la date de l'avoir, avec le
 * renvoi à la facture annulée.
 *
 * Les lignes viennent de la facture d'origine, rééditée par la même fonction
 * que son propre document : l'avoir ne peut pas dire autre chose qu'elle. Puis
 * le livre fait foi, comme pour une facture — si les lignes opposées ne
 * retombent pas sur le montant et la TVA de l'avoir, on refuse plutôt que
 * d'imprimer un avoir qui contredit le registre.
 */
export function avoirDepuisRecettes(
  avoir: {
    readonly numero: string;
    readonly montant: Euros;
    readonly emiseLe: DateISO | null;
    readonly tvaCollectee?: Euros | null;
  },
  origine: Parameters<typeof factureDepuisRecette>[0],
  emetteur: Emetteur,
  destinataire: Destinataire
): ReeditionFacture {
  if (avoir.emiseLe === null || origine.emiseLe === null) {
    return { cas: 'impossible', motif: 'Cet avoir ou la facture qu’il annule ne porte pas de date d’émission.' };
  }
  const base = factureDepuisRecette(origine, emetteur, destinataire);
  if (base.cas === 'impossible') {
    return { cas: 'impossible', motif: `L’avoir reprend les lignes de la facture ${origine.numero}, qui ne se réédite pas. ${base.motif}` };
  }
  const facture: Facture = {
    ...base.facture,
    numero: avoir.numero,
    emiseLe: avoir.emiseLe,
    lignes: base.facture.lignes.map((l) => ({ ...l, quantite: -l.quantite })),
    annule: { numero: origine.numero, emiseLe: origine.emiseLe }
  };
  const t = totaux(facture);
  const tva = avoir.tvaCollectee ?? 0;
  if (Math.abs(t.totalHt - avoir.montant) >= 0.005 || Math.abs(t.totalTva - tva) >= 0.005) {
    return {
      cas: 'impossible',
      motif: 'Les lignes de la facture annulée ne retombent pas sur le montant et la TVA de l’avoir '
        + 'portés au livre des recettes. Le rééditer imprimerait un total qui contredit le registre.'
    };
  }
  return { cas: 'reeditee', facture, lignesConservees: base.lignesConservees };
}

export function totaux(facture: Facture): TotauxFacture {
  const regime = regimeDeLaFacture(facture.emetteur, facture.destinataire);
  const sansTva = regime !== 'tva_francaise';

  const bases = new Map<number, number>();
  let totalHt = 0;

  for (const ligne of facture.lignes) {
    const montant = ligne.quantite * ligne.prixUnitaireHt;
    totalHt += montant;
    const taux = sansTva ? 0 : ligne.tauxTva;
    bases.set(taux, (bases.get(taux) ?? 0) + montant);
  }

  const parTaux = [...bases.entries()]
    .filter(([taux]) => taux > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([taux, base]) => ({
      taux: ratio(taux),
      base: euros(base),
      tva: euros(base * taux)
    }));

  const totalTva = parTaux.reduce<number>((s, g) => s + g.tva, 0);

  return {
    totalHt: euros(totalHt),
    totalTva: euros(totalTva),
    totalTtc: euros(totalHt + totalTva),
    parTaux,
    echeanceLe: echeanceDe(facture.emiseLe, facture.destinataire.delaiPaiement)
  };
}

/* ── Mentions obligatoires ─────────────────────────────────────────────── */

export type MentionManquante =
  | 'numero'
  | 'date_emission'
  | 'identite_emetteur'
  | 'siret_emetteur'
  | 'adresse_emetteur'
  | 'identite_destinataire'
  | 'adresse_destinataire'
  | 'designation'
  | 'montant'
  | 'tva_intracom_emetteur'
  | 'tva_intracom_destinataire'
  | 'siren_destinataire';

export interface Manque {
  readonly mention: MentionManquante;
  readonly message: string;
}

/** Jusqu'à ce total hors taxes, le numéro de TVA de l'émetteur est facultatif. */
const SEUIL_NUMERO_TVA = 150;

/**
 * Ce qui manque à la facture pour être régulière.
 *
 * Le contrôle porte sur les mentions dont l'absence est sanctionnée, pas sur
 * la mise en forme. Il vaut mieux refuser d'émettre que produire un document
 * qu'un client pourra contester : une facture irrégulière ne se corrige pas,
 * elle s'annule par un avoir et se réémet sous un nouveau numéro.
 */
export function mentionsManquantes(facture: Facture): readonly Manque[] {
  const manques: Manque[] = [];
  const { emetteur, destinataire } = facture;
  const regime = regimeDeLaFacture(emetteur, destinataire);

  const exiger = (
    present: boolean, mention: MentionManquante, message: string
  ): void => { if (!present) manques.push({ mention, message }); };

  exiger(facture.numero.trim() !== '', 'numero',
    'Numéro de facture absent. Il doit suivre une séquence continue, sans trou : '
    + 'un numéro manquant se lit en contrôle comme une facture retirée.');
  exiger(/^\d{4}-\d{2}-\d{2}$/.test(facture.emiseLe), 'date_emission',
    'Date d’émission absente ou invalide.');

  exiger(emetteur.nom.trim() !== '', 'identite_emetteur',
    'Ton nom ou ta dénomination est absent. À renseigner dans Réglages → Identité.');
  exiger(emetteur.siret.trim() !== '', 'siret_emetteur',
    'Ton SIRET est absent. À renseigner dans Réglages → Identité.');
  exiger(
    emetteur.adresse.trim() !== '' || emetteur.ville.trim() !== '',
    'adresse_emetteur',
    'Ton adresse est absente. À renseigner dans Réglages → Identité.'
  );

  exiger(destinataire.nom.trim() !== '', 'identite_destinataire',
    'Le nom du client est absent.');
  exiger(destinataire.adresse.trim() !== '', 'adresse_destinataire',
    'L’adresse du client est absente : elle est obligatoire sur la facture.');
  // Un SIRET saisi mais illisible : la facture porterait l'identité d'une
  // autre entreprise. Absent, il n'est pas exigé ici — un particulier ou un
  // client étranger n'en a pas.
  exiger(destinataire.siret.trim() === '' || sirenDe(destinataire.siret) !== null, 'siren_destinataire',
    'Le SIRET du client est invalide (sa clé de contrôle ne correspond pas) : '
    + 'corrige-le dans Activité → Clients.');

  const lignesUtiles = facture.lignes.filter((l) => l.designation.trim() !== '');
  exiger(lignesUtiles.length > 0, 'designation',
    'Aucune ligne désignée. La nature de la prestation doit être décrite.');
  exiger(
    facture.lignes.some((l) => l.quantite * l.prixUnitaireHt > 0),
    'montant',
    'Le montant est nul : une facture doit porter un montant.'
  );

  // Une prestation intracommunautaire suppose que les deux parties aient un
  // numéro de TVA : sans celui de l'émetteur, l'autoliquidation ne peut pas
  // être invoquée ; sans celui du client, elle ne peut pas être justifiée.
  if (regime === 'autoliquidation_ue') {
    exiger(emetteur.tvaIntracom.trim() !== '', 'tva_intracom_emetteur',
      'Ton numéro de TVA intracommunautaire est absent : il est obligatoire pour '
      + 'facturer un client assujetti d’un autre État membre, y compris en '
      + 'franchise en base.');
    exiger(destinataire.tvaIntracom.trim() !== '', 'tva_intracom_destinataire',
      'Le numéro de TVA du client est absent : sans lui, l’autoliquidation ne peut '
      + 'pas être justifiée et la facture devrait porter la TVA française.');
  }
  // Une facture qui collecte de la TVA porte le numéro de celui qui la collecte.
  // Seule l'autoliquidation le réclamait : en France, la facture d'un assujetti
  // partait sans, et sans que rien ne le dise. Facultatif jusqu'à 150 € HT
  // (annexe II du CGI, art. 242 nonies A ; service-public, F31808). En valeur
  // absolue : un avoir est négatif, et porte les mêmes mentions.
  if (regime === 'tva_francaise' && Math.abs(totaux(facture).totalHt) > SEUIL_NUMERO_TVA) {
    exiger(emetteur.tvaIntracom.trim() !== '', 'tva_intracom_emetteur',
      'Ton numéro de TVA est absent : il est obligatoire sur une facture avec TVA de plus de 150 € HT. '
      + 'À renseigner dans Réglages → TVA.');
  }

  return manques;
}

/** Amende encourue au titre des mentions manquantes, plafonnée. */
export function amendeMentions(
  manques: readonly Manque[],
  totalHt: Euros
): Euros {
  const brute = manques.length * AMENDE_PAR_MENTION.valeur;
  const plafond = totalHt * AMENDE_PAR_MENTION.plafondPartDuMontant;
  return euros(Math.min(brute, plafond));
}

/* ── Mentions à porter ─────────────────────────────────────────────────── */

/**
 * Les mentions que la facture doit AFFICHER, selon le régime.
 *
 * Rendues comme des textes prêts à imprimer : les composer dans l'écran
 * ferait dépendre une obligation légale de la mise en page, et un changement
 * de gabarit pourrait en faire disparaître une.
 */
export function mentionsAPorter(facture: Facture): readonly string[] {
  const mentions = mentionsDuRegime(
    regimeDeLaFacture(facture.emetteur, facture.destinataire),
    facture.emiseLe,
    facture.emetteur.optionTvaDebits === true
  );
  /* Un avoir ne se paie pas : il rend. Les pénalités de retard et l'escompte
     portent sur un paiement que le client DOIT ; sur un avoir, elles
     annonceraient des pénalités dues à soi-même (lot 73). Le régime de TVA et
     la nature des opérations restent : ils qualifient l'opération annulée. */
  return facture.annule === undefined ? mentions : mentions.filter((m) => !MENTIONS_DU_PAIEMENT.some((d) => m.startsWith(d)));
}

/** Le début des mentions qui portent sur le paiement d'une somme due. */
const MENTIONS_DU_PAIEMENT = ['En cas de retard de paiement', 'Escompte pour paiement anticipé'] as const;

/**
 * Le jour où la mention des pénalités a cessé de dire « taux d'intérêt légal
 * majoré » pour écrire le taux.
 *
 * « Légal majoré » ne désigne aucun taux : majoré de combien ? La facture doit
 * porter LE taux (code de commerce, L441-9 I), et le taux par défaut est celui
 * de refinancement de la BCE majoré de 10 points (L441-10 II) — trois fois le
 * taux légal n'en est que le plancher conventionnel. Une mise en demeure qui
 * réclamerait des pénalités sur un taux que la facture ne dit pas se
 * discuterait.
 *
 * Daté, et non remplacé : une facture émise avant se réédite avec le libellé
 * qu'elle portait. La rééditer avec le nouveau ferait circuler, sous un même
 * numéro, deux documents qui ne disent pas la même chose.
 */
export const TAUX_DES_PENALITES_ECRIT_LE = '2026-12-06' as DateISO;

/**
 * Les mentions d'un régime, sans facture.
 *
 * Les Réglages les montrent avant toute facture : « posées d'office » ne
 * disait pas lesquelles, et l'on ne pouvait vérifier la mention de franchise
 * qu'en émettant une facture. Même fonction que l'impression — un texte
 * recopié dans l'écran finirait par différer de celui qui part chez le client.
 */
export function mentionsDuRegime(
  regime: RegimeFacture, le: DateISO, optionTvaDebits = false
): readonly string[] {
  const mentions: string[] = [];

  if (regime === 'franchise') {
    mentions.push(mentionFranchise(le));
  }
  // Une des quatre mentions de la réforme. L'option n'a de sens que sur une
  // facture qui porte de la TVA française : sans TVA, elle ne règle rien.
  if (regime === 'tva_francaise' && optionTvaDebits) {
    mentions.push('Option pour le paiement de la taxe d’après les débits.');
  }
  if (regime === 'autoliquidation_ue') {
    mentions.push(
      'Autoliquidation — TVA due par le preneur, article 283-2 du CGI. '
      + 'Prestation de services intracommunautaire.'
    );
  }

  // Dues de plein droit entre professionnels, mais réclamables seulement si la
  // facture les annonce. Le libellé d'avant reste celui des factures d'avant :
  // voir `TAUX_DES_PENALITES_ECRIT_LE`.
  mentions.push(
    'En cas de retard de paiement, des pénalités sont dues '
    + (le < TAUX_DES_PENALITES_ECRIT_LE
      ? 'au taux d’intérêt légal majoré'
      : 'au taux de refinancement le plus récent de la Banque centrale européenne, '
        + 'majoré de 10 points de pourcentage')
    + ', ainsi qu’une indemnité forfaitaire de '
    + `${INDEMNITE_RECOUVREMENT.valeur} € pour frais de recouvrement `
    + '(articles L441-10 et L441-11 du code de commerce).'
  );
  // Obligatoire même sans escompte (code de commerce, art. L441-9) : son
  // absence est la mention la plus souvent relevée sur une facture d'indépendant.
  mentions.push('Escompte pour paiement anticipé : néant.');
  /* La nature des opérations, autre mention de la réforme (biens, services,
     ou les deux). Un micro-BNC ne vend que des services : elle se dérive, et
     s'imprime dès maintenant — l'écrire avant qu'elle soit exigée ne coûte
     rien, l'oublier ensuite ferait rejeter la facture. L'adresse de livraison,
     quatrième mention, ne vise que les livraisons de BIENS : sans objet ici. */
  mentions.push('Nature des opérations : prestations de services.');

  return mentions;
}

/** Contrôle d'intégrité, agrégé par `bareme/index`. */
export function verifierIntegriteFacture(): readonly string[] {
  const ecarts: string[] = [];
  if (INDEMNITE_RECOUVREMENT.valeur <= 0) {
    ecarts.push('facture : l’indemnité de recouvrement doit être positive.');
  }
  if (AMENDE_PAR_MENTION.valeur <= 0) {
    ecarts.push('facture : l’amende par mention doit être positive.');
  }
  if (AMENDE_PAR_MENTION.plafondPartDuMontant <= 0
    || AMENDE_PAR_MENTION.plafondPartDuMontant > 1) {
    ecarts.push('facture : le plafond d’amende doit être une part entre 0 et 1.');
  }
  return ecarts;
}
