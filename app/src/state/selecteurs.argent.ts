/**
 * Sélecteurs de l'écran Argent.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN MODULE À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Troisième application de la même règle, après `selecteurs.activite.ts` et
 * `selecteurs.facture.ts` : le Pilote puise `etatPilote` dans `selecteurs.ts`,
 * donc l'empaqueteur emporte ce fichier ENTIER dans le lot de premier rendu.
 * L'état de l'écran Argent — le chiffre d'affaires mois par mois, les seuils,
 * l'encours — n'y a rien à faire : il ne sert qu'à un écran chargé à la
 * demande, et l'ouverture de l'application le téléchargeait pour rien.
 *
 * Le budget d'entrée l'a signalé en dépassant, comme les fois précédentes.
 * Relever le seuil aurait masqué la cause.
 */

import type { DateISO, Euros, Mois } from '../domain/types';
import { euros, mois } from '../domain/types';
import { assujettissementTva, plafondMicro, seuilsTvaPourAnnee } from '../domain/bareme';
import { TAUX_TVA_NORMAL, tvaDueDepuis } from '../domain/bareme/tva';
import type { SeuilsTva, StatutAssujettissementTva } from '../domain/bareme';
import type { Resolution } from '../domain/types';
import type { Echeance, VentilationProvisions } from '../domain/calculs/provisions';
import type { ResultatTresorerie } from '../domain/calculs/tresorerie';
import type { ProvisionImpotRevenu } from '../domain/calculs/provisionImpotRevenu';
import { encoursDe } from '../domain/calculs/facturier';
import { decalerMois } from '../domain/calculs/periode';
import type { Faits } from './schema';
import { partsDe } from '../domain/calculs/tvaEnDedans';
import { clientEnFrance, dateDuJour, debutTvaEffectif, encaissementsRecus, moisCourant, regimeTvaAu } from './selecteurs';
import { etatPilote } from './selecteurs.pilote';
import { remunerationDuMois } from './selecteurs.flux';
import { tauxDeChargesAu } from './selecteurs.activite';
import {
  type ProjectionSolde, depensesMensuellesMoyennes, depensesRestantesDuMois, projeterDisponible
} from '../domain/calculs/projectionSolde';
import { type EncaissementAttendu, attendusParMois, encaissementsAttendusDates, facturesSuivies } from './selecteurs.pipeline';
import { moisDUnMoisOrdinaire } from './selecteurs.debut';
import { type SortieDeCharge, sortiesParMois, totalDesSorties } from '../domain/calculs/sortiesDeCharges';
import { type Obligation, dateDeLEtape } from '../domain/calculs/obligations';
import { decaler } from '../domain/calculs/calendrier';
import { impotDesAttendus, sortiesAVenir, sortiesDuDu } from './selecteurs.sorties';
import { obligationsEntre } from './selecteurs.obligations';

// Réexport : les lecteurs existants (performance) importent d'ici.
export { facturesSuivies };

/**
 * Les années que le sélecteur d'année d'un écran peut proposer — voir
 * `PasAnnee`, qui le pose dans l'en-tête d'Argent et d'Outils.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE BORNE SE LIT DANS LES FAITS, ELLE NE S'INVENTE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un intervalle fixe — « les dix dernières années », disons — ferait
 * proposer neuf années vides à un dossier ouvert cette année, et en
 * cacherait une à un dossier repris avec dix ans d'historique. La borne
 * basse est donc celle du plus ancien fait daté du dossier ; la borne haute
 * est l'année courante, sauf si un fait existe déjà l'année suivante — une
 * mission planifiée en janvier prochain, typiquement, ou une échéance saisie
 * d'avance.
 *
 * L'intervalle est CONTINU entre les deux bornes, même si certaines années
 * intermédiaires n'ont aucun fait : un dossier de 2023 qui n'a rien saisi en
 * 2024 doit quand même pouvoir afficher 2024 — à zéro, ce qui est une
 * réponse, pas une année absente du menu.
 *
 * Un dossier vide ne propose que l'année courante : il n'y a rien à
 * comparer, et un menu à une seule entrée n'en est pas un — voir
 * `PasAnnee`, qui se masque dans ce cas.
 *
 * Vit ici, et non dans `selecteurs.ts` : cette fonction ne sert qu'au
 * sélecteur de l'écran Argent, chargé à la demande (voir l'en-tête du
 * fichier). L'ajouter au module toujours chargé aurait fait franchir son
 * budget pour un contrôle que cinq écrans sur six n'affichent jamais —
 * constaté en pratique en écrivant ce lot.
 */
export function anneesDisponibles(faits: Faits, maintenant: Date = new Date()): readonly number[] {
  const courante = maintenant.getFullYear();
  const datees: readonly (DateISO | null)[] = [
    ...faits.recettes.flatMap((r) => [r.emiseLe, r.encaisseeLe]),
    ...faits.depenses.map((d) => d.payeeLe),
    ...faits.echeances.map((e): DateISO => e.echeanceLe),
    ...faits.missions.flatMap((m) => [m.debut, m.fin])
  ];
  const annees = new Set(
    datees.flatMap((d) => (d === null ? [] : [Number(d.slice(0, 4))]))
  );

  const plusAncienne = annees.size === 0 ? courante : Math.min(courante, ...annees);
  const resultat: number[] = [];
  for (let a = plusAncienne; a <= courante; a++) resultat.push(a);
  if (annees.has(courante + 1)) resultat.push(courante + 1);
  return resultat;
}

/* ─────────────────────────────────────────────────────────────────────────
   Écran Argent
   ───────────────────────────────────────────────────────────────────────── */

export interface MoisChiffre {
  readonly mois: Mois;
  /** Recettes émises sur le mois, encaissées ou non. */
  readonly realise: Euros;
  /** Recettes encaissées sur le mois. */
  readonly encaisse: Euros;
}

/**
 * Chiffre d'affaires mois par mois, réalisé et encaissé.
 *
 * Les deux courbes ne mesurent pas la même chose et l'écart entre elles EST
 * l'information : le réalisé dit ce qui a été facturé, l'encaissé ce qui est
 * arrivé sur le compte. C'est cet écart qui se transforme en trou de
 * trésorerie, et la raison pour laquelle les seuils fiscaux se calculent sur
 * l'encaissé, jamais sur le facturé.
 *
 * Hors taxes, une TVA à ta charge comprise (`partsDe`). Lu au montant reçu,
 * une facture de 12 000 € dont 2 000 € de TVA comptait 12 000 € au plafond
 * micro, alors que les cotisations, l'impôt et l'Analyse la prenaient pour
 * 10 000 €. « Cette limite doit s'apprécier hors TVA » (BOI-BNC-DECLA-20-10, § 40).
 */
export function chiffreParMois(faits: Faits, annee: number): readonly MoisChiffre[] {
  const mois: MoisChiffre[] = [];
  for (let m = 1; m <= 12; m++) {
    const cle = `${annee}-${String(m).padStart(2, '0')}` as Mois;
    const realise = faits.recettes
      .filter((r) => r.emiseLe !== null && r.emiseLe.startsWith(cle))
      .reduce<number>((s, r) => s + partsDe(r).ht, 0);
    const encaisse = faits.recettes
      .filter((r) => r.encaisseeLe !== null && r.encaisseeLe.startsWith(cle))
      .reduce<number>((s, r) => s + partsDe(r).ht, 0);
    mois.push({ mois: cle, realise: euros(realise), encaisse: euros(encaisse) });
  }
  return mois;
}

export interface EtatArgent {
  /**
   * L'année dont on regarde le chiffre d'affaires, les seuils et les
   * provisions — un CHOIX de lecture, porté par le sélecteur de la barre du
   * haut, jamais un fait. `tresorerie` juste en dessous n'en dépend PAS : le
   * solde du compte a une valeur actuelle, elle ne se recalcule pas parce
   * qu'on regarde 2024. Voir `etatArgent`.
   */
  readonly annee: number;
  readonly parMois: readonly MoisChiffre[];
  readonly caEncaisse: Euros;
  readonly caRealise: Euros;
  /**
   * Ce qui est émis et non réglé, compté facture par facture, toutes années.
   *
   * Ce n'est PAS l'écart entre le facturé et l'encaissé de l'année : deux
   * agrégats annuels ne se soustraient pas. Voir `encoursDe`.
   */
  readonly resteARentrer: Euros;
  /** Combien de factures composent ce reste — compté par `encoursDe`, pas ici. */
  readonly resteARentrerNombre: number;
  /** Le total de provision, ventilé par nature — voir `EtatPilote`. */
  readonly provisionsParNature: VentilationProvisions;
  readonly tresorerie: ResultatTresorerie;
  readonly voletConstate: Euros;
  readonly voletAProvisionner: Euros;
  readonly seuils: EtatSeuils;
  /**
   * La provision d'impôt sur le revenu, avec ce qu'elle ignore — reprise telle
   * quelle de `EtatPilote`, jamais recalculée : la ligne « impôt » de la
   * ventilation et l'explication qui l'accompagne doivent venir du même
   * calcul, faute de quoi l'écran commenterait un chiffre qu'il n'affiche pas.
   *
   * `null` sous le versement libératoire.
   */
  readonly provisionImpotRevenu: Resolution<ProvisionImpotRevenu> | null;
  /** Le solde estimé de l'impôt de l'année précédente, tant que son avis manque. */
  readonly soldeImpotPrecedent: Resolution<ProvisionImpotRevenu> | null;
  /**
   * Quelle part de ce qui est dû est effectivement sur le compte, entre 0 et 1.
   *
   * ─────────────────────────────────────────────────────────────────────
   * BORNÉE À 1, ET ZÉRO PROVISION VAUT 1
   * ─────────────────────────────────────────────────────────────────────
   *
   * C'est l'étiquette du haut de l'écran — « Dû · N % couvert ». Elle
   * répond à une seule question : si tout tombait demain, le compte suivrait-il ?
   *
   * Au-delà de 1, il n'y a rien de plus à dire : avoir deux fois de quoi payer
   * ne rend pas la dette « 200 % couverte », et afficher un tel chiffre ferait
   * lire un excédent là où il n'y a qu'une réserve. Rien de dû rend 1
   * et non 0 : une division par zéro rendrait « 0 % couvert » sur un compte
   * qui ne doit rien — l'alerte exactement à l'envers.
   */
  readonly couvertureProvisions: number;
}

/**
 * Où en est-on des seuils.
 *
 * Chaque seuil est une `Resolution` : il vient d'une table datée qui peut ne
 * pas couvrir la période demandée. Une jauge dessinée sur un seuil inconnu
 * afficherait un pourcentage inventé — et c'est sur ce pourcentage qu'on
 * décide de facturer ou non avant la fin de l'année.
 */
export interface EtatSeuils {
  readonly plafondMicro: Resolution<Euros>;
  /**
   * Les deux seuils de TVA de l'année en cours, prorata temporis compris la
   * première année d'activité (voir `seuilsTvaPourAnnee`) — ce n'est PLUS le
   * seuil plein de la table pour une entreprise créée en cours d'année.
   */
  readonly franchiseTva: Resolution<SeuilsTva>;
  /**
   * Depuis quand collecter, en tenant compte du CA encaissé l'année
   * PRÉCÉDENTE — c'est la question que `franchiseTva` seul ne peut pas
   * répondre : il ne regarde que l'année en cours, donc jamais un
   * encaissement de décembre dernier. Voir `assujettissementTva`.
   */
  readonly assujettissementTva: Resolution<StatutAssujettissementTva>;
  /** Chiffre d'affaires encaissé de l'année, hors taxes : l'assiette du plafond micro. */
  readonly caEncaisse: Euros;
  /**
   * L'encaissé de l'année au REÇU, l'assiette des deux seuils de TVA — voir
   * `encaissementsRecus` : c'est le montant qui a fait franchir le seuil.
   */
  readonly recuEncaisse: Euros;
}

/**
 * L'état de l'écran Argent, pour l'année choisie et à l'instant présent.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX PARAMÈTRES DE TEMPS, ET ILS NE SE CONFONDENT JAMAIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `maintenant` est un FAIT : l'instant où on regarde l'écran, qui gouverne
 * tout ce qui est instantané — le solde du compte, le disponible,
 * l'autonomie. Ces chiffres viennent tous de `pilote.tresorerie`, calculé
 * ci-dessous sur `maintenant` et sur RIEN d'autre.
 *
 * `annee` est un CHOIX : celle que l'en-tête de l'écran affiche.
 * Elle gouverne le chiffre d'affaires, les seuils et les provisions de
 * l'année — tout ce qui se compte « sur 2025 » plutôt qu'« à cet instant ».
 *
 * Par défaut, `annee` vaut l'année de `maintenant` : c'est le mois de
 * l'ouverture, avant tout choix, et c'est aussi ce qui permet à tous les
 * appelants antérieurs à ce paramètre — tests compris — de continuer à
 * fonctionner sans le fournir.
 *
 * Le bug corrigé par ce paramètre : au 1ᵉʳ janvier, `annee` valait la
 * nouvelle année de `maintenant`, `chiffreParMois` ne trouvait plus aucune
 * recette dedans, et le pilier Performance s'affichait vide — sans qu'aucun
 * geste ne permette de revoir l'année qui venait de se terminer.
 */
export function etatArgent(
  faits: Faits,
  echeances: readonly Echeance[] = faits.echeances,
  maintenant: Date = new Date(),
  annee: number = maintenant.getFullYear()
): EtatArgent {
  const parMois = chiffreParMois(faits, annee);
  const caRealise = euros(parMois.reduce<number>((s, m) => s + m.realise, 0));
  const caEncaisse = euros(parMois.reduce<number>((s, m) => s + m.encaisse, 0));
  // `maintenant`, jamais `annee` : c'est le compte en banque à l'instant où on
  // regarde, quelle que soit l'année parcourue à l'écran. Voir la note
  // ci-dessus et le test « changer l'année ne change pas le solde ».
  const pilote = etatPilote(faits, echeances, maintenant);

  // Un mois quelconque de l'année choisie : `plafondMicro` ne distingue que
  // des PÉRIODES pluriannuelles (voir sa table), donc n'importe quel mois de
  // `annee` désigne la même période que n'importe quel autre. Prendre le mois
  // réel de `maintenant` désignerait la période de 2026 en consultant 2024.
  const m = mois(`${annee}-01`);
  const type = faits.entreprise.typeActivite;
  const debutActivite = faits.entreprise.debutActivite;
  const encours = encoursDe(facturesSuivies(faits, maintenant));

  // Le CA de l'année PRÉCÉDENTE : c'est lui que l'ancien calcul ignorait
  // entièrement, et c'est le bug remonté — un encaissement de décembre
  // dernier, avec TVA déjà collectée dessus, restait invisible une fois
  // l'application ouverte l'année suivante.
  //
  // Au reçu, comme le passage (`encaissementsRecus`, lot 69 bis).
  const recusDe = (debut: string) => encaissementsRecus(faits).filter((r) => r.encaisseeLe.startsWith(debut));
  const somme = (l: ReturnType<typeof recusDe>): Euros => euros(l.reduce<number>((s, r) => s + r.montant, 0));

  return {
    seuils: {
      plafondMicro: plafondMicro(m, type, debutActivite),
      franchiseTva: seuilsTvaPourAnnee(annee, type, debutActivite),
      assujettissementTva: assujettissementTva({
        annee, type, debutActivite,
        caAnneePrecedente: somme(recusDe(`${annee - 1}-`)),
        parMoisAnneeEnCours: parMois.map((mc) => ({ mois: mc.mois, encaisse: somme(recusDe(mc.mois)) })),
        encaissementsAnneeEnCours: recusDe(`${annee}-`)
      }),
      caEncaisse,
      recuEncaisse: somme(recusDe(`${annee}-`))
    },
    annee,
    parMois,
    caEncaisse,
    caRealise,
    // Compté facture par facture, et sur TOUTES les années : une facture de
    // l'an dernier qui n'est pas réglée reste due au 1er janvier. La borner à
    // l'année en cours ferait disparaître de l'écran exactement celle qu'il
    // faut aller chercher.
    resteARentrer: encours.resteARentrer,
    resteARentrerNombre: encours.nombre,
    tresorerie: pilote.tresorerie,
    voletConstate: pilote.voletConstate,
    voletAProvisionner: pilote.voletAProvisionner,
    provisionsParNature: pilote.provisionsParNature,
    provisionImpotRevenu: pilote.provisionImpotRevenu,
    soldeImpotPrecedent: pilote.soldeImpotPrecedent,
    couvertureProvisions: pilote.tresorerie.provisions <= 0
      ? 1
      : Math.min(1, Math.max(0, pilote.tresorerie.solde / pilote.tresorerie.provisions))
  };
}
// Le dossier de TVA d'une période vit à part, avec le contexte des dépenses :
// les obligations le lisent aussi, et ce module emporterait sinon toute la
// trésorerie dans le paquet différé de « à traiter ».
export { dossierTvaDuTrimestre } from './selecteurs.dossierTva';

/* ─────────────────────────────────────────────────────────────────────────
   Où va l'argent disponible, mois après mois
   ───────────────────────────────────────────────────────────────────────── */

/** Combien de mois la projection couvre. Un an : au-delà, tout est fiction. */
const MOIS_PROJETES = 12;

export interface EtatProjection {
  readonly projection: ProjectionSolde;
  /**
   * L'hypothèse de dépenses courantes retenue, ou `null` si l'historique est
   * trop court pour en tirer une.
   *
   * L'écran doit le dire : une projection sans dépenses est optimiste, et
   * l'optimisme est le sens dangereux de l'erreur sur une trésorerie.
   */
  readonly depensesMensuelles: Euros | null;
  /**
   * Le taux de charges appliqué aux encaissements à venir.
   *
   * `null` quand le barème ne couvre pas la période : la projection retient
   * alors zéro et surestime le disponible d'un quart. Elle doit le dire au
   * lieu de présenter le résultat comme un chiffre.
   */
  readonly tauxDeCharges: number | null;
  /**
   * Le mois où la TVA commencera à s'appliquer si le planning se réalise, quand
   * seul le planning l'annonce — `null` sinon. Une hypothèse : l'écran la dit.
   */
  readonly passageTvaPrevu: Mois | null;
  /** Ce qu'on s'est réellement versé, mois par mois, sur l'année écoulée. */
  readonly versementsPasses: readonly { readonly mois: Mois; readonly montant: Euros }[];
  /**
   * Les encaissements attendus de chaque mois, en deux parts — les factures
   * émises, le planning signé —, alignés sur `projection.mois`. TVA comprise :
   * c'est ce qui entre sur le compte ; le chiffre d'affaires hors taxes est
   * `projection.mois[i].encaissements`.
   */
  readonly attendus: readonly { readonly factures: Euros; readonly planning: Euros }[];
  /** Ce qui quitte le compte pour le dû, mois par mois, aligné sur `projection.mois`. */
  readonly sorties: readonly (readonly SortieDeCharge[])[];
  /** Le dû d'aujourd'hui, posé à ses dates — au-delà de l'horizon compris. */
  readonly duDate: readonly SortieDeCharge[];
  /** Les mêmes encaissements attendus, un par un et au jour. */
  readonly attendusDates: readonly EncaissementAttendu[];
  /** Le solde du compte aujourd'hui, le point de départ du solde prévu. */
  readonly solde: Euros;
}

/**
 * Les dépenses payées d'un mois ordinaire (`moisDUnMoisOrdinaire`) — ou `null`
 * si l'historique est trop court.
 *
 * Au TTC par défaut : c'est ce qui sort du compte, et la Trésorerie projette
 * le compte. Le bénéfice passe `cout`, le coût réel de l'Analyse — une
 * dépense dont on récupère la TVA ne coûte pas son TTC. Une fenêtre, deux
 * bases : chacune répond à sa question, la fenêtre ne change pas d'un écran
 * à l'autre.
 *
 * Des mois à zéro ne sont pas un historique : sans AUCUNE dépense enregistrée,
 * on ne sait pas ce que coûte le mois — on ne sait pas non plus qu'il ne
 * coûte rien. Moyenner des zéros répondrait « zéro » à une question qui n'a
 * pas de réponse.
 */
export function depensesMoyennesRecentes(
  faits: Faits, m0: Mois, cout: CoutDeDepense = auTtc
): Euros | null {
  if (faits.depenses.length === 0) return null;
  return depensesMensuellesMoyennes(moisDUnMoisOrdinaire(faits, m0).map((m) => depensesPayeesDuMois(faits, m, cout)));
}

type CoutDeDepense = (d: Faits['depenses'][number]) => number;
const auTtc: CoutDeDepense = (d) => d.montantTtc;

/**
 * Les dépenses payées d'un mois, quelle que soit leur date dans le mois.
 *
 * Toute la date de paiement compte, même après aujourd'hui : le solde dérivé
 * (`soldeDerive`) retire une dépense dès qu'elle est saisie payée. N'en
 * compter ici que la part passée rouvrirait le double compte que
 * `depensesRestantesDuMois` ferme — une dépense datée du 28, déjà au solde,
 * serait encore attendue.
 */
export function depensesPayeesDuMois(faits: Faits, m: Mois, cout: CoutDeDepense = auTtc): Euros {
  return euros(faits.depenses
    .filter((d) => d.payeeLe !== null && d.payeeLe.startsWith(m))
    .reduce<number>((s, d) => s + cout(d), 0));
}

/**
 * Ce que le mois `m0` attend encore de dépenses, sur la même base que la
 * moyenne (`cout`) — `null` sans moyenne. Voir `depensesRestantesDuMois`.
 */
export function depensesRestantesDuMoisCourant(
  faits: Faits, m0: Mois, moyenne: Euros | null, cout: CoutDeDepense = auTtc
): Euros | null {
  return moyenne === null ? null : depensesRestantesDuMois(moyenne, depensesPayeesDuMois(faits, m0, cout));
}

/**
 * Ce que le compte devient sur douze mois, avec et sans se verser.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * D'OÙ VIENNENT LES ENCAISSEMENTS ATTENDUS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * De deux sources, et d'aucune autre — surtout pas d'une extrapolation du
 * passé (voir `encaissementsAttendusParMois`) :
 *
 *  1. les factures **déjà émises et non réglées**, portées au mois de leur
 *     échéance. C'est un fait : le document est parti, la somme est due ;
 *  2. le **revenu prévu au planning** des mois à venir, décalé du délai de
 *     paiement du client. C'est le rythme que l'utilisateur a lui-même saisi,
 *     pas une tendance devinée.
 *
 * Une facture échue depuis longtemps et toujours impayée est portée au mois
 * COURANT plutôt qu'à sa date passée : l'argent n'est pas rentré, mais il
 * n'est pas perdu non plus, et le faire disparaître de la projection
 * reviendrait à l'abandonner sans le dire.
 */
export function etatProjection(
  faits: Faits,
  maintenant: Date = new Date(),
  /**
   * L'horizon, douze mois par défaut. La Trésorerie va jusqu'au 31 décembre
   * de l'année suivante : son graphe se lit par année, et s'arrêtait en
   * octobre 2027 quand on l'ouvrait en novembre 2026 (lot 89).
   */
  nombreDeMois: number = MOIS_PROJETES
): EtatProjection {
  const m0 = moisCourant(maintenant);
  const moisProjetes = Array.from({ length: nombreDeMois }, (_, i) => decalerMois(m0, i));
  const lire = (f: Faits) => encaissementsAttendusDates(faits, moisProjetes, maintenant, tauxTvaDuPlanning(f));
  const premiers = lire(faits);
  const premier = attendusParMois(premiers, moisProjetes);
  // Ligne 283 : un franchissement que seul le planning annonce. Les faits
  // hypothétiques portent ce mois comme option de TVA : le taux du planning
  // ET le calendrier des déclarations (`obligationsDeTva`) en découlent par
  // leurs propres règles — aucune date de CA3 inventée ici.
  const enFrance = clientEnFrance(faits);
  const duSeuil = attendusParMois(premiers.filter((e) => enFrance(e.clientNom)), moisProjetes);
  const passageTvaPrevu = passageATvaPrevu(faits, duSeuil.factures, duSeuil.planning);
  const faitsTva: Faits = passageTvaPrevu === null
    ? faits
    : { ...faits, entreprise: { ...faits.entreprise, tvaDepuis: passageTvaPrevu } };
  const attendusDates = passageTvaPrevu === null ? premiers : lire(faitsTva);
  const { factures, planning, tvaFactures, tvaPlanning } = passageTvaPrevu === null
    ? premier
    : attendusParMois(attendusDates, moisProjetes);

  const pilote = etatPilote(faits, faits.echeances, maintenant);
  const taux = tauxDeChargesAu(faits, m0);
  const depenses = depensesMoyennesRecentes(faits, m0);
  // Faute de barème, zéro : la projection est alors trop haute d'un quart,
  // et `tauxDeCharges` à `null` oblige l'écran à le dire.
  const tauxRetenu = taux.statut === 'refuse' ? 0 : taux.valeur;
  const hors = moisProjetes.map((m) => ({
    mois: m, encaissements: euros((factures.get(m) ?? 0) + (planning.get(m) ?? 0))
  }));
  const impots = impotDesAttendus(faits, pilote, hors);
  const entrees = hors.map((e, i) => ({
    ...e,
    tva: euros((tvaFactures.get(e.mois) ?? 0) + (tvaPlanning.get(e.mois) ?? 0)),
    impot: impots[i] ?? euros(0)
  }));
  // Les obligations ne se lisent qu'une fois, et seulement s'il y a de la TVA
  // à dater : un franchisé sans achat hors de France n'en a jamais besoin.
  let obligations: readonly Obligation[] | null = null;
  let obligationsPrevues: readonly Obligation[] | null = null;
  const tvas = (): readonly Obligation[] => (obligations ??= obligationsDeTva(faits, maintenant, nombreDeMois));
  // Le dû d'aujourd'hui garde le calendrier RÉEL ; seuls les encaissements à
  // venir suivent le passage prévu (`faitsTva`).
  const tvasPrevues = (): readonly Obligation[] =>
    (faitsTva === faits ? tvas() : (obligationsPrevues ??= obligationsDeTva(faitsTva, maintenant, nombreDeMois)));
  const duDate = sortiesDuDu(faits, pilote, maintenant, () => prochaineLimiteDeTva(tvas()));
  const sorties = sortiesParMois([
    ...duDate,
    ...sortiesAVenir(faits, pilote, entrees, tauxRetenu, maintenant, (m) => limiteDeLaTvaDuMois(tvasPrevues(), m))
  ], moisProjetes);

  return {
    depensesMensuelles: depenses,
    tauxDeCharges: taux.statut === 'refuse' ? null : taux.valeur,
    projection: projeterDisponible({
      depart: pilote.tresorerie.dispo,
      reserve: pilote.tresorerie.reserve,
      entrees,
      tauxDeCharges: tauxRetenu,
      depensesMensuelles: depenses ?? euros(0),
      // Le départ a déjà payé les dépenses du mois : il n'en reste que le reste.
      depensesPremierMois: depensesRestantesDuMoisCourant(faits, m0, depenses) ?? euros(0),
      // Et le versement à soi du mois, s'il est parti : même lecteur que le
      // détail du mois de la Rémunération, pour qu'un seul « déjà versé » existe.
      dejaVerseCeMois: remunerationDuMois(faits, m0),
      soldeDepart: pilote.tresorerie.solde,
      chargesPayees: sorties.map(totalDesSorties),
      sansVersementTenable: pilote.foyerIncomplet !== null
    }),
    // Ce qui entre sur le compte : la TVA d'un redevable arrive avec.
    attendus: moisProjetes.map((m) => ({
      factures: euros((factures.get(m) ?? 0) + (tvaFactures.get(m) ?? 0)),
      planning: euros((planning.get(m) ?? 0) + (tvaPlanning.get(m) ?? 0))
    })),
    sorties,
    duDate,
    attendusDates,
    passageTvaPrevu,
    solde: pilote.tresorerie.solde,
    // Sur l'année écoulée, mois courant inclus : c'est la question « est-ce
    // que je me verse plus ou moins que ce que je peux ? ».
    versementsPasses: Array.from({ length: 12 }, (_, i) => {
      const m = decalerMois(m0, i - 11);
      return { mois: m, montant: remunerationDuMois(faits, m) };
    })
  };
}



/**
 * Le mois où la TVA deviendrait due si les encaissements attendus arrivent,
 * quand ce n'est pas déjà le cas — ou `null`.
 *
 * La règle des seuils est celle du réel (`tvaDueDepuis`), appliquée aux
 * encaissements reçus PLUS les attendus, datés au 15 de leur mois : le seuil
 * majoré dès le mois du franchissement, le seuil de base au 1er janvier
 * suivant. Avant le passage, hors taxes et reçu se confondent (franchise) :
 * les montants attendus sont bien ceux que la règle compte.
 *
 * Sans elle, le planning qui franchissait le seuil en août laissait ses
 * factures de septembre sans TVA dans la projection, et la Trésorerie
 * ignorait la première déclaration à payer.
 */
export function passageATvaPrevu(
  faits: Faits, factures: ReadonlyMap<Mois, number>, planning: ReadonlyMap<Mois, number>
): Mois | null {
  const reel = debutTvaEffectif(faits);
  const attendus = [...new Set([...factures.keys(), ...planning.keys()])].map((m) => ({
    encaisseeLe: `${m}-15`, montant: (factures.get(m) ?? 0) + (planning.get(m) ?? 0)
  })).filter((e) => e.montant > 0);
  if (attendus.length === 0) return null;
  const r = tvaDueDepuis([...encaissementsRecus(faits), ...attendus],
    faits.entreprise.typeActivite, faits.entreprise.debutActivite);
  const prevu = r.statut === 'refuse' ? null : r.valeur?.mois ?? null;
  return prevu !== null && (reel === null || prevu < reel) ? prevu : null;
}

/**
 * Les déclarations de TVA de l'année qui vient — CA3, CA12, celle d'un achat
 * autoliquidé —, lues sur les obligations (lot 53), qui seules connaissent ces
 * calendriers. Une déclaration en retard compte : elle se paie maintenant.
 */
function obligationsDeTva(faits: Faits, maintenant: Date, nombreDeMois: number): readonly Obligation[] {
  const aujourdhui = dateDuJour(maintenant);
  return obligationsEntre(faits, decaler(aujourdhui, -120), decaler(aujourdhui, 35 + Math.ceil(nombreDeMois * 30.5)), aujourdhui)
    .filter((o) => o.nature === 'tva');
}

/**
 * Le jour où la TVA à reverser quitte le compte : la prochaine déclaration de
 * TVA à payer. `null` quand aucune n'est prévue sur l'année qui vient.
 */
/* Le jour inconnu suit la date : la fin du mois place la sortie dans le
   calendrier, mais la Trésorerie l'affichait « 30 juin » — une date que les
   Obligations disent ne pas connaître. */
function prochaineLimiteDeTva(tvas: readonly Obligation[]): { readonly le: DateISO; readonly jourInconnu: boolean } | null {
  return tvas
    .flatMap((o) => (o.paiement !== undefined && o.paiement.etat !== 'fait'
      ? [{ le: dateDeLEtape(o.paiement), jourInconnu: o.paiement.limite.statut === 'refuse' }] : []))
    .sort((a, b) => (a.le < b.le ? -1 : a.le > b.le ? 1 : Number(b.jourInconnu) - Number(a.jourInconnu)))[0] ?? null;
}

/**
 * Le jour où la TVA encaissée un mois donné quitte le compte : la déclaration
 * dont la période le couvre — la CA3 du mois ou du trimestre, la CA12 de
 * l'année. Une période à venir n'a pas encore de paiement (rien n'y est
 * encaissé) : sa déclaration porte la même limite. Les acomptes du régime
 * simplifié portent aussi un mois, mais pas de montant : ils ne règlent pas
 * la TVA d'un mois désigné, et ne sont pas lus ici.
 */
function limiteDeLaTvaDuMois(tvas: readonly Obligation[], m: Mois): DateISO | null {
  const trimestre = `${m.slice(0, 4)}-T${Math.floor((Number(m.slice(5, 7)) - 1) / 3) + 1}`;
  const o = tvas.find((x) => (x.id.startsWith('ca3-') || x.id.startsWith('ca12-'))
    && [m, trimestre, m.slice(0, 4)].includes(x.periode));
  const etape = o?.paiement ?? o?.declaration;
  return etape === undefined ? null : dateDeLEtape(etape);
}

/**
 * Le taux de TVA auquel le planning sera facturé : le taux normal du barème
 * quand l'entreprise est redevable au mois de la facture, rien sinon.
 *
 * Rien non plus pour un client établi hors de France : une prestation de
 * services à un professionnel étranger se facture hors taxes, la TVA étant
 * due par le preneur (CGI, art. 259 et 283-2). Lui prêter 20 % ferait entrer
 * puis sortir une TVA qui n'existe pas.
 */
export function tauxTvaDuPlanning(faits: Faits): (clientNom: string, emiseLe: DateISO) => number {
  const pays = new Map(faits.clients.map((c) => [c.nom, c.pays.trim().toUpperCase()]));
  return (clientNom, emiseLe) => {
    const p = pays.get(clientNom) ?? '';
    return regimeTvaAu(faits, emiseLe.slice(0, 7) as Mois) === 'assujetti' && (p === '' || p === 'FR')
      ? TAUX_TVA_NORMAL.taux
      : 0;
  };
}
