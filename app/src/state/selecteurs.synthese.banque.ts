/**
 * La version banque de la Synthèse (lot 72, demande du propriétaire du 19/12) :
 * la même entreprise, lue par celui qui prête.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SECONDE LECTURE, PAS UN SECOND CALCUL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Ton activité » répond à l'entrepreneur. Une banque lit autre chose : trois
 * exercices, l'année suivante en prévisionnel, le revenu imposable — en micro,
 * le chiffre d'affaires après l'abattement forfaitaire —, la dépendance à un
 * client, la trésorerie nette. Rien n'est recalculé : les exercices viennent
 * de `selecteurs.synthese.exercices`, le prévisionnel des mêmes règles que
 * l'année passée, la trésorerie du Pilote. Ce module ne pose que les règles de
 * la lecture bancaire.
 *
 * Chargé avec la version banque, à la demande : il tire le carnet et la
 * projection, que ni l'entrée ni la Synthèse n'ont à porter.
 */
import type { Obligation } from '../domain/calculs/obligations';
import { decalerMois } from '../domain/calculs/periode';
import { autonomieMois } from '../domain/calculs/tresorerie';
import { recouvrementDe } from '../domain/calculs/recouvrement';
import { plafondMicro } from '../domain/bareme/plafonds';
import { revenuApresAbattement, tauxAbattement } from '../domain/bareme/abattement';
import { dureeMaxHcsf, tauxEffortHcsf } from '../domain/bareme/hcsf';
import type { DateISO, Euros, Mois, Resolution, TypeActivite } from '../domain/types';
import { euros } from '../domain/types';
import type { Faits } from './schema';
import { caEncaisseAnnee, caEncaisseEntre, dateDuJour, debutTvaLe, moisCourant, vlAu } from './selecteurs';
import { premierMoisConnu } from './selecteurs.debut';
import { poidsParClientEntre } from './selecteurs.activite';
import { type BeneficeProjete, beneficeNetProjete, encoursParAnciennete, moisEntre } from './selecteurs.analyse';
import { obligationsEntre } from './selecteurs.obligations';
import { type EtatDesDeclarations, declarationsEnRetard, etatDesDeclarations } from './selecteurs.synthese';
import { type Exercice, type MoisDExercice, exercicesDe, moisDesExercices } from './selecteurs.synthese.exercices';
import { type MissionBanque, type PlanningBanque, missionsEnCours, moisRevolus, planningDe } from './selecteurs.synthese.missions';
import { type Previsionnel, previsionnelDe } from './selecteurs.synthese.previsionnel';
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
   Le revenu retenu : ce que la banque compte pour l'activité
   ───────────────────────────────────────────────────────────────────────── */

export interface RevenuRetenu {
  readonly du: Mois;
  readonly au: Mois;
  /** Les mois d'activité comptés : le diviseur. */
  readonly mois: number;
  /** Les exercices lus, du plus ancien au plus récent. */
  readonly annees: readonly number[];
  readonly mensuel: Euros;
}

/** Une banque moyenne deux ou trois années, pas dix. */
const ANNEES_MOYENNEES = 3;

/**
 * Le revenu imposable de `du` à `au`, rapporté aux mois d'ACTIVITÉ.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * NEUF MOIS NE SE DIVISENT PAS PAR DOUZE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le lot 72 divisait chaque avis d'imposition par douze : 18 216 € gagnés en
 * neuf mois de 2025 donnaient 1 518 € par mois, et les deux années 2 950 €. Le
 * propriétaire ne comprenait pas ce nombre, et il avait raison (22/12) :
 * personne n'a gagné 1 518 € par mois. L'activité a neuf mois, la moyenne
 * aussi : 2 024 €, et 3 303 € d'avril 2025 à novembre 2026.
 *
 * L'abattement se lit au barème de chaque année fiscale. Un mois entamé
 * n'entre jamais : il compterait entier au diviseur, à moitié au numérateur.
 */
export function revenuRetenuEntre(faits: Faits, du: Mois, au: Mois): Resolution<RevenuRetenu> {
  const annees = [...new Set(moisEntre(du, au).map((m) => Number(m.slice(0, 4))))];
  let total = 0;
  let reference: Exclude<Resolution<Euros>, { statut: 'refuse' }> | null = null;
  for (const a of annees) {
    const ca = caEncaisseEntre(faits, du > `${a}-01` ? du : `${a}-01`, au < `${a}-12` ? au : `${a}-12`);
    const r = revenuApresAbattement(ca, `${a}-12` as Mois, faits.entreprise.typeActivite);
    if (r.statut === 'refuse') return r;
    total += r.valeur;
    if (reference === null || r.statut === 'hypothese') reference = r;
  }
  if (reference === null) return { statut: 'refuse', motif: 'Aucun mois entier d’activité.' };
  const mois = moisEntre(du, au).length;
  return { ...reference, valeur: { du, au, mois, annees, mensuel: euros(total / mois) } };
}

function revenusRetenus(faits: Faits, premier: Mois, m0: Mois): Pick<SyntheseBanque, 'revenuDepuisLeDebut' | 'revenuDesAvis'> {
  const annee = Number(m0.slice(0, 4));
  const plancher = (a: number): Mois => (premier > `${a}-01` ? premier : `${a}-01` as Mois);
  const debut = plancher(annee - ANNEES_MOYENNEES + 1);
  const debutAvis = plancher(annee - ANNEES_MOYENNEES);
  const decembre = `${annee - 1}-12` as Mois;
  const dernier = decalerMois(m0, -1);
  return {
    revenuDepuisLeDebut: debut > dernier
      ? { statut: 'refuse', motif: 'Pas encore un mois entier d’activité.' } : revenuRetenuEntre(faits, debut, dernier),
    revenuDesAvis: debutAvis > decembre
      ? { statut: 'refuse', motif: 'Aucune année close : pas encore d’avis d’imposition.' } : revenuRetenuEntre(faits, debutAvis, decembre)
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'activité en cours : ce qui rassure sur demain
   ───────────────────────────────────────────────────────────────────────── */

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
  /** Ce qui peut se verser, en mois du besoin ; `null` quand le foyer fiscal manque. */
  readonly autonomie: number | null;
}

function comptesDe(faits: Faits, maintenant: Date): ComptesBanque {
  const douze = tresorerieDouzeMois(faits, maintenant);
  const t = douze.tresorerie;
  const dernierReleve = faits.mouvementsBancaires.reduce<DateISO | null>(
    (d, m) => (d === null || m.date > d ? m.date : d), null
  );
  return {
    solde: t.solde, provisions: t.provisions, disponible: t.dispo, dernierReleve,
    // La règle de la Synthèse, qui la lit au même endroit.
    autonomie: douze.foyerIncomplet !== null ? null : autonomieMois(t.versable, faits.besoinMensuel)
  };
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

/** Où le plafond du régime micro laisse l'activité, cette année et la suivante. */
export interface RegimeBanque {
  /** Le plafond de l'année prévue — de l'année en cours sans prévisionnel. */
  readonly plafond: Resolution<Euros>;
  readonly anneeEnCoursDepasse: boolean;
  /** Ce qui est ENCAISSÉ cette année dépasse déjà : un fait, quand `anneeEnCoursDepasse` lit la projection. */
  readonly dejaDepasse: boolean;
  readonly anneePrevueDepasse: boolean;
  /** Deux années de suite au-dessus : le micro s'arrête au 1ᵉʳ janvier qui suit la seconde. */
  readonly perduEn: number | null;
}

function regimeDe(faits: Faits, projeteEnCours: number, prevu: { annee: number; ca: number } | null, annee: number): RegimeBanque {
  const plafondDe = (a: number, regimeEn: number | null = null): Resolution<Euros> =>
    plafondMicro(`${a}-01` as Mois, faits.entreprise.typeActivite, faits.entreprise.debutActivite, regimeEn);
  // Au seuil de l'année dont le régime se joue, celle qui suit la seconde des deux.
  const depasse = (a: number, ca: number, regimeEn: number = a + 1): boolean => {
    const p = plafondDe(a, regimeEn);
    return p.statut !== 'refuse' && ca > p.valeur;
  };
  const avant = depasse(annee - 1, caEncaisseAnnee(faits, annee - 1), annee + 1);
  const enCours = depasse(annee, projeteEnCours);
  const suivante = prevu !== null && depasse(prevu.annee, prevu.ca);
  return {
    plafond: plafondDe(prevu?.annee ?? annee), anneeEnCoursDepasse: enCours,
    dejaDepasse: depasse(annee, caEncaisseAnnee(faits, annee)), anneePrevueDepasse: suivante,
    perduEn: avant && enCours ? annee + 1
      : depasse(annee, projeteEnCours, annee + 2) && suivante ? annee + 2 : null
  };
}

export interface SyntheseBanque {
  readonly aujourdhui: DateISO;
  readonly moisCourant: Mois;
  readonly premierMois: Mois | null;
  /** Les mois révolus depuis le début d'activité. */
  readonly anciennete: number;
  readonly identite: IdentiteBanque;
  /** Trois exercices clos au plus, l'année en cours, puis la suivante en prévisionnel. */
  readonly exercices: readonly Exercice[];
  readonly mois: readonly MoisDExercice[];
  readonly previsionnel: Resolution<Previsionnel>;
  /** L'année en cours projetée au 31 décembre : le même nombre qu'au Pilote. */
  readonly projete: Resolution<BeneficeProjete>;
  /** Les deux lectures du revenu : tous les mois entiers, ou les seules années closes. */
  readonly revenuDepuisLeDebut: Resolution<RevenuRetenu>;
  readonly revenuDesAvis: Resolution<RevenuRetenu>;
  /** Le taux d'abattement de l'année en cours : la page le nomme plutôt que de l'écrire en dur. */
  readonly abattement: Resolution<number>;
  readonly tauxEffort: Resolution<number>;
  readonly dureeMax: Resolution<number>;
  readonly missions: readonly MissionBanque[];
  readonly planning: PlanningBanque;
  readonly clients: ClientsBanque;
  readonly comptes: ComptesBanque;
  readonly regime: RegimeBanque;
  readonly jalons: JalonsBanque;
  readonly declarations: EtatDesDeclarations | null;
  /** Les déclarations en retard, nommées : la page les montre, elle ne les compte pas seulement. */
  readonly retards: readonly Obligation[];
}

export function syntheseBanque(faits: Faits, maintenant: Date = new Date()): SyntheseBanque {
  const aujourdhui = dateDuJour(maintenant);
  const m0 = moisCourant(maintenant);
  const premier = premierMoisConnu(faits);
  const actif = premier !== null && premier <= m0;
  const annee = Number(m0.slice(0, 4));
  const obligations = obligationsEntre(faits, '1970-01-01' as DateISO, `${annee + 1}-12-31` as DateISO, aujourdhui);
  const previsionnel: Resolution<Previsionnel> = actif
    ? previsionnelDe(faits, maintenant) : { statut: 'refuse', motif: 'Aucune activité encore.' };
  const exercices = actif ? exercicesDe(faits, premier, previsionnel, maintenant) : [];
  const projete = beneficeNetProjete(faits, maintenant);
  const derniere = exercices.at(-1);
  const prevu = derniere?.nature === 'previsionnel' && derniere.resultat.statut !== 'refuse'
    ? { annee: derniere.annee, ca: derniere.resultat.valeur.composition.encaisse } : null;
  const sansActivite = { statut: 'refuse' as const, motif: 'Aucune activité encore.' };
  return {
    aujourdhui,
    moisCourant: m0,
    premierMois: premier,
    anciennete: actif ? moisRevolus(faits.entreprise.debutActivite ?? `${premier}-01` as DateISO, aujourdhui) : 0,
    identite: identiteDe(faits, m0),
    exercices,
    mois: actif ? moisDesExercices(faits, exercices, premier, previsionnel, maintenant) : [],
    previsionnel,
    projete,
    ...(actif ? revenusRetenus(faits, premier, m0) : { revenuDepuisLeDebut: sansActivite, revenuDesAvis: sansActivite }),
    abattement: tauxAbattement(`${annee}-12` as Mois, faits.entreprise.typeActivite),
    tauxEffort: tauxEffortHcsf(m0),
    dureeMax: dureeMaxHcsf(m0),
    missions: missionsEnCours(faits, aujourdhui),
    planning: planningDe(faits, maintenant),
    clients: actif ? clientsDe(faits, premier, m0, maintenant) : { premier: null, nombre: 0, delaiMedian: null, aEncaisser: euros(0), enRetard: euros(0) },
    comptes: comptesDe(faits, maintenant),
    regime: regimeDe(faits, projete.statut === 'refuse' ? 0 : projete.valeur.composition.encaisse, prevu, annee),
    jalons: jalonsDe(faits.entreprise.debutActivite),
    declarations: etatDesDeclarations(obligations, aujourdhui),
    retards: declarationsEnRetard(obligations)
  };
}
