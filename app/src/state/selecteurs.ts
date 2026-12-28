/**
 * Sélecteurs : les valeurs dérivées.
 *
 * Rien ici n'est stocké. Tout est recalculé depuis les faits à chaque lecture,
 * ce qui rend impossible la divergence entre un total et les lignes qui le
 * composent — le défaut qui produisait trois totaux différents pour les mêmes
 * recettes dans l'ancienne application.
 *
 * Ces fonctions sont pures et prennent les faits en paramètre : elles se
 * testent sans React et sans magasin.
 */

import { estRattachee } from '../domain/calculs/banque.regroupements';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import {
  type DateISO, type Euros, type Mois,
  euros, moisDe
} from '../domain/types';
import { moisSousAcre, tauxImpotEtContributions } from '../domain/bareme';
import { type DebutTva, TAUX_TVA_NORMAL, tvaDueDepuis } from '../domain/bareme/tva';
import { moisDuNumeroDeReprise, moisFactureDe } from '../domain/calculs/emission';
import { partsDe } from '../domain/calculs/tvaEnDedans';
import type { RegimeImposition } from '../domain/bareme';
import {
  type Echeance, type NatureDette, type RecetteEncaissee, exerciceDe
} from '../domain/calculs/provisions';
import {
  type PeriodeBareme, baremeDeLaCaisse, fusionnerPeriodes
} from '../domain/bareme/urssaf';
import { type SoldeDetaille, soldeDerive } from '../domain/calculs/solde';
import { optionVlAu } from '../domain/calculs/optionVl';
import type { RegimeTva } from '../domain/calculs/depenses';
import { tvaDeDepense } from '../domain/calculs/depenses.tva';
import type { Faits, Recette } from './schema';

/**
 * Le barème URSSAF effectivement appliqué.
 *
 * Une seule source pour toute l'application : les périodes livrées avec le
 * code pour la caisse de l'entreprise, complétées par celles que l'utilisateur
 * a saisies. Tout calcul qui lirait `PERIODES_URSSAF` directement verrait un
 * barème différent de celui affiché dans Config — exactement le genre de
 * divergence que la refonte cherche à rendre impossible —, et un affilié
 * Cipav y cotiserait au taux de la SSI.
 *
 * Les périodes saisies s'appliquent à la caisse du moment : elles se lisent
 * sur l'avis d'appel de sa propre caisse.
 */
export function periodesUrssafEffectives(faits: Faits): readonly PeriodeBareme[] {
  const { caisseRetraite, typeActivite } = faits.entreprise;
  return fusionnerPeriodes(baremeDeLaCaisse(caisseRetraite, typeActivite), faits.periodesUrssafAjoutees);
}

/** Le mois courant, dérivé de l'horloge et jamais codé en dur. */
export function moisCourant(maintenant: Date = new Date()): Mois {
  const mm = String(maintenant.getMonth() + 1).padStart(2, '0');
  return `${maintenant.getFullYear()}-${mm}` as Mois;
}


/**
 * Les encaissements au REÇU : la base des seuils de TVA, pour le passage et
 * pour la jauge — une fonction, deux lecteurs. Lue hors taxes, la TVA à ta
 * charge (lot 69 bis) faisait repasser sous le seuil la recette qui l'avait
 * fait franchir : la jauge aurait dit « sous le seuil majoré » à côté de
 * « redevable depuis le 10 septembre ».
 */
export function encaissementsRecus(faits: Faits): readonly { readonly encaisseeLe: DateISO; readonly montant: Euros }[] {
  return recettesDuSeuilDeTva(faits).map((x) => ({ encaisseeLe: x.encaisseeLe, montant: x.montant }));
}

/**
 * Les recettes encaissées que comptent les seuils de TVA : celles dont
 * l'opération est située en France et taxable (BOI-TVA-DECLA-40-10-10, § 180
 * à 230). Un client établi hors de France y comptait : 6 000 € facturés en
 * Belgique avançaient le passage de plusieurs mois, et réclamaient une TVA
 * sur des factures qui n'en devaient pas. Une activité dite exonérée en sort
 * aussi. Le plafond micro, lui, compte tout (`caEncaisseAnnee`).
 */
export function recettesDuSeuilDeTva(faits: Faits): readonly (Recette & { readonly encaisseeLe: DateISO })[] {
  const enFrance = clientEnFrance(faits);
  return faits.recettes.filter((x): x is Recette & { readonly encaisseeLe: DateISO } =>
    x.encaisseeLe !== null && enFrance(x.clientNom) && x.tvaNonDue?.raison !== 'exoneree');
}

/** Vrai pour un client établi en France, ou dont le pays n'est pas dit. */
export function clientEnFrance(faits: Pick<Faits, 'clients'>): (nom: string) => boolean {
  const pays = new Map(faits.clients.map((c) => [c.nom, c.pays.trim().toLowerCase()]));
  return (nom) => ['', 'france', 'fr'].includes(pays.get(nom) ?? '');
}

/**
 * Le mois et le jour depuis lesquels la TVA est due d'après les seuils, `null`
 * si elle ne l'a jamais été ou si les seuils manquent pour en juger — voir
 * `DebutTva`.
 */
export function debutTvaDuDe(faits: Faits): DebutTva | null {
  /* Gardé par objet de faits. `regimeTvaAu` le demande pour chaque dépense
     de chaque période de TVA : sur trois ans d'historique, les obligations du
     lot 53 recalculaient le franchissement des seuils des centaines de fois,
     et chaque écran mettait 600 à 850 ms à s'afficher au lieu de 25 à 140.
     Les faits sont immuables : une écriture donne un nouvel objet, donc un
     calcul neuf. */
  if (memoTvaDue.has(faits)) return memoTvaDue.get(faits) ?? null;
  /* Sur le REÇU, pas sur la vue hors taxes : la TVA à ta charge (lot 69 bis)
     suppose le passage. Lue hors taxes, la recette qui fait franchir — 1 400 €
     reçus, 1 166,67 € hors taxes — repassait sous le seuil, et le geste
     faisait reculer au 1er janvier suivant le passage dont il découle. */
  const r = tvaDueDepuis(encaissementsRecus(faits), faits.entreprise.typeActivite, faits.entreprise.debutActivite);
  const v = r.statut === 'refuse' ? null : r.valeur;
  memoTvaDue.set(faits, v);
  return v;
}
const memoTvaDue = new WeakMap<Faits, DebutTva | null>();

/**
 * Le mois depuis lequel l'entreprise applique la TVA : l'OPTION saisie dans
 * Réglages, ou le FRANCHISSEMENT des seuils, le plus tôt des deux.
 *
 * Une seule source pour les factures et la TVA déductible des dépenses. Le
 * mois saisi décidait seul : sans lui, les factures partaient en franchise
 * alors que la TVA était due depuis le franchissement.
 */
export function debutTvaEffectif(faits: Faits): Mois | null {
  const option = faits.entreprise.tvaDepuis;
  const due = debutTvaDuDe(faits)?.mois ?? null;
  if (due === null) return option;
  return option !== null && option < due ? option : due;
}

/**
 * Le JOUR depuis lequel l'entreprise est redevable : l'option (au premier du
 * mois saisi) ou le franchissement (au jour de l'encaissement qui fait
 * passer le seuil majoré, depuis 2025), le plus tôt des deux.
 *
 * Seule une dépense le lit : son droit à déduction naît au jour, et une
 * facture payée le 3 quand le seuil tombe le 12 n'en ouvre aucun. Les
 * recettes et les déclarations se rangent au mois (`debutTvaEffectif`).
 */
export function debutTvaLe(faits: Faits): DateISO | null {
  const option = faits.entreprise.tvaDepuis === null ? null : `${faits.entreprise.tvaDepuis}-01` as DateISO;
  const due = debutTvaDuDe(faits)?.le ?? null;
  if (due === null) return option;
  return option !== null && option < due ? option : due;
}

/** Le régime de TVA d'une dépense payée ce jour-là — voir `debutTvaLe`. */
export function regimeTvaLe(faits: Faits, jour: DateISO): RegimeTva {
  const depuis = debutTvaLe(faits);
  return depuis !== null && jour >= depuis ? 'assujetti' : 'franchise';
}

/**
 * Le régime de TVA d'une RECETTE : celui du mois de la prestation qu'elle
 * paie, et non celui de son encaissement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA PRESTATION DÉCIDE, L'ENCAISSEMENT NE FAIT QUE DATER LA DÉCLARATION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La franchise cesse « pour les opérations intervenant à compter de la date
 * de ce dépassement » (rescrit BOI-RES-TVA-000198, 28/05/2025, § 1.2) ; « les
 * encaissements relatifs à des prestations de services réalisées avant la
 * date du dépassement […] ne sont pas grevés de la taxe » (BOI-TVA-DECLA-40-
 * 10-20, § 160). Rangé au mois d'encaissement, le règlement en décembre de
 * la mission de novembre passait « assujetti », et le dossier de la CA12
 * s'abstenait sur une TVA qui n'était pas due.
 *
 * Une mission se facture au mois, à terme échu : son fait générateur est
 * « l'expiration des périodes auxquelles ces décomptes […] se rapportent »
 * (CGI 269, 1-a bis ; BOI-TVA-BASE-20-20). La prestation du mois du
 * dépassement est donc taxable en entier, celles des mois d'avant pas du
 * tout — le mois suffit, le jour n'y change rien. Une prestation ponctuelle
 * achevée avant le jour du dépassement, dans ce même mois, est comptée
 * taxable tant que son jour n'est pas dit (`tvaNonDue`) : le sens prudent.
 *
 * `moisDit` : faux quand le mois de prestation n'est ni saisi ni porté par
 * un numéro de reprise — il est alors pris à l'émission (ou à
 * l'encaissement), et une facture de novembre émise le 3 décembre y passe
 * pour décembre. L'appelant doit le dire, jamais le taire.
 */
export function regimeTvaDeRecette(
  faits: Faits, r: Pick<Recette, 'moisFacture' | 'emiseLe' | 'encaisseeLe' | 'numero' | 'tvaNonDue'>
): { readonly regime: RegimeTva; readonly mois: Mois; readonly moisDit: boolean } {
  // Le travail ponctuel se juge au JOUR (lot 107) : terminé le 4 quand le
  // passage tombe le 12, il n'est pas taxé, alors que son mois l'est.
  const n = r.tvaNonDue;
  if (n?.raison === 'acheve') return { regime: regimeTvaLe(faits, n.acheveLe), mois: moisDe(n.acheveLe), moisDit: true };
  const dit = (n?.raison === 'mois' ? n.mois : null) ?? (r.moisFacture ?? null) ?? moisDuNumeroDeReprise(r.numero);
  const m = dit ?? moisFactureDe(r) ?? (r.encaisseeLe === null ? null : moisDe(r.encaisseeLe))
    ?? moisCourant();
  return { regime: regimeTvaAu(faits, m), mois: m, moisDit: dit !== null };
}

/**
 * L'option pour le versement libératoire à un mois : la SEULE lecture de
 * l'option. Le booléen de l'entreprise est la dernière choisie, qui peut ne
 * valoir qu'au 1er janvier prochain ; le lire directement faisait recalculer
 * l'année passée sous l'option du jour (voir `calculs/optionVl`).
 */
export function vlAu(faits: Faits, m: Mois): boolean {
  return optionVlAu(faits.entreprise.historiqueVl, faits.entreprise.versementLiberatoire, m);
}

/** Le régime d'imposition d'un mois, tel qu'il découle des faits (discriminant D2). */
export function regimeDe(faits: Faits, m: Mois, acomptePasSaisi: Euros = euros(0)): RegimeImposition {
  return vlAu(faits, m)
    ? { regime: 'versement_liberatoire' }
    : { regime: 'bareme', acomptePasSaisi };
}

/**
 * Le taux d'impôt et de contributions de chaque mois, pour le volet « à
 * provisionner » : versement libératoire compris ou non selon l'option de CE
 * mois. Au taux du mois courant, un décembre sous l'option encore à déclarer
 * en janvier — l'option quittée au 1er — perdait ses 2,2 %, et l'année
 * écoulée, toute sous l'option, n'avait pas d'impôt au barème pour les
 * reprendre : le dû baissait d'autant. Refusé, il vaut zéro, comme avant.
 */
export function tauxImpotAu(faits: Faits): (m: Mois) => number {
  return (m) => {
    const r = tauxImpotEtContributions(regimeDe(faits, m), m, faits.entreprise.typeActivite);
    return r.statut === 'refuse' ? 0 : r.valeur;
  };
}

/**
 * Les recettes encaissées, au format attendu par le calcul de provisions.
 *
 * Seules les recettes réellement encaissées comptent : c'est l'encaissement
 * qui fait naître la dette sociale, pas l'émission de la facture.
 */
export function recettesEncaissees(faits: Faits): readonly RecetteEncaissee[] {
  return faits.recettes
    .filter((r): r is typeof r & { encaisseeLe: DateISO } => r.encaisseeLe !== null)
    // Le hors-taxes et la TVA dérivés (`partsDe`) : la TVA à ta charge
    // (lot 69 bis) baisse le chiffre d'affaires du mois d'encaissement
    // d'origine, sans toucher au reçu ; ses lecteurs n'ont rien à changer.
    .map((r) => {
      const p = partsDe(r);
      return { id: r.id, montant: p.ht, encaisseeLe: r.encaisseeLe, tva: euros(p.tva ?? 0) };
    });
}

/**
 * Le régime de TVA en vigueur à un mois donné.
 *
 * Résolu par période, comme les taux URSSAF, et pour la même raison : une
 * entreprise qui franchit le seuil en cours d'année relève de la franchise
 * avant, et de l'assujettissement après. Appliquer le régime d'aujourd'hui à
 * une dépense de mars rendrait déductible une TVA qui ne l'était pas.
 */
export function regimeTvaAu(faits: Faits, m: Mois): RegimeTva {
  // L'option OU le franchissement : voir `debutTvaEffectif`.
  const depuis = debutTvaEffectif(faits);
  return depuis !== null && m >= depuis ? 'assujetti' : 'franchise';
}

/**
 * La TVA encaissée et pas encore appelée : collectée sur les encaissements,
 * MOINS LA TVA DÉDUCTIBLE des dépenses payées, moins les échéances de TVA
 * saisies (payées ou non — le volet 1 reprend déjà celles qui ne le sont
 * pas). Jamais négative.
 *
 * La déductible manquait : une échéance de TVA est le montant NET d'un
 * trimestre — collectée moins déductible — et la retrancher de la seule
 * collectée laissait la déductible en provision pour toujours. Le jeu d'essai
 * l'a vu : 1 300 € provisionnés quand le dossier du trimestre en dit 1 140.
 * Même règle que le dossier : régime au mois de paiement, pièce exigée.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA TVA AUTOLIQUIDÉE S'AJOUTE À LA COLLECTÉE, AVANT LE RETRANCHEMENT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un achat de service à un fournisseur de l'Union fait naître une TVA due par
 * l'acheteur (art. 283-2 CGI), franchisé compris. Elle ne passait dans aucune
 * provision : le versable était trop haut d'autant.
 *
 * Elle se déclare sur la MÊME déclaration que la collectée, donc une échéance
 * de TVA saisie règle les deux d'un seul montant. L'ajouter APRÈS le
 * retranchement des échéances compterait deux fois : un assujetti avec 300 €
 * collectés et 20 € autoliquidés, qui règle 320 €, verrait 20 € rester
 * provisionnés pour toujours. Même fenêtre et même « réglé » que la collectée :
 * tout l'historique, toutes les échéances `tva` (les non payées sont reprises
 * par le volet 1, pas ici).
 *
 * Chez un assujetti, cette TVA est en principe aussi déductible sur la même
 * déclaration (neutre) ; `recuperable` ne la reprend pas, de sorte que le
 * montant reste un plafond prudent — l'erreur va dans le sens d'en mettre de
 * côté, pas d'en laisser se verser.
 */
export function tvaAReverserDe(faits: Faits): Euros {
  return euros(Math.max(0, soldeDeTvaDe(faits)));
}

/**
 * Le même compte, sans la borne : négatif, c'est un crédit de TVA. La part d'UNE
 * facture se lit ici (`facturesRecuesDuMois`) — entre deux dus bornés à zéro, elle
 * avalait la TVA des achats : 1 340 € au lieu des 1 440 € portés par la facture.
 */
export function soldeDeTvaDe(faits: Faits): number {
  const collectee = recettesEncaissees(faits)
    .reduce<number>((t, r) => t + (r.tva ?? 0), 0) + tvaSupposeeDesEncaissementsSansTva(faits);
  const { deductible, autoliquidee } = tvaDesDepensesPayees(faits);
  const appelee = faits.echeances
    .filter((e) => e.nature === 'tva')
    .reduce<number>((t, e) => t + (e.montantPaye ?? e.montant), 0);
  return collectee + autoliquidee - deductible - appelee;
}

/** La TVA qu'un prix reçu sans TVA contient, au taux normal : reçu × 20/120. */
export const tvaEnDedansDe = (r: { readonly montant: Euros }): number =>
  r.montant * TAUX_TVA_NORMAL.taux / (1 + TAUX_TVA_NORMAL.taux);

/**
 * La TVA des prestations d'après le passage, encaissées sans TVA connue :
 * reçu × 20/120, la taxe « à ta charge » sortie du montant reçu.
 *
 * Comptées pour zéro, elles laissaient la provision trop basse et « tu peux
 * te verser » trop haut d'autant, alors que le dossier de la déclaration
 * s'abstient sur elles (lot 67). Sans facture rectificative (décision 34),
 * la TVA due se calcule en dedans du prix reçu : c'est le sens prudent, une
 * provision plutôt qu'un versement. Un client établi hors de France en est
 * exclu (TVA due par le preneur, CGI 283-2). Le geste qui la fixe sur la
 * facture vient au lot 69 bis ; il donnera une TVA connue, qui sortira d'ici.
 */
export function tvaSupposeeDesEncaissementsSansTva(faits: Faits, annee?: number): number {
  const due = tvaDueNonPortee(faits);
  return faits.recettes
    .filter((r) => r.encaisseeLe !== null && (annee === undefined || r.encaisseeLe.startsWith(String(annee))) && due(r))
    .reduce<number>((t, r) => t + tvaEnDedansDe(r), 0);
}

/**
 * Le prédicat « prestation d'après le passage, sans TVA » : UNE définition pour
 * ses trois lecteurs — le compteur d'Obligations, le refus du dossier et la
 * provision. Ils divergeaient : le compteur comptait une TVA nulle OU à 0, les
 * deux autres seulement nulle. Une facture émise par FREEL en franchise porte
 * 0 connu ; pour une prestation du mois du dépassement, elle échappait au
 * dossier et à la provision tout en restant « à traiter ».
 *
 * Au mois de PRESTATION (`regimeTvaDeRecette`, lot 69), client en France
 * (hors de France, la TVA est due par le preneur, CGI 283-2), ni annulée ni
 * annulante : l'avoir est précisément la régularisation, et une facture
 * annulée ne doit plus rien. Chaque lecteur ajoute sa portée (émise, encaissée).
 */
export function tvaDueNonPortee(faits: Faits): (r: Recette) => boolean {
  const enFrance = clientEnFrance(faits);
  const annulees = new Set(faits.recettes.map((r) => r.annuleEcriture));
  return (r) => r.tvaEnDedans == null && !((r.tvaCollectee ?? 0) > 0) && r.montant > 0
    && typeof r.annuleEcriture !== 'string' && !annulees.has(r.id)
    && r.tvaNonDue?.raison !== 'exoneree'
    && enFrance(r.clientNom)
    && regimeTvaDeRecette(faits, r).regime === 'assujetti';
}

/** La TVA déductible et la TVA autoliquidée des dépenses payées : une règle, un passage. */
export function tvaDesDepensesPayees(faits: Faits): { deductible: number; autoliquidee: number } {
  const banqueSynchronisee = soldeEstSuivi(faits);
  let deductible = 0;
  let autoliquidee = 0;
  for (const d of faits.depenses) {
    if (d.payeeLe === null) continue;
    // Au jour de paiement, comme le dossier (`contexteDepense`) : lue au mois,
    // la provision et la case 20 divergeaient pendant le mois du dépassement.
    const regime = regimeTvaLe(faits, d.payeeLe);
    const tva = tvaDeDepense(d, { regimeTva: regime, banqueSynchronisee });
    deductible += tva.recuperable;
    // Chez un redevable, la TVA autoliquidée est due ET déductible sur la même
    // déclaration : elle s'annule. La compter due sans la compter déductible
    // provisionnait en trop chaque achat de service européen d'un assujetti.
    // Seul un franchisé, qui ne déduit rien, la doit vraiment.
    if (regime === 'franchise') autoliquidee += tva.aAutoliquider;
  }
  return { deductible, autoliquidee };
}

/**
 * LE chiffre d'affaires encaissé, hors taxes, de `du` à `au` compris : une
 * année (« 2026 »), un mois (« 2026-11 ») ou un jour, au choix.
 *
 * Une seule addition pour tous les écrans. Sept sélecteurs refaisaient la
 * leur ; elles s'accordaient, mais rien ne l'imposait, et le propriétaire
 * lisait 76 224 € sur une page et 79 680 € sur une autre sans pouvoir dire
 * lequel était son CA (28/12). Ce qui entre sur le compte TVA comprise est
 * une autre notion (`arriveDuMois`), et ce qui est attendu aussi (`caDeLAnnee`).
 */
export function caEncaisseEntre(
  faits: Faits, du: string, au: string, retenir: (m: Mois) => boolean = () => true
): Euros {
  return euros(
    recettesEncaissees(faits)
      .filter((r) => r.encaisseeLe.slice(0, du.length) >= du && r.encaisseeLe.slice(0, au.length) <= au
        && retenir(moisDe(r.encaisseeLe)))
      .reduce<number>((somme, r) => somme + r.montant, 0)
  );
}

/** Chiffre d'affaires encaissé sur une année civile. */
export const caEncaisseAnnee = (faits: Faits, annee: number): Euros =>
  caEncaisseEntre(faits, String(annee), String(annee));

/**
 * Ce qu'une année a encaissé HORS versement libératoire : l'assiette de
 * l'impôt au barème, la case 5HQ de la déclaration. `null` quand l'option a
 * couvert l'année entière — il n'y a alors pas d'impôt au barème du tout, et
 * l'estimer recompterait un impôt déjà payé à chaque déclaration.
 */
export function encaisseAuBareme(faits: Faits, annee: number): Euros | null {
  const mois = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}` as Mois);
  if (mois.every((m) => vlAu(faits, m))) return null;
  return caEncaisseEntre(faits, String(annee), String(annee), (m) => !vlAu(faits, m));
}

/**
 * Le solde du compte.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * IL NE VALAIT LE SOLDE INITIAL QUE PARCE QU'ON NE LUI DONNAIT RIEN D'AUTRE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Cette fonction ne sommait autrefois que le solde initial et les mouvements
 * d'un relevé importé : tant qu'aucun relevé n'existait, elle ne bougeait
 * jamais, quoi que l'utilisateur enregistre par ailleurs — des recettes
 * encaissées, des dépenses payées, des échéances URSSAF ou de TVA réglées.
 * Elle dérive maintenant de TOUS ces faits, pas seulement du relevé ; voir
 * `soldeDerive` (`domain/calculs/solde.ts`) pour la règle qui évite de les
 * compter deux fois quand un relevé existe.
 *
 * Isolée ici pour la même raison qu'avant : un seul endroit à changer.
 */
export function detailDuSolde(faits: FaitsRelus): SoldeDetaille {
  return soldeDerive(
    faits.soldeInitial, faits.soldeInitialAu,
    recettesEncaissees(faits), faits.depenses, echeancesDuComptePro(faits),
    faits.mouvementsBancaires, faits.mouvementsDuCompte, faits.regroupements, faits.absentsDuReleve ?? null
  );
}

/**
 * Des faits relus à une date passée (`faitsAu`), avec ce que le relevé ENTIER
 * dit de ses absents. Coupé fin août, le relevé ne sait plus que la dépense du
 * 28 n'est jamais passée : elle baissait août, puis remontait septembre. Jamais
 * enregistré.
 */
export type FaitsRelus = Faits & { readonly absentsDuReleve?: ReadonlySet<string> };

export const solde = (faits: Faits): Euros => detailDuSolde(faits).montant;

/* ── L'impôt réglé depuis le compte personnel (lot 35, décision 17) ─────── */

/**
 * Ce qui a été viré vers le compte personnel POUR L'IMPÔT d'un exercice : la
 * part d'impôt des virements, par l'année qu'elle dit régler — pas par la date
 * du virement, qui rangeait en 2027 un virement de janvier payant l'impôt 2026.
 */
export function virementsImpotDe(faits: Faits, annee: number): Euros {
  return euros(faits.mouvementsBancaires
    .filter((m) => m.impot?.exercice === annee)
    .reduce((t, m) => t + partsDuVirement(m).impot, 0));
}

/**
 * L'impôt de cet exercice est-il réglé depuis le compte PERSONNEL ?
 *
 * Oui dès qu'un virement « pour l'impôt » de cet exercice existe : c'est le
 * geste qui le dit, et il n'y a rien d'autre à régler. Un acompte prélevé sur
 * le compte personnel ne sort alors pas du compte professionnel — le
 * retrancher du solde en plus du virement qui l'a financé comptait la même
 * somme deux fois. Sans virement de ce type, rien ne change : l'impôt est
 * réputé payé depuis le compte professionnel, comme avant.
 */
export function impotRegleDepuisLePerso(faits: Faits, annee: number): boolean {
  return virementsImpotDe(faits, annee) > 0;
}

/** Une ligne du relevé est-elle rapprochée à cette écriture ? */
export const estAuReleve = (faits: Faits, id: string): boolean =>
  estRattachee(faits, id);

/**
 * Les échéances qui sortent du compte PROFESSIONNEL : toutes, sauf l'impôt
 * sur le revenu d'un exercice réglé depuis le compte personnel. La SEULE
 * porte par laquelle solde, provisions et flux lisent les échéances : deux
 * filtres écrits à part finiraient par ne pas exclure les mêmes.
 *
 * Sauf l'acompte qu'une ligne du relevé porte : la banque prouve qu'il est
 * sorti d'ici. L'écarter dès qu'un virement « pour l'impôt » existe ailleurs
 * dans l'année le ferait disparaître — sa ligne, rapprochée, ne compte pas non
 * plus — et le solde remontait de 150 € déjà partis.
 *
 * Et sauf celle qui reste à payer, tant qu'aucun virement ne l'a couverte :
 * l'argent est encore ici. Trois mensualités de 300 € virées, et la
 * quatrième, due dans cinq jours, quittait les provisions pour « à toi ».
 */
export function echeancesDuComptePro(
  faits: Faits, echeances: readonly Echeance[] = faits.echeances
): readonly Echeance[] {
  const avances = new Map<number, number>();
  const avance = (annee: number): number => avances.get(annee) ?? virementsImpotDe(faits, annee) - echeances
    .filter((x) => x.nature === 'impot' && x.payeeLe !== null && exerciceDe(x) === annee && !estAuReleve(faits, x.id))
    .reduce((t, x) => t + (x.montantPaye ?? x.montant), 0);
  const duPerso = new Set<Echeance>();
  for (const e of [...echeances].filter((x) => x.nature === 'impot').sort((x, y) => x.echeanceLe.localeCompare(y.echeanceLe))) {
    const annee = exerciceDe(e);
    if (!impotRegleDepuisLePerso(faits, annee) || estAuReleve(faits, e.id)) continue;
    if (e.payeeLe !== null) { duPerso.add(e); continue; }
    const reste = avance(annee) - e.montant;
    if (reste >= -0.005) { duPerso.add(e); avances.set(annee, reste); }
  }
  return duPerso.size === 0 ? echeances : echeances.filter((e) => !duPerso.has(e));
}

/**
 * Un acompte d'impôt programmé pour un mois À VENIR, sur l'année en cours ou une
 * suivante : l'administration l'a annoncé, il n'est pas encore une dette.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * HUIT ACOMPTES DE L'AN PROCHAIN BAISSAIENT « À TOI » EN DÉCEMBRE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'échéancier d'impots.gouv.fr va jusqu'en août suivant. Saisi en septembre,
 * il faisait compter en décembre 8 × 350 € d'acomptes de l'année suivante, qui
 * paieront l'impôt de revenus pas encore gagnés. Se limiter à l'année en cours
 * ne suffisait pas : les 2 800 € seraient revenus d'un bloc le 1er janvier. La
 * dette, c'est l'impôt né de l'encaissé moins ce qui est prélevé ou appelé ce
 * mois-ci ; l'acompte de mars n'y change rien en janvier.
 *
 * Le solde d'une année passée, lui, reste dû en entier : ses revenus sont gagnés.
 */
export function estAcompteAVenir(e: Echeance, maintenant: Date): boolean {
  const m = moisCourant(maintenant);
  return e.nature === 'impot' && e.payeeLe === null
    && e.echeanceLe.slice(0, 7) > m && exerciceDe(e) >= Number(m.slice(0, 4));
}

/** Les échéances du compte pro qui comptent dans le dû : les acomptes à venir n'y sont pas. */
export function echeancesDues(
  faits: Faits, maintenant: Date, echeances: readonly Echeance[] = faits.echeances
): readonly Echeance[] {
  return echeancesDuComptePro(faits, echeances).filter((e) => !estAcompteAVenir(e, maintenant));
}


/**
 * Un relevé est-il disponible ?
 *
 * NOTE : distinct de la provenance du solde (`provenanceSoldeDe`), qui peut
 * valoir `'derive'` même quand cette fonction rend `false` — le solde se
 * dérive désormais des faits seuls, sans qu'un relevé soit nécessaire.
 * `soldeEstSuivi` répond à une question plus étroite : la banque est-elle
 * synchronisée, au sens où l'écran Relevé et le rapprochement en ont besoin.
 *
 * Dérivé, jamais stocké : un booléen `banqueReliee` à `true` pourrait
 * coexister avec une liste de mouvements vide, et rien ne le signalerait.
 */
export function soldeEstSuivi(faits: Faits): boolean {
  return faits.mouvementsBancaires.length > 0;
}



/**
 * Sous ACRE à ce mois, d'après la date de début d'activité.
 *
 * La durée ne se calcule plus ici : elle était écrite en dur — quatre
 * trimestres pleins à compter du mois de début — sans source ni date de
 * vérification, ce que l'invariant n°3 interdit. Elle vit maintenant dans
 * `bareme/acre.ts`, avec sa provenance, et elle est TRIMESTRIELLE : un début
 * en février 2025 s'arrête au 31/12/2025, non au 31/01/2026.
 */
export function sousAcreLe(faits: Faits): (m: Mois) => boolean {
  const debut = faits.entreprise.debutActivite;
  if (!faits.entreprise.acre || debut === null) return () => false;

  const moisDebut = moisDe(debut);
  return (m) => moisSousAcre(moisDebut, m);
}




/* ─────────────────────────────────────────────────────────────────────────
   Le flux du mois
   ───────────────────────────────────────────────────────────────────────── */

/** Une ligne du flux : une facture attendue, ou une échéance à payer. */
export interface LigneFlux {
  readonly id: string;
  readonly libelle: string;
  readonly montant: Euros;
  readonly date: DateISO | null;
  /** Ce qui est fait, et ce qui ne l'est pas encore. */
  readonly regle: boolean;
  /** Non réglé et passé son échéance : la pastille « en retard ». */
  readonly enRetard?: boolean;
}

export interface FluxDuMois {
  readonly entrees: {
    /** Encaissé sur le mois observé. */
    readonly encaisse: Euros;
    /** Émis et non encore encaissé, tous mois confondus : l'argent qui manque. */
    readonly enAttente: Euros;
    readonly lignes: readonly LigneFlux[];
  };
  readonly sorties: {
    readonly total: Euros;
    /** Échéances déjà émises et non payées : la dette est chiffrée par l'appelant. */
    readonly constate: Euros;
    /** Charges nées d'encaissements non encore déclarés : la dette existe déjà. */
    readonly aProvisionner: Euros;
    /** Payé sur le mois observé. */
    readonly payeCeMois: Euros;
    /** Ce qui tombe d'ici la fin du mois et n'est pas payé, retards compris. */
    readonly aPayerCeMois: Euros;
    /** Les échéances déjà saisies des mois suivants, non payées. */
    readonly echeancesPlusTard: Euros;
    /** Ce qui se paie après le mois : `echeancesPlusTard` + `aProvisionner`. */
    readonly aPayerPlusTard: Euros;
    readonly lignes: readonly LigneFlux[];
  };
  readonly remuneration: {
    readonly versable: Euros;
    /** Ce qui reste de côté, et qui explique l'écart avec le solde. */
    readonly provisions: Euros;
    /**
     * Dont l'impôt sur le revenu encore à mettre de côté — à virer vers le
     * compte personnel quand c'est de là qu'il se paie (décision 17). Il
     * grandit à chaque encaissement et baisse à chaque virement « pour
     * l'impôt ». `null` sous versement libératoire ou sans provision.
     */
    readonly impotAMettreDeCote: Euros | null;
  };
}

export const LIBELLE_NATURE: Readonly<Record<NatureDette, string>> = {
  urssaf: 'Cotisations URSSAF',
  tva: 'TVA',
  impot: 'Impôt sur le revenu',
  cfe: 'CFE',
  cfp: 'Contribution à la formation'
};

/** Une échéance qui attend son paiement, et si son jour est passé. */
export interface EcheanceAPayer extends Echeance {
  readonly enRetard: boolean;
}

export interface EcheancesAPayer {
  /** Jusqu'à la fin du mois courant, retards compris : la plus ancienne d'abord. */
  readonly maintenant: readonly EcheanceAPayer[];
  /** Plus tard : un échéancier annuel saisi d'un coup n'a pas à remplir l'écran. */
  readonly plusTard: readonly Echeance[];
}




/* ─────────────────────────────────────────────────────────────────────────
   Écran Activité
   ───────────────────────────────────────────────────────────────────────── */


/**
 * La date du jour, au format ISO, dans le fuseau de l'utilisateur.
 *
 * Elle passait par `toISOString`, donc par l'heure UTC, quand `moisCourant` lit
 * l'heure locale. Le 1er janvier à 0 h 30 à Paris, l'application était en
 * janvier et datée du 31 décembre : une facture émise ou annulée à ce
 * moment-là tombait dans l'année précédente — chiffre d'affaires, seuils,
 * numérotation. Le jour est celui du calendrier de la personne, pas de
 * Greenwich.
 */
export function dateDuJour(maintenant: Date = new Date()): DateISO {
  const mm = String(maintenant.getMonth() + 1).padStart(2, '0');
  const jj = String(maintenant.getDate()).padStart(2, '0');
  return `${maintenant.getFullYear()}-${mm}-${jj}` as DateISO;
}
