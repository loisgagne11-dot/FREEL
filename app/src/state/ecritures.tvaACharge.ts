/**
 * Le geste « TVA à ta charge » (lot 69 bis) : fixer, puis défaire, la TVA
 * prise en dedans du prix reçu d'une prestation d'après le passage encaissée
 * sans TVA. Planche `docs/design/direction/tva-a-ta-charge.html`, validée le
 * 11/12 : le document envoyé ne bouge pas, et la correction vaut au mois
 * d'encaissement d'origine.
 *
 * Module à part : seul le panneau du geste, chargé à la demande, l'appelle ;
 * l'entrée est à quelques centaines d'octets de son budget.
 */

import { type DateISO, euros } from '../domain/types';
import { TAUX_TVA_NORMAL } from '../domain/bareme/tva';
import type { Faits } from './schema';
import { ecrireFaits, useFaits } from './store';
import { dateDuJour, tvaDueNonPortee } from './selecteurs';

const avec = (f: Faits, id: string, modifier: (r: Faits['recettes'][number]) => Faits['recettes'][number]): Faits =>
  ({ ...f, recettes: f.recettes.map((r) => (r.id === id ? modifier(r) : r)) });

/**
 * Fixe la TVA à ta charge. Refusé hors du cas exact que le prédicat commun
 * désigne : sur une facture qui porte sa TVA, ou d'avant le passage, la
 * prendre en dedans ferait payer deux fois la taxe, ou une taxe non due.
 */
export function fixerTvaACharge(id: string, le: DateISO = dateDuJour()): string | null {
  const actuel = useFaits.getState().faits;
  const r = actuel.recettes.find((x) => x.id === id);
  if (r === undefined) return 'Facture introuvable.';
  if (r.encaisseeLe === null) {
    return 'Cette facture n’est pas encaissée : la TVA à ta charge se prend sur ce que tu as reçu.';
  }
  if (!tvaDueNonPortee(actuel)(r)) {
    return 'Cette facture ne doit pas de TVA à ta charge : elle porte sa TVA, ou sa prestation précède ton passage, '
      + 'ou son client n’est pas en France, ou elle est annulée.';
  }
  ecrireFaits(avec(actuel, id, (x) => ({ ...x, tvaEnDedans: { taux: TAUX_TVA_NORMAL.taux, le } })));
  return null;
}

/**
 * L'autre réponse à la même question : la facture portait bien sa TVA, FREEL ne
 * la connaissait pas (reprise de l'ancienne version, qui l'avait perdue).
 *
 * Le hors-taxes ne bouge pas, la TVA s'y ajoute. Sans cette issue, seule la TVA
 * « à ta charge » s'offrait, et elle retirait 2 000 € de chiffre d'affaires à
 * une facture de 12 000 € HT que le client avait payée 14 400 €.
 *
 * Refusée sur une TVA à zéro : celle-là est connue, le document dit « sans TVA ».
 */
export function renseignerTvaPortee(id: string): string | null {
  const actuel = useFaits.getState().faits;
  const r = actuel.recettes.find((x) => x.id === id);
  if (r === undefined) return 'Facture introuvable.';
  if (r.tvaCollectee != null || !tvaDueNonPortee(actuel)(r)) {
    return 'La TVA de cette facture est déjà connue, ou elle n’en doit pas.';
  }
  const tvaCollectee = euros(Math.round(r.montant * TAUX_TVA_NORMAL.taux * 100) / 100);
  ecrireFaits(avec(actuel, id, (x) => ({ ...x, tvaCollectee })));
  return null;
}

/** Défait le geste : la recette redevient exactement ce qu'elle était. */
export function defaireTvaACharge(id: string): string | null {
  const actuel = useFaits.getState().faits;
  const r = actuel.recettes.find((x) => x.id === id);
  if (r === undefined || r.tvaEnDedans == null) return 'Aucune TVA à ta charge n’est fixée sur cette facture.';
  if (actuel.recettes.some((x) => x.annuleEcriture === id)) {
    return 'Cette facture est annulée par un avoir qui reprend sa TVA à ta charge : défaire l’une sans l’autre '
      + 'laisserait une TVA sans recette.';
  }
  ecrireFaits(avec(actuel, id, ({ tvaEnDedans: _, ...reste }) => reste));
  return null;
}
