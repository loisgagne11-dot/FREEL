/**
 * Sélecteurs de l'écran Facturer.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN MODULE À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Même motif que `selecteurs.activite.ts` : le Pilote puise `etatPilote` dans
 * `selecteurs.ts`, donc l'empaqueteur emporte ce fichier ENTIER dans le lot de
 * premier rendu. Les mentions obligatoires, le calcul d'amende et la
 * numérotation n'y ont rien à faire — ils ne servent qu'à un écran chargé à la
 * demande, et le premier rendu les téléchargeait pour rien.
 *
 * La règle qui en découle : un sélecteur qui ne sert qu'à un écran différé
 * vit dans le module de cet écran. Sinon le budget d'entrée grossit à chaque
 * ajout, et on finit par relever le plafond — ce qui revient à ne plus rien
 * mesurer.
 */

import {
  type Destinataire, type Emetteur, type Facture, type Manque,
  type ReeditionFacture, type RegimeFacture, type TotauxFacture,
  amendeMentions, avoirDepuisRecettes, factureDepuisRecette, mentionsAPorter, mentionsManquantes,
  regimeDeLaFacture, totaux
} from '../domain/calculs/facture';
import { prochainNumero } from '../domain/calculs/numerotation';
import { emiseParFreel, moisFactureDe } from '../domain/calculs/emission';
import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import type { Client, Faits } from './schema';
import { dateDuJour, debutTvaEffectif } from './selecteurs';

/**
 * L'émetteur, tel qu'il doit figurer sur une facture.
 *
 * `moisPrestation` : le mois que la facture couvre. C'est LUI qui décide si
 * elle porte la TVA, pas le jour où on la rédige (lot 69) : la facture de
 * novembre émise le 5 décembre, après un dépassement en décembre, partait
 * avec 20 % — et la TVA portée sur une facture est due du seul fait de sa
 * mention (CGI 283-3). Un document client faux et une dette créée. Sans
 * mois (réglages, aperçu), le mois du jour.
 */
export function emetteurDe(faits: Faits, maintenant: Date = new Date(), moisPrestation: Mois | null = null): Emetteur {
  const e = faits.entreprise;
  const debutTva = debutTvaEffectif(faits);
  return {
    nom: e.nom,
    siret: e.siret,
    adresse: e.adresse,
    codePostal: e.codePostal,
    ville: e.ville,
    tvaIntracom: e.tvaIntracom,
    // La même source que la TVA déductible des dépenses : l'option saisie ou
    // le franchissement des seuils. Au franchissement, les factures portent la
    // TVA d'elles-mêmes — ce que promet le handoff.
    enFranchise: debutTva === null || (moisPrestation ?? dateDuJour(maintenant).slice(0, 7)) < debutTva,
    // Ils existaient au schéma et n'atteignaient jamais le document : la
    // facture partait sans dire où payer.
    optionTvaDebits: e.optionTvaDebits,
    iban: e.iban,
    bic: e.bic
  };
}

/** Un client du carnet, tel qu'il doit figurer sur une facture. */
export function destinataireDe(client: Client): Destinataire {
  return {
    nom: client.nom,
    adresse: client.adresse,
    siret: client.siret,
    pays: client.pays,
    tvaIntracom: client.tvaIntracom,
    delaiPaiement: client.delaiPaiement
  };
}

/**
 * Le document d'une facture DÉJÀ ÉMISE, retrouvé depuis les faits.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE FACTURE ÉMISE N'AVAIT AUCUN CHEMIN DE RETOUR
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le document n'existait qu'à l'instant de l'émission, dans l'écran de
 * rédaction. Passé cet instant : plus moyen de le revoir, ni de le renvoyer à
 * un client qui dit ne pas l'avoir reçu — la réponse la plus courante à une
 * relance — ni même d'en garder une copie.
 *
 * Rien n'est stocké de plus pour autant : le document se RECONSTRUIT depuis la
 * recette, l'entreprise et le carnet. C'est la même règle que le brouillon du
 * mois — ce qui se dérive ne se persiste pas, sous peine de diverger de sa
 * source à la première correction.
 *
 * Le client vient du CARNET, par son nom. Une facture émise à un client
 * absent du carnet ne peut pas être rééditée : son adresse est une mention
 * obligatoire, et l'inventer produirait un document irrégulier sous un numéro
 * déjà utilisé.
 */
export function reediterFacture(faits: Faits, numero: string): ReeditionFacture {
  const recette = faits.recettes.find((r) => r.numero === numero);
  if (recette === undefined) {
    return { cas: 'impossible', motif: 'Aucune facture ne porte ce numéro.' };
  }
  /* Une facture de Tiime n'a pas de document FREEL : le reconstruire produirait,
     sous son numéro, un papier que le client n'a jamais reçu. L'adresse
     `#/facture/<numéro>` se colle à la main ; le bouton seul ne suffit pas. */
  if (!emiseParFreel(recette)) {
    return {
      cas: 'impossible',
      motif: 'Elle a été émise dans ton logiciel de facturation : FREEL n’en produit pas le document. '
        + 'Sa pièce jointe s’ouvre depuis Factures.'
    };
  }

  const client = faits.clients.find((c) => c.nom === recette.clientNom);
  if (client === undefined) {
    return {
      cas: 'impossible',
      motif: `« ${recette.clientNom || 'Client non renseigné'} » n’est pas dans `
        + 'ton carnet. Son adresse est une mention obligatoire de la facture, '
        + 'et elle ne s’invente pas. Ajoute-le pour pouvoir rééditer.'
    };
  }

  /* Un avoir qui a son numéro (lot 73) se réédite comme un avoir : les lignes
     de la facture annulée, au signe opposé, et le renvoi à celle-ci. Un avoir
     d'avant recopiait le numéro de la facture : il ne se trouve pas ici, la
     facture passe la première, et `factureDepuisRecette` refuse le négatif. */
  if (typeof recette.annuleEcriture === 'string') {
    const origine = faits.recettes.find((r) => r.id === recette.annuleEcriture);
    if (origine === undefined) {
      return { cas: 'impossible', motif: 'La facture que cet avoir annule n’est plus dans ton livre.' };
    }
    /* Le régime de TVA de l'avoir est celui de la facture qu'il corrige. Pris
       au mois de l'avoir, une franchise perdue entre les deux ajouterait une
       TVA que la facture n'a jamais portée — et que l'avoir ne peut pas rendre. */
    const emetteurDeLaFacture = emetteurDe(faits, new Date(), moisFactureDe(origine));
    return avoirDepuisRecettes(recette, origine, emetteurDeLaFacture, destinataireDe(client));
  }
  return factureDepuisRecette(recette, emetteurDe(faits, new Date(), moisFactureDe(recette)), destinataireDe(client));
}

export interface EtatFacture {
  readonly facture: Facture;
  readonly totaux: TotauxFacture;
  readonly manques: readonly Manque[];
  readonly mentions: readonly string[];
  readonly amendeEncourue: Euros;
  readonly regime: RegimeFacture;
}

/**
 * L'état d'une facture en cours de rédaction.
 *
 * Recalculé à chaque frappe : les mentions manquantes doivent se voir pendant
 * la saisie, pas au moment d'émettre. Découvrir qu'il manque l'adresse du
 * client après avoir tout rempli fait perdre la saisie.
 */
export function etatFacture(facture: Facture): EtatFacture {
  const t = totaux(facture);
  const manques = mentionsManquantes(facture);
  return {
    facture,
    totaux: t,
    manques,
    mentions: mentionsAPorter(facture),
    amendeEncourue: amendeMentions(manques, t.totalHt),
    regime: regimeDeLaFacture(facture.emetteur, facture.destinataire)
  };
}

/**
 * Le numéro que portera la facture émise à `emiseLe` — la suite du livre,
 * dans sa forme. Le document montré et l'écriture inscrite le lisent avec les
 * MÊMES entrées : l'un daté autrement que l'autre, le PDF et le livre
 * porteraient deux numéros pour une facture. `refuse` quand le livre a des
 * numéros que FREEL ne sait pas continuer.
 */
export function numeroSuivant(
  faits: Faits,
  facture: { readonly emiseLe: DateISO; readonly moisFacture?: Mois | null }
): Resolution<string> {
  return prochainNumero(faits.recettes, facture);
}

/* La facture du mois, avant qu'elle existe, vit dans `selecteurs.brouillon` :
   « À faire » la lit au démarrage du Pilote, et ce module-ci emporte les
   mentions et la réédition. Réexportée pour ses lecteurs d'avant. */
export { brouillonsDeFacture } from './selecteurs.brouillon';
