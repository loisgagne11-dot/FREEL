/**
 * Écrire au livre des recettes : l'annulation. Le numéro suivant vit dans
 * `numerotation.ts`, avec le seul analyseur des numéros.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CES DEUX FONCTIONS ONT QUITTÉ `livreRecettes.ts`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le magasin des faits les appelle — donc l'empaqueteur emportait
 * `livreRecettes.ts` ENTIER dans le lot de premier rendu : trois kilo-octets
 * de contrôle de conformité que l'écran d'accueil ne peut pas exécuter, et
 * dont il n'affiche rien. Le budget d'entrée l'a signalé en dépassant, comme
 * les fois précédentes ; relever le seuil aurait masqué la cause.
 *
 * La coupure n'est pas seulement technique, et c'est ce qui la rend tenable :
 * ce module PRODUIT une écriture, `livreRecettes.ts` VÉRIFIE le registre. Le
 * second est appelé par un écran qu'on ouvre, le premier par une saisie.
 *
 * Le type `EcritureRecette` reste défini là-bas et n'est importé ici qu'en
 * `import type` : un type disparaît à la compilation, il ne recrée donc pas
 * la dépendance qu'on vient de couper.
 */

import { type DateISO, euros } from '../types';
import type { EcritureRecette } from './livreRecettes';

/**
 * L'écriture qui annule une recette.
 *
 * Le montant est l'opposé, la référence renvoie à l'originale, et la date
 * d'encaissement est celle de la correction — pas celle de l'écriture annulée.
 * Antidater l'annulation ferait disparaître la recette de la période où elle
 * avait été déclarée.
 *
 * `numero` : le numéro de l'AVOIR, pris dans la suite (lot 73). Avec lui,
 * l'avoir est un document à part entière — son numéro, émis aujourd'hui. Il
 * recopiait celui de la facture et sa date : deux pièces sous un numéro, et
 * un avoir daté d'avant sa propre décision. Sans lui (`undefined`), c'est
 * l'avoir d'une facture émise dans un autre logiciel : ce logiciel numérote
 * le document, FREEL n'inscrit qu'un renvoi à la facture annulée.
 */
export function ecritureDAnnulation(
  origine: EcritureRecette,
  aujourdhui: DateISO,
  identifiant: string,
  numero?: string
): EcritureRecette {
  return {
    id: identifiant,
    clientNom: origine.clientNom,
    libelle: `Annulation — ${origine.libelle}`,
    montant: euros(-origine.montant),
    // La TVA s'annule avec le montant, au signe opposé. Sans elle, l'avoir
    // n'annulait que le hors-taxe : la TVA de la facture annulée restait
    // « collectée », et le dossier du trimestre de l'avoir ne portait pas la
    // régularisation. Inconnue (`null`), elle reste inconnue.
    ...(origine.tvaCollectee === undefined ? {} : {
      tvaCollectee: origine.tvaCollectee === null ? null : euros(-origine.tvaCollectee)
    }),
    // La TVA à ta charge suit l'avoir : sans elle, il annulait le reçu en
    // hors taxes face à une facture dont le hors-taxes était réduit (lot 69 bis).
    ...(origine.tvaEnDedans == null ? {} : { tvaEnDedans: origine.tvaEnDedans }),
    // Une exonération suit l'avoir : sans elle, il baissait seul le cumul des
    // seuils de TVA, dont la facture exonérée est absente (lot 107).
    ...(origine.tvaNonDue == null ? {} : { tvaNonDue: origine.tvaNonDue }),
    emiseLe: numero === undefined ? origine.emiseLe : aujourdhui,
    encaisseeLe: aujourdhui,
    modeReglement: origine.modeReglement,
    numero: numero ?? origine.numero,
    annuleEcriture: origine.id,
    // L'avoir d'une facture de Tiime vient de Tiime : FREEL n'en inscrit que
    // l'écriture, et ne proposera pas plus de le rééditer que la facture.
    ...(origine.emisePar === 'externe' ? { emisePar: 'externe' as const } : {})
  };
}
