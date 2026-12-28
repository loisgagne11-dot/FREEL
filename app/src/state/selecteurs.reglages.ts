import { dernierMoisAcre } from '../domain/bareme';
import { type DateISO, type Euros, type Mois, type Resolution, euros, moisDe } from '../domain/types';
import type { Faits } from './schema';
import { detailDuSolde, echeancesDuComptePro } from './selecteurs';
import type { ProvenanceSolde } from '../domain/calculs/solde';
import { ajouterJours, joursEntre } from '../domain/dates';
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
  return detailDuSolde(faits).provenance;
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
  const echeances = echeancesDuComptePro(faits);
  const derive = detailDuSolde({ ...faits, soldeInitial: montant, soldeInitialAu: date }).montant;
  const actuel = detailDuSolde(faits).montant;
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

/** Le plus long silence du relevé à partir duquel on demande s'il manque un fichier. */
const SILENCE = 14;

/**
 * Le solde face à celui que la banque affiche (lot 126, décision 76).
 *
 * Le solde compte toutes les lignes du relevé : il ne peut plus différer de la
 * banque que par une ligne jamais importée ou par un solde de départ faux. Rien
 * dans les faits ne le dit ; seul le chiffre lu sur la banque le montre. D'où un
 * fait saisi, `soldeConstate`, au jour de la dernière ligne.
 *
 * `null` quand il n'y a rien à comparer : sans relevé, sans date de départ, ou
 * avec les relevés de plusieurs comptes, dont aucune banque n'affiche la somme.
 */
export interface VerificationDuSolde {
  readonly etat: 'a_verifier' | 'egal' | 'ecart';
  /** La dernière ligne du relevé. */
  readonly au: DateISO;
  /** Ce que la banque devrait afficher ce soir-là, d'après FREEL. */
  readonly freel: Euros;
  readonly banque: Euros | null;
  /** `freel − banque` : positif, FREEL en compte plus que la banque. */
  readonly ecart: Euros;
  /** Compté par la banque et pas par le solde : lignes ignorées, virements vers l'autre compte. Signé. */
  readonly horsSolde: Euros;
  /** Le plus long silence du relevé, d'au moins deux semaines : un fichier y manque peut-être. */
  readonly silence: { readonly du: DateISO; readonly au: DateISO } | null;
}

export function verificationDuSolde(faits: Faits): VerificationDuSolde | null {
  const ancre = faits.soldeInitialAu;
  if (ancre === null) return null;
  const lignes = faits.mouvementsBancaires.filter((m) => m.date > ancre);
  const jours = [...new Set(lignes.map((m) => m.date))].sort();
  const au = jours.at(-1);
  if (au === undefined || new Set(lignes.map((m) => m.compteId ?? null).filter((c) => c !== null)).size > 1) return null;
  const { parts, releve } = detailDuSolde(faits);
  const auCentime = (x: number): Euros => euros(Math.round(x * 100) / 100);
  const freel = auCentime(parts.depart + parts.releve + releve.horsSolde + releve.dansLesTrous);
  const banque = faits.soldeConstate?.le === au ? faits.soldeConstate.montant : null;
  const ecart = auCentime(banque === null ? 0 : freel - banque);
  let silence: VerificationDuSolde['silence'] = null;
  jours.reduce<DateISO>((veille, jour) => {
    const long = joursEntre(veille, jour) - 1;
    if (long >= SILENCE && (silence === null || long > joursEntre(silence.du, silence.au) + 1)) silence = { du: ajouterJours(veille, 1), au: ajouterJours(jour, -1) };
    return jour;
  }, ancre);
  return {
    etat: banque === null ? 'a_verifier' : ecart === 0 ? 'egal' : 'ecart',
    au, freel, banque, ecart, horsSolde: releve.horsSolde, silence
  };
}
