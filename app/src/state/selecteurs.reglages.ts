import { dernierMoisAcre } from '../domain/bareme';
import { type DateISO, type Euros, type Mois, type Resolution, euros, moisDe } from '../domain/types';
import type { Faits } from './schema';
import { recettesEncaissees, echeancesDuComptePro } from './selecteurs';
import { type ProvenanceSolde, soldeAuDernierJourDe, soldeDerive } from '../domain/calculs/solde';
import { ajouterJours } from '../domain/calculs/aTraiter';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { regroupementDe } from '../domain/calculs/banque.regroupements';
import { soldeBancaire } from '../domain/calculs/banque.solde';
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

/**
 * L'écart entre ce que le relevé a fait bouger et ce que les faits disent, SUR
 * LA PÉRIODE QUE LE RELEVÉ COUVRE — de sa première à sa dernière opération.
 *
 * Deux fonctions existantes, aucune formule nouvelle : `soldeAuDernierJourDe`
 * (les faits) et la somme des lignes (`soldeBancaire`). Le contre-exemple qui a
 * motivé la fenêtre : comparer le solde de la banque (solde de départ + les
 * quatre lignes importées) au solde des faits à la même date affichait −8 387 €
 * sur le jeu de démonstration — le relevé n'en couvrait qu'une partie, et tout
 * ce qui s'était passé entre la date du solde et sa première ligne devenait un
 * « écart ». Une fausse alerte sur l'argent est pire qu'aucune. On compare donc
 * des VARIATIONS : ce que les lignes ont ajouté, contre ce que les faits ont
 * ajouté entre la veille de la première ligne et la dernière.
 *
 * ON S'ABSTIENT (`null`) plutôt que de montrer un « 0 € » qui n'a rien contrôlé :
 *   - sans relevé, rien n'est comparé ;
 *   - sans date de solde, les faits ne sont pas dérivés : rien à opposer ;
 *
 * Une ligne datée d'avant ou du jour de la date du solde ne se compare pas : ce
 * montant la contient peut-être déjà. Les suivantes, si — deux petites lignes
 * d'avant l'ouverture taisaient l'écart de toutes les autres (23/12).
 *
 * Limite connue : un fait daté d'avant la première ligne dont la ligne tombe dedans (un
 * paiement daté de la veille de son débit) crée un écart de bord. Il se lit comme les autres.
 *
 * Un écart non nul n'accuse personne : une ligne « à traiter », une saisie du
 * compte absente du relevé, un paiement pointé à une autre date l'expliquent.
 */
export interface EcartBanque {
  readonly du: DateISO;
  readonly au: DateISO;
  /** Ce que les lignes du relevé ont fait bouger, signé. */
  readonly banque: Euros;
  /** Ce que les faits ont fait bouger sur la même période, signé. */
  readonly faits: Euros;
  /** `banque − faits` : positif, la banque a bougé de plus que ce que disent tes faits. */
  readonly ecart: Euros;
}

/** Ce que l'autre compte professionnel change entre le relevé et les faits : viré, moins payé là-bas sur la période. */
function parLAutreCompte(faits: Faits, lignes: readonly MouvementBancaire[], du: DateISO, au: DateISO): number {
  const vires = lignes.filter((m) => regroupementDe(m, faits.regroupements)?.nature === 'autre_compte').reduce((s, m) => s - m.montant, 0);
  const payees = new Set(faits.regroupements.filter((g) => g.nature === 'autre_compte').flatMap((g) => g.ecritures));
  const payes = faits.echeances.filter((e) => payees.has(e.id) && e.payeeLe !== null && e.payeeLe >= du && e.payeeLe <= au)
    .reduce((s, e) => s + (e.montantPaye ?? e.montant), 0);
  return vires - payes;
}

export function ecartAvecLaBanque(faits: Faits): EcartBanque | null {
  const ancre = faits.soldeInitialAu;
  if (ancre === null) return null;
  const lignes = faits.mouvementsBancaires.filter((m) => !m.ignoree && m.date > ancre);
  if (lignes.length === 0) return null;
  const du = lignes.reduce<DateISO>((d, m) => (m.date < d ? m.date : d), lignes[0]!.date);
  const au = lignes.reduce<DateISO>((d, m) => (m.date > d ? m.date : d), lignes[0]!.date);
  const recettes = recettesEncaissees(faits);
  const echeances = echeancesDuComptePro(faits);
  const finDe = (jour: DateISO): Euros => soldeAuDernierJourDe(
    jour, faits.soldeInitial, ancre, recettes, faits.depenses, echeances,
    faits.mouvementsBancaires, faits.mouvementsDuCompte
  );
  /* L'argent viré vers l'autre compte pro reste dans le solde de FREEL, et ce
     qu'il paie en sort : ce relevé, lui, a vu les virements et jamais les
     prélèvements. Sans ce passage, deux virements de 1 588 € et 1 500 € d'impôts
     payés là-bas s'annonçaient comme un écart à chercher. */
  const variationFaits = finDe(au) - finDe(ajouterJours(du, -1)) - parLAutreCompte(faits, lignes, du, au);
  const variationBanque = soldeBancaire(euros(0), lignes);
  return {
    du, au, banque: variationBanque, faits: euros(Math.round(variationFaits * 100) / 100),
    ecart: euros(Math.round((variationBanque - variationFaits) * 100) / 100)
  };
}
