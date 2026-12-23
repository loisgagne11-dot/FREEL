/**
 * `obligationsEntre` : toutes les obligations d'une plage de dates, prévues et
 * saisies, fusionnées, chacune avec ses étapes. Chargé à la demande : la
 * requête « à traiter », l'écran Obligations et le calendrier `.ics` le lisent
 * — et plus tard le solde prévu (lot 49) et les prochaines échéances
 * (lot 52). Rien de ceci n'a sa place au premier rendu.
 *
 * Les règles sont au domaine (`calculs/obligations`, `obligations.tva`,
 * `bareme/revenus`, `bareme/cfe`, `calculs/declarations`, `calculs/des`) ; ce
 * module ne fait que les appliquer aux faits.
 */

import { type DateISO, type Euros, type Mois, type Resolution, dateISO, euros, moisDe } from '../domain/types';
import { type Echeance, REGULARISATION_URSSAF, exerciceDe } from '../domain/calculs/provisions';
import { voletAProvisionner } from '../domain/calculs/provisions';
import { decaler } from '../domain/calculs/calendrier';
import {
  type Periodicite, type PeriodeUrssaf, appelsDeLaPeriode, dateDeDeclaration, limiteOfficielleToleree,
  moisDeLaPeriode, periodeDuMois, periodesADeclarer
} from '../domain/calculs/declarations';
import { moisDeclares } from '../domain/calculs/declarations.declarees';
import { type PreneurService, declarationDuMois } from '../domain/calculs/des';
import {
  type Etape, type Obligation, PRELEVEE_SUR_DECLARATION, etape, finDuMois, fusionner, montantDesSaisies,
  ouvertureParPreavis, paiementDesSaisies
} from '../domain/calculs/obligations';
import {
  FIN_REGIME_SIMPLIFIE, SEUIL_ACOMPTES_SIMPLIFIE, declarationTvaDe, jourCa3, limiteAcompteSimplifie,
  limiteCa12
} from '../domain/calculs/obligations.tva';
import { casesDeclarationRevenus, limiteDeclarationRevenus } from '../domain/bareme/revenus';
import {
  type DateCfe, acompteCfe, cfeDue, declaration1447C, paiementCfe, regimeCfe
} from '../domain/bareme/cfe';
import { type PieceAFournir, etatDePiece } from '../domain/calculs/pieces';
import { tauxImpotEtContributions } from '../domain/bareme';
import type { Faits } from './schema';
import {
  caEncaisseAnnee, debutTvaEffectif, periodesUrssafEffectives, recettesEncaissees, regimeDe, regimeTvaAu, regimeTvaDeRecette, sousAcreLe, tvaDueNonPortee, vlAu
} from './selecteurs';
import { caDeReferenceCfe, cfeEstimee } from './selecteurs.cfe';
import { dossierTvaDuTrimestre } from './selecteurs.dossierTva';
import type { DossierTva } from '../domain/calculs/dossierTva';
import {
  type AcompteVerse, type CasesDeDeclaration, type SorteDeDeclaration, PART_ACOMPTE, casesDeDeclaration
} from '../domain/calculs/casesDeDeclaration';
import { soldeDeLAnneeEnCoursDe, soldeImpotPrevuDe } from './selecteurs.impotCalendrier';

/**
 * Le jour où l'application a su noter ces déclarations : le schéma 25, livré
 * le 17/11/2026. Une CA3, une CA12, une déclaration de revenus, une 1447-C ou
 * une CFE dont la limite précède ce jour n'a jamais pu être dite faite —
 * l'afficher « en retard » ferait rougir le Pilote de tout compte qui a de
 * l'histoire, pour des déclarations faites depuis longtemps. Elles sont
 * `non_suivi` : on ne sait pas.
 *
 * L'URSSAF et la DES ne passent pas par là : elles se notaient déjà.
 */
export const SUIVI_DEPUIS = dateISO('2026-11-17');

const VERIFIE_LE = dateISO('2026-11-17');

/* ─────────────────────────────────────────────────────────────────────────
   Ce que coûte une déclaration URSSAF — déplacé ici de `selecteurs.aTraiter`,
   qui lit désormais ce module : les deux se seraient importés l'un l'autre.
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Ce que coûte la déclaration d'une période : cotisations, plus le versement
 * libératoire s'il y a lieu, plus la CFP, sur les encaissements de la période
 * — la même règle que le volet « à provisionner », taux au mois de chaque
 * encaissement.
 *
 * Refusé si un taux manque : un montant calculé avec un taux à zéro se lirait
 * comme un fait, et se recopierait sur le formulaire. Une période sans
 * encaissement, elle, coûte un vrai zéro — elle se déclare quand même.
 */
export function montantDeclaration(faits: Faits, mois: readonly Mois[]): Resolution<Euros> {
  const v = ventilationDeclaration(faits, mois);
  if (v.statut === 'refuse') return v;
  return { statut: 'publie', valeur: v.valeur.total, source: v.source, verifieLe: v.verifieLe };
}

/** Les périodes closes à cette date, ni déclarées ni appelées : ce qu'un paiement URSSAF peut régler. */
export function periodesARegler(faits: Faits, date: DateISO): readonly PeriodeUrssaf[] {
  const debut = faits.entreprise.debutActivite;
  return periodesADeclarer(
    recettesEncaissees(faits), faits.entreprise.urssafPeriodicite, moisDeclares(faits.periodesDeclarees, faits.echeances), date,
    debut === null ? null : moisDe(debut)
  ).filter((p) => p.close && !p.declaree && appelsDeLaPeriode(p.id, faits.echeances).length === 0);
}

/**
 * Les paiements URSSAF que personne n'a rattachés, tant qu'une période attend
 * d'être réglée. Leur argent est parti, et sa provision reste : le disponible
 * est trop bas d'autant. Aucune période en attente, aucune question — il ne peut
 * s'agir que d'une régularisation.
 */
export function paiementsSansPeriode(faits: Faits): readonly Echeance[] {
  return faits.echeances.filter((e) => e.nature === 'urssaf' && e.payeeLe !== null && e.periode == null
    && e.obligation !== REGULARISATION_URSSAF && periodesARegler(faits, e.payeeLe).length > 0);
}

/** Dite au démarrage : déclarée, à une date que personne n'a donnée. */
export const declareeAvantFreel = (faits: Faits, mois: readonly Mois[]): boolean =>
  faits.aRenseigner !== undefined && mois.every((m) =>
    faits.periodesDeclarees.some((d) => d.nature === 'urssaf' && d.periode === m && d.declareeLe === null));

/** Ce qu'une déclaration URSSAF réunit : les cotisations, le versement libératoire, la CFP. */
export interface VentilationDeclaration {
  readonly cotisations: Euros;
  /** Le versement libératoire ; zéro sans l'option. */
  readonly impot: Euros;
  readonly cfp: Euros;
  readonly total: Euros;
}

/**
 * Le montant d'une déclaration, ligne par ligne — ce que le dossier URSSAF
 * montre « tel que le site le demande ». La même règle que
 * `montantDeclaration`, qui en est le total : deux calculs du même montant
 * auraient fini par différer d'un euro, et c'est celui-là qu'on recopie.
 */
export function ventilationDeclaration(faits: Faits, mois: readonly Mois[]): Resolution<VentilationDeclaration> {
  const dans = new Set<string>(mois);
  const dernier = mois[mois.length - 1];
  if (dernier === undefined) return { statut: 'refuse', motif: 'Période vide.' };
  // L'option du dernier mois de la période : elle ne change qu'au 1er janvier,
  // et une période ne passe pas d'une année à l'autre.
  const taux = tauxImpotEtContributions(regimeDe(faits, dernier), dernier, faits.entreprise.typeActivite);
  if (taux.statut === 'refuse') return taux;
  const calcul = voletAProvisionner(
    recettesEncaissees(faits).filter((r) => dans.has(r.encaisseeLe.slice(0, 7))),
    { mois: [] },
    {
      typeActivite: faits.entreprise.typeActivite,
      sousAcreLe: sousAcreLe(faits),
      debutActivite: faits.entreprise.debutActivite,
      periodesUrssaf: periodesUrssafEffectives(faits),
      tauxImpotEtContributions: taux.valeur
    }
  );
  const refus = calcul.nonCalculables[0];
  if (refus !== undefined) return { statut: 'refuse', motif: refus.motif };
  const { urssaf, impot, cfp } = calcul.parNature;
  return {
    statut: 'publie',
    valeur: { cotisations: urssaf, impot, cfp, total: calcul.montant },
    source: taux.source,
    verifieLe: taux.verifieLe
  };
}

/** Les clients, indexés par nom, au format attendu par le calcul de DES. */
export function preneursDeServices(faits: Faits): ReadonlyMap<string, PreneurService> {
  return new Map(faits.clients.map((c) => [
    c.nom,
    { nom: c.nom, pays: c.pays, tvaIntracom: c.tvaIntracom }
  ]));
}

/**
 * Échéances réglementaires à date fixe : elles tombent à une date, que
 * l'utilisateur soit prêt ou non.
 *
 * `remplie` est le fait qui dit l'obligation remplie (lot 46) : le rappel
 * n'est pas un compte à rebours mais un ÉTAT, qui reste tant que le fait
 * manque — date passée comprise — et s'éteint dès qu'il est saisi.
 */
export const ECHEANCES_REGLEMENTAIRES: readonly {
  readonly id: string;
  readonly intitule: string;
  readonly detail: string;
  readonly date: DateISO;
  readonly preavisJours: number;
  readonly remplie: (faits: Faits) => DateISO | null | false;
}[] = [
  {
    id: 'facturation-electronique-reception',
    intitule: 'Facturation électronique : réception obligatoire',
    detail: 'Choisir une plateforme agréée et l’inscrire dans Réglages › Factures.',
    date: dateISO('2026-09-01'),
    preavisJours: 120,
    remplie: (faits) => (faits.entreprise.plateformeAgreee === null
      ? false
      : faits.entreprise.plateformeAgreee.depuis)
  },
  /*
   * L'ÉMISSION, UN AN APRÈS LA RÉCEPTION (lot 73, audit du 19/12). Absente
   * des obligations, elle n'apparaissait nulle part en 2027 — alors qu'à
   * cette date, une facture produite par FREEL et envoyée en PDF à une
   * entreprise établie en France ne vaut plus facture. Les PME et les
   * micro-entreprises émettent au 01/09/2027, et transmettent à la même date
   * leurs autres ventes (particuliers, étranger) : entreprendre.service-
   * public.gouv.fr, actualité A18953 du 02/09/2026, relue le 19/12/2026.
   * Six mois de préavis : changer d'outil d'émission ne se fait pas en un mois.
   */
  {
    id: 'facturation-electronique-emission',
    intitule: 'Facturation électronique : émission obligatoire',
    detail: 'Tes factures aux entreprises françaises partent par ta plateforme agréée, qui transmet aussi tes autres ventes : '
      + 'un PDF ne suffit plus. Note le jour de la première dans Réglages › Factures.',
    date: dateISO('2027-09-01'),
    preavisJours: 180,
    remplie: (faits) => faits.entreprise.plateformeAgreee?.emetDepuis ?? false
  }
];

/* ─────────────────────────────────────────────────────────────────────────
   Outils
   ───────────────────────────────────────────────────────────────────────── */

const ajouterMois = (m: string, n: number): Mois => {
  const total = Number(m.slice(0, 4)) * 12 + (Number(m.slice(5, 7)) - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}` as Mois;
};
const premierJour = (m: string): DateISO => `${m.slice(0, 7)}-01` as DateISO;
const declaree = (faits: Faits, nature: string, periode: string) =>
  faits.periodesDeclarees.find((p) => p.nature === nature && p.periode === periode);
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];
const nomDuMois = (m: string): string => MOIS_LONGS[Number(m.slice(5, 7)) - 1] ?? m;
/** « de juin », « d’octobre » : l'élision devant avril, août, octobre. */
const deMois = (m: string): string => (/^[aeiou]/u.test(nomDuMois(m)) ? `d’${nomDuMois(m)}` : `de ${nomDuMois(m)}`);

const publie = (valeur: DateISO, source: string): Resolution<DateISO> =>
  ({ statut: 'publie', valeur, source, verifieLe: VERIFIE_LE });

/** Un montant estimé : « ≈ », jamais un fait. */
function estime(r: Resolution<Euros>, source: string, depuis: Mois): Resolution<Euros> {
  if (r.statut === 'refuse') return r;
  return { statut: 'hypothese', valeur: r.valeur, source, verifieLe: r.verifieLe, depuis };
}

/** Une étape sans période à clore : ouverte `PREAVIS_A_FAIRE` jours avant sa limite. */
function etapeDatee(
  limite: Resolution<DateISO>, mois: Mois, aujourdhui: DateISO,
  options: {
    faiteLe?: DateISO | null; faite?: boolean; suivi?: boolean; ouverture?: DateISO; retardPossible?: boolean;
    declarationFaite?: boolean;
  } = {}
): Etape {
  const repere = limite.statut === 'refuse' ? finDuMois(mois) : limite.valeur;
  return etape({
    limite, mois, aujourdhui,
    ouverture: options.ouverture ?? ouvertureParPreavis(repere),
    faite: options.faite ?? false,
    faiteLe: options.faiteLe ?? null,
    ...(options.suivi === false ? {} : { suiviDepuis: SUIVI_DEPUIS }),
    ...(options.retardPossible === false ? { retardPossible: false } : {}),
    ...(options.declarationFaite === true ? { declarationFaite: true } : {})
  });
}

/**
 * `moisTva` : le mois où une obligation de TVA attend son paiement — celui
 * auquel une échéance saisie sans lien se range (`obligationDeTva`).
 */
type Prevue = { readonly cle: string; readonly obligation: Obligation; readonly moisTva?: string };

/* ─────────────────────────────────────────────────────────────────────────
   URSSAF — une obligation par période, déclaration puis paiement
   ───────────────────────────────────────────────────────────────────────── */

const SOURCE_URSSAF = 'Urssaf — dernier jour du mois qui suit la période, reporté au jour ouvré';

function urssaf(faits: Faits, jusquA: Mois, aujourdhui: DateISO): readonly Prevue[] {
  const periodicite: Periodicite = faits.entreprise.urssafPeriodicite;
  const debut = faits.entreprise.debutActivite;
  const declares = periodesADeclarer(
    recettesEncaissees(faits), periodicite, moisDeclares(faits.periodesDeclarees, faits.echeances), aujourdhui,
    debut === null ? null : moisDe(debut)
  );
  const parId = new Map<string, PeriodeUrssaf & { encaisse?: Euros; declaree?: boolean }>(
    declares.map((p) => [p.id, p])
  );
  // Les périodes à venir : celles que la frise de l'année montre « à venir »,
  // et que `periodesADeclarer` — qui ne rend que ce qui a commencé — ignore.
  const depuis = debut !== null ? moisDe(debut) : aujourdhui.slice(0, 7);
  for (let m = depuis as string; m <= jusquA; m = ajouterMois(m, 1)) {
    const p = periodeDuMois(m as Mois, periodicite, aujourdhui);
    if (!parId.has(p.id)) parId.set(p.id, p);
  }

  // « Dernière période déclarée à l'URSSAF » attend encore sa réponse : cinq périodes sans un euro
  // s'écrivaient « en retard » à quelqu'un qui les avait déclarées avant FREEL.
  const inconnues = faits.aRenseigner?.includes('annee') === true;
  const connues = [...parId.values()].filter((p) =>
    !(inconnues && p.limite < aujourdhui && p.declaree !== true && (p.encaisse ?? 0) === 0));

  return connues.map((p) => {
    const dernier = p.mois[p.mois.length - 1] as Mois;
    const estDeclaree = p.declaree ?? p.mois.every((m) => declaree(faits, 'urssaf', m) !== undefined);
    const encaisse = p.encaisse ?? euros(0);
    const limite = publie(p.limite, SOURCE_URSSAF);
    const commun = {
      limite, mois: p.limite.slice(0, 7) as Mois, aujourdhui, ouverture: premierJour(ajouterMois(dernier, 1))
    };
    const declaration = etape({
      ...commun, faite: estDeclaree, faiteLe: dateDeDeclaration(p.mois, faits.periodesDeclarees)
    });
    // Déclarée sans appel — à zéro, ou reprise d'avant le geste unique —,
    // rien ne dit un paiement : on ne l'invente pas, dans un sens ni l'autre.
    const paiement = estDeclaree ? undefined : etape({ ...commun, faite: false, faiteLe: null });
    const calcul = estDeclaree || (!p.close && encaisse === 0) ? null : montantDeclaration(faits, p.mois);
    const officielle = limiteOfficielleToleree(dernier);
    const obligation: Obligation = {
      id: `urssaf-${p.id}`,
      nature: 'urssaf',
      dossier: 'urssaf',
      libelle: `URSSAF, ${p.libelle}`,
      detail: [
        periodicite === 'trimestriel'
          ? `${nomDuMois(p.mois[0] as string)} à ${nomDuMois(dernier)}`.replace(/^./u, (c) => c.toUpperCase())
          : '',
        officielle === null ? '' : `Limite officielle le ${Number(officielle.slice(8, 10))} ${nomDuMois(officielle)}, `
          + `tolérée jusqu’au ${Number(p.limite.slice(8, 10))} ${nomDuMois(p.limite)} après la panne de l’Urssaf`
      ].filter((t) => t !== '').join(' · '),
      periode: p.id,
      declaration,
      ...(paiement === undefined ? {} : { paiement }),
      // Close, c'est le montant à recopier ; en cours, une estimation sur ce
      // qui est encaissé à ce jour.
      montant: calcul === null ? null
        : p.close ? calcul : estime(calcul, 'estimé sur les encaissements à ce jour', dernier),
      assiette: encaisse,
      saisies: []
    };
    return { cle: `urssaf:${p.id}`, obligation };
  });
}

/* ─────────────────────────────────────────────────────────────────────────
   DES — une déclaration par mois de prestation à l'Union
   ───────────────────────────────────────────────────────────────────────── */

function des(faits: Faits, jusquA: Mois, aujourdhui: DateISO): readonly Prevue[] {
  const emissions = faits.recettes.flatMap((r) => (r.emiseLe === null ? [] : [r.emiseLe.slice(0, 7)])).sort();
  const premier = emissions[0];
  if (premier === undefined) return [];
  const preneurs = preneursDeServices(faits);
  const prevues: Prevue[] = [];
  for (let m = premier; m < jusquA; m = ajouterMois(m, 1)) {
    const d = declarationDuMois(faits.recettes, preneurs, m as Mois);
    if (d.sansObjet) continue;
    const depot = declaree(faits, 'des', m);
    prevues.push({
      cle: `des:${m}`,
      obligation: {
        id: `des-${m}`,
        nature: 'des',
        dossier: 'des',
        libelle: `Déclaration européenne de services, ${nomDuMois(m)} ${m.slice(0, 4)}`,
        detail: d.anomalies.length > 0
          ? 'Un numéro de TVA de client manque : sans lui, la déclaration serait inexacte.'
          : 'Amende de 750 € par déclaration manquante — la franchise en base n’en dispense pas.',
        periode: m,
        declaration: etape({
          limite: publie(d.limiteLe, 'CGI ann. III art. 96 N — dixième jour ouvrable du mois suivant'),
          mois: d.limiteLe.slice(0, 7) as Mois,
          ouverture: premierJour(ajouterMois(m, 1)),
          faite: depot !== undefined,
          faiteLe: depot?.declareeLe ?? null,
          aujourdhui
        }),
        montant: null,
        assiette: d.total,
        saisies: []
      }
    });
  }
  return prevues;
}

/* ─────────────────────────────────────────────────────────────────────────
   TVA — CA12 et acomptes, CA3, TVA autoliquidée d'un franchisé
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Le montant d'un dossier de TVA, ou l'abstention quand il ne se calcule pas.
 *
 * Une facture émise en franchise n'a pas de TVA saisie, et c'est juste —
 * jusqu'au jour où le seuil est franchi. Une PRESTATION d'après ce passage
 * doit la TVA, que la facture l'ait portée ou non. Le dossier comptait ces
 * encaissements pour zéro : l'année du dépassement d'un utilisateur réel
 * s'estimait à « ≈ 0 € », la CA12 comme la base des acomptes de l'année
 * suivante, que l'application taisait du même coup (lot 67, 8/12). On
 * s'abstient, en nommant les pièces (invariant 3).
 *
 * Le passage se lit au mois de la PRESTATION (`regimeTvaDeRecette`, lot 69),
 * plus à celui de l'encaissement : la mission de novembre réglée en
 * décembre, après un dépassement en décembre, n'est pas grevée de la taxe
 * (BOI-TVA-DECLA-40-10-20, § 160), et le lot 67 s'abstenait à tort sur elle.
 * Quand le mois de prestation n'est pas dit, il est pris à l'émission, et le
 * motif le dit.
 */
export function montantDuDossierTva(
  faits: Faits, d: DossierTva, base: Omit<Extract<Resolution<Euros>, { statut: 'hypothese' }>, 'valeur' | 'statut'>
): Resolution<Euros> {
  const recettes = new Map(faits.recettes.map((r) => [r.id, r]));
  const due = tvaDueNonPortee(faits);
  // Toutes les pièces, et plus seulement celles à TVA nulle : une facture émise
  // en franchise porte 0 connu, et passait le dossier pour une prestation
  // d'après le passage (lot 69 bis, le prédicat commun avec la provision).
  const inconnues = d.encaissements.flatMap((p) => {
    const r = recettes.get(p.id);
    if (r !== undefined) return due(r) ? [{ p, lu: regimeTvaDeRecette(faits, r) }] : [];
    return p.tva === null && regimeTvaAu(faits, moisDe(p.encaisseeLe)) === 'assujetti'
      ? [{ p, lu: { moisDit: false } }] : [];
  });
  if (inconnues.length > 0) {
    // Trois pièces au plus : une année entière sans TVA saisie en listait onze.
    const jj = (d: DateISO): string => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
    const nommees = inconnues.slice(0, 3).map(({ p }) => `n° ${p.numero} encaissée le ${jj(p.encaisseeLe)}`);
    const reste = inconnues.length > 3 ? ` et ${inconnues.length - 3} autre${inconnues.length > 4 ? 's' : ''}` : '';
    const passage = debutTvaEffectif(faits);
    const devine = inconnues.some((x) => !x.lu.moisDit)
      ? ' Le mois de prestation n’étant pas dit sur la facture, il est pris à son émission : '
        + 'une facture émise après le passage pour une prestation d’avant ne doit pas la TVA.'
      : '';
    return {
      statut: 'refuse',
      motif: `${inconnues.length > 1 ? `${inconnues.length} prestations` : 'Une prestation'} d’après ton passage à la TVA`
        + `${passage === null ? '' : ` (${nomDuMois(passage)} ${passage.slice(0, 4)})`} `
        + `${inconnues.length > 1 ? 'n’ont' : 'n’a'} pas de TVA connue (${nommees.join(', ')}${reste}). `
        + 'Si elle y était due, le montant ne se calcule pas sans elle.' + devine
    };
  }
  return { statut: 'hypothese', valeur: d.aPayer, ...base };
}

/**
 * Les cases d'une déclaration de TVA (lot 68) : la CA12 d'une année, ou la
 * CA3 d'un mois ou d'un trimestre. Une seule source pour le dossier, le
 * panneau des lignes, le montant de l'obligation et la base des acomptes :
 * deux calculs concurrents finiraient par ne pas tomber d'accord.
 */
export function casesDeTva(
  faits: Faits, sorte: SorteDeDeclaration, du: DateISO, au: DateISO, aujourdhui: DateISO, avecAcomptes = true
): CasesDeDeclaration {
  const d = dossierTvaDuTrimestre(faits, du, au, new Date(`${aujourdhui}T12:00:00`));
  const depuis = au.slice(0, 7) as Mois;
  const m = montantDuDossierTva(faits, d, { verifieLe: VERIFIE_LE, depuis, source: '' });
  return casesDeDeclaration({
    sorte, dossier: d, refus: m.statut === 'refuse' ? m.motif : null,
    acomptes: sorte === 'ca12' && avecAcomptes ? acomptesDeLAnnee(faits, Number(du.slice(0, 4)), aujourdhui) : [],
    verifieLe: VERIFIE_LE, depuis
  });
}

/**
 * La case 57 de la CA12 d'une année : la base des acomptes de la suivante.
 *
 * Les acomptes se calculaient sur le solde du dossier (`aPayer`), qui compte
 * aussi la TVA autoliquidée d'un achat payé en franchise — déclarée à part,
 * sur sa propre CA3, et absente de la case 16. La notice définit la base par
 * les cases 16 et 22 : on les lit.
 */
/**
 * Le montant d'une CA3 : sa case 32, comme la CA12 lit sa case 56. Le pied
 * lisait le solde du dossier, au centime et signé, quand le panneau des lignes
 * disait la case à l'euro : deux chiffres pour une notion. Le refus garde son
 * motif détaillé, pièces nommées.
 */
function montantDeLaCase32(
  faits: Faits, d: DossierTva, du: DateISO, au: DateISO, aujourdhui: DateISO, source: string
): Resolution<Euros> {
  const depuis = au.slice(0, 7) as Mois;
  const brut = montantDuDossierTva(faits, d, { verifieLe: VERIFIE_LE, depuis, source: '' });
  if (brut.statut === 'refuse') return brut;
  const c = casesDeTva(faits, 'ca3', du, au, aujourdhui).aPayerExact;
  return c.statut === 'refuse' ? c : { statut: 'hypothese', valeur: euros(c.valeur), verifieLe: VERIFIE_LE, depuis, source };
}

// Sans les acomptes de l'année : la case 57 n'en dépend pas, et les lire
// remonterait d'année en année jusqu'à l'an 999.
export function baseDesAcomptes(faits: Faits, annee: number, aujourdhui: DateISO): Resolution<number> {
  return casesDeTva(faits, 'ca12', dateISO(`${annee}-01-01`), dateISO(`${annee}-12-31`), aujourdhui, false).baseAcomptes
    ?? { statut: 'refuse', motif: 'Une CA3 n’a pas de base d’acomptes.' };
}

/** L'acompte calculé d'un mois, au centime ; `null` quand la base ne se calcule pas. */
export function acompteCalcule(base: Resolution<number>, mois: 7 | 12): number | null {
  return base.statut === 'refuse' ? null : Math.round(base.valeur * PART_ACOMPTE[mois] * 100) / 100;
}

/**
 * Les acomptes de juillet et de décembre d'une année, pour la case 30 : le
 * calculé, et ce qui a été payé sur les échéances qui s'y rattachent (une
 * échéance de TVA s'y rattache par `obligationDeTva`, comme aux obligations).
 */
function acomptesDeLAnnee(faits: Faits, annee: number, aujourdhui: DateISO): readonly AcompteVerse[] {
  const base = baseDesAcomptes(faits, annee - 1, aujourdhui);
  return ([7, 12] as const).map((mois) => {
    const prefixe = `${annee}-${String(mois).padStart(2, '0')}`;
    // La règle des obligations (`obligationDeTva`) : un solde de CA12 payé en
    // juillet, lié à sa CA12, n'est pas l'acompte de juillet.
    const candidats = ['07', '12'].map((mm) => ({
      id: `tva-acompte-${annee}-${mm}`, mois: `${annee}-${mm}`, limite: `${annee}-${mm}-15`
    }));
    const payees = faits.echeances.filter((e) => e.nature === 'tva' && e.payeeLe !== null
      && obligationDeTva(e, candidats) === `tva-acompte-${prefixe}`);
    return {
      mois,
      attendu: acompteCalcule(base, mois),
      paye: payees.length === 0 ? null : Math.round(payees.reduce((s, e) => s + (e.montantPaye ?? e.montant), 0) * 100) / 100
    };
  });
}

function tva(faits: Faits, depuis: Mois, jusquA: Mois, aujourdhui: DateISO): readonly Prevue[] {
  const e = faits.entreprise;
  const maintenant = new Date(`${aujourdhui}T12:00:00`);
  const dossier = (du: string, au: string) => dossierTvaDuTrimestre(faits, du as DateISO, au as DateISO, maintenant);
  const prevues: Prevue[] = [];
  const ca3 = (
    periode: string, mois: readonly Mois[], libelle: string, texte: string, montant: Resolution<Euros> | null,
    direLaDate = false
  ) => {
    const dernier = mois[mois.length - 1] as Mois;
    const depot = ajouterMois(dernier, 1);
    const limite = jourCa3(depot, e.nomExploitant, e.codePostal);
    // « date calculée » seulement quand il y a une date : sans nom, la ligne
    // disait « — juin … date calculée », et le Pilote « Indique ton nom … date
    // calculée » — une date qu'on venait de dire ne pas connaître.
    const detail = direLaDate && limite.statut !== 'refuse' ? `${texte} · date calculée` : texte;
    const fait = declaree(faits, 'ca3', periode);
    const commun = { mois: depot, aujourdhui, ouverture: premierJour(depot) };
    const declaration = etapeDatee(limite, depot, aujourdhui, {
      ...commun, faite: fait !== undefined, faiteLe: fait?.declareeLe ?? null
    });
    // Un montant refusé est une TVA inconnue, pas nulle : le paiement reste attendu.
    const aPayer = montant !== null && (montant.statut === 'refuse' || montant.valeur > 0);
    prevues.push({
      cle: `tva:ca3-${periode}`, moisTva: depot,
      obligation: {
        id: `ca3-${periode}`, nature: 'tva', dossier: 'tva', libelle, detail, periode,
        declaration,
        // Un crédit ou une déclaration néant ne se paie pas. Déposée, la CA3
        // a donné l'ordre de télérèglement : le paiement est en cours, même
        // sans échéance saisie — rien ne l'attend plus que le jour du débit.
        ...(aPayer
          ? { paiement: etapeDatee(limite, depot, aujourdhui, { ...commun, declarationFaite: fait !== undefined }) }
          : {}),
        montant, saisies: []
      }
    });
  };

  const annees = new Set<number>();
  for (let m = depuis as string; m <= jusquA; m = ajouterMois(m, 1)) annees.add(Number(m.slice(0, 4)));

  for (const annee of annees) {
    const moisDeLAnnee = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}` as Mois)
      .filter((m) => m >= depuis && m <= jusquA);
    const assujettis = moisDeLAnnee.filter((m) => regimeTvaAu(faits, m) === 'assujetti');
    const sorte = declarationTvaDe(annee, e.regimeTva, e.ca3Mensuelle);

    if (assujettis.length > 0 && sorte === 'ca12') {
      const d = dossier(`${annee}-01-01`, `${annee}-12-31`);
      const limite = limiteCa12(annee);
      const fait = declaree(faits, 'ca12', String(annee));
      // Le pied lit la case 56, après acomptes : il lisait le solde avant
      // eux, et le mois de mai annonçait à payer ce que juillet et décembre
      // avaient déjà réglé — compté deux fois avec les obligations d'acompte.
      const brut = montantDuDossierTva(faits, d, { verifieLe: VERIFIE_LE, depuis: `${annee}-12` as Mois, source: '' });
      const case56 = casesDeTva(faits, 'ca12', dateISO(`${annee}-01-01`), dateISO(`${annee}-12-31`), aujourdhui).aPayerExact;
      const montant: Resolution<Euros> = brut.statut === 'refuse' ? brut
        : case56.statut === 'refuse' ? case56
          : {
            statut: 'hypothese', valeur: euros(case56.valeur), verifieLe: VERIFIE_LE, depuis: `${annee}-12` as Mois,
            source: 'la CA12, case 56 au centime : estimée sur tes encaissements et tes achats de l’année, acomptes déduits'
          };
      // Une TVA inconnue n'est pas une TVA nulle : le paiement reste attendu.
      const aPayerCa12 = montant.statut === 'refuse' || montant.valeur > 0;
      const mois = `${annee + 1}-05` as Mois;
      prevues.push({
        cle: `tva:ca12-${annee}`, moisTva: limite.statut === 'refuse' ? mois : limite.valeur.slice(0, 7),
        obligation: {
          id: `ca12-${annee}`, nature: 'tva', dossier: 'tva',
          libelle: `TVA, déclaration annuelle ${annee} (CA12)`,
          detail: annee + 1 === FIN_REGIME_SIMPLIFIE
            ? 'La dernière : le régime simplifié est supprimé au 1ᵉʳ janvier 2027.'
            : 'Régime simplifié : une déclaration pour l’année, les acomptes versés s’en déduisent.',
          periode: String(annee),
          declaration: etapeDatee(limite, mois, aujourdhui, {
            ouverture: `${annee + 1}-01-01` as DateISO, faite: fait !== undefined, faiteLe: fait?.declareeLe ?? null
          }),
          ...(aPayerCa12
            ? {
              paiement: etapeDatee(limite, mois, aujourdhui, {
                ouverture: `${annee + 1}-01-01` as DateISO, declarationFaite: fait !== undefined
              })
            }
            : {}),
          montant, saisies: []
        }
      });
      // Les acomptes de juillet et de décembre, quand la TVA de l'année
      // précédente atteint le seuil. Aucun en 2027 : le régime n'existe plus.
      // Une base inconnue ne les tait pas : c'est en les taisant que
      // l'application a laissé un utilisateur deviner son acompte (lot 67).
      const precedente = baseDesAcomptes(faits, annee - 1, aujourdhui);
      if (precedente.statut === 'refuse' || precedente.valeur >= SEUIL_ACOMPTES_SIMPLIFIE) {
        for (const m of [7, 12] as const) {
          const moisAcompte = `${annee}-${String(m).padStart(2, '0')}` as Mois;
          const part = PART_ACOMPTE[m];
          prevues.push({
            cle: `tva:tva-acompte-${moisAcompte}`, moisTva: moisAcompte,
            obligation: {
              id: `tva-acompte-${moisAcompte}`, nature: 'tva', dossier: 'tva',
              libelle: `TVA, acompte ${deMois(moisAcompte)} ${annee}`,
              detail: `Régime simplifié : ${Math.round(part * 100)} % de la case 57 de ta CA12 ${annee - 1} ; `
                + 'le montant qui fait foi est sur ton espace professionnel.',
              periode: moisAcompte,
              paiement: etapeDatee(limiteAcompteSimplifie(annee, m), moisAcompte, aujourdhui, {
                ouverture: premierJour(moisAcompte)
              }),
              montant: precedente.statut === 'refuse'
                ? { statut: 'refuse', motif: `Il dépend de ta TVA ${annee - 1}, qui ne se calcule pas : vois la déclaration annuelle ${annee - 1} (CA12).` }
                : {
                  statut: 'hypothese', valeur: euros(acompteCalcule(precedente, m) ?? 0),
                  verifieLe: VERIFIE_LE, depuis: moisAcompte,
                  source: `CGI 287, 3 : ${Math.round(part * 100)} % de la case 57 de ta CA12 ${annee - 1}, sur l’estimation de FREEL — dispense sous 1 000 €`
                },
              saisies: []
            }
          });
        }
      }
    }

    if (sorte !== 'ca12') {
      const trimestriel = sorte === 'ca3_trimestrielle';
      const groupes = new Map<string, Mois[]>();
      for (const m of assujettis) {
        const cle = trimestriel ? `${annee}-T${Math.floor((Number(m.slice(5, 7)) - 1) / 3) + 1}` : m;
        groupes.set(cle, [...(groupes.get(cle) ?? []), m]);
      }
      for (const [periode, mois] of groupes) {
        const tous = trimestriel ? moisDeLaPeriode(periode, 'trimestriel') : mois;
        const d = dossier(`${tous[0]}-01`, finDuMois(tous[tous.length - 1] as Mois));
        // Une période à venir sans rien d'encaissé n'a pas de montant à dire :
        // « ≈ 0 € » se lirait comme une déclaration néant annoncée.
        const aVenir = (tous[tous.length - 1] as string) >= aujourdhui.slice(0, 7);
        ca3(
          periode, tous,
          // « Déclaration de TVA » d'abord, le sigle ensuite (lot 70, P8) : « CA3 »
          // seul ne dit rien à qui n'a jamais déposé de TVA.
          trimestriel ? `Déclaration de TVA, ${periode.slice(5)} ${annee} (CA3)` : `Déclaration de TVA, ${nomDuMois(periode)} ${annee} (CA3)`,
          trimestriel ? 'Réel normal trimestriel.' : 'Réel normal mensuel.',
          aVenir && d.aPayer === 0 && d.encaissementsSansTva.length === 0 ? null
            : montantDeLaCase32(faits, d, `${tous[0]}-01` as DateISO, finDuMois(tous[tous.length - 1] as Mois), aujourdhui,
              'case 32 de la CA3 : estimée sur tes encaissements et tes achats de la période')
        );
      }
    }

    // Franchisé qui achète un service hors de France : la TVA est due par
    // lui (autoliquidation), sur la CA3 du mois où elle devient exigible —
    // à la réalisation de la prestation. L'application ne connaît que le
    // jour du paiement : elle le retient pour le mois de la prestation, et le
    // dit. Une CA3 pour ce seul mois ; aucune les autres mois.
    //
    // Les deux maquettes la dataient du 31 juillet : c'était la fin du mois
    // suivant, une date qu'aucun texte ne donne. Le micro-entrepreneur doit
    // « auto-liquider, déclarer et verser en France la TVA relative à ses
    // achats de [...] prestations de services intracommunautaires » —
    // impots.gouv.fr, page micro-entrepreneur et TVA, modifiée le 14/10/2026,
    // relue le 17/11/2026 :
    // https://www.impots.gouv.fr/professionnel/questions/je-suis-micro-entrepreneur-ou-la-tete-dune-micro-entreprise-ai-je-des
    // L'exigibilité à la réalisation tient à la directive 2006/112, art. 66
    // et 196, et au CGI art. 269 : cités d'après l'avis du 17/11, NON relus —
    // Légifrance et EUR-Lex refusent la lecture automatisée. Le calcul reste
    // donc une hypothèse, et le dit.
    for (const m of moisDeLAnnee) {
      if (regimeTvaAu(faits, m) !== 'franchise') continue;
      const d = dossier(`${m}-01`, finDuMois(m));
      if (d.autoliquideeDue <= 0) continue;
      ca3(
        m, [m],
        'TVA sur un achat hors de France',
        /* La ligne tient en deux lignes au téléphone, comme la maquette (« CA3 de
           juin, ligne A3 ») : l'explication d'« autoliquidée » répétée sur chaque
           ligne en faisait huit. Elle se lit une fois, dans le dossier de la CA3
           (`Obligations.dossier`, « TVA autoliquidée »). */
        `CA3 (déclaration de TVA) ${deMois(m)} ${m.slice(0, 4)} · mois du paiement retenu pour la prestation`,
        montantDeLaCase32(faits, d, `${m}-01` as DateISO, finDuMois(m), aujourdhui,
          'case 32 de la CA3 : TVA due par l’acheteur d’un service venu d’un autre État (autoliquidation)'),
        true
      );
    }
  }
  return prevues;
}

/* ─────────────────────────────────────────────────────────────────────────
   Impôt — déclaration de revenus ; solde prévu tant que l'avis manque
   ───────────────────────────────────────────────────────────────────────── */

function revenus(faits: Faits, depuis: Mois, jusquA: Mois, aujourdhui: DateISO): readonly Prevue[] {
  const e = faits.entreprise;
  const encaissees = recettesEncaissees(faits);
  const prevues: Prevue[] = [];
  for (let annee = Number(depuis.slice(0, 4)); annee <= Number(jusquA.slice(0, 4)); annee++) {
    const precedente = annee - 1;
    const active = (e.debutActivite !== null && Number(e.debutActivite.slice(0, 4)) <= precedente)
      || caEncaisseAnnee(faits, precedente) !== 0;
    if (!active) continue;
    const { limite, mois } = limiteDeclarationRevenus(annee, e.codePostal);
    const fait = declaree(faits, 'revenus', String(annee));
    prevues.push({
      cle: `revenus:${annee}`,
      obligation: {
        id: `revenus-${annee}`, nature: 'impot', dossier: 'revenus',
        libelle: `Déclaration des revenus ${precedente}`,
        detail: 'Recettes hors taxes, sans abattement : les 34 % (305 € au moins) sont retirés par '
          + 'l’administration.',
        periode: String(annee),
        declaration: etapeDatee(limite, mois, aujourdhui, { faite: fait !== undefined, faiteLe: fait?.declareeLe ?? null }),
        montant: null,
        // L'option de chaque mois d'encaissement, et non celle du jour :
        // quitter le versement libératoire en 2026 faisait déclarer en 5HQ les
        // recettes de 2025, déjà imposées à chaque déclaration.
        cases: casesDeclarationRevenus(encaissees, precedente, (d) => vlAu(faits, moisDe(d))),
        saisies: []
      }
    });
  }
  return prevues;
}

function impotPrevu(faits: Faits, aujourdhui: DateISO): readonly Prevue[] {
  const midi = new Date(`${aujourdhui}T12:00:00`);
  return [...soldeImpotPrevuDe(faits, midi), ...soldeDeLAnneeEnCoursDe(faits, midi)].map((p) => {
    const exercice = Number(p.date.slice(0, 4)) - 1;
    const limite: Resolution<DateISO> = {
      statut: 'hypothese', valeur: p.date, verifieLe: VERIFIE_LE, depuis: p.date.slice(0, 7) as Mois,
      source: 'impots.gouv.fr — calendrier du prélèvement du solde ; la date exacte est sur l’avis'
    };
    return {
      cle: `impot:${exercice}:${p.date.slice(0, 7)}`,
      obligation: {
        id: p.id, nature: 'impot', dossier: 'impot',
        libelle: `Impôt sur le revenu, solde ${exercice}`,
        detail: 'Estimé tant que l’avis n’est pas saisi.',
        periode: String(exercice),
        paiement: etape({
          // Un prélèvement se pointe le lendemain de son jour, pas avant (`a_pointer`) :
          // l'ouvrir au préavis faisait dire au titre « rien à faire avant le
          // 1ᵉʳ septembre » pour un prélèvement qu'on ne peut constater que le 16.
          limite, mois: p.date.slice(0, 7) as Mois, ouverture: decaler(p.date, 1),
          faite: false, faiteLe: null, aujourdhui, prelevee: true
        }),
        montant: {
          statut: 'hypothese', valeur: p.montant, verifieLe: VERIFIE_LE, depuis: p.date.slice(0, 7) as Mois,
          source: 'estimé sur la provision d’impôt de l’année'
        },
        saisies: []
      }
    };
  });
}

/* ─────────────────────────────────────────────────────────────────────────
   CFE — solde, acompte, déclaration initiale
   ───────────────────────────────────────────────────────────────────────── */

function cfe(faits: Faits, depuis: Mois, jusquA: Mois, aujourdhui: DateISO): readonly Prevue[] {
  const debut = faits.entreprise.debutActivite;
  const prevues: Prevue[] = [];
  const obligationCfe = (d: DateCfe, extra: Partial<Obligation> & Pick<Obligation, 'libelle' | 'detail'>) => ({
    id: d.id, nature: 'cfe' as const, dossier: 'cfe' as const, periode: d.date.slice(0, 4),
    montant: null, saisies: [], preavisJours: d.preavisJours, ...extra
  });
  for (let annee = Number(depuis.slice(0, 4)); annee <= Number(jusquA.slice(0, 4)); annee++) {
    const d1447 = declaration1447C(debut, annee);
    if (d1447 !== null) {
      const fait = declaree(faits, 'cfe_1447c', String(annee));
      prevues.push({
        cle: `cfe-1447c:${annee}`,
        obligation: obligationCfe(d1447, {
          libelle: 'Déclaration initiale de CFE (1447-C)',
          // « L'omettre fait perdre l'exonération de première année » : aucun
          // texte relu ne le dit (lot 67, 8/12) — l'année de création est hors
          // CFE par la loi, pas par la déclaration. Reste ce qui est sourcé.
          detail: 'C’est elle qui établit ta base d’imposition (CGI 1477). L’année de création n’est pas '
            + 'imposée (CGI 1478 II).',
          declaration: etapeDatee(publie(d1447.date, 'CGI 1477 — avant le 1ᵉʳ janvier qui suit la création'),
            d1447.date.slice(0, 7) as Mois, aujourdhui, { faite: fait !== undefined, faiteLe: fait?.declareeLe ?? null })
        })
      });
    }
    const caReference = caDeReferenceCfe(faits, annee)?.ca ?? null;
    const regime = regimeCfe(debut, annee, caReference);
    if (cfeDue(regime)) {
      const p = paiementCfe(annee);
      const estimee = cfeEstimee(faits, annee);
      const premiere = debut !== null && Number(debut.slice(0, 4)) === annee - 1;
      prevues.push({
        cle: `cfe:${annee}`,
        obligation: obligationCfe(p, {
          libelle: `CFE ${annee}`,
          detail: estimee !== null
            ? `${premiere ? 'Première année d’imposition. ' : ''}Estimée avec la base et le taux de ${estimee.commune} ; `
              + 'l’avis de novembre donne le montant exact.'
            : premiere ? 'Première année d’imposition : l’exonération de l’année de création est finie. '
              + 'Sans montant saisi, ton disponible est surestimé.'
            : 'L’avis paraît en novembre sur ton espace professionnel. Sans montant saisi, ton '
              + 'disponible est surestimé.',
          ...(estimee === null ? {} : {
            montant: {
              statut: 'hypothese' as const, valeur: estimee.total, verifieLe: VERIFIE_LE, depuis: `${annee}-01` as Mois,
              source: `base et taux publiés pour ${estimee.commune}`
            }
          }),
          paiement: etapeDatee(publie(p.date, 'CGI ann. IV art. 199-0 — 15 décembre, reporté au jour ouvré'),
            p.date.slice(0, 7) as Mois, aujourdhui)
        })
      });
    }
    // L'acompte découle de la CFE de l'an passé TELLE QU'ELLE A ÉTÉ SAISIE —
    // pas d'une estimation (CGI 1679 quinquies, voir `acompteCfe`).
    const cfePrecedente = euros(faits.echeances
      .filter((e) => e.nature === 'cfe' && e.echeanceLe.startsWith(String(annee - 1)))
      .reduce((t, e) => t + e.montant, 0));
    const acompte = acompteCfe(annee, cfePrecedente);
    if (acompte !== null) {
      prevues.push({
        cle: `cfe-acompte:${annee}`,
        obligation: obligationCfe(acompte, {
          libelle: `CFE ${annee}, acompte de 50 %`,
          detail: 'Dû quand la CFE de l’an passé atteignait 3 000 €.',
          paiement: etapeDatee(publie(acompte.date, 'CGI 1679 quinquies — 15 juin, reporté au jour ouvré'),
            acompte.date.slice(0, 7) as Mois, aujourdhui)
        })
      });
    }
  }
  return prevues;
}

/* ─────────────────────────────────────────────────────────────────────────
   Formalités et pièces
   ───────────────────────────────────────────────────────────────────────── */

/** D'où vient chaque date : la réception, retenue au lot 46 ; l'émission, relue au lot 73. */
const SOURCE_FACTURATION_ELECTRONIQUE: Readonly<Record<string, string>> = {
  'facturation-electronique-reception': 'réforme de la facturation électronique — date retenue au lot 46',
  'facturation-electronique-emission':
    'réforme de la facturation électronique — PME et micro-entreprises, service-public.gouv.fr (A18953), relu le 19/12/2026'
};

function formalites(faits: Faits, aujourdhui: DateISO): readonly Prevue[] {
  return ECHEANCES_REGLEMENTAIRES.map((r) => {
    const remplie = r.remplie(faits);
    return {
      cle: `formalite:${r.id}`,
      obligation: {
        id: r.id, nature: 'formalite', dossier: 'formalite',
        libelle: r.intitule, detail: r.detail, periode: r.date,
        // Passée, elle est « en vigueur », pas « en retard » : aucune
        // sanction n'est datée, et le rappel dure tant que le fait manque.
        // La date est celle que l'application retient depuis le lot 46 ; le
        // texte qui la fixe n'a pas été relu dans ce lot — la source le dit.
        formalite: etapeDatee(publie(r.date, SOURCE_FACTURATION_ELECTRONIQUE[r.id] ?? 'réforme de la facturation électronique'),
          r.date.slice(0, 7) as Mois, aujourdhui, {
            suivi: false, retardPossible: false, faite: remplie !== false,
            faiteLe: remplie === false ? null : remplie
          }),
        montant: null, saisies: [], preavisJours: r.preavisJours
      }
    };
  });
}

/**
 * La première limite URSSAF qui suit un jour : la fin de validité d'une
 * attestation provisoire (CSS L243-15, « jusqu'à la première échéance »).
 */
export function premiereEcheanceUrssaf(faits: Faits, le: DateISO, aujourdhui: DateISO): DateISO {
  // Une période d'avant le début d'activité n'a pas d'échéance : la
  // provisoire d'un débutant installé le 1ᵉʳ avril ne s'arrête pas au
  // 30 avril du trimestre précédent.
  const debut = faits.entreprise.debutActivite?.slice(0, 7) ?? '';
  const candidates = [-3, -2, -1, 0, 1, 2, 3]
    .map((k) => periodeDuMois(ajouterMois(le.slice(0, 7), k), faits.entreprise.urssafPeriodicite, aujourdhui))
    .filter((p) => (p.mois[p.mois.length - 1] as string) >= debut && p.limite >= le)
    .map((p) => p.limite)
    .sort();
  return candidates[0] as DateISO;
}

/**
 * Une pièce que remplace une autre de la même sorte, obtenue plus tard, n'a
 * plus rien à réclamer : l'attestation provisoire de 2025 n'est pas « à
 * renouveler » quand celle d'août 2026 est en main. Les pièces « autres » se
 * distinguent par leur libellé, et ne se remplacent pas entre elles.
 */
export function remplacee(piece: PieceAFournir, toutes: readonly PieceAFournir[]): boolean {
  if (piece.sorte === 'autre' || piece.obtenueLe === null) return false;
  const obtenueLe = piece.obtenueLe;
  return toutes.some((p) => p.sorte === piece.sorte && p.obtenueLe !== null && p.obtenueLe > obtenueLe);
}

function pieces(faits: Faits, aujourdhui: DateISO): readonly Prevue[] {
  return faits.pieces.flatMap((piece) => {
    if (remplacee(piece, faits.pieces)) return [];
    const premiere = piece.obtenueLe === null ? null : premiereEcheanceUrssaf(faits, piece.obtenueLe, aujourdhui);
    const etat = etatDePiece(piece, aujourdhui, premiere);
    if (etat.finValidite === null || etat.rappelLe === null) return [];
    const fin = etat.finValidite;
    return [{
      cle: `piece:${piece.id}`,
      obligation: {
        // La fin dans l'identifiant : une pièce renouvelée est une autre
        // échéance, et le calendrier doit remplacer l'ancienne, pas la garder.
        id: `piece-${piece.id}-${fin}`, nature: 'formalite' as const, dossier: 'piece' as const,
        libelle: piece.libelle,
        detail: piece.sorte === 'vigilance'
          ? (piece.provisoire
            ? 'Provisoire : elle vaut jusqu’à ta première échéance URSSAF.'
            : 'Le client la demande datée de moins de six mois.')
          : 'Fin de validité inscrite sur l’attestation.',
        periode: piece.id,
        formalite: etape({
          limite: publie(fin, piece.sorte === 'vigilance' ? 'C. trav. D8222-5 ; CSS L243-15' : 'attestation saisie'),
          mois: fin.slice(0, 7) as Mois, ouverture: etat.rappelLe, faite: false, faiteLe: null, aujourdhui,
          // Expirée, une pièce reste « à renouveler » : aucun texte ne date
          // une faute, c'est le client qui la redemande.
          retardPossible: false
        }),
        montant: null, saisies: []
      }
    }];
  });
}

/* ─────────────────────────────────────────────────────────────────────────
   Les saisies : à quelle obligation prévue chacune se rattache
   ───────────────────────────────────────────────────────────────────────── */

/**
 * La clé de fusion d'une échéance saisie — nature, puis période ou exercice :
 *
 *  · URSSAF : la période de l'appel (`Echeance.periode`, schéma 25) — un lien,
 *    plus le mois d'une limite que le report déplace ;
 *  · CFE : l'année, l'acompte se reconnaissant à son mois de juin ;
 *  · TVA : pas ici — son lien ou, à défaut, UNE obligation du mois de sa
 *    date (`obligationDeTva`, lot 69 bis) ;
 *  · impôt : l'exercice et le mois du prélèvement.
 *
 * `null` pour ce qui ne règle aucune obligation prévue : un appel URSSAF sans
 * période (régularisation), la CFP.
 */
function cleDeSaisie(e: Echeance): string | null {
  const mois = e.echeanceLe.slice(0, 7);
  switch (e.nature) {
    case 'urssaf': return typeof e.periode === 'string' ? `urssaf:${e.periode}` : null;
    case 'cfe': return mois.endsWith('-06') ? `cfe-acompte:${mois.slice(0, 4)}` : `cfe:${mois.slice(0, 4)}`;
    case 'tva': return null;
    case 'impot': return `impot:${exerciceDe(e)}:${mois}`;
    case 'cfp': return null;
  }
}

const LIBELLE_SAISIE: Readonly<Record<Echeance['nature'], string>> = {
  urssaf: 'URSSAF, appel', tva: 'TVA, paiement', impot: 'Impôt sur le revenu', cfe: 'CFE', cfp: 'CFP, formation professionnelle'
};

/** Une obligation de TVA candidate au rattachement : son id, son mois, sa limite. */
type CandidatTva = { readonly id: string; readonly mois: string; readonly limite: string };

/**
 * L'obligation de TVA qu'une échéance règle — LA règle, pour les obligations
 * et pour la case 30 (lot 69 bis). Le lien posé à la saisie fait foi ; sans
 * lui, le mois de la date désigne UNE obligation, celle dont la limite est la
 * plus proche : deux obligations du même mois (solde de la CA12, CA3 d'avril)
 * se partageaient le même paiement.
 */
export function obligationDeTva(e: Echeance, candidats: readonly CandidatTva[]): string | null {
  if (typeof e.obligation === 'string') return e.obligation;
  const ecart = (c: CandidatTva): number =>
    Math.abs(Date.parse(c.limite) - Date.parse(e.echeanceLe)) || 0;
  return candidats.filter((c) => c.mois === e.echeanceLe.slice(0, 7))
    .sort((a, b) => ecart(a) - ecart(b))[0]?.id ?? null;
}

/** Une échéance saisie que rien de prévu ne porte : une obligation à elle seule. */
function obligationDeSaisie(e: Echeance, aujourdhui: DateISO): Obligation {
  const impot = e.nature === 'impot';
  const exercice = exerciceDe(e);
  return {
    id: `saisie-${e.id}`,
    // La CFP se paie à l'URSSAF : elle vit sur sa ligne.
    nature: e.nature === 'cfp' ? 'urssaf' : e.nature,
    dossier: e.nature === 'cfp' ? 'urssaf' : e.nature,
    libelle: impot && exercice !== Number(e.echeanceLe.slice(0, 4))
      ? `Impôt sur le revenu, solde ${exercice}`
      : LIBELLE_SAISIE[e.nature],
    detail: impot ? 'Prélevé par l’administration : à pointer quand il passe.' : 'Échéance saisie.',
    periode: e.echeanceLe.slice(0, 7),
    // Aucune déclaration ne la porte (une régularisation, la CFP, une saisie
    // libre) : rien ne dit qu'un ordre de paiement a été donné, elle reste à
    // payer de la main de l'utilisateur.
    paiement: paiementDesSaisies([e], aujourdhui, { prelevee: impot }),
    montant: montantDesSaisies([e]),
    saisies: [e]
  };
}

/** Une obligation prévue, réglée par les échéances saisies qui la portent. */
function reunir(prevue: Obligation, saisies: readonly Echeance[], aujourdhui: DateISO): Obligation {
  // Saisie, elle n'a plus rien à annoncer : son montant est dans le dû, le
  // préavis « sans montant saisi, ton disponible est surestimé » ne vaut plus.
  const { preavisJours: _, ...reste } = prevue;
  return {
    ...reste,
    // « Sans montant saisi, ton disponible est surestimé » ne vaut plus.
    detail: prevue.dossier === 'cfe' ? 'Avis saisi : son montant est compté dans le dû.' : prevue.detail,
    // Une période URSSAF ou une CA3 déclarée, son appel saisi : le prélèvement
    // est en cours. Non déclarée — un appel saisi à la main avant le geste —,
    // elle reste à payer : sans déclaration, aucun ordre n'est parti.
    paiement: paiementDesSaisies(saisies, aujourdhui, {
      prelevee: prevue.dossier === 'impot',
      declarationFaite: prevue.declaration?.etat === 'fait' && PRELEVEE_SUR_DECLARATION.has(prevue.nature)
    }),
    montant: montantDesSaisies(saisies),
    saisies
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'assemblage
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Les obligations dont l'étape principale tombe entre `du` et `au` (bornes
 * comprises) — ou qu'une échéance saisie dans la plage porte —, état calculé
 * au jour `aujourdhui`.
 *
 * Les règles s'appliquent sur une plage élargie à toutes les saisies avant
 * la fusion : une échéance de janvier qui règle une période de décembre doit
 * retrouver sa période, même quand la plage commence en janvier.
 */
export function obligationsEntre(
  faits: Faits,
  du: DateISO,
  au: DateISO,
  aujourdhui: DateISO
): readonly Obligation[] {
  const dates = faits.echeances.map((e) => e.echeanceLe).sort();
  // Rien n'est dû avant le premier fait : une plage ouverte sur le passé ne
  // fait pas chercher des CFE en l'an 1970.
  const premierFait = [
    faits.entreprise.debutActivite,
    ...faits.recettes.flatMap((r) => [r.emiseLe, r.encaisseeLe]),
    ...faits.depenses.map((d) => d.payeeLe),
    dates[0]
  ].filter((d): d is DateISO => d !== null && d !== undefined).sort()[0] ?? aujourdhui;
  const plusTot = [du, dates[0] ?? du].sort()[0] as string;
  const depuis = (plusTot > premierFait ? plusTot : premierFait).slice(0, 7) as Mois;
  const jusquA = [au.slice(0, 7), dates.at(-1)?.slice(0, 7)]
    .filter((m): m is string => m !== undefined)
    .sort()
    .at(-1) as Mois;

  const prevues: Prevue[] = [
    ...urssaf(faits, jusquA, aujourdhui),
    ...des(faits, ajouterMois(jusquA, 1), aujourdhui),
    ...tva(faits, depuis, jusquA, aujourdhui),
    ...revenus(faits, depuis, jusquA, aujourdhui),
    ...impotPrevu(faits, aujourdhui),
    ...cfe(faits, depuis, jusquA, aujourdhui),
    ...formalites(faits, aujourdhui),
    ...pieces(faits, aujourdhui)
  ];

  const candidatsTva: CandidatTva[] = prevues.flatMap((p) => {
    if (p.moisTva === undefined) return [];
    const limite = (p.obligation.paiement ?? p.obligation.declaration)?.limite;
    return [{ id: p.obligation.id, mois: p.moisTva,
      limite: limite?.statut === 'refuse' || limite === undefined ? `${p.moisTva}-15` : limite.valeur }];
  });
  const cleDe = (e: Echeance): string | null => {
    if (e.nature !== 'tva') return cleDeSaisie(e);
    const id = obligationDeTva(e, candidatsTva);
    return id === null ? null : `tva:${id}`;
  };
  const toutes = fusionner(
    prevues, faits.echeances, cleDe,
    (p, s) => reunir(p, s, aujourdhui),
    (e) => obligationDeSaisie(e, aujourdhui)
  );

  const dans = (d: string) => d >= du && d <= au;
  return toutes
    .filter((o) => {
      const principale = o.declaration ?? o.paiement ?? o.formalite;
      const date = principale === undefined ? null
        : principale.limite.statut === 'refuse' ? finDuMois(principale.mois) : principale.limite.valeur;
      return (date !== null && dans(date)) || o.saisies.some((e) => dans(e.echeanceLe));
    })
    .sort((a, b) => dateDe(a).localeCompare(dateDe(b)) || a.id.localeCompare(b.id));
}

function dateDe(o: Obligation): string {
  const e = o.declaration ?? o.paiement ?? o.formalite;
  if (e === undefined) return '';
  return e.limite.statut === 'refuse' ? finDuMois(e.mois) : e.limite.valeur;
}
