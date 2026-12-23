import { TAUX_TVA_NORMAL } from '../bareme/tva';
import { type Euros, type Ratio, euros, ratio } from '../types';
import { BILLET, DEPLACEMENT_A_PRECISER, REPAS } from './depenses.categories';
import type { ContexteDepenses, Depense, TvaDepense } from './depenses';

/*
 * Isolées de `depenses.ts` pour le paquet d'entrée : la provision de TVA,
 * calculée au premier rendu, retranche la TVA déductible des dépenses payées
 * (lot 4). Importer la règle depuis `depenses.ts` y tirait tout le module —
 * résumés, rapprochement, libellés des motifs — qu'aucun écran du premier
 * rendu n'emploie. Une seule règle de déductibilité, deux lecteurs.
 */

/** Part de TVA contenue dans un montant TTC. */
export function tvaContenue(montantTtc: Euros, taux: Ratio): Euros {
  if (taux <= 0) return euros(0);
  return euros(montantTtc - montantTtc / (1 + taux));
}

/**
 * Le taux moyen d'un ticket, depuis le montant de TVA qui y est imprimé.
 *
 * Un restaurant mêle 10 % et 20 % (l'alcool) : le ticket donne la TVA totale,
 * pas le taux moyen, et demander la division à l'utilisateur, c'était un
 * calcul de tête à chaque addition. `null` quand la TVA dépasse ce que 20 %
 * donneraient, au centime près : le total ou la TVA a été mal recopié.
 */
export function tauxDepuisTva(montantTtc: Euros, tva: Euros): Ratio | null {
  if (tva < 0 || tva > tvaContenue(montantTtc, TAUX_TVA_NORMAL.taux) + 0.01) return null;
  return ratio(tva / (montantTtc - tva));
}

/**
 * TVA d'une dépense : ce qui est récupérable, ce qui ne l'est pas et pourquoi,
 * et ce qui doit être autoliquidé.
 *
 * L'ordre des conditions n'est pas indifférent. Le régime est vérifié en
 * premier parce qu'il rend la question sans objet : en franchise, l'absence de
 * justificatif n'est pas le motif de non-récupération, et l'annoncer ainsi
 * enverrait l'utilisateur chercher une pièce qui ne changerait rien.
 */
export function tvaDeDepense(depense: Depense, contexte: ContexteDepenses): TvaDepense {
  const brute = tvaContenue(depense.montantTtc, depense.tauxTva);

  // Achat hors de France : l'acheteur autoliquide. En franchise, la TVA est
  // due ET non déductible — double effet que l'ancienne application ignorait.
  // Le prestataire facture HORS TAXE : la TVA due est base × 20 % (art. 283-2
  // CGI), pas la part « contenue » dans un TTC. Extraire 20 % d'un montant
  // pris pour un TTC donnait 1/6 au lieu de 1/5 : 16,67 € pour 100 € facturés,
  // 20 € dus. Sources : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051214570
  // et https://www.impots.gouv.fr/professionnel/questions/je-suis-micro-entrepreneur-ou-la-tete-dune-micro-entreprise-ai-je-des
  // (vérifiées le 2026-11-07).
  // Le régime n'y change rien : le prestataire étranger ne sait pas si
  // l'acheteur est redevable, il facture hors taxe dans les deux cas. Chez un
  // redevable, 71,98 € facturés donnaient 12,00 € à déclarer au lieu de 14,40 €,
  // sur la ligne A3 comme sur la ligne 20 (« Prestations entre assujettis »,
  // impots.gouv.fr, vérifié le 2026-12-22).
  // Un billet pris à l'étranger n'entre pas ici : le transport de voyageurs se
  // taxe là où il s'effectue (art. 259 A, 4° CGI), pas chez l'acheteur.
  // Un repas non plus : une vente à consommer sur place se taxe là où on la
  // sert (art. 259 A, 5°-b CGI ; BOI-TVA-CHAMP-20-50-30, § V). Un restaurant de
  // Bruxelles donnait 20 % à déclarer en France ; sa TVA est belge et payée.
  if (depense.provenance !== 'france' && depense.categorie === REPAS) {
    return { recuperable: euros(0), motifNonRecuperable: 'tva_etrangere', aAutoliquider: euros(0) };
  }
  if (depense.provenance !== 'france' && depense.categorie !== BILLET) {
    return {
      recuperable: euros(0),
      motifNonRecuperable: 'autoliquidation',
      aAutoliquider: euros(depense.montantTtc * TAUX_TVA_NORMAL.taux)
    };
  }

  if (contexte.regimeTva === 'franchise') {
    return { recuperable: euros(0), motifNonRecuperable: 'franchise', aAutoliquider: euros(0) };
  }

  if (depense.tauxTva <= 0) {
    return { recuperable: euros(0), motifNonRecuperable: 'taux_nul', aAutoliquider: euros(0) };
  }

  // Avant la pièce, parce qu'elle n'y changerait rien : envoyer chercher la
  // facture d'un train promettrait une TVA que la loi exclut. Et tant qu'on ne
  // sait pas si un « Déplacement » est un billet, on ne la compte pas : mieux
  // vaut une question qu'une déduction rappelée.
  if (depense.categorie === BILLET) {
    return { recuperable: euros(0), motifNonRecuperable: 'transport', aAutoliquider: euros(0) };
  }
  if (depense.categorie === DEPLACEMENT_A_PRECISER) {
    return { recuperable: euros(0), motifNonRecuperable: 'a_preciser', aAutoliquider: euros(0) };
  }

  // L'invariant central : pas de pièce, pas de récupération.
  if (depense.justificatifId === null) {
    return {
      recuperable: euros(0),
      motifNonRecuperable: 'justificatif_manquant',
      aAutoliquider: euros(0)
    };
  }

  if (depense.tauxSuppose === true) {
    return { recuperable: euros(0), motifNonRecuperable: 'taux_a_confirmer', aAutoliquider: euros(0) };
  }

  return { recuperable: brute, motifNonRecuperable: null, aAutoliquider: euros(0) };
}

/**
 * Base hors taxe d'un achat autoliquidé — la ligne que la déclaration reçoit
 * avec la TVA due.
 *
 * Elle vit ici, à côté de `tvaDeDepense`, parce que les deux se répondent : le
 * prestataire étranger facture hors taxe, la base est le montant payé et la TVA
 * due en est 20 %. Recalculée à côté, la base cesserait un jour de valoir
 * « TVA due / taux ».
 */
export function baseHtAutoliquidee(depense: Depense): Euros {
  return depense.montantTtc;
}
