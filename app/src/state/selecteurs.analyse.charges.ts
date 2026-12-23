/**
 * Impôts et cotisations d'une année : ce qui est prévu, ce qui est payé, ce qui
 * cloche (planche `analyse-prevu-paye.html`, validée le 22/12).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TOUT EST RATTACHÉ À L'ANNÉE DES ENCAISSEMENTS, JAMAIS À LA DATE DU PAIEMENT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * En 2026, on paie le 4ᵉ trimestre URSSAF 2025 et le solde d'impôt 2025. Les
 * compter dans « payé en 2026 » en face de ce que 2026 fait devoir aurait
 * montré une année réglée aux deux tiers alors qu'il manquait un trimestre
 * entier. Une année se compare à elle-même.
 *
 * Rien n'est recalculé : le prévu vient des mêmes règles que l'anneau du
 * bénéfice (`ventilationDeclaration`, `tauxImpotBareme`), du dossier de TVA et
 * de l'avis de CFE ; le payé, des échéances et des virements vers l'impôt.
 */

import { cfeEstimee } from './selecteurs.cfe';
import type { DateISO, Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import { estATraiter } from '../domain/calculs/banque.etat';
import { appelsDeLaPeriode, periodeDuMois } from '../domain/calculs/declarations';
import type { Obligation } from '../domain/calculs/obligations';
import { type Echeance, estPayee, exerciceDe } from '../domain/calculs/provisions';
import type { Faits } from './schema';
import {
  dateDuJour, echeancesDuComptePro, encaisseAuBareme, impotRegleDepuisLePerso, moisCourant, recettesEncaissees, tvaSupposeeDesEncaissementsSansTva, virementsImpotDe
} from './selecteurs';
import { beneficeNetProjete, moisEntre, premierMoisConnu, tauxImpotBareme } from './selecteurs.analyse';
import { cfeDeLAnnee } from './selecteurs.analyse.detail';
import { tauxTvaDuPlanning } from './selecteurs.argent';
import { lecteurDeLignes } from './selecteurs.classement';
import { dossierTvaDuTrimestre } from './selecteurs.dossierTva';
import { montantDuDossierTva, obligationsEntre, paiementsSansPeriode, ventilationDeclaration } from './selecteurs.obligations';
import { retenuEnTropDe } from './selecteurs.foyer';
import { acomptesPasDeLAnnee } from './selecteurs.pilote';
import { encaissementsAttendusDetailles } from './selecteurs.pipeline';

export type CleCharge = 'urssaf' | 'impot' | 'tva' | 'cfe';

/** Où en est un paiement. `a_confirmer` : un débit du relevé lui ressemble et attend une réponse. */
export type EtatDuPaiement = 'paye' | 'en_retard' | 'a_confirmer' | 'a_pointer' | 'a_venir';

export interface PaiementDeCharge {
  readonly cle: string;
  readonly nom: string;
  /** `null` : le paiement ne répond à aucun montant calculé (un virement vers l'impôt). */
  readonly prevu: Euros | null;
  readonly paye: Euros | null;
  readonly etat: EtatDuPaiement;
  /** La date de paiement, sinon la limite ; `null` quand elle ne se sait pas. */
  readonly date: DateISO | null;
  /** L'obligation à ouvrir pour agir. */
  readonly obligation: string | null;
}

export interface Charge {
  readonly cle: CleCharge;
  readonly prevu: Euros;
  readonly paye: Euros;
  readonly enRetard: Euros;
  readonly paiements: readonly PaiementDeCharge[];
  /** Payé moins calculé, sur les seuls paiements soldés ; zéro sous l'euro de l'arrondi. */
  readonly ecart: Euros;
  /** L'écart est exactement la CFP des périodes payées : on peut le nommer. */
  readonly ecartEstLaCfp: boolean;
  /** Un document manque, et le montant avec lui : ce qu'il faut saisir. */
  readonly incomplet: string | null;
  /** Le montant prévu repose sur une supposition : laquelle. Dite au volet, sans compter comme un point. */
  readonly suppose: string | null;
  /**
   * Payé cette année-là à l'URSSAF, mais rattaché à aucune période : hors du
   * « payé », parce que rien ne dit laquelle il règle. Sans le dire, la carte
   * montrait un trimestre « en retard » à quelqu'un qui venait de le payer.
   */
  readonly sansPeriode: Euros;
}

export interface ChargesDeLAnnee {
  readonly annee: number;
  /** De la plus grande à la plus petite (règle du propriétaire, 22/12). */
  readonly charges: readonly Charge[];
  /** Celles dont le montant ne se calcule pas : dites, jamais comptées pour zéro. */
  readonly nonCalculees: readonly { readonly cle: CleCharge; readonly motif: string }[];
  readonly prevu: Euros;
  readonly paye: Euros;
  /**
   * Ce qui reste VRAIMENT à payer : les paiements pas encore faits, donc ce que
   * la Trésorerie provisionne. « Prévu − payé » y laissait l'écart d'un
   * trimestre déjà soldé : 21 028 € ici contre 20 945 € à la Trésorerie, au
   * jeu d'essai, sous deux noms que rien ne distinguait.
   */
  readonly reste: Euros;
  readonly enRetard: Euros;
  /** Combien de points méritent un regard. */
  readonly points: number;
  /** L'impôt libératoire part avec les cotisations : le nom de la ligne le dit. */
  readonly avecLiberatoire: boolean;
  /** Payé cette année-là pour une année d'avant : hors de la carte, et le « i » le dit. */
  readonly payePourAvant: Euros;
  readonly suite: SuiteDeLAnnee | null;
}

/** Ce que les encaissements attendus d'ici le 31 décembre ajouteront. */
export interface SuiteDeLAnnee {
  readonly attendu: Euros;
  readonly cotisations: Euros;
  readonly tva: Euros;
  readonly impot: Euros | null;
  readonly total: Euros;
}

/** L'URSSAF et les impôts appellent à l'euro : un écart d'un euro par paiement est un arrondi, pas une anomalie. */
const ARRONDI = 1;

const verseDe = (e: Echeance): number => e.montantPaye ?? e.montant;
const somme = (n: readonly number[]): Euros => euros(n.reduce((t, x) => t + x, 0));

type Refus = { readonly motif: string };
type Brute = Omit<Charge, 'prevu' | 'paye' | 'enRetard' | 'sansPeriode'> & { readonly prevu: Euros; readonly sansPeriode?: Euros };

export const pointsDe = (c: Charge): number =>
  (c.enRetard > 0 ? 1 : 0) + (c.ecart !== 0 ? 1 : 0) + (c.incomplet !== null ? 1 : 0) + (c.sansPeriode > 0 ? 1 : 0)
  + c.paiements.filter((p) => p.etat === 'a_confirmer' || p.etat === 'a_pointer').length;

/** Le payé et le retard se lisent sur les paiements : un total écrit à part finirait par ne plus leur ressembler. */
function achever(c: Brute): Charge {
  return {
    ...c,
    sansPeriode: c.sansPeriode ?? euros(0),
    paye: somme(c.paiements.map((p) => p.paye ?? 0)),
    enRetard: somme(c.paiements.filter((p) => p.etat === 'en_retard').map((p) => p.prevu ?? 0))
  };
}

export function chargesDeLAnnee(faits: Faits, annee: number, maintenant: Date = new Date()): ChargesDeLAnnee {
  const aujourdhui = dateDuJour(maintenant);
  const obligations = obligationsEntre(faits, `${annee}-01-01` as DateISO, `${annee + 1}-12-31` as DateISO, aujourdhui);
  const attente = debitsQuiAttendent(faits, maintenant);
  const u = urssaf(faits, annee, maintenant, obligations, attente);
  const lues: readonly { readonly cle: CleCharge; readonly charge: Brute | Refus | null }[] = [
    { cle: 'urssaf', charge: u.charge },
    { cle: 'impot', charge: impot(faits, annee, maintenant, obligations, attente) },
    { cle: 'tva', charge: tva(faits, annee, maintenant, obligations, attente) },
    { cle: 'cfe', charge: cfe(faits, annee, aujourdhui, obligations, attente) }
  ];
  const charges = lues.flatMap(({ charge }) => (charge === null || 'motif' in charge ? [] : [achever(charge)]))
    .filter((c) => c.prevu > 0 || c.paye > 0 || c.incomplet !== null)
    .sort((a, b) => b.prevu - a.prevu);
  return {
    annee,
    charges,
    nonCalculees: lues.flatMap(({ cle, charge }) => (charge !== null && 'motif' in charge ? [{ cle, motif: charge.motif }] : [])),
    prevu: somme(charges.map((c) => c.prevu)),
    paye: somme(charges.map((c) => c.paye)),
    reste: somme(charges.flatMap((c) => c.paiements).filter((p) => p.paye === null).map((p) => p.prevu ?? 0)),
    enRetard: somme(charges.map((c) => c.enRetard)),
    points: charges.reduce((t, c) => t + pointsDe(c), 0),
    avecLiberatoire: u.liberatoire,
    payePourAvant: somme(faits.echeances.filter((e) => e.payeeLe?.startsWith(String(annee)) === true && (
      e.nature === 'impot' ? exerciceDe(e) < annee
        : e.nature === 'urssaf' && typeof e.periode === 'string' && Number(e.periode.slice(0, 4)) < annee
    )).map(verseDe)),
    suite: annee === maintenant.getFullYear() ? suiteDeLAnnee(faits, annee, maintenant) : null
  };
}

/** Les débits du relevé sans réponse, par ce qu'ils semblent payer : échéance ou période URSSAF. */
function debitsQuiAttendent(faits: Faits, maintenant: Date): ReadonlySet<string> {
  const lignes = faits.mouvementsBancaires.filter((m) => m.montant < 0 && estATraiter(m));
  if (lignes.length === 0) return new Set();
  const lire = lecteurDeLignes(faits, maintenant);
  return new Set(lignes.flatMap((m) => {
    const l = lire(m);
    return [...l.candidats.map((c) => c.id), ...(l.periodeUrssaf === null ? [] : [`urssaf-${l.periodeUrssaf.id}`])];
  }));
}

/** L'état d'un paiement pas encore fait : le relevé d'abord, l'obligation ensuite. */
function etatImpaye(o: Obligation | undefined, attend: boolean): EtatDuPaiement {
  if (attend) return 'a_confirmer';
  const etat = o?.paiement?.etat;
  return etat === 'en_retard' ? 'en_retard' : etat === 'a_pointer' ? 'a_pointer' : 'a_venir';
}

const limiteDe = (o: Obligation | undefined): DateISO | null => {
  const l = o?.paiement?.limite;
  return l === undefined || l.statut === 'refuse' ? null : l.valeur;
};

/* ─────────────────────────────────────────────────────────────────────────
   Cotisations et CFP, période par période
   ───────────────────────────────────────────────────────────────────────── */

/** Dite au démarrage : déclarée, à une date que personne n'a donnée. */
const declareeAvantFreel = (faits: Faits, mois: readonly Mois[]): boolean =>
  faits.aRenseigner !== undefined && mois.every((m) =>
    faits.periodesDeclarees.some((d) => d.nature === 'urssaf' && d.periode === m && d.declareeLe === null));

function urssaf(
  faits: Faits, annee: number, maintenant: Date, obligations: readonly Obligation[], attente: ReadonlySet<string>
): { readonly charge: Brute | Refus | null; readonly liberatoire: boolean } {
  const aujourdhui = dateDuJour(maintenant);
  const premier = premierMoisConnu(faits);
  const debut = [`${annee}-01`, premier ?? `${annee}-01`].sort().at(-1) as Mois;
  const fin = [`${annee}-12`, moisCourant(maintenant)].sort()[0] as Mois;
  const periodes = new Map(moisEntre(debut, fin)
    .map((m) => periodeDuMois(m, faits.entreprise.urssafPeriodicite, aujourdhui))
    .map((p) => [p.id, p]));
  const paiements: PaiementDeCharge[] = [];
  let prevu = 0;
  let ecart = 0;
  let cfpPayee = 0;
  let liberatoire = false;
  for (const p of periodes.values()) {
    const v = ventilationDeclaration(faits, p.mois);
    if (v.statut === 'refuse') return { charge: { motif: v.motif }, liberatoire };
    const du = v.valeur.total;
    const appels = appelsDeLaPeriode(p.id, faits.echeances);
    const payes = appels.filter(estPayee);
    const regle = appels.length > 0 && payes.length === appels.length;
    if (du === 0 && appels.length === 0) continue;
    prevu += du;
    liberatoire ||= v.valeur.impot > 0;
    const id = `urssaf-${p.id}`;
    const o = obligations.find((x) => x.id === id);
    const verse = somme(payes.map(verseDe));
    if (regle) {
      if (Math.abs(verse - du) > ARRONDI) { ecart += verse - du; cfpPayee += v.valeur.cfp; }
      paiements.push({
        cle: id, nom: p.libelle, prevu: du, paye: verse, etat: 'paye',
        date: payes.map((e) => e.payeeLe as DateISO).sort().at(-1) ?? null, obligation: id
      });
      continue;
    }
    // Déclarée avant FREEL, limite passée : réputée payée, comme pour la provision du Pilote.
    // Sans cela, neuf mois réglés ailleurs se lisaient « en retard ».
    if (appels.length === 0 && aujourdhui > p.limite && declareeAvantFreel(faits, p.mois)) {
      paiements.push({ cle: id, nom: p.libelle, prevu: du, paye: du, etat: 'paye', date: null, obligation: id });
      continue;
    }
    if (payes.length > 0) {
      paiements.push({ cle: `${id}-partiel`, nom: `${p.libelle}, en partie`, prevu: verse, paye: verse, etat: 'paye', date: null, obligation: id });
    }
    const attend = attente.has(id) || appels.some((e) => attente.has(e.id));
    paiements.push({
      cle: id, nom: p.close ? p.libelle : `${p.libelle}, à ce jour`,
      prevu: euros(Math.max(0, du - verse)), paye: null,
      etat: p.close ? etatImpaye(o, attend) === 'a_venir' && aujourdhui > p.limite ? 'en_retard' : etatImpaye(o, attend) : 'a_venir',
      date: limiteDe(o) ?? p.limite, obligation: id
    });
  }
  if (paiements.length === 0) return { charge: null, liberatoire };
  return {
    liberatoire,
    charge: {
      // La liste d'Obligations, régularisations exclues : une seule règle, sinon la carte réclamerait ce qu'elle ne demande pas.
      sansPeriode: somme(paiementsSansPeriode(faits).filter((e) => e.payeeLe?.startsWith(String(annee)) === true).map(verseDe)),
      cle: 'urssaf', prevu: euros(prevu), paiements, ecart: euros(ecart), incomplet: null, suppose: null,
      ecartEstLaCfp: ecart < 0 && Math.abs(ecart + cfpPayee) <= ARRONDI * paiements.length
    }
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'impôt au barème
   ───────────────────────────────────────────────────────────────────────── */

function impot(
  faits: Faits, annee: number, maintenant: Date, obligations: readonly Obligation[], attente: ReadonlySet<string>
): Brute | Refus | null {
  const taux = tauxImpotBareme(faits, annee, maintenant);
  const assiette = encaisseAuBareme(faits, annee);
  if (taux === null || assiette === null) return null;
  if (taux.statut === 'refuse') return assiette > 0 ? { motif: taux.motif } : null;
  const prevu = euros(assiette * taux.valeur);
  const paiements: PaiementDeCharge[] = [];
  const duCompte = echeancesDuComptePro(faits).filter((e) => e.nature === 'impot' && exerciceDe(e) === annee);
  const obligationDe = (e: Echeance) => obligations.find((o) => o.saisies.some((s) => s.id === e.id));

  /* Prélèvements et virements s'additionnent sans double compte par la règle
     d'`acomptesPasDeLAnnee`, la même que la provision : un prélèvement que le
     virement a financé n'est pas dans `duCompte`. */
  const preleves = duCompte.filter(estPayee).sort((a, b) => a.echeanceLe.localeCompare(b.echeanceLe));
  if (preleves.length > 0) {
    const total = somme(preleves.map(verseDe));
    paiements.push({
      cle: 'preleves', nom: preleves.length === 1 ? 'Prélèvement' : `${preleves.length} prélèvements`, prevu: total, paye: total, etat: 'paye',
      date: preleves.at(-1)?.payeeLe ?? null, obligation: null
    });
  }
  if (impotRegleDepuisLePerso(faits, annee)) {
    paiements.push({
      cle: 'vires', nom: 'Viré vers l’impôt', prevu: null, paye: virementsImpotDe(faits, annee), etat: 'paye',
      date: faits.mouvementsBancaires.filter((m) => m.impot?.exercice === annee).map((m) => m.date).sort().at(-1) ?? null, obligation: null
    });
  }
  const retenu = retenuEnTropDe(faits, annee);
  if (retenu > ARRONDI) {
    paiements.push({ cle: 'retenu', nom: 'Retenu en trop sur tes autres revenus', prevu: retenu, paye: retenu, etat: 'paye', date: null, obligation: null });
  }
  const appeles = duCompte.filter((e) => !estPayee(e)).sort((a, b) => a.echeanceLe.localeCompare(b.echeanceLe));
  for (const e of appeles) {
    const o = obligationDe(e);
    paiements.push({
      cle: e.id, nom: 'Échéance d’impôt', prevu: e.montant, paye: null, etat: etatImpaye(o, attente.has(e.id)), date: e.echeanceLe,
      obligation: o?.id ?? null
    });
  }
  // `acomptesPasDeLAnnee` compte aussi les appels pas encore prélevés : ils ont leur ligne.
  const reste = prevu - acomptesPasDeLAnnee(faits, annee);
  /* L'avis de l'année est arrivé : son solde porte l'exercice. Ce qu'il
     demande fait foi, le calcul ne promet plus rien. */
  const avis = faits.echeances.some((e) => e.nature === 'impot' && e.exercice === annee && Number(e.echeanceLe.slice(0, 4)) > annee);
  if (avis) return { cle: 'impot', prevu, paiements, ecart: Math.abs(reste) > ARRONDI ? euros(-reste) : euros(0), ecartEstLaCfp: false, incomplet: null, suppose: null };
  if (reste > ARRONDI) {
    const solde = obligations.find((o) => o.dossier === 'impot' && o.saisies.length === 0 && o.periode === String(annee));
    paiements.push({ cle: 'solde', nom: `Solde, automne ${annee + 1}`, prevu: euros(reste), paye: null, etat: 'a_venir', date: limiteDe(solde), obligation: solde?.id ?? null });
  }
  return { cle: 'impot', prevu, paiements, ecart: euros(0), ecartEstLaCfp: false, incomplet: null, suppose: null };
}

/* ─────────────────────────────────────────────────────────────────────────
   La TVA : le dossier de l'année entière, quel que soit le régime
   ───────────────────────────────────────────────────────────────────────── */

/** L'année qu'une obligation de TVA règle : son identifiant la dit ; une saisie libre, sa date. */
const anneeDeTva = (o: Obligation): number =>
  Number(/^(?:ca12|tva-acompte|ca3)-(\d{4})/.exec(o.id)?.[1] ?? o.saisies[0]?.echeanceLe.slice(0, 4));

function tva(
  faits: Faits, annee: number, maintenant: Date, obligations: readonly Obligation[], attente: ReadonlySet<string>
): Brute | null {
  const d = dossierTvaDuTrimestre(faits, `${annee}-01-01` as DateISO, `${annee}-12-31` as DateISO, maintenant);
  const lu = montantDuDossierTva(faits, d, { verifieLe: dateDuJour(maintenant), depuis: `${annee}-01` as Mois, source: 'dossier de TVA' });
  const siennes = obligations.filter((o) => o.nature === 'tva' && anneeDeTva(o) === annee);
  const paiements: PaiementDeCharge[] = siennes.flatMap((o) => o.saisies.map((e): PaiementDeCharge => (e.payeeLe === null
    ? { cle: e.id, nom: 'Échéance de TVA', prevu: e.montant, paye: null, etat: etatImpaye(o, attente.has(e.id)), date: e.echeanceLe, obligation: o.id }
    : { cle: e.id, nom: 'TVA versée', prevu: euros(verseDe(e)), paye: euros(verseDe(e)), etat: 'paye', date: e.payeeLe, obligation: o.id })));
  /* La TVA supposée des prestations encaissées sans TVA connue entre ici comme
     dans la provision : la carte disait 1 140 € de reste quand la Trésorerie en
     gardait 3 140. */
  const prevu = euros(d.aPayer + tvaSupposeeDesEncaissementsSansTva(faits, annee));
  if (prevu === 0 && paiements.length === 0) return null;

  /* Ce qui reste, réparti sur les obligations passées d'abord : une CA3 en
     retard se montre en retard, le reste attend la prochaine date. Borné au
     reste : un acompte calculé sur l'an passé peut dépasser la TVA de l'année. */
  let reste = prevu - paiements.reduce((t, p) => t + (p.prevu ?? 0), 0);
  const ouvertes = siennes.filter((o) => o.saisies.length === 0 && o.paiement !== undefined)
    .sort((a, b) => (limiteDe(a) ?? '9').localeCompare(limiteDe(b) ?? '9'));
  for (const o of ouvertes) {
    const etat = etatImpaye(o, false);
    if (etat === 'a_venir' || reste <= ARRONDI) continue;
    const montant = euros(Math.min(reste, o.montant === null || o.montant.statut === 'refuse' ? reste : o.montant.valeur));
    if (montant <= 0) continue;
    reste -= montant;
    paiements.push({ cle: o.id, nom: o.libelle, prevu: montant, paye: null, etat, date: limiteDe(o), obligation: o.id });
  }
  if (reste > ARRONDI) {
    const prochaine = ouvertes.find((o) => etatImpaye(o, false) === 'a_venir');
    paiements.push({ cle: 'reste', nom: `Reste de ${annee}`, prevu: euros(reste), paye: null, etat: 'a_venir', date: limiteDe(prochaine), obligation: prochaine?.id ?? null });
  }
  return { cle: 'tva', prevu, paiements, ecart: reste < -ARRONDI ? euros(-reste) : euros(0), ecartEstLaCfp: false, incomplet: null, suppose: lu.statut === 'refuse' ? lu.motif : null };
}

/* ─────────────────────────────────────────────────────────────────────────
   La CFE : l'avis, ou son absence
   ───────────────────────────────────────────────────────────────────────── */

function cfe(
  faits: Faits, annee: number, aujourdhui: DateISO, obligations: readonly Obligation[], attente: ReadonlySet<string>
): Brute | null {
  const { due, paiementLe } = cfeDeLAnnee(faits, annee);
  const avis = faits.echeances.filter((e) => e.nature === 'cfe' && e.echeanceLe.startsWith(String(annee)));
  if (avis.length === 0) {
    const estimee = due ? cfeEstimee(faits, annee) : null;
    if (estimee !== null) {
      const o = obligations.find((x) => x.nature === 'cfe' && x.paiement !== undefined && x.periode === String(annee));
      return {
        cle: 'cfe', prevu: estimee.total, ecart: euros(0), ecartEstLaCfp: false, incomplet: null,
        suppose: `Estimé avec la base et le taux de ${estimee.commune}. L’avis de novembre donne le montant exact.`,
        paiements: [{ cle: 'estimee', nom: `CFE ${annee}`, prevu: estimee.total, paye: null, etat: etatImpaye(o, false), date: paiementLe, obligation: o?.id ?? null }]
      };
    }
    /* L'avis paraît en novembre : le réclamer en mars serait une fausse alerte. */
    return due && aujourdhui >= `${annee}-11-01`
      ? { cle: 'cfe', prevu: euros(0), paiements: [], ecart: euros(0), ecartEstLaCfp: false, suppose: null, incomplet: `L’avis de CFE ${annee} n’est pas saisi. Elle se paie au plus tard le ${paiementLe.slice(8, 10)}/${paiementLe.slice(5, 7)}.` }
      : null;
  }
  return {
    cle: 'cfe', prevu: somme(avis.map(verseDe)), ecart: euros(0), ecartEstLaCfp: false, incomplet: null, suppose: null,
    paiements: avis.map((e) => {
      const o = obligations.find((x) => x.saisies.some((s) => s.id === e.id));
      return {
        cle: e.id, nom: `Avis ${annee}`, prevu: euros(verseDe(e)), paye: estPayee(e) ? euros(verseDe(e)) : null,
        etat: estPayee(e) ? 'paye' as const : etatImpaye(o, attente.has(e.id)), date: e.payeeLe ?? e.echeanceLe, obligation: o?.id ?? null
      };
    })
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   D'ici le 31 décembre
   ───────────────────────────────────────────────────────────────────────── */

function suiteDeLAnnee(faits: Faits, annee: number, maintenant: Date): SuiteDeLAnnee | null {
  const projete = beneficeNetProjete(faits, maintenant);
  if (projete.statut === 'refuse') return null;
  const attendu = euros(projete.valeur.attenduFactures + projete.valeur.attenduPlanning);
  if (attendu <= 0) return null;
  const horizon = moisEntre(moisCourant(maintenant), `${annee}-12` as Mois);
  const { tvaFactures, tvaPlanning } = encaissementsAttendusDetailles(faits, horizon, maintenant, tauxTvaDuPlanning(faits));
  /* Le projeté moins le constaté, par la même règle : la part que l'attendu
     ajoute, sans second calcul de taux. */
  const c = projete.valeur.composition;
  const deja = ventilationDeLAnnee(faits, annee);
  if (deja === null) return null;
  const taux = tauxImpotBareme(faits, annee, maintenant);
  const assiette = encaisseAuBareme(faits, annee);
  const impotDeja = taux === null || assiette === null ? 0 : taux.statut === 'refuse' ? null : assiette * taux.valeur;
  const cotisations = euros(c.cotisations + c.formation - deja.cotisations);
  const tva = somme([...tvaFactures.values(), ...tvaPlanning.values()]);
  const impot = c.impot === null || impotDeja === null ? null : euros(c.impot - deja.impot - impotDeja);
  return { attendu, cotisations, tva, impot, total: euros(cotisations + tva + (impot ?? 0)) };
}

/** Cotisations et CFP de l'année, et l'impôt libératoire à part. */
function ventilationDeLAnnee(faits: Faits, annee: number): { readonly cotisations: number; readonly impot: number } | null {
  const mois = [...new Set(recettesEncaissees(faits).map((r) => r.encaisseeLe.slice(0, 7) as Mois))].filter((m) => m.startsWith(String(annee))).sort();
  let cotisations = 0;
  let impot = 0;
  for (const m of mois) {
    const v = ventilationDeclaration(faits, [m]);
    if (v.statut === 'refuse') return null;
    cotisations += v.valeur.cotisations + v.valeur.cfp;
    impot += v.valeur.impot;
  }
  return { cotisations, impot };
}
