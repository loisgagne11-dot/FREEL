/**
 * La version banque de la Synthèse (lot 72, demande du propriétaire du 19/12) :
 * la même entreprise, lue par celui qui prête.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SECONDE LECTURE, PAS UN SECOND CALCUL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La Synthèse répond à l'entrepreneur : ce qui lui reste, tout payé, sur des
 * mois entiers. Une banque lit autre chose : le revenu imposable de chaque
 * année — en micro, le chiffre d'affaires après l'abattement forfaitaire —,
 * moyenné sur deux ou trois ans. Sur le jeu d'essai, la Synthèse posait son
 * repère de mensualité sur 3 948 € par mois quand la moyenne des revenus
 * imposables 2025 et 2026 donne ≈ 2 950 € : un quart de moins, et le dossier
 * annonçait une capacité que la banque ne retrouverait pas.
 *
 * Rien n'est recalculé ici. Le chiffre d'affaires est l'encaissé hors taxes
 * de l'Analyse (`recettesEncaissees`), l'abattement celui du barème
 * (`revenuApresAbattement`), le projeté celui du Pilote (`beneficeNetProjete`),
 * le planning celui de l'onglet Missions (`etatDuCarnet`), la trésorerie
 * celle du Pilote (`tresorerieDouzeMois`). Ce module ne pose que les règles
 * de la lecture bancaire : quelles années, quelle moyenne, quelle mensualité.
 *
 * Chargé avec la version banque, à la demande : il tire le carnet et la
 * projection, que ni l'entrée ni la Synthèse n'ont à porter.
 */
import { echeanceEnCours } from '../domain/calculs/carnetDeCommandes';
import { decalerMois } from '../domain/calculs/periode';
import { tarifALaDate } from '../domain/calculs/planification';
import { recouvrementDe } from '../domain/calculs/recouvrement';
import { revenuApresAbattement, tauxAbattement } from '../domain/bareme/abattement';
import { dureeMaxHcsf, tauxEffortHcsf } from '../domain/bareme/hcsf';
import type { DateISO, Euros, Mois, Resolution, TypeActivite } from '../domain/types';
import { euros } from '../domain/types';
import type { Faits } from './schema';
import { dateDuJour, debutTvaLe, moisCourant, recettesEncaissees, vlAu } from './selecteurs';
import { premierMoisConnu } from './selecteurs.debut';
import { poidsParClientEntre } from './selecteurs.activite';
import { beneficeNetProjete, encoursParAnciennete, moisEntre, realiseEtEncaisse } from './selecteurs.analyse';
import { etatDuCarnet } from './selecteurs.carnet';
import { obligationsEntre } from './selecteurs.obligations';
import { type EtatDesDeclarations, etatDesDeclarations } from './selecteurs.synthese';
import { tresorerieDouzeMois } from './selecteurs.tresorerie';
import { facturesSuivies } from './selecteurs.suivi';

/* ─────────────────────────────────────────────────────────────────────────
   L'en-tête : qui est l'entreprise
   ───────────────────────────────────────────────────────────────────────── */

export interface IdentiteBanque {
  readonly nom: string | null;
  /** Les neuf premiers chiffres du SIRET ; `null` si le SIRET saisi n'en a pas quatorze. */
  readonly siren: string | null;
  readonly codeApe: string | null;
  readonly adresse: string | null;
  readonly debutActivite: DateISO | null;
  readonly typeActivite: TypeActivite;
  readonly versementLiberatoire: boolean;
  /** Le jour depuis lequel la TVA est due ou optée (`debutTvaLe`) ; `null` en franchise. */
  readonly tvaDepuisLe: DateISO | null;
  /** Ce qui manque à l'en-tête pour présenter l'entreprise, dans l'ordre de l'en-tête. */
  readonly manque: readonly string[];
}

/**
 * Le SIREN d'un SIRET : ses neuf premiers chiffres.
 *
 * Un SIRET saisi « 123 456 789 00012 » (avec ses espaces, comme sur l'avis
 * SIRENE) ou à treize chiffres n'est pas refusé à la saisie : un SIREN tiré
 * de treize chiffres serait un numéro faux imprimé sous le nom de
 * l'entreprise. Seul un SIRET complet en donne un.
 */
export function sirenDe(siret: string): string | null {
  const chiffres = siret.replace(/\s+/gu, '');
  if (/^\d{14}$/u.test(chiffres)) return chiffres.slice(0, 9);
  if (/^\d{9}$/u.test(chiffres)) return chiffres;
  return null;
}

const ouNull = (s: string): string | null => (s.trim() === '' ? null : s.trim());

function identiteDe(faits: Faits, m0: Mois): IdentiteBanque {
  const e = faits.entreprise;
  const siren = sirenDe(e.siret);
  const lieu = [e.codePostal.trim(), e.ville.trim()].filter((x) => x !== '').join(' ');
  const adresse = [e.adresse.trim(), lieu].filter((x) => x !== '').join(', ');
  const manque = [
    ...(ouNull(e.nom) === null ? ['le nom de l’entreprise'] : []),
    ...(siren === null ? ['le SIRET'] : []),
    ...(e.debutActivite === null ? ['la date de début d’activité'] : [])
  ];
  return {
    nom: ouNull(e.nom),
    siren,
    codeApe: ouNull(e.codeApe),
    adresse: ouNull(adresse),
    debutActivite: e.debutActivite,
    typeActivite: e.typeActivite,
    versementLiberatoire: vlAu(faits, m0),
    tvaDepuisLe: debutTvaLe(faits),
    manque
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   Les années : ce que la banque lit sur les avis d'imposition
   ───────────────────────────────────────────────────────────────────────── */

export interface AnneeBanque {
  readonly annee: number;
  /** Les mois d'activité comptés : du début (ou de janvier) à décembre, ou au mois courant. */
  readonly mois: number;
  /** L'année de création, commencée après janvier : elle ne compte pas douze mois. */
  readonly creation: boolean;
  /** L'année en cours : ses montants courent jusqu'à aujourd'hui. */
  readonly enCours: boolean;
  /** Encaissé hors taxes sur la période : la base déclarée à l'URSSAF. */
  readonly chiffreDAffaires: Euros;
  /** Le revenu imposable : le chiffre d'affaires après l'abattement du barème. */
  readonly revenuImposable: Resolution<Euros>;
  /** L'année en cours seule : son chiffre d'affaires projeté au 31 décembre, et le revenu qui s'en déduit. */
  readonly projete: { readonly chiffreDAffaires: Euros; readonly revenuImposable: Resolution<Euros> } | null;
}

/** Une banque lit deux ou trois années ; au-delà, l'historique ne change plus sa décision. */
const ANNEES_LUES = 3;

function anneesDe(faits: Faits, premier: Mois, m0: Mois, maintenant: Date): readonly AnneeBanque[] {
  const anneeCourante = Number(m0.slice(0, 4));
  const premiereAnnee = Math.max(Number(premier.slice(0, 4)), anneeCourante - (ANNEES_LUES - 1));
  const recettes = recettesEncaissees(faits);
  const type = faits.entreprise.typeActivite;
  const projete = beneficeNetProjete(faits, maintenant);
  const annees: AnneeBanque[] = [];
  for (let a = premiereAnnee; a <= anneeCourante; a += 1) {
    const janvier = `${a}-01` as Mois;
    const du = premier > janvier ? premier : janvier;
    const enCours = a === anneeCourante;
    const au = enCours ? m0 : `${a}-12` as Mois;
    const ca = euros(recettes
      .filter((r) => r.encaisseeLe.slice(0, 7) >= du && r.encaisseeLe.slice(0, 7) <= au)
      .reduce((t, r) => t + r.montant, 0));
    annees.push({
      annee: a,
      mois: moisEntre(du, au).length,
      creation: du === premier && premier.slice(5) !== '01',
      enCours,
      chiffreDAffaires: ca,
      // L'abattement de l'année se lit au barème de décembre : c'est l'année
      // fiscale entière qui le porte, pas le mois de chaque encaissement.
      revenuImposable: revenuApresAbattement(ca, `${a}-12` as Mois, type),
      projete: enCours && projete.statut !== 'refuse'
        ? {
          chiffreDAffaires: projete.valeur.composition.encaisse,
          revenuImposable: revenuApresAbattement(projete.valeur.composition.encaisse, `${a}-12` as Mois, type)
        }
        : null
    });
  }
  return annees;
}

/* ─────────────────────────────────────────────────────────────────────────
   Le revenu retenu : la moyenne qu'une banque fait
   ───────────────────────────────────────────────────────────────────────── */

export interface RevenuRetenu {
  /** Les années moyennées, de la plus ancienne à la plus récente. */
  readonly annees: readonly number[];
  /** L'année en cours y est, à son montant projeté : elle attend son avis d'imposition. */
  readonly avecAnneeEnCours: boolean;
  /** La moyenne annuelle des revenus imposables. */
  readonly annuel: Euros;
  /** La même, au mois : ce que la règle du taux d'effort multiplie. */
  readonly mensuel: Euros;
}

/**
 * Le revenu qu'une banque retient : la moyenne des revenus imposables annuels,
 * ramenée au mois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES ANNÉES ENTIÈRES, MÊME QUAND L'ACTIVITÉ NE L'EST PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'avis d'imposition de l'année de création porte le revenu de ses seuls
 * mois d'activité : 18 216 € pour neuf mois au jeu d'essai. La banque moyenne
 * des avis, pas des mois — diviser par vingt et un mois d'activité aurait
 * donné ≈ 3 370 € au lieu de ≈ 2 950 €, et le dossier aurait encore promis
 * plus que la banque n'en lira. La lecture reste donc prudente, et l'écran
 * nomme l'année de création avec ses mois.
 *
 * `avecAnneeEnCours` dit l'autre choix : l'année en cours n'est retenue
 * qu'une fois son avis reçu. La version banque montre les deux lectures et
 * imprime celle que l'entrepreneur choisit, nommée comme telle.
 */
export function revenuRetenu(annees: readonly AnneeBanque[], avecAnneeEnCours: boolean): Resolution<RevenuRetenu> {
  const lues = annees
    .filter((a) => (a.enCours ? avecAnneeEnCours : true))
    .slice(-ANNEES_LUES);
  if (lues.length === 0) {
    return { statut: 'refuse', motif: 'Aucune année close : une banque attend au moins un avis d’imposition.' };
  }
  const utilisables: Exclude<Resolution<Euros>, { statut: 'refuse' }>[] = [];
  for (const a of lues) {
    const r = a.enCours ? a.projete?.revenuImposable ?? a.revenuImposable : a.revenuImposable;
    if (r.statut === 'refuse') return r;
    utilisables.push(r);
  }
  const annuel = utilisables.reduce((t, r) => t + r.valeur, 0) / lues.length;
  const valeur: RevenuRetenu = {
    annees: lues.map((a) => a.annee),
    avecAnneeEnCours: lues.some((a) => a.enCours),
    annuel: euros(annuel),
    mensuel: euros(annuel / 12)
  };
  const [premiere] = utilisables;
  if (premiere === undefined) return { statut: 'refuse', motif: 'Aucune année lue.' };
  const hypothese = utilisables.find((r) => r.statut === 'hypothese');
  if (hypothese !== undefined) return { ...hypothese, valeur };
  /* Une année projetée est une prévision, même lue sur un barème publié : la
     moyenne qui la contient ne se publie pas. */
  if (valeur.avecAnneeEnCours) {
    const derniere = lues[lues.length - 1]?.annee ?? Number(premiere.verifieLe.slice(0, 4));
    return { statut: 'hypothese', valeur, source: `${premiere.source} ; ${derniere} projetée au 31 décembre`, verifieLe: premiere.verifieLe, depuis: `${derniere}-01` as Mois };
  }
  return { statut: 'publie', valeur, source: premiere.source, verifieLe: premiere.verifieLe };
}

/* ─────────────────────────────────────────────────────────────────────────
   La capacité d'emprunt : la règle, appliquée aux saisies du moment
   ───────────────────────────────────────────────────────────────────────── */

export interface SaisiesDEmprunt {
  /** Les mensualités de crédit déjà en cours (auto, consommation…), assurance comprise. */
  readonly mensualitesEnCours: number;
  /** Le taux annuel du crédit, assurance comprise, en pour cent ; `null` tant qu'il n'est pas saisi. */
  readonly tauxAnnuelPourcent: number | null;
  readonly dureeAnnees: number;
  readonly apport: number;
}

export interface CapaciteDEmprunt {
  readonly mensualiteMax: Euros;
  /** Ce qui reste pour un nouveau crédit, mensualités en cours déduites ; jamais négatif. */
  readonly mensualitePossible: Euros;
  /** `null` sans taux saisi : on ne choisit pas le taux d'une banque à sa place. */
  readonly montant: Euros | null;
  /** Le montant empruntable et l'apport. */
  readonly budget: Euros | null;
}

/**
 * Le capital qu'une mensualité rembourse, à taux et durée donnés : la formule
 * de l'annuité constante, C = M × (1 − (1 + i)⁻ⁿ) / i, au taux mensuel i sur
 * n mois. À taux nul, C = M × n — la formule générale diviserait par zéro.
 */
export function capitalEmpruntable(mensualite: number, tauxAnnuelPourcent: number, dureeAnnees: number): Euros {
  const n = Math.round(dureeAnnees * 12);
  if (mensualite <= 0 || n <= 0) return euros(0);
  const i = tauxAnnuelPourcent / 100 / 12;
  if (i === 0) return euros(mensualite * n);
  return euros((mensualite * (1 - (1 + i) ** -n)) / i);
}

/**
 * La capacité d'emprunt : le taux d'effort sur le revenu retenu, moins ce qui
 * se rembourse déjà. Le revenu est celui de la banque (`revenuRetenu`), pas
 * le résultat de l'Analyse : c'était l'écart que le lot corrige.
 */
export function capaciteDEmprunt(revenuMensuel: number, tauxEffort: number, s: SaisiesDEmprunt): CapaciteDEmprunt {
  const mensualiteMax = revenuMensuel * tauxEffort;
  const mensualitePossible = Math.max(0, mensualiteMax - Math.max(0, s.mensualitesEnCours));
  const montant = s.tauxAnnuelPourcent === null || !Number.isFinite(s.tauxAnnuelPourcent) || s.tauxAnnuelPourcent < 0
    ? null
    : capitalEmpruntable(mensualitePossible, s.tauxAnnuelPourcent, s.dureeAnnees);
  return {
    mensualiteMax: euros(mensualiteMax),
    mensualitePossible: euros(mensualitePossible),
    montant,
    budget: montant === null ? null : euros(montant + Math.max(0, s.apport))
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'activité en cours : ce qui rassure sur demain
   ───────────────────────────────────────────────────────────────────────── */

export interface MissionBanque {
  readonly client: string;
  readonly depuis: DateISO | null;
  /** Le tarif du jour : celui du rythme qui couvre aujourd'hui, sinon celui de la mission. */
  readonly tjm: Euros;
  /** Un tarif différent déjà posé au planning, et son premier jour ; `null` s'il n'y en a pas. */
  readonly prochainTarif: { readonly tjm: Euros; readonly depuis: DateISO } | null;
  /** L'échéance du contrat (reconductions comprises) ; `null` : sans date de fin. */
  readonly fin: DateISO | null;
}

export interface PlanningBanque {
  /** Du mois courant au dernier mois qui a des jours au planning. */
  readonly du: Mois;
  readonly jusquA: Mois | null;
  /** Les jours au planning des missions signées : la rangée de l'onglet Missions. */
  readonly jours: number;
  /** Leur valeur hors taxes : le réalisé prévu de l'Analyse, mois par mois. */
  readonly montant: Euros;
}

/**
 * Les missions signées en cours, au tarif du jour.
 *
 * Le TJM de la fiche ne suffit pas : le jeu d'essai porte 480 € sur la
 * mission et 500 € sur le rythme de 2027. Imprimer 480 € taisait la hausse
 * déjà signée, et le montant du planning (au tarif de chaque jour) ne
 * retombait plus sur « jours × TJM » de la même page. Le tarif se lit donc
 * comme la facture le lit (`tarifALaDate`), sur le premier client de la
 * mission — celui qui la facture.
 */
function missionsEnCours(faits: Faits, aujourdhui: DateISO): readonly MissionBanque[] {
  return faits.missions
    .filter((m) => m.statut === 'active')
    .map((m): MissionBanque => {
      const rythmes = m.entites[0]?.rythmes ?? [];
      const tjm = tarifALaDate(aujourdhui, rythmes, m.tjm);
      const suivant = rythmes
        .filter((r) => r.du > aujourdhui && (r.tjm ?? m.tjm) !== tjm)
        .sort((a, b) => (a.du < b.du ? -1 : 1))[0];
      return {
        client: m.clientNom.trim() || m.description.trim() || 'Client non nommé',
        depuis: m.debut,
        tjm,
        prochainTarif: suivant === undefined ? null : { tjm: suivant.tjm ?? m.tjm, depuis: suivant.du },
        fin: echeanceEnCours(m, aujourdhui)
      };
    })
    .sort((a, b) => ((a.depuis ?? '') < (b.depuis ?? '') ? -1 : 1));
}

/**
 * Les jours au planning des douze prochains mois, et ce qu'ils valent.
 *
 * Le carnet signé de la Synthèse écarte une mission sans date de fin : son
 * reste ne se compte pas, et la carte disait « 0 j · 0 € » pendant que le
 * planning portait ≈ 115 jours de décembre à juin. Ici, on lit le planning
 * lui-même — la rangée « jours signés » de l'onglet Missions, et le réalisé
 * prévu de l'Analyse pour les mêmes mois : deux lecteurs d'un même planning,
 * aucun compte à part.
 */
function planningDe(faits: Faits, m0: Mois, maintenant: Date): PlanningBanque {
  const carnet = etatDuCarnet(faits, maintenant);
  const fin = decalerMois(m0, 11);
  const realise = realiseEtEncaisse(faits, maintenant, { du: m0, au: fin }).mois;
  let jours = 0;
  let jusquA: Mois | null = null;
  for (let i = 0; i < carnet.mois.length; i += 1) {
    const m = carnet.mois[i];
    const j = carnet.joursSignes[i] ?? null;
    if (m !== undefined && j !== null && j > 0) { jours += j; jusquA = m; }
  }
  const borne = jusquA;
  const montant = borne === null ? 0 : realise.filter((m) => m.mois <= borne).reduce((t, m) => t + m.realise, 0);
  return { du: m0, jusquA: borne, jours, montant: euros(montant) };
}

export interface ClientsBanque {
  /** Le premier client des douze derniers mois, et depuis quand il en est un. */
  readonly premier: { readonly nom: string; readonly part: number; readonly depuis: DateISO | null } | null;
  readonly nombre: number;
  readonly delaiMedian: number | null;
  readonly aEncaisser: Euros;
  readonly enRetard: Euros;
}

/** Le premier jour connu d'une relation : début d'une mission, émission ou encaissement d'une facture. */
function debutDeLaRelation(faits: Faits, nom: string): DateISO | null {
  const dates = [
    ...faits.missions.filter((m) => m.clientNom === nom).map((m) => m.debut),
    ...faits.recettes.filter((r) => r.clientNom === nom).flatMap((r) => [r.emiseLe, r.encaisseeLe])
  ].filter((d): d is DateISO => d !== null).sort();
  return dates[0] ?? null;
}

function clientsDe(faits: Faits, premier: Mois, m0: Mois, maintenant: Date): ClientsBanque {
  const du = decalerMois(m0, -11) > premier ? decalerMois(m0, -11) : premier;
  const poids = poidsParClientEntre(faits, du, m0);
  const tete = poids[0];
  const encours = encoursParAnciennete(faits, maintenant);
  return {
    premier: tete === undefined ? null : { nom: tete.nom, part: tete.part, depuis: debutDeLaRelation(faits, tete.nom) },
    nombre: poids.length,
    // La règle du Facturier sur toutes les factures suivies, comme la Synthèse.
    delaiMedian: recouvrementDe(facturesSuivies(faits, maintenant)).delaiMedian,
    aEncaisser: euros(encours.reduce((t, c) => t + c.montant, 0)),
    enRetard: euros(encours.filter((c) => c.anciennete !== 'non_echue').reduce((t, c) => t + c.montant, 0))
  };
}

export interface ComptesBanque {
  /** Le solde du compte professionnel, reconstitué des faits : celui du Pilote. */
  readonly solde: Euros;
  /** Ce qui est dû sur ce solde (URSSAF, TVA, impôt, CFE) : « Ce qui est dû » de la Trésorerie. */
  readonly provisions: Euros;
  readonly disponible: Euros;
  /** Le jour de la dernière opération importée d'un relevé ; `null` sans relevé. */
  readonly dernierReleve: DateISO | null;
}

function comptesDe(faits: Faits, maintenant: Date): ComptesBanque {
  const t = tresorerieDouzeMois(faits, maintenant).tresorerie;
  const dernierReleve = faits.mouvementsBancaires.reduce<DateISO | null>(
    (d, m) => (d === null || m.date > d ? m.date : d), null
  );
  return { solde: t.solde, provisions: t.provisions, disponible: t.dispo, dernierReleve };
}

/* ─────────────────────────────────────────────────────────────────────────
   Le calendrier : quand le dossier change de catégorie
   ───────────────────────────────────────────────────────────────────────── */

export interface JalonsBanque {
  readonly deuxAns: DateISO | null;
  readonly troisAns: DateISO | null;
  /** La première année civile d'activité entière ; son avis d'imposition arrive l'année suivante. */
  readonly premiereAnneePleine: number | null;
}

const anniversaire = (d: DateISO, ans: number): DateISO => `${Number(d.slice(0, 4)) + ans}${d.slice(4)}` as DateISO;

/**
 * Les jalons qu'une banque compte : deux ans d'activité, le premier avis d'une
 * année entière, trois ans. Un 29 février se reporte au 28 dans une année non
 * bissextile plutôt qu'au 1ᵉʳ mars : « deux ans » ne doit pas tomber un jour
 * après le délai.
 */
export function jalonsDe(debut: DateISO | null): JalonsBanque {
  if (debut === null) return { deuxAns: null, troisAns: null, premiereAnneePleine: null };
  const corrige = (d: DateISO): DateISO => (d.endsWith('-02-29') && !estBissextile(Number(d.slice(0, 4))) ? `${d.slice(0, 8)}28` as DateISO : d);
  const annee = Number(debut.slice(0, 4));
  return {
    deuxAns: corrige(anniversaire(debut, 2)),
    troisAns: corrige(anniversaire(debut, 3)),
    premiereAnneePleine: debut.slice(5) === '01-01' ? annee : annee + 1
  };
}

const estBissextile = (a: number): boolean => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

/* ─────────────────────────────────────────────────────────────────────────
   La page
   ───────────────────────────────────────────────────────────────────────── */

export interface MoisDeChiffre {
  readonly mois: Mois;
  /** Encaissé hors taxes ; le mois courant n'est pas fini. */
  readonly encaisse: Euros;
}

export interface SyntheseBanque {
  readonly aujourdhui: DateISO;
  readonly moisCourant: Mois;
  readonly premierMois: Mois | null;
  /** Les mois d'activité, celui-ci compris. */
  readonly moisDActivite: number;
  readonly identite: IdentiteBanque;
  readonly annees: readonly AnneeBanque[];
  /** Les deux lectures du revenu : sur les années closes, puis avec l'année en cours projetée. */
  readonly revenuAnneesCloses: Resolution<RevenuRetenu>;
  readonly revenuAvecAnneeEnCours: Resolution<RevenuRetenu>;
  /** Le taux d'abattement de l'année en cours : la page le nomme plutôt que de l'écrire en dur. */
  readonly abattement: Resolution<number>;
  readonly tauxEffort: Resolution<number>;
  readonly dureeMax: Resolution<number>;
  /** Le chiffre d'affaires de chaque mois, depuis le premier (36 au plus). */
  readonly caParMois: readonly MoisDeChiffre[];
  readonly missions: readonly MissionBanque[];
  readonly planning: PlanningBanque;
  readonly clients: ClientsBanque;
  readonly comptes: ComptesBanque;
  readonly jalons: JalonsBanque;
  /** Pour le panneau « Avant de l'envoyer » : jamais imprimé. */
  readonly declarations: EtatDesDeclarations | null;
}

/** Le graphe remonte trois ans au plus : les années lues par la banque. */
const MOIS_DU_GRAPHE = ANNEES_LUES * 12;

export function syntheseBanque(faits: Faits, maintenant: Date = new Date()): SyntheseBanque {
  const aujourdhui = dateDuJour(maintenant);
  const m0 = moisCourant(maintenant);
  const premier = premierMoisConnu(faits);
  const actif = premier !== null && premier <= m0;
  const annees = actif ? anneesDe(faits, premier, m0, maintenant) : [];
  const recettes = recettesEncaissees(faits);
  const debutGraphe = actif ? (decalerMois(m0, -(MOIS_DU_GRAPHE - 1)) > premier ? decalerMois(m0, -(MOIS_DU_GRAPHE - 1)) : premier) : m0;
  const caParMois = actif
    ? moisEntre(debutGraphe, m0).map((m) => ({
      mois: m,
      encaisse: euros(recettes.filter((r) => r.encaisseeLe.startsWith(m)).reduce((t, r) => t + r.montant, 0))
    }))
    : [];
  const annee = Number(m0.slice(0, 4));
  const obligations = obligationsEntre(faits, '1970-01-01' as DateISO, `${annee + 1}-12-31` as DateISO, aujourdhui);
  return {
    aujourdhui,
    moisCourant: m0,
    premierMois: premier,
    moisDActivite: actif ? moisEntre(premier, m0).length : 0,
    identite: identiteDe(faits, m0),
    annees,
    revenuAnneesCloses: revenuRetenu(annees, false),
    revenuAvecAnneeEnCours: revenuRetenu(annees, true),
    abattement: tauxAbattement(`${annee}-12` as Mois, faits.entreprise.typeActivite),
    tauxEffort: tauxEffortHcsf(m0),
    dureeMax: dureeMaxHcsf(m0),
    caParMois,
    missions: missionsEnCours(faits, aujourdhui),
    planning: planningDe(faits, m0, maintenant),
    clients: actif ? clientsDe(faits, premier, m0, maintenant) : { premier: null, nombre: 0, delaiMedian: null, aEncaisser: euros(0), enRetard: euros(0) },
    comptes: comptesDe(faits, maintenant),
    jalons: jalonsDe(faits.entreprise.debutActivite),
    declarations: etatDesDeclarations(obligations, aujourdhui)
  };
}
