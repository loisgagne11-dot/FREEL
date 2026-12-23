import type { Euros, Mois } from '../domain/types';
import { euros, mois as moisDe } from '../domain/types';
import { tvaDeDepense } from '../domain/calculs/depenses';
import { tvaContenue } from '../domain/calculs/depenses.tva';
import { champsDuFoyerManquants } from '../domain/calculs/provisionImpotRevenu';
import type { EntreesComparateurReel } from '../domain/calculs/comparateurReel';
import type { Faits } from './schema';
import { caEncaisseAnnee, sousAcreLe, vlAu } from './selecteurs';
import { foyerDe } from './selecteurs.foyer';
import { contexteDepense } from './selecteurs.dossierTva';

/**
 * Ce que le comparateur micro / réel lit dans les faits (lot 43).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES FRAIS : CE QUE LES ACHATS ONT COÛTÉ, TVA RÉCUPÉRÉE DÉDUITE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Au réel, une charge se déduit pour ce qu'elle coûte : le TTC payé, moins la
 * TVA qu'on récupère. Contre-exemple : 1 200 € TTC d'un assujetti, TVA 20 %
 * récupérée, ne coûtent que 1 000 € ; les compter 1 200 gonflerait les frais
 * et ferait pencher le comparateur vers le réel. En franchise, rien n'est
 * récupéré : le TTC est le coût. On reprend la règle de TVA de l'écran
 * Achats (`contexteDepense`), pas une seconde.
 *
 * Les achats sont ceux PAYÉS dans l'année : la déclaration contrôlée est une
 * comptabilité de trésorerie, comme les recettes encaissées d'en face.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE LE PRÉREMPLISSAGE NE SAIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un achat de plus de 500 € HT (un ordinateur) ne se déduit pas en une fois
 * au réel : il s'amortit sur sa durée d'usage. On ne sait pas lequel est un
 * bien durable et lequel une prestation ; on les COMPTE, et l'écran le dit.
 */
export interface PrerempliComparateurReel {
  readonly recettes: Euros;
  readonly frais: Euros;
  readonly nombreDAchats: number;
  /** Achats de plus de 500 € HT payés dans l'année : peut-être à amortir au réel. */
  readonly achatsAuDelaDe500: number;
  /** L'avis de CFE de l'année, s'il est saisi ; sinon rien : aucune règle nationale ne la calcule. */
  readonly cfe: Euros | null;
  readonly contexte: Omit<EntreesComparateurReel, 'recettes' | 'frais' | 'cfe'>;
}

const SEUIL_AMORTISSEMENT_HT = 500;

export function prerempliDuComparateurReel(faits: Faits, annee: number, maintenant: Date = new Date()): PrerempliComparateurReel {
  const contexte = contexteDepense(faits, maintenant);
  const prefixe = String(annee);
  let frais = 0;
  let nombre = 0;
  let auDela = 0;
  for (const d of faits.depenses) {
    if (d.payeeLe === null || !d.payeeLe.startsWith(prefixe)) continue;
    frais += d.montantTtc - tvaDeDepense(d, contexte(d)).recuperable;
    nombre += 1;
    if (d.montantTtc - tvaContenue(d.montantTtc, d.tauxTva) > SEUIL_AMORTISSEMENT_HT) auDela += 1;
  }

  const avisCfe = faits.echeances.filter((e) => e.nature === 'cfe' && e.echeanceLe.startsWith(prefixe));
  const cfe = avisCfe.length === 0 ? null : euros(avisCfe.reduce((t, e) => t + (e.montantPaye ?? e.montant), 0));

  // L'ACRE d'un seul mois de l'année suffit : le comparateur s'abstient alors,
  // ses cotisations au réel ne la portent pas.
  const moisDeLAnnee: Mois[] = Array.from({ length: 12 }, (_, i) => moisDe(`${prefixe}-${String(i + 1).padStart(2, '0')}`));
  const acre = sousAcreLe(faits);
  const foyer = foyerDe(faits, annee);
  const debut = faits.entreprise.debutActivite;
  const anneeDebut = debut === null ? null : Number(debut.slice(0, 4));
  // Une année d'avant le début n'est pas « sous le plafond » : elle n'existe
  // pas, et `null` le dit au calcul du plafond.
  const recettesDe = (a: number): Euros | null =>
    anneeDebut !== null && a < anneeDebut ? null : caEncaisseAnnee(faits, a);

  return {
    recettes: caEncaisseAnnee(faits, annee),
    frais: euros(Math.round(frais * 100) / 100),
    nombreDAchats: nombre,
    achatsAuDelaDe500: auDela,
    cfe,
    contexte: {
      annee,
      type: faits.entreprise.typeActivite,
      caisse: faits.entreprise.caisseRetraite,
      sousAcre: moisDeLAnnee.some(acre),
      debutActivite: debut,
      // L'option de décembre : celle qui vaut pour l'année, une fois prise.
      versementLiberatoire: vlAu(faits, moisDe(`${prefixe}-12`)),
      foyer: {
        parts: foyer.partsFiscales ?? 1,
        autresRevenus: euros(foyer.autresRevenusFoyer ?? 0),
        impositionCommune: foyer.impositionCommune,
        deductions: (foyer.versementPerDeductible ?? 0) + (foyer.pensionsAlimentaires ?? 0),
        reductions: foyer.reductionsImpot ?? 0,
        credits: foyer.creditsImpot ?? 0
      },
      foyerManquant: champsDuFoyerManquants(foyer),
      recettesN1: recettesDe(annee - 1),
      recettesN2: recettesDe(annee - 2)
    }
  };
}
