import { joursEntre } from '../domain/dates';
import {
  AVANCE_ECHEANCE_JOURS, type EcritureRapprochable, type MouvementBancaire, candidatsPour
} from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { combinaisonExacte, regroupementDe, resteSurLAutreCompte } from '../domain/calculs/banque.regroupements';
import { cleDeLibelle, estPrelevementPublic } from '../domain/calculs/banque.regles';
import type { NatureDette } from '../domain/calculs/provisions';
import { type Euros, euros } from '../domain/types';
import type { Faits } from './schema';
import { type EcheanceAttendue, echeancesAttendues } from './selecteurs.attendus';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { dateDuJour } from './selecteurs';
import { ecrituresRapprochables, recuDe } from './selecteurs.rapprochement';

/**
 * Les combinaisons que FREEL propose : deux virements pour trois prélèvements,
 * un virement pour deux factures (lot 111, décision 63).
 *
 * Toujours PROPOSÉES, jamais classées seules. Trois montants qui tombent juste
 * par hasard, ça existe ; un montant et une date, c'est déjà deux signes, mais
 * sur un choix parmi des milliers de combinaisons ils n'en valent plus qu'un.
 */
export interface PropositionGroupee {
  readonly nature: 'direct' | 'autre_compte';
  /** Les lignes concernées, la plus récente d'abord : la question se pose sur elle. */
  readonly lignes: readonly MouvementBancaire[];
  readonly ecritures: readonly EcritureRapprochable[];
  /** Le total tombe juste ; sinon la question reste ouverte : « Vers ton autre compte pro ? ». */
  readonly exacte: boolean;
}

/** Deux virements du même mois paient les prélèvements du même mois. */
const FENETRE_GROUPE = 45;
/** Un relevé de sept cents lignes jamais classé : on ne combine que ce qui vient de passer. */
const LIGNES_COMBINEES = 40;

const AUTRE_COMPTE = /\b(?:(?:compte|cpte|cpt) (?:pro|professionnel|courant pro)|compte a compte|virement interne|vir interne)\b/;
const PERSO = /\bperso(?:nnel)?\b/;

const proche = (a: MouvementBancaire, b: MouvementBancaire, jours: number): boolean => Math.abs(joursEntre(a.date, b.date)) <= jours;
const total = (l: readonly { readonly montant: number }[]): number => l.reduce((s, x) => s + Math.round(Math.abs(x.montant) * 100), 0) / 100;

/** Les dettes qu'un prélèvement public peut régler, d'après son libellé ; `null` : il n'est pas public. */
export function dettesDuLibelle(libelle: string): ReadonlySet<NatureDette> | null {
  const mots = cleDeLibelle(libelle) ?? '';
  if (!estPrelevementPublic(libelle)) return null;
  if (/\burssaf\b/.test(mots)) return new Set<NatureDette>(['urssaf', 'cfp']);
  if (/\btva\b/.test(mots)) return new Set<NatureDette>(['tva']);
  if (/\bcfe\b/.test(mots)) return new Set<NatureDette>(['cfe']);
  if (/\b(?:pas|prelevement a la source|impots? sur le revenu|ir)\b/.test(mots)) return new Set<NatureDette>(['impot']);
  return new Set<NatureDette>(['tva', 'impot', 'cfe']);
}

/** Le libellé dit que l'argent part vers un autre compte professionnel, ou l'utilisateur l'a déjà dit. */
export function versLAutreCompte(faits: Faits, m: MouvementBancaire): boolean {
  if (m.montant >= 0) return false;
  const cle = cleDeLibelle(m.libelle);
  if (cle === null || PERSO.test(cle)) return false;
  return AUTRE_COMPTE.test(cle) || faits.mouvementsBancaires.some((x) =>
    cleDeLibelle(x.libelle) === cle && regroupementDe(x, faits.regroupements)?.nature === 'autre_compte');
}

/** Les échéances qu'un autre compte a pu payer à cette date : dues, ou payées sans que rien ne dise d'où. */
export function payablesAilleurs(attendues: readonly EcheanceAttendue[], ecritures: readonly EcritureRapprochable[]): readonly EcritureRapprochable[] {
  const dejaPayees = ecritures.filter((e) => e.nature === 'echeance' && e.aPayer !== true && !e.dejaRapprochee);
  return [...attendues.filter((e) => e.reglable), ...dejaPayees];
}

const aTemps = (e: EcritureRapprochable, dernier: MouvementBancaire): boolean => e.date !== null
  && joursEntre(dernier.date, e.date) <= AVANCE_ECHEANCE_JOURS
  && (e.aPayer === true || joursEntre(e.date, dernier.date) <= FENETRE_GROUPE);

/**
 * Les propositions du relevé, chaque ligne dans une au plus. Seules les lignes
 * sans réponse évidente y entrent : un montant égal à une seule écriture passe
 * toujours avant une combinaison.
 */
export function propositionsGroupees(faits: Faits, maintenant: Date = new Date()): readonly PropositionGroupee[] {
  const attente = faits.mouvementsBancaires.filter(estATraiter);
  if (attente.length === 0) return [];
  const recentes = [...attente].sort((a, b) => b.date.localeCompare(a.date)).slice(0, LIGNES_COMBINEES);
  const ecritures = ecrituresRapprochables(faits);
  const attendues = echeancesAttendues(faits, maintenant);
  const libres = recentes.filter((m) => candidatsPour(m, ecritures).length === 0);
  const prises = new Set<string>();
  const propositions: PropositionGroupee[] = [];
  const poser = (p: PropositionGroupee): void => {
    propositions.push(p);
    for (const x of [...p.lignes, ...p.ecritures]) prises.add(x.id);
  };
  const libre = (x: { readonly id: string }): boolean => !prises.has(x.id);

  /* 1. Un virement d'un client pour plusieurs de SES factures : deux clients ne
        paient pas d'un même virement. */
  const factures = facturesAEncaisser(faits, dateDuJour(maintenant)).map(({ recette: r }): EcritureRapprochable & { readonly client: string } => ({
    id: r.id, libelle: r.numero || r.libelle || r.clientNom, montant: recuDe(r), date: r.emiseLe, nature: 'recette', dejaRapprochee: false, client: r.clientNom
  })).filter((e) => e.montant > 0);
  for (const m of libres.filter((x) => x.montant > 0)) {
    if (factures.some((f) => Math.abs(f.montant - m.montant) < 0.005)) continue;
    for (const client of new Set(factures.map((f) => f.client))) {
      const deux = combinaisonExacte(factures.filter((f) => f.client === client && libre(f) && (f.date === null || f.date <= m.date)), (f) => f.montant, m.montant);
      if (deux !== null) { poser({ nature: 'direct', lignes: [m], ecritures: deux, exacte: true }); break; }
    }
  }

  /* 2. Les virements vers l'autre compte professionnel. */
  const debits = libres.filter((m) => m.montant < 0 && dettesDuLibelle(m.libelle) === null);
  const payables = payablesAilleurs(attendues, ecritures);
  const pot = resteSurLAutreCompte(faits);
  const cles = new Map<string, MouvementBancaire[]>();
  for (const m of debits) {
    const cle = cleDeLibelle(m.libelle);
    if (cle !== null) cles.set(cle, [...(cles.get(cle) ?? []), m]);
  }
  for (const [cle, memes] of cles) {
    const premier = memes[0];
    if (premier === undefined || PERSO.test(cle)) continue;
    const dit = versLAutreCompte(faits, premier);
    // Un virement sans nom de compte peut en être un ; un paiement par carte, jamais.
    if (!dit && (!/^(?:vir|virement)\b/.test(cle) || faits.mouvementsBancaires.some((x) =>
      !estATraiter(x) && x.sansContrepartie === 'remuneration' && cleDeLibelle(x.libelle) === cle))) continue;
    // Le jumeau au crédit d'un autre compte importé : l'argent est déjà suivi là-bas.
    const lignes = memes.filter((m) => libre(m) && proche(m, premier, FENETRE_GROUPE)
      && !faits.mouvementsBancaires.some((x) => Math.abs(x.montant + m.montant) < 0.005 && x.montant > 0 && proche(x, m, 5))).slice(0, 6);
    if (lignes.length === 0) continue;
    const possibles = payables.filter((e) => libre(e) && e.montant > 0 && aTemps(e, premier));
    const juste = combinaisonDesVirements(lignes, possibles, dit ? pot : euros(0), dit);
    if (juste !== null) { poser({ nature: 'autre_compte', ...juste, exacte: true }); continue; }
    if (dit) {
      let place = total(lignes) + pot;
      const tenables = possibles.filter((e) => { if (e.montant > place + 0.005) return false; place -= e.montant; return true; });
      poser({ nature: 'autre_compte', lignes, ecritures: tenables, exacte: false });
    }
  }

  /* 3. Un prélèvement public pour plusieurs échéances, ou plusieurs pour une. */
  for (const m of libres.filter((x) => x.montant < 0 && libre(x))) {
    const dettes = dettesDuLibelle(m.libelle);
    if (dettes === null) continue;
    const siennes = attendues.filter((e) => e.reglable && libre(e) && dettes.has(e.dette) && aTemps(e, m));
    const plusieurs = combinaisonExacte(siennes, (e) => e.montant, -m.montant);
    if (plusieurs !== null) { poser({ nature: 'direct', lignes: [m], ecritures: plusieurs, exacte: true }); continue; }
    const cle = cleDeLibelle(m.libelle);
    const voisines = libres.filter((x) => libre(x) && x.montant < 0 && cleDeLibelle(x.libelle) === cle && proche(x, m, FENETRE_GROUPE));
    for (const e of siennes) {
      const lignes = combinaisonExacte(voisines, (x) => -x.montant, e.montant);
      if (lignes !== null && lignes.includes(m)) { poser({ nature: 'direct', lignes, ecritures: [e], exacte: true }); break; }
    }
  }

  /* 4. Un achat réglé en plusieurs fois chez le même marchand. */
  for (const d of ecritures.filter((e) => e.nature === 'depense' && !e.dejaRapprochee && e.date !== null && e.montant > 0)) {
    const pres = libres.filter((m) => m.montant < 0 && libre(m) && Math.abs(joursEntre(d.date ?? m.date, m.date)) <= FENETRE_GROUPE);
    for (const cle of new Set(pres.map((m) => cleDeLibelle(m.libelle)))) {
      if (cle === null) continue;
      const lignes = combinaisonExacte(pres.filter((m) => cleDeLibelle(m.libelle) === cle), (m) => -m.montant, d.montant);
      if (lignes !== null) { poser({ nature: 'direct', lignes, ecritures: [d], exacte: true }); break; }
    }
  }
  return propositions;
}

/**
 * Les virements et les prélèvements qui tombent juste, toutes les lignes
 * d'abord. Un seul virement pour un seul prélèvement, d'un libellé qui ne dit
 * rien, n'est qu'un montant : on ne le propose pas.
 */
function combinaisonDesVirements(
  lignes: readonly MouvementBancaire[], possibles: readonly EcritureRapprochable[], pot: Euros, dit: boolean
): { readonly lignes: readonly MouvementBancaire[]; readonly ecritures: readonly EcritureRapprochable[] } | null {
  const paquets = [lignes, ...lignes.map((m) => [m])].slice(0, lignes.length === 1 ? 1 : undefined);
  for (const paquet of paquets) {
    for (const plus of pot > 0 ? [0, pot] : [0]) {
      const ecritures = combinaisonExacte(possibles, (e) => e.montant, total(paquet) + plus, dit || paquet.length > 1 ? 1 : 2, 5);
      if (ecritures !== null) return { lignes: paquet, ecritures };
    }
  }
  return null;
}

/** Combien de questions en moins : trois lignes d'une même proposition n'en posent qu'une. */
export const lignesReunies = (propositions: readonly PropositionGroupee[]): number =>
  propositions.reduce((s, p) => s + p.lignes.length - 1, 0);

/**
 * L'échéance qu'un prélèvement public règle à un autre montant que l'annoncé :
 * « TVA, 1 112 € au lieu de 1 100 € ? ». Le libellé nomme l'impôt : la plus
 * proche en date de cette nature. Il ne dit que « impôts » : il faut en plus que
 * le montant y ressemble.
 */
export function echeanceAutreMontant(m: MouvementBancaire, attendues: readonly EcheanceAttendue[]): EcheanceAttendue | null {
  if (m.montant >= 0) return null;
  const dettes = dettesDuLibelle(m.libelle);
  if (dettes === null) return null;
  const precis = dettes.size === 1 || dettes.has('urssaf');
  return attendues
    .filter((e) => e.reglable && dettes.has(e.dette) && e.date !== null
      && joursEntre(m.date, e.date) <= AVANCE_ECHEANCE_JOURS && joursEntre(e.date, m.date) <= FENETRE_GROUPE * 2)
    .filter((e) => precis ? e.montantConnu || dettes.size === 1 : e.montantConnu && Math.abs(e.montant + m.montant) <= e.montant * 0.2)
    .sort((a, b) => Math.abs(joursEntre(a.date ?? m.date, m.date)) - Math.abs(joursEntre(b.date ?? m.date, m.date)))[0] ?? null;
}

