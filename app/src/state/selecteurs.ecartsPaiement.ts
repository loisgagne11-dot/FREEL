/**
 * Ce que l'URSSAF et l'impôt auraient dû prendre, ce qu'ils ont pris, et où ça
 * ne colle pas (planche `ecarts-de-paiement.html`, validée le 23/12).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI LE RELEVÉ, ET PAS SEULEMENT LES ÉCHÉANCES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un prélèvement URSSAF en trop n'est l'échéance de rien : l'utilisateur ne
 * l'enregistre nulle part, et l'Analyse, qui lit les échéances, disait « tout
 * est payé ». Il n'existe qu'au relevé. C'est là qu'on le cherche, sans compter
 * deux fois la ligne d'une échéance déjà notée payée.
 *
 * Le dû n'est pas recalculé : `ventilationDeclaration` et `tauxImpotBareme`,
 * les règles de la déclaration et de l'Analyse.
 */

import { ecrituresDeLaLigne } from '../domain/calculs/banque.regroupements';
import { FENETRE_JOURS, type MouvementBancaire } from '../domain/calculs/banque';
import { appelsDeLaPeriode, periodeDuMois } from '../domain/calculs/declarations';
import { REGULARISATION_URSSAF, estPayee, exerciceDe } from '../domain/calculs/provisions';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import { prelevementsDuSolde } from '../domain/bareme/soldeImpot';
import { joursEntre } from '../domain/dates';
import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import type { Faits } from './schema';
import { dateDuJour, echeancesDuComptePro, encaisseAuBareme, moisCourant, recettesEncaissees } from './selecteurs';
import { moisEntre, premierMoisConnu, tauxImpotBareme } from './selecteurs.analyse';
import { type ComparaisonAvis, comparaisonAvis, prelevementAnormal } from './selecteurs.avisImpot';
import { retenuEnTropDe } from './selecteurs.foyer';
import { declareeAvantFreel, paiementsSansPeriode, ventilationDeclaration } from './selecteurs.obligations';
import { dettesDuLibelle } from './selecteurs.regroupements';

export type ChargeSuivie = 'urssaf' | 'impot';

export type NatureErreur =
  | 'trop' | 'incomplet' | 'pas_paye'
  /** Un paiement URSSAF qu'aucun mois n'explique. */
  | 'sans_mois'
  /** L'avis d'impôt réclame des prélèvements sociaux déjà payés à l'URSSAF. */
  | 'avis_5hy'
  | 'avis_impot'
  /** Sans avis recopié : les prélèvements dépassent de loin l'impôt calculé. */
  | 'preleve';

export interface Mouvement { readonly date: DateISO; readonly montant: Euros }

export interface Erreur {
  /** Stable d'un jour à l'autre : c'est elle que « C'est normal » retient. */
  readonly cle: string;
  readonly charge: ChargeSuivie;
  readonly annee: number;
  readonly nature: NatureErreur;
  /** Toujours positif : la nature dit le sens. */
  readonly montant: Euros;
  readonly du: Euros;
  readonly paye: Euros;
  readonly paiements: readonly Mouvement[];
  /** « juillet », « 3ᵉ trimestre » ; `null` pour l'impôt et un paiement sans mois. */
  readonly nom: string | null;
  readonly limite: DateISO | null;
  /** Où le poser sur la courbe. */
  readonly date: DateISO;
  /** Ce qui l'explique, quand le calcul tombe juste dessus. */
  readonly cause: 'cfp' | 'majoration' | null;
  /** Le chiffre d'affaires qui manque à la déclaration, pour un paiement incomplet. */
  readonly manqueHT: Euros | null;
  readonly lien: string | null;
  /** « C'est normal » a été dit, à ce montant. */
  readonly normale: boolean;
  /** Faux quand « À faire » le dit déjà sous un autre titre. */
  readonly auPilote: boolean;
}

export interface PeriodeSuivie {
  readonly id: string;
  readonly nom: string;
  readonly limite: DateISO;
  readonly encaisse: Euros;
  readonly du: Euros;
  readonly paye: Euros;
  readonly paiements: readonly Mouvement[];
  /** Payé, mais après la limite : dit sur la courbe, jamais au Pilote — il n'y a plus rien à faire. */
  readonly joursDeRetard: number;
  readonly erreur: Erreur | null;
}

export interface SuiviDesPaiements {
  readonly charge: ChargeSuivie;
  readonly annee: number;
  /** Chaque montant à sa date ; les cumuls se lisent dessus. */
  readonly dus: readonly Mouvement[];
  readonly payes: readonly Mouvement[];
  /** Ce qui sera prélevé si rien ne change (l'impôt). */
  readonly prevus: readonly Mouvement[];
  readonly du: Euros;
  readonly paye: Euros;
  readonly periodes: readonly PeriodeSuivie[];
  readonly erreurs: readonly Erreur[];
  /** L'impôt seulement. */
  readonly avis: ComparaisonAvis | null;
}

/** L'URSSAF arrondit cotisation par cotisation : trois euros ne sont pas une erreur. */
const SEUIL = 5;
/** Une déclaration du dernier jour se prélève quelques jours après : ce n'est pas un retard. */
const DELAI_DU_PRELEVEMENT = 5;
/** L'arrondi admis pour reconnaître un montant. */
const PROCHE = 2;
/** 5 % puis 0,2 % par mois (CSS, art. R. 243-16) : au-delà d'un dixième, ce n'est plus une majoration. */
const MAJORATION_MAX = 0.1;

const somme = (l: readonly { readonly montant: number }[]): Euros => euros(Math.round(l.reduce((t, x) => t + x.montant, 0) * 100) / 100);
const parDate = (a: Mouvement, b: Mouvement): number => a.date.localeCompare(b.date);
const jusquAu = (l: readonly Mouvement[], jour: DateISO): Euros => somme(l.filter((x) => x.date <= jour));

const estNormale = (faits: Faits, cle: string, montant: number): boolean =>
  faits.ecartsNormaux?.some((e) => e.cle === cle && Math.abs(e.montant - montant) <= 1) === true;

function nomDeLaPeriode(id: string): string {
  const t = /-T(\d)$/u.exec(id)?.[1];
  if (t !== undefined) return `${t}${t === '1' ? 'ᵉʳ' : 'ᵉ'} trimestre`;
  return new Date(`${id}-01T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' });
}

/* ─────────────────────────────────────────────────────────────────────────
   L'URSSAF
   ───────────────────────────────────────────────────────────────────────── */

interface Libre extends Mouvement { readonly cle: string; readonly lien: string; readonly auPilote: boolean }
interface Compte {
  readonly id: string; readonly mois: readonly Mois[]; readonly limite: DateISO;
  readonly encaisse: Euros; readonly du: Euros; readonly cfp: Euros;
  /** Un appel de cette période attend encore d'être payé. */
  readonly appelOuvert: boolean;
  readonly paiements: Mouvement[];
}

const deLUrssaf = (m: MouvementBancaire): boolean => dettesDuLibelle(m.libelle)?.has('urssaf') === true;

/** Les paiements URSSAF qui n'ont pas de période : lignes du relevé, et échéances notées sans la dire. */
function paiementsLibres(faits: Faits): { readonly debits: readonly Libre[]; readonly credits: readonly Mouvement[] } {
  const existe = new Set(faits.echeances.map((e) => e.id));
  const portees = new Set<string>();
  const seules: MouvementBancaire[] = [];
  for (const m of faits.mouvementsBancaires) {
    const siennes = ecrituresDeLaLigne(m, faits.regroupements);
    for (const id of siennes) portees.add(id);
    // Une échéance supprimée depuis laisse sa ligne sans rien : l'argent, lui, est parti.
    if (!m.ignoree && deLUrssaf(m) && !siennes.some((id) => existe.has(id))) seules.push(m);
  }
  /* Notée payée à la main ET présente au relevé, sans que personne ne les ait
     reliées : une seule sortie. Sans cela, chaque trimestre noté avant l'import
     du relevé se lisait « payé deux fois ». */
  const notees = faits.echeances.filter((e) => e.nature === 'urssaf' && estPayee(e) && !portees.has(e.id));
  const debits: Libre[] = [];
  for (const m of seules.filter((x) => x.montant < 0).sort(parDate)) {
    const i = notees.findIndex((e) => Math.abs((e.montantPaye ?? e.montant) + m.montant) <= PROCHE
      && Math.abs(joursEntre(e.payeeLe as DateISO, m.date)) <= FENETRE_JOURS);
    if (i >= 0) { notees.splice(i, 1); continue; }
    debits.push({ cle: m.id, date: m.date, montant: euros(-m.montant), lien: m.rapprocheAvec === null && m.sansContrepartie === null ? '#/tresorerie/questions' : '#/tresorerie/releve', auPilote: true });
  }
  const dejaDits = new Set(paiementsSansPeriode(faits).map((e) => e.id));
  for (const e of faits.echeances) {
    if (e.nature !== 'urssaf' || e.payeeLe === null || e.periode != null || e.obligation === REGULARISATION_URSSAF) continue;
    debits.push({ cle: e.id, date: e.payeeLe, montant: e.montantPaye ?? e.montant, lien: `#/obligations/saisie-${encodeURIComponent(e.id)}`, auPilote: !dejaDits.has(e.id) });
  }
  return { debits: debits.sort(parDate), credits: seules.filter((m) => m.montant > 0).map((m) => ({ date: m.date, montant: m.montant })) };
}

function comptesUrssaf(faits: Faits, aujourdhui: DateISO, premier: Mois, courant: Mois): readonly Compte[] | null {
  const periodes = new Map(moisEntre(premier, courant)
    .map((m) => periodeDuMois(m, faits.entreprise.urssafPeriodicite, aujourdhui)).filter((p) => p.close).map((p) => [p.id, p]));
  const comptes: Compte[] = [];
  for (const p of periodes.values()) {
    const v = ventilationDeclaration(faits, p.mois);
    // Un taux inconnu : comparer à un dû faux accuserait à tort.
    if (v.statut === 'refuse') return null;
    const appels = appelsDeLaPeriode(p.id, faits.echeances);
    const payes = appels.filter(estPayee).map((e) => ({ date: e.payeeLe as DateISO, montant: e.montantPaye ?? e.montant }));
    comptes.push({
      id: p.id, mois: p.mois, limite: p.limite, du: v.valeur.total, cfp: v.valeur.cfp,
      encaisse: somme(recettesEncaissees(faits).filter((r) => (p.mois as readonly string[]).includes(r.encaisseeLe.slice(0, 7)))),
      appelOuvert: appels.some((e) => !estPayee(e)),
      paiements: payes
    });
  }
  return comptes;
}

/**
 * À quel mois revient un paiement que personne n'a rangé.
 *
 * Son montant d'abord : ce qu'un mois attend encore, puis ce qu'un mois a déjà
 * payé — le même prélevé deux fois. Sa date ensuite : un prélèvement tombe à la
 * limite de déclaration. Sinon, aucun : on le demande, on ne devine pas.
 */
function compteDuPaiement(comptes: readonly Compte[], p: Mouvement): Compte | null {
  const ecart = (c: Compte): number => Math.abs(joursEntre(c.limite, p.date));
  const passes = comptes.filter((c) => c.limite.slice(0, 7) <= p.date.slice(0, 7) || ecart(c) <= FENETRE_JOURS).sort((a, b) => ecart(a) - ecart(b));
  const vaut = (n: number): boolean => n > PROCHE && Math.abs(n - p.montant) <= PROCHE;
  return passes.find((c) => vaut(c.du - somme(c.paiements)))
    ?? passes.find((c) => vaut(c.du))
    ?? passes.find((c) => ecart(c) <= FENETRE_JOURS) ?? null;
}

interface Urssaf { readonly comptes: readonly Compte[]; readonly perdus: readonly Libre[] }

function lireUrssaf(faits: Faits, maintenant: Date): Urssaf | null {
  const premier = premierMoisConnu(faits);
  // L'année d'avant FREEL n'est pas encore dite : chaque prélèvement paraîtrait de trop.
  if (premier === null || faits.aRenseigner?.includes('annee') === true) return null;
  const aujourdhui = dateDuJour(maintenant);
  const comptes = comptesUrssaf(faits, aujourdhui, premier, moisCourant(maintenant));
  const debut = comptes?.[0];
  if (comptes === null || comptes === undefined || debut === undefined) return null;
  const { debits, credits } = paiementsLibres(faits);
  const perdus: Libre[] = [];
  for (const p of debits) {
    // Il règle un mois d'avant ce que FREEL connaît : janvier paie décembre.
    if (p.date > aujourdhui || joursEntre(p.date, debut.limite) > FENETRE_JOURS) continue;
    const c = compteDuPaiement(comptes, p);
    if (c === null) perdus.push(p); else c.paiements.push(p);
  }
  /* Déclarée avant FREEL, à une date que personne n'a donnée : réputée payée,
     comme dans l'Analyse. Le relevé peut porter ce paiement ; lui seul compte alors. */
  for (const c of comptes) {
    if (c.paiements.length === 0 && c.limite < aujourdhui && declareeAvantFreel(faits, c.mois)) c.paiements.push({ date: c.limite, montant: c.du });
  }
  // Un remboursement reçu referme l'erreur qu'il répare : elle sonnerait encore après.
  for (const r of credits) {
    const c = comptes.find((x) => Math.abs(somme(x.paiements) - x.du - r.montant) <= PROCHE);
    const i = perdus.findIndex((p) => Math.abs(p.montant - r.montant) <= PROCHE);
    if (c !== undefined) c.paiements.push({ date: r.date, montant: euros(-r.montant) });
    else if (i >= 0) perdus.splice(i, 1);
  }
  return { comptes, perdus };
}

function erreurDuCompte(faits: Faits, c: Compte, aujourdhui: DateISO, retard: number): Erreur | null {
  const paye = somme(c.paiements);
  const ecart = euros(Math.round((paye - c.du) * 100) / 100);
  const dernier = [...c.paiements].sort(parDate).at(-1);
  const nature: NatureErreur | null = dernier === undefined ? (c.du > SEUIL && aujourdhui > c.limite ? 'pas_paye' : null)
    : ecart > SEUIL ? 'trop' : ecart < -SEUIL && joursEntre(c.limite, aujourdhui) > DELAI_DU_PRELEVEMENT ? 'incomplet' : null;
  if (nature === null) return null;
  const montant = euros(Math.abs(ecart));
  const cle = `urssaf-${c.id}`;
  const cause = nature === 'incomplet' && Math.abs(montant - c.cfp) <= PROCHE ? 'cfp'
    : nature === 'trop' && retard > 0 && c.paiements.length === 1 && montant <= c.du * MAJORATION_MAX ? 'majoration' : null;
  return {
    cle, charge: 'urssaf', annee: Number(c.id.slice(0, 4)), nature, montant, du: c.du, paye, paiements: [...c.paiements].sort(parDate),
    nom: nomDeLaPeriode(c.id), limite: c.limite, date: dernier?.date ?? c.limite,
    cause,
    manqueHT: nature === 'incomplet' && cause === null && c.du > 0 ? euros(Math.round((montant * c.encaisse) / c.du)) : null,
    lien: `#/obligations/${encodeURIComponent(cle)}`,
    normale: estNormale(faits, cle, montant),
    // « En retard » demande déjà ce qui n'est pas payé. Et un écart que FREEL explique n'est pas une
    // erreur : la CFP d'un trimestre noté sans elle aurait sonné à chaque trimestre, pour quelques euros.
    auPilote: cause === null && nature !== 'pas_paye' && !(nature === 'incomplet' && c.appelOuvert)
  };
}

function suiviUrssaf(faits: Faits, annee: number, aujourdhui: DateISO, u: Urssaf): SuiviDesPaiements | null {
  const siens = u.comptes.filter((c) => c.id.startsWith(String(annee)) && (c.du > 0 || c.paiements.length > 0));
  const perdus = u.perdus.filter((p) => p.date.startsWith(String(annee)));
  if (siens.length === 0 && perdus.length === 0) return null;
  const periodes = siens.map((c): PeriodeSuivie => {
    const [premier] = [...c.paiements].sort(parDate);
    const jours = premier === undefined ? 0 : joursEntre(c.limite, premier.date);
    const joursDeRetard = jours > DELAI_DU_PRELEVEMENT ? jours : 0;
    return {
      id: c.id, nom: nomDeLaPeriode(c.id), limite: c.limite, encaisse: c.encaisse, du: c.du, paye: somme(c.paiements),
      paiements: [...c.paiements].sort(parDate), joursDeRetard, erreur: erreurDuCompte(faits, c, aujourdhui, joursDeRetard)
    };
  });
  const erreurs = [
    ...periodes.flatMap((p) => (p.erreur === null ? [] : [p.erreur])),
    ...perdus.map((p): Erreur => ({
      cle: `ligne-${p.cle}`, charge: 'urssaf', annee, nature: 'sans_mois', montant: p.montant, du: euros(0), paye: p.montant,
      paiements: [{ date: p.date, montant: p.montant }], nom: null, limite: null, date: p.date, cause: null, manqueHT: null, lien: p.lien,
      normale: estNormale(faits, `ligne-${p.cle}`, p.montant), auPilote: p.auPilote
    }))
  ];
  /* Payé avant la limite, ou prélevé trois jours après : le dû se pose au jour
     du paiement. À sa limite, dix jours d'avance dessinaient une zone rouge
     « payé en trop » sur un mois parfaitement juste. */
  const dus = periodes.map((p) => ({
    date: p.paiements[0] !== undefined && p.joursDeRetard === 0 ? p.paiements[0].date : p.limite, montant: p.du
  })).sort(parDate);
  const payes = [...periodes.flatMap((p) => p.paiements), ...perdus.map(({ date, montant }) => ({ date, montant }))].sort(parDate);
  return {
    charge: 'urssaf', annee, dus, payes, prevus: [], du: jusquAu(dus, aujourdhui), paye: jusquAu(payes, aujourdhui),
    periodes, erreurs, avis: null
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'impôt d'une année close, et son avis
   ───────────────────────────────────────────────────────────────────────── */

function erreurDeLImpot(faits: Faits, c: ComparaisonAvis, du: Euros, paye: Euros, paiements: readonly Mouvement[], aujourdhui: DateISO): Erreur | null {
  const { annee, avis, erreur, impotCalcule } = c;
  const total = avis === null ? 0 : avis.impot + avis.prelevementsSociaux;
  const cas: Pick<Erreur, 'nature' | 'montant' | 'du' | 'paye'> | null =
    avis !== null && erreur !== null && (c.origine === 'case_5hy' || c.origine === 'dont_case_5hy')
      ? { nature: 'avis_5hy', montant: erreur.cout, du: impotCalcule ?? euros(0), paye: euros(total) }
      : avis !== null && impotCalcule !== null && prelevementAnormal(avis.impot, impotCalcule)
        ? { nature: 'avis_impot', montant: euros(avis.impot - impotCalcule), du: impotCalcule, paye: avis.impot }
        : avis === null && prelevementAnormal(paye, du)
          ? { nature: 'preleve', montant: euros(Math.round((paye - du) * 100) / 100), du, paye } : null;
  if (cas === null) return null;
  const cle = `impot-${annee}`;
  return {
    ...cas, cle, charge: 'impot', annee, paiements, nom: null, limite: null, date: paiements.find((p) => p.date > `${annee}-12-31`)?.date ?? aujourdhui,
    cause: null, manqueHT: null,
    lien: cas.nature === 'avis_impot' ? '#/reglages/impot' : `#/obligations/revenus-${annee + 1}`,
    normale: estNormale(faits, cle, cas.montant), auPilote: true
  };
}

function suiviImpot(faits: Faits, annee: number, maintenant: Date): SuiviDesPaiements | null {
  const aujourdhui = dateDuJour(maintenant);
  // L'année en cours n'a ni avis ni solde : rien ne peut encore y être faux.
  if (annee >= Number(aujourdhui.slice(0, 4)) || faits.aRenseigner?.includes('annee') === true) return null;
  const assiette = encaisseAuBareme(faits, annee);
  if (assiette === null || assiette <= 0) return null;
  const taux = tauxImpotBareme(faits, annee, maintenant);
  const avis = comparaisonAvis(faits, annee);
  if (taux === null || (taux.statut === 'refuse' && avis.avis === null)) return null;
  const total = taux.statut === 'refuse' ? 0 : Math.max(0, assiette * taux.valeur - retenuEnTropDe(faits, annee));

  const siennes = echeancesDuComptePro(faits).filter((e) => e.nature === 'impot' && exerciceDe(e) === annee);
  const payes = [
    ...siennes.filter(estPayee).map((e) => ({ date: e.payeeLe as DateISO, montant: e.montantPaye ?? e.montant })),
    ...faits.mouvementsBancaires.filter((m) => m.impot?.exercice === annee).map((m) => ({ date: m.date, montant: partsDuVirement(m).impot }))
  ].sort(parDate);
  const avant = payes.filter((p) => p.date <= `${annee}-12-31`);
  const reste = Math.max(0, total - somme(avant));

  /* Le solde se place à ses dates officielles. Sauf quand ce qui est prélevé
     vaut déjà ce qui est dû : un solde de 640 € pris en une fois se lisait
     « 480 € de trop » jusqu'en décembre. */
  const solde = siennes.filter((e) => e.echeanceLe > `${annee}-12-31`);
  const connus = [...payes.filter((p) => p.date > `${annee}-12-31`), ...solde.filter((e) => !estPayee(e)).map((e) => ({ date: e.echeanceLe, montant: e.montant }))].sort(parDate);
  const officiel = (montant: number): readonly Mouvement[] => {
    const p = montant > 0 ? prelevementsDuSolde(euros(montant), annee + 1) : null;
    return p === null || p.statut === 'refuse' ? [] : p.valeur;
  };
  const juste = connus.length > 0 && Math.abs(somme(connus) - reste) <= Math.max(20, reste * 0.05);
  const dus = [...avant, ...(juste ? connus : officiel(reste))].sort(parDate);

  /* Ce que l'administration prendra encore : les prélèvements notés, sinon ce
     que l'avis réclame, réparti sur les dates qui restent. */
  const notes = solde.filter((e) => !estPayee(e) && e.echeanceLe > aujourdhui).map((e) => ({ date: e.echeanceLe, montant: e.montant }));
  const reclame = avis.avis === null ? 0 : avis.avis.impot + avis.avis.prelevementsSociaux - somme(payes);
  const dates = officiel(1000).filter((p) => p.date > aujourdhui);
  const prevus = notes.length > 0 ? notes : reclame <= SEUIL ? []
    : dates.map((p) => ({ date: p.date, montant: euros(Math.round((reclame / dates.length) * 100) / 100) }));

  if (payes.length === 0 && avis.avis === null) return null;
  const du = jusquAu(dus, aujourdhui);
  const paye = jusquAu(payes, aujourdhui);
  const e = erreurDeLImpot(faits, avis, du, paye, payes, aujourdhui);
  return { charge: 'impot', annee, dus, payes, prevus, du, paye, periodes: [], erreurs: e === null ? [] : [e], avis };
}

/* ─────────────────────────────────────────────────────────────────────────
   Ce que lisent la page et le Pilote
   ───────────────────────────────────────────────────────────────────────── */

/** Tout ce qui se suit : l'URSSAF de cette année et de la précédente, l'impôt des deux dernières années closes. */
export function suivisDesPaiements(faits: Faits, maintenant: Date = new Date()): readonly SuiviDesPaiements[] {
  const annee = maintenant.getFullYear();
  const aujourdhui = dateDuJour(maintenant);
  const u = lireUrssaf(faits, maintenant);
  return [
    ...(u === null ? [] : [annee, annee - 1].map((a) => suiviUrssaf(faits, a, aujourdhui, u))),
    ...[annee - 1, annee - 2].map((a) => suiviImpot(faits, a, maintenant))
  ].filter((s) => s !== null);
}

/** Les erreurs à dire au Pilote, de la plus grande à la plus petite. */
export function erreursDePaiement(faits: Faits, maintenant: Date = new Date()): readonly Erreur[] {
  return suivisDesPaiements(faits, maintenant).flatMap((s) => s.erreurs)
    .filter((e) => e.auPilote && !e.normale).sort((a, b) => b.montant - a.montant);
}
