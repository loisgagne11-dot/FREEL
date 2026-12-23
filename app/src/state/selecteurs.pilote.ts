/**
 * L'état du Pilote et la provision d'impôt sur le revenu.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN MODULE À PART DE `selecteurs`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `selecteurs` est lu par l'application entière dès le premier rendu (le
 * mois courant, la date du jour) : tout ce qu'il importe part dans le paquet
 * d'entrée. La provision d'impôt y emportait le barème de l'impôt et le
 * pipeline des encaissements attendus — planning, délais de paiement,
 * facturier. Au lot 70, la règle de couverture du planning par les factures
 * émises devait s'y ajouter, et l'entrée passait de 79,84 à près de 88 Ko pour
 * un budget de 80 : le budget ne se relève pas, ce calcul est donc sorti.
 *
 * Le Pilote le charge à la demande (`useEtatPilote`) et tait son chiffre le
 * temps qu'il arrive : un héros sans montant vaut mieux qu'un versable calculé
 * sans l'impôt. Ne pas le réexporter depuis `selecteurs` — un réexport est un
 * import statique, et le ramènerait dans l'entrée.
 */

import {
  type Euros, type Mois, type Resolution, type TypeActivite, euros
} from '../domain/types';
import { tauxImpotEtContributions } from '../domain/bareme';
import {
  type Echeance, type VentilationProvisions, exerciceDe, provisions as calculerProvisions
} from '../domain/calculs/provisions';
import { type ResultatTresorerie, autonomieMois, calculerTresorerie } from '../domain/calculs/tresorerie';
import {
  type AcompteAVenir, type FoyerFiscalImpot, type ProvisionImpotRevenu, DEBUT_MOTIF_FOYER_INCOMPLET, champsDuFoyerManquants,
  provisionImpotRevenu
} from '../domain/calculs/provisionImpotRevenu';
import { moisDeclares } from '../domain/calculs/declarations.declarees';
import type { Faits } from './schema';
import { cfeAuDouzieme } from './selecteurs.cfe';
import {
  echeancesDuComptePro, echeancesDues, encaisseAuBareme, estAcompteAVenir, impotRegleDepuisLePerso, moisCourant,
  periodesUrssafEffectives, recettesEncaissees, regimeDe, solde, sousAcreLe, tauxImpotAu,
  tvaAReverserDe, virementsImpotDe, vlAu
} from './selecteurs';
import { encaissementsAttendusDeLAnnee } from './selecteurs.pipeline';

/**
 * Les acomptes de prélèvement à la source déjà saisis pour l'année.
 *
 * Payés ou non, et c'est ce qui rend les deux volets étanches : le volet 1
 * reprend déjà les acomptes appelés et non payés, donc la provision d'impôt
 * doit tous les retrancher. N'en retrancher que les payés compterait deux fois
 * ceux qui sont appelés et pas encore réglés.
 *
 * Le montant réellement débité l'emporte quand il diffère de celui appelé :
 * c'est lui qui est sorti du compte.
 *
 * `maintenant` laisse de côté les acomptes des mois à venir, comme le volet 1
 * (`estAcompteAVenir`). Sans lui, tous : l'Analyse leur donne une ligne à chacun.
 */
export function acomptesPasDeLAnnee(faits: Faits, annee: number, maintenant: Date | null = null): Euros {
  // Réglé depuis le compte personnel : ce qui est déjà parti pour l'impôt est
  // ce qui a été VIRÉ, pas ce qui a été prélevé — les acomptes l'ont été avec
  // cet argent-là. Retrancher les deux comptait la même somme deux fois.
  // Sauf les acomptes que le relevé du compte pro porte : ceux-là s'y ajoutent
  // (`echeancesDuComptePro`), aucun virement ne les a financés.
  const perso = impotRegleDepuisLePerso(faits, annee);
  // Par l'exercice réglé, pas par la date : le solde de l'an dernier, prélevé
  // à l'automne, n'est pas un acompte de cette année (voir `Echeance.exercice`).
  return euros((maintenant === null ? echeancesDuComptePro(faits) : echeancesDues(faits, maintenant))
    .filter((e) => e.nature === 'impot' && exerciceDe(e) === annee)
    .reduce<number>((somme, e) => somme + (e.montantPaye ?? e.montant), perso ? virementsImpotDe(faits, annee) : 0));
}

/** Les acomptes programmés d'une année, à leurs dates : la prévision du compte les fait sortir. */
export function acomptesAVenirDe(faits: Faits, annee: number, maintenant: Date): readonly AcompteAVenir[] {
  return echeancesDuComptePro(faits)
    .filter((e) => estAcompteAVenir(e, maintenant) && exerciceDe(e) === annee)
    .map((e) => ({ le: e.echeanceLe, montant: e.montant }))
    .sort((a, b) => a.le.localeCompare(b.le));
}

/**
 * La provision d'impôt sur le revenu de l'année en cours.
 *
 * `null` sous le versement libératoire : l'impôt y est acquitté avec les
 * cotisations, et une seconde ligne le compterait deux fois. Les deux régimes
 * sont exclusifs par construction (`bareme/impot.ts`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * `caAttendu` EST CALCULÉ ICI, POUR LES TROIS LECTEURS À LA FOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les encaissements attendus du reste de l'année viennent du pipeline de
 * `selecteurs.pipeline.ts` — factures émises non réglées et revenu prévu au
 * planning —, le même que celui de la projection de trésorerie. Il ne dépend
 * plus d'`etatProjection` : Pilote, composition et dette passent tous par
 * `impotRevenuAProvisionner` et lisent donc un seul chiffre. Quand l'appelant
 * lui laissait le soin de les fournir, aucun ne le faisait, et l'impôt se
 * calculait au taux d'un revenu de demi-année.
 *
 * Le paramètre `caAttendu` subsiste pour les tests qui veulent poser un
 * pipeline connu sans bâtir des factures ; en production personne ne le
 * passe, et `undefined` — pas `null` — déclenche le calcul : `null` y dit
 * explicitement « non fourni ».
 */
/** Le foyer fiscal, tel que la provision et le comparateur le lisent : une seule lecture des faits. */
export function foyerDe(faits: Faits): FoyerFiscalImpot {
  return {
    partsFiscales: faits.partsFiscales,
    autresRevenusFoyer: faits.autresRevenusFoyer,
    versementPerDeductible: faits.versementPerDeductible,
    impositionCommune: faits.impositionCommune,
    pensionsAlimentaires: faits.pensionsAlimentaires,
    reductionsImpot: faits.reductionsImpot,
    creditsImpot: faits.creditsImpot
  };
}

/**
 * Les champs du foyer qui manquent, quand le barème s'applique et que la
 * provision (de l'année ou du solde de l'an passé) s'abstient faute d'eux.
 */
export function foyerIncompletAuBareme(
  faits: Faits,
  maintenant: Date,
  provisionIr: Resolution<ProvisionImpotRevenu> | null,
  soldeImpot: Resolution<ProvisionImpotRevenu> | null
): readonly string[] | null {
  const refuse = provisionIr?.statut === 'refuse' || soldeImpot?.statut === 'refuse';
  if (!refuse) return null;
  /* Rien d'imposable au barème — ni encaissé cette année ou l'an passé, ni
     attendu : un dossier qui commence n'a pas d'impôt, et bloquer son versable
     pour un foyer qui ne change rien serait du bruit. */
  const annee = maintenant.getFullYear();
  const imposable = (encaisseAuBareme(faits, annee) ?? 0) > 0 || (encaisseAuBareme(faits, annee - 1) ?? 0) > 0
    || (provisionIr !== null && (encaissementsAttendusDeLAnnee(faits, maintenant) ?? 0) > 0);
  if (!imposable) return null;
  const manquants = champsDuFoyerManquants(foyerDe(faits));
  return manquants.length > 0 ? manquants : null;
}

export function provisionIrDe(
  faits: Faits,
  maintenant: Date = new Date(),
  caAttendu?: Euros | null
): Resolution<ProvisionImpotRevenu> | null {
  const m = moisCourant(maintenant);
  const annee = Number(m.slice(0, 4));
  const assiette = encaisseAuBareme(faits, annee);
  if (assiette === null) return null;

  return provisionImpotRevenu({
    annee,
    moisCourant: m,
    typeActivite: faits.entreprise.typeActivite,
    caEncaisseConstate: assiette,
    // Le reste de l'année suit l'option de ce mois : elle ne change qu'au
    // 1er janvier.
    caAttendu: vlAu(faits, m) ? euros(0)
      : caAttendu === undefined ? encaissementsAttendusDeLAnnee(faits, maintenant) : caAttendu,
    foyer: foyerDe(faits),
    acomptesPasSaisis: acomptesPasDeLAnnee(faits, annee, maintenant),
    acomptesAVenir: acomptesAVenirDe(faits, annee, maintenant)
  });
}

/**
 * Le solde estimé de l'impôt de l'ANNÉE PRÉCÉDENTE, tant que son avis n'est
 * pas saisi.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AU 1ᴱᴿ JANVIER, L'IMPÔT DE L'ANNÉE ÉCOULÉE DISPARAISSAIT DE LA PROVISION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La provision ne regardait que l'année de l'horloge. Le 2 janvier, son
 * assiette repartait de zéro : l'impôt des revenus de l'année écoulée — dont
 * le solde ne se paie qu'à l'automne suivant — sortait des provisions, et le
 * « tu peux te verser » montait d'autant jusqu'à la saisie de l'avis, l'été
 * venu. C'est le moment de l'année où l'écran invitait le plus à se verser
 * de l'argent dû.
 *
 * L'estimation tient jusqu'à ce qu'une échéance d'impôt portant cet exercice
 * soit saisie : l'avis est alors un fait, au volet 1, et le garder ici le
 * compterait deux fois. Elle cesse aussi d'elle-même l'année suivante — le
 * solde a été prélevé ou remboursé entre-temps. Rien n'est inventé pour une
 * année sans encaissement.
 */
export function soldeImpotPrecedentDe(
  faits: Faits,
  maintenant: Date = new Date()
): Resolution<ProvisionImpotRevenu> | null {
  const precedente = Number(moisCourant(maintenant).slice(0, 4)) - 1;
  // L'option de CETTE année-là, pas celle du jour : quitter le versement
  // libératoire en janvier inventait un solde d'impôt sur une année déjà
  // imposée à chaque déclaration.
  const assiette = encaisseAuBareme(faits, precedente);
  if (assiette === null || assiette <= 0) return null;
  if (faits.echeances.some((e) => e.nature === 'impot' && e.exercice === precedente)) return null;

  return provisionImpotRevenu({
    annee: precedente,
    moisCourant: `${precedente}-12` as Mois,
    typeActivite: faits.entreprise.typeActivite,
    caEncaisseConstate: assiette,
    // L'année est close : il n'y a plus rien à attendre, et le dire évite que
    // l'estimation se présente comme un plancher.
    caAttendu: euros(0),
    anneeClose: true,
    foyer: foyerDe(faits),
    acomptesPasSaisis: acomptesPasDeLAnnee(faits, precedente, maintenant)
  });
}

/**
 * L'impôt sur le revenu que le volet 2 doit retenir : le reste de l'année en
 * cours, plus le solde estimé de l'année précédente tant que son avis manque.
 *
 * Une seule fonction pour les trois appelants (Pilote, composition, dette) :
 * l'oubli du solde dans l'un d'eux aurait fait dire deux versables différents
 * au même écran.
 */
export function impotRevenuAProvisionner(
  faits: Faits,
  maintenant: Date = new Date()
): Resolution<Euros> | undefined {
  const parts = [provisionIrDe(faits, maintenant), soldeImpotPrecedentDe(faits, maintenant)]
    .map(resteAProvisionnerDe)
    .filter((r): r is Resolution<Euros> => r !== undefined);
  if (parts.length === 0) return undefined;
  const refus = parts.find((r) => r.statut === 'refuse');
  if (refus !== undefined) return refus;
  const valeur = euros(parts.reduce<number>((t, r) => t + (r.statut === 'refuse' ? 0 : r.valeur), 0));
  const hypothese = parts.find((r) => r.statut === 'hypothese');
  if (hypothese !== undefined && hypothese.statut === 'hypothese') return { ...hypothese, valeur };
  const premiere = parts[0];
  return premiere !== undefined && premiere.statut === 'publie' ? { ...premiere, valeur } : undefined;
}

/** Le reste à provisionner, dans la résolution qu'attend le volet 2. */
export function resteAProvisionnerDe(
  r: Resolution<ProvisionImpotRevenu> | null
): Resolution<Euros> | undefined {
  if (r === null) return undefined;
  if (r.statut === 'refuse') return r;
  return r.statut === 'publie'
    ? { statut: 'publie', valeur: r.valeur.resteAProvisionner, source: r.source, verifieLe: r.verifieLe }
    : { statut: 'hypothese', valeur: r.valeur.resteAProvisionner, source: r.source, verifieLe: r.verifieLe, depuis: r.depuis };
}

export interface EtatPilote {
  readonly tresorerie: ResultatTresorerie;
  readonly voletConstate: Euros;
  readonly voletAProvisionner: Euros;
  /**
   * Le total de provision, ventilé par nature.
   *
   * « Sur cette somme totale, combien j'ai de provision et sur quelle
   * catégorie » : un total ne dit pas ce qu'il faut en faire, et ne permet ni
   * de vérifier une provision contre l'avis reçu, ni de savoir ce qui se
   * libère après une déclaration.
   */
  readonly provisionsParNature: VentilationProvisions;
  readonly autonomie: number | null;
  /**
   * `true` quand le taux d'impôt n'a pas pu être résolu : le calcul est alors
   * incomplet et l'interface doit le dire au lieu d'afficher un chiffre qui a
   * l'air fini.
   */
  readonly tauxImpotIndisponible: boolean;
  readonly motifTauxImpot: string | null;
  /**
   * La provision d'impôt sur le revenu, avec ce qu'elle ignore.
   *
   * `null` sous le versement libératoire, où l'impôt est déjà dans le taux.
   * L'écran s'en sert pour ne jamais présenter le montant comme un résultat
   * quand les parts, les autres revenus ou le barème manquent.
   */
  readonly provisionImpotRevenu: Resolution<ProvisionImpotRevenu> | null;
  /** Le solde estimé de l'impôt de l'année précédente, tant que son avis manque. */
  readonly soldeImpotPrecedent: Resolution<ProvisionImpotRevenu> | null;
  /**
   * Au barème, les champs du foyer fiscal qui manquent ; `null` quand rien ne
   * manque ou que le barème ne s'applique pas. Tant qu'il y en a, « Tu peux te
   * verser » s'abstient (décision du propriétaire, 6/12) : il comptait l'impôt
   * pour zéro — sur le jeu d'essai, 17 415 € au lieu de 7 750 €.
   */
  readonly foyerIncomplet: readonly string[] | null;
}

/**
 * L'état de l'écran Pilote : « combien je peux me verser, et qu'est-ce qui
 * coince ». Aucun nombre n'est écrit ici : tout vient des faits et du domaine.
 */
/**
 * Les échéances par défaut viennent des FAITS, plus d'une liste vide.
 *
 * Le paramètre existait avec `= []` pour défaut, et aucun appelant ne le
 * renseignait : le volet « échéances émises » valait donc zéro en permanence,
 * et le flux du mois n'avait aucune sortie. L'erreur allait dans le sens
 * dangereux — moins de provisions, donc plus de disponible, donc plus de
 * versable. L'application invitait à se verser de l'argent déjà dû.
 *
 * Le paramètre reste, pour les tests qui veulent poser un jeu précis ; mais
 * son défaut est désormais ce que porte le compte.
 */
export function etatPilote(
  faits: Faits,
  toutesEcheances: readonly Echeance[] = faits.echeances,
  maintenant: Date = new Date()
): EtatPilote {
  // L'impôt réglé depuis le compte personnel ne pèse pas sur le compte pro :
  // voir `echeancesDuComptePro`.
  const echeances = echeancesDues(faits, maintenant, toutesEcheances);
  const m = moisCourant(maintenant);
  const type: TypeActivite = faits.entreprise.typeActivite;
  const tauxImpotR = tauxImpotEtContributions(regimeDe(faits, m), m, type);

  // Sous le barème, le taux d'impôt ne vaut que la CFP : l'impôt sur le revenu
  // entre séparément, en montant annuel. Sans lui, le versable était surévalué
  // de tout l'impôt de l'année pour qui n'a pas opté pour le versement
  // libératoire.
  const provisionIr = provisionIrDe(faits, maintenant);
  const soldeImpot = soldeImpotPrecedentDe(faits, maintenant);

  const detail = calculerProvisions(
    echeances,
    recettesEncaissees(faits),
    { mois: moisDeclares(faits.periodesDeclarees, faits.echeances) },
    {
      typeActivite: type,
      sousAcreLe: sousAcreLe(faits),
      debutActivite: faits.entreprise.debutActivite,
      tauxImpotEtContributions: tauxImpotAu(faits),
      impotRevenu: impotRevenuAProvisionner(faits, maintenant),
      cfeAuDouzieme: cfeAuDouzieme(faits, maintenant)?.montant ?? 0,
      tvaAReverser: tvaAReverserDe(faits),
      periodesUrssaf: periodesUrssafEffectives(faits)
    }
  );

  const tresorerie = calculerTresorerie(
    { solde: solde(faits), reserve: faits.reserve },
    detail
  );

  return {
    tresorerie,
    voletConstate: detail.voletConstate,
    voletAProvisionner: detail.voletAProvisionner,
    provisionsParNature: detail.parNature,
    autonomie: autonomieMois(tresorerie.versable, faits.besoinMensuel),
    tauxImpotIndisponible: tauxImpotR.statut === 'refuse',
    motifTauxImpot: tauxImpotR.statut === 'refuse' ? tauxImpotR.motif : null,
    provisionImpotRevenu: provisionIr,
    soldeImpotPrecedent: soldeImpot,
    foyerIncomplet: foyerIncompletAuBareme(faits, maintenant, provisionIr, soldeImpot)
  };
}

/**
 * Les motifs d'incomplétude que le bandeau du Pilote doit dire, `null` s'il
 * n'a rien à dire.
 *
 * Le foyer incomplet se dit dans l'alerte du disponible, avec son lien : le
 * bandeau ne le redit pas (propriétaire, 6/12). Ici et non dans l'écran : le
 * motif vient de la provision d'impôt, et l'importer depuis le Pilote
 * ramenait ce module dans le paquet d'entrée.
 */
export function motifsDuBandeauPilote(etat: EtatPilote): readonly string[] | null {
  if (!etat.tresorerie.incomplet) return null;
  const autres = etat.tresorerie.motifsIncomplets
    .filter((m) => etat.foyerIncomplet === null || !m.startsWith(DEBUT_MOTIF_FOYER_INCOMPLET));
  return autres.length > 0 ? autres : null;
}
