import { dernierMoisAcre } from '../domain/bareme';
import { type DateISO, type Euros, type Mois, type Resolution, moisDe } from '../domain/types';
import type { Faits } from './schema';
import { recettesEncaissees, echeancesDuComptePro } from './selecteurs';
import { type ProvenanceSolde, soldeDerive } from '../domain/calculs/solde';
import { type Echeance, estPayee } from '../domain/calculs/provisions';

/*
 * Des sélecteurs que seuls des écrans différés lisent (Config, Argent).
 *
 * Ils vivaient dans `selecteurs.ts`, qui est dans le paquet d'entrée : un
 * module y entre tout entier, fonctions inutiles au premier écran comprises.
 * Le paquet a franchi son budget au lot 6, et l'invariant n°7 dit d'extraire.
 */

/**
 * Le dernier mois d'ACRE, pour que l'écran Config puisse l'écrire en clair.
 *
 * `null` quand l'ACRE n'est pas déclarée ou que le début d'activité manque :
 * il n'y a alors rien à afficher, et une date inventée serait recoupée contre
 * l'attestation URSSAF puis crue.
 */
export function finAcreDe(faits: Faits): Resolution<Mois> | null {
  const debut = faits.entreprise.debutActivite;
  if (!faits.entreprise.acre || debut === null) return null;
  return dernierMoisAcre(moisDe(debut));
}

/**
 * D'où vient le solde affiché — dérivé des faits, rapproché d'un relevé,
 * simplement saisi faute des deux, ou saisi SANS DATE (voir `ProvenanceSolde`
 * pour ce que distingue chaque état — en particulier `'sansDate'`, l'état
 * d'abstention tant que `soldeInitialAu` est `null`).
 */
export function provenanceSoldeDe(faits: Faits): ProvenanceSolde {
  return soldeDerive(
    faits.soldeInitial, faits.soldeInitialAu,
    recettesEncaissees(faits), faits.depenses, echeancesDuComptePro(faits),
    faits.mouvementsBancaires, faits.mouvementsDuCompte
  ).provenance;
}

/**
 * Ce que donnerait le solde si l'utilisateur ancrait SON montant à SA date —
 * montré avant de rien écrire, pour qu'un solde existant ne soit jamais
 * réinterprété en silence.
 *
 * Même fonction que le solde affiché (`soldeDerive`), appelée avec les valeurs
 * tapées : un second calcul « pour l'aperçu » finirait par ne plus tomber
 * d'accord avec le vrai (invariant 4).
 *
 * Les deux décomptes disent POURQUOI le solde dérivé peut être faux : une
 * dépense sans date de paiement et une échéance échue non marquée payée ne
 * sortent jamais du solde, alors que l'argent, lui, est parti. Sans ces
 * chiffres, un solde trop haut passait pour une certitude.
 */
export interface ApercuAncrage {
  readonly actuel: Euros;
  readonly derive: Euros;
  readonly depensesSansDatePaiement: number;
  readonly echeancesEchuesNonPayees: number;
  /** Les mêmes échéances, pour les pointer d'un geste (`enregistrerPaiementsPasses`). */
  readonly echeancesAPointer: readonly Echeance[];
}

export function apercuAncrage(
  faits: Faits, montant: Euros, date: DateISO, aujourdhui: DateISO
): ApercuAncrage {
  const recettes = recettesEncaissees(faits);
  const echeances = echeancesDuComptePro(faits);
  const derive = soldeDerive(
    montant, date, recettes, faits.depenses, echeances, faits.mouvementsBancaires,
    faits.mouvementsDuCompte
  ).montant;
  const actuel = soldeDerive(
    faits.soldeInitial, faits.soldeInitialAu, recettes, faits.depenses, echeances,
    faits.mouvementsBancaires, faits.mouvementsDuCompte
  ).montant;
  const aPointer = echeances.filter(
    (e) => !estPayee(e) && e.echeanceLe > date && e.echeanceLe <= aujourdhui
  );
  return {
    actuel,
    derive,
    depensesSansDatePaiement: faits.depenses.filter((d) => d.payeeLe === null).length,
    echeancesEchuesNonPayees: aPointer.length,
    echeancesAPointer: aPointer
  };
}
