import { type Euros, euros } from '../domain/types';
import { baremeIR } from '../domain/bareme/impot';
import { type EtatDuPer, type ResteDUneAnnee, etatDuPer, plafondNeDe } from '../domain/calculs/plafondPer';
import type { Mois } from '../domain/types';
import type { Faits } from './schema';
import { moisCourant } from './selecteurs';
import { foyerSaisi } from './selecteurs.foyer';
import { definirDansLeFoyer } from './ecritures.foyer.pur';
import { etatPilote, provisionIrDe } from './selecteurs.pilote';

export interface PlafondLu {
  readonly annee: number;
  readonly deLAnnee: Euros;
  readonly nonUtilises: readonly ResteDUneAnnee[];
  /** L'avis n'est pas encore saisi : calculé depuis celui de l'année d'avant. */
  readonly estime: boolean;
}

/**
 * Le plafond de l'année : celui de l'avis, sinon celui de l'an passé avancé
 * d'un an. L'avis n'arrive qu'en août ; de janvier à juillet, repartir de rien
 * aurait effacé les restes qu'on venait de saisir.
 */
export function plafondDe(faits: Faits, annee: number, maintenant: Date = new Date()): PlafondLu | null {
  const saisi = faits.plafondsPer?.find((p) => p.annee === annee);
  // « Calculé sur tes revenus » vide : le total serait faux, et trop bas.
  if (saisi !== undefined && saisi.deLAnnee !== null) return { annee, deLAnnee: saisi.deLAnnee, nonUtilises: saisi.nonUtilises, estime: false };
  if (!(faits.plafondsPer ?? []).some((p) => p.annee < annee && p.deLAnnee !== null)) return null;
  const avant = plafondDe(faits, annee - 1, maintenant);
  const ne = plafondDeLAnProchain(faits, annee - 1, maintenant);
  if (avant === null || ne === null) return null;
  return { annee, deLAnnee: ne, nonUtilises: etatDuPer(annee - 1, avant.deLAnnee, avant.nonUtilises, versePerDe(faits, annee - 1)).reporte, estime: true };
}

export const versePerDe = (faits: Faits, annee: number): Euros => foyerSaisi(faits, annee).versementPerDeductible ?? euros(0);

/** Le plafond né des revenus de `annee` : l'année en cours compte ce qui est attendu d'ici décembre. */
function plafondDeLAnProchain(faits: Faits, annee: number, maintenant: Date): Euros | null {
  const quand = maintenant.getFullYear() === annee ? maintenant : new Date(annee, 11, 31);
  const p = provisionIrDe(faits, quand);
  return p === null || p.statut === 'refuse' ? null : plafondNeDe(annee, p.valeur.revenuImposableMicro);
}

export interface PerDeLAnnee {
  readonly annee: number;
  readonly plafond: PlafondLu;
  readonly etat: EtatDuPer;
  readonly suivant: Euros | null;
}

export function perDeLAnnee(faits: Faits, maintenant: Date = new Date()): PerDeLAnnee | null {
  const annee = Number(moisCourant(maintenant).slice(0, 4));
  const plafond = plafondDe(faits, annee, maintenant);
  if (plafond === null) return null;
  return {
    annee, plafond, etat: etatDuPer(annee, plafond.deLAnnee, plafond.nonUtilises, versePerDe(faits, annee)),
    suivant: plafondDeLAnProchain(faits, annee, maintenant)
  };
}

export interface EffetDUnVersement {
  /** L'impôt du foyer en moins, sur l'année projetée ; `null` quand il ne se calcule pas. */
  readonly impotEnMoins: Euros | null;
  readonly tranche: number | null;
  readonly tresorerieApres: Euros;
}

/**
 * Ce que change un versement de plus : les mêmes fonctions, sur des faits où il
 * est noté. L'impôt en moins ne vaut pas la tranche fois le versement — la
 * décote et un changement de tranche s'en mêlent.
 */
export function effetDuVersement(faits: Faits, montant: Euros, maintenant: Date = new Date()): EffetDUnVersement {
  const annee = Number(moisCourant(maintenant).slice(0, 4));
  const avec = definirDansLeFoyer(faits, annee, { versementPerDeductible: euros(versePerDe(faits, annee) + montant) });
  const a = provisionIrDe(faits, maintenant);
  const b = provisionIrDe(avec, maintenant);
  const lisibles = a !== null && b !== null && a.statut !== 'refuse' && b.statut !== 'refuse';
  const foyer = foyerSaisi(faits, annee);
  let tranche: number | null = null;
  if (lisibles && foyer.partsFiscales !== null && foyer.partsFiscales > 0) {
    const bareme = baremeIR(`${annee}-12` as Mois);
    const quotient = a.valeur.revenuImposableFoyer / foyer.partsFiscales;
    if (bareme.statut !== 'refuse') tranche = bareme.valeur.tranches.reduce<number>((t, x) => (quotient > x.seuil ? x.taux : t), 0);
  }
  return {
    impotEnMoins: lisibles ? euros(Math.max(0, a.valeur.impotFoyer - b.valeur.impotFoyer)) : null,
    tranche,
    tresorerieApres: euros(etatPilote(avec, avec.echeances, maintenant).tresorerie.dispo - montant)
  };
}
