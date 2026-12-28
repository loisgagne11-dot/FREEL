/**
 * Ce qui a bougé sur le compte dans un mois, du premier euro rentré à la
 * trésorerie nette (lot 138, planche `tresorerie-mois-en-cascade.cjs`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA DIFFÉRENCE DE DEUX SOLDES, PAS UN SECOND CALCUL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Additionner les encaissements, les dépenses et les échéances d'un mois ne
 * retombait pas sur le solde : une dépense du 28 août passe en banque le
 * 2 septembre, un intérêt n'est dans aucune liste, une ligne sans réponse non
 * plus. On prend donc ce que le solde retient à la fin du mois, on en ôte ce
 * qu'il retenait à la fin du mois d'avant, et ce qui reste EST le mois : la
 * somme des lignes est la balance, par construction.
 *
 * L'identité que l'écran donne à lire : balance = ce que les provisions ont
 * pris + ce que la trésorerie nette a gagné.
 */

import { ecrituresDeLaLigne } from '../domain/calculs/banque.regroupements';
import { estATraiter } from '../domain/calculs/banque.etat';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import { LIBELLE_NATURE_MOUVEMENT } from '../domain/calculs/mouvementsCompte';
import type { DateISO } from '../domain/types';
import type { Faits } from './schema';
import { LIBELLE_NATURE, detailDuSolde, echeancesDuComptePro, recettesEncaissees } from './selecteurs';
import type { FluxDuMois, MoisDuCompte } from './selecteurs.moisParMois';
import { decalerMois } from '../domain/calculs/periode';
import { finDuMoisISO } from './selecteurs.pipeline';
import { faitsAu } from './selecteurs.tresorerie';

export type SujetDuMois = 'rentrees' | 'perso' | 'charges' | 'depenses' | 'verifier' | 'autres' | 'depart';

export interface LigneDuMois {
  readonly cle: string;
  readonly le: DateISO;
  readonly nom: string;
  /** Signé : négatif quand l'argent quitte le compte. */
  readonly montant: number;
}

export interface MouvementDuMois {
  readonly sujet: SujetDuMois;
  readonly montant: number;
  readonly lignes: readonly LigneDuMois[];
}

type Trace = LigneDuMois & { readonly sujet: SujetDuMois };

/** Tout ce que le solde retient, une trace par fait ou par ligne. Leur somme, solde de départ compris, est le solde. */
function traces(faits: Faits): ReadonlyMap<string, Trace> {
  const { releve } = detailDuSolde(faits);
  const recettes = new Map(faits.recettes.map((r) => [r.id, r]));
  const depenses = new Map(faits.depenses.map((d) => [d.id, d]));
  const echeances = new Map(faits.echeances.map((e) => [e.id, e]));
  const duCompte = new Map(faits.mouvementsDuCompte.map((m) => [m.id, m]));
  /** Ce qu'une écriture est, et son nom ; `null` : supprimée depuis. */
  const lire = (id: string): { readonly sujet: SujetDuMois; readonly nom: string } | null => {
    const r = recettes.get(id);
    if (r !== undefined) return { sujet: 'rentrees', nom: [r.clientNom || r.libelle, r.numero].filter(Boolean).join(' · ') };
    const d = depenses.get(id);
    if (d !== undefined) return { sujet: 'depenses', nom: d.libelle || d.fournisseur };
    const e = echeances.get(id);
    if (e !== undefined) return { sujet: 'charges', nom: LIBELLE_NATURE[e.nature] };
    const m = duCompte.get(id);
    if (m !== undefined) return m.nature === 'versementASoi' ? { sujet: 'perso', nom: m.libelle || LIBELLE_NATURE_MOUVEMENT[m.nature] }
      : { sujet: 'autres', nom: m.libelle || LIBELLE_NATURE_MOUVEMENT[m.nature] };
    return null;
  };
  const vues = new Map<string, Trace>();
  const poser = (cle: string, sujet: SujetDuMois, le: DateISO, nom: string, montant: number): void => {
    if (Math.abs(montant) >= 0.005) vues.set(cle, { cle, sujet, le, nom, montant });
  };
  for (const m of releve.lignes) {
    if (m.sansContrepartie === 'remuneration') {
      // 600 € virés pour l'impôt ne sont pas « versés » : ils paient ce qui était provisionné.
      const { impot } = partsDuVirement(m);
      poser(`${m.id}-impot`, 'charges', m.date, 'Viré sur ton compte perso pour l’impôt', -impot);
      poser(m.id, 'perso', m.date, m.libelle, m.montant + impot);
      continue;
    }
    const ecritures = ecrituresDeLaLigne(m, faits.regroupements);
    const lues = ecritures.map(lire).filter((x) => x !== null);
    const premiere = lues[0];
    /* La clé de l'écriture : notée le 28 août, passée le 2 septembre, elle est
       dans les deux soldes et ne bouge aucun des deux mois. */
    const cle = ecritures.length === 1 && faits.mouvementsBancaires.filter((x) => x.rapprocheAvec === ecritures[0]).length === 1 ? ecritures[0] as string : m.id;
    poser(cle, premiere?.sujet ?? (estATraiter(m) ? 'verifier' : 'autres'), m.date,
      premiere === undefined ? m.libelle : lues.length > 1 ? `${premiere.nom} et ${lues.length - 1} de plus` : premiere.nom, m.montant);
  }
  const depuis = faits.soldeInitialAu;
  if (depuis !== null) {
    const fait = (id: string, le: DateISO | null, montant: number): void => {
      const x = lire(id);
      if (x !== null && le !== null && le > depuis && releve.compte(id)) poser(id, x.sujet, le, x.nom, montant);
    };
    for (const r of recettesEncaissees(faits)) fait(r.id, r.encaisseeLe, r.montant + (r.tva ?? 0));
    for (const d of faits.depenses) fait(d.id, d.payeeLe, -d.montantTtc);
    for (const e of echeancesDuComptePro(faits)) fait(e.id, e.payeeLe, -(e.montantPaye ?? e.montant));
    for (const m of faits.mouvementsDuCompte) fait(m.id, m.date, m.montant);
  }
  return vues;
}

/**
 * Les mouvements d'un mois connu : ce qui rentre d'abord, puis de la plus grosse
 * sortie à la plus petite. Le premier mois suivi part de rien : le solde de
 * départ y est une ligne, sinon la cascade commençait à un montant sans nom.
 */
export function mouvementsDuMois(faits: Faits, m: MoisDuCompte): readonly MouvementDuMois[] {
  const fin = traces(m.nature === 'aujourdhui' ? faits : faitsAu(faits, finDuMoisISO(m.mois)));
  const veille = m.veille === null ? new Map<string, Trace>() : traces(faitsAu(faits, finDuMoisISO(decalerMois(m.mois, -1))));
  const lignes: Trace[] = m.veille !== null || Math.abs(faits.soldeInitial) < 0.005 ? []
    : [{ cle: 'depart', sujet: 'depart', le: faits.soldeInitialAu ?? (`${m.mois}-01` as DateISO), nom: 'Solde de départ', montant: faits.soldeInitial }];
  for (const [cle, t] of fin) {
    const montant = t.montant - (veille.get(cle)?.montant ?? 0);
    if (Math.abs(montant) >= 0.005) lignes.push({ ...t, montant });
  }
  // Comptée la veille, plus maintenant : une ligne du relevé a pris sa place.
  for (const [cle, t] of veille) if (!fin.has(cle)) lignes.push({ ...t, montant: -t.montant });
  return ranger(lignes);
}

function ranger(lignes: readonly Trace[]): readonly MouvementDuMois[] {
  const sujets = [...new Set(lignes.map((l) => l.sujet))].map((sujet): MouvementDuMois => {
    const siennes = lignes.filter((l) => l.sujet === sujet).sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));
    return { sujet, montant: siennes.reduce((s, l) => s + l.montant, 0), lignes: siennes };
  });
  return sujets.filter((s) => Math.abs(s.montant) >= 0.5 || s.lignes.length > 0).sort(ordre);
}

const ordre = (a: { readonly montant: number }, b: { readonly montant: number }): number =>
  Number(b.montant > 0) - Number(a.montant > 0) || Math.abs(b.montant) - Math.abs(a.montant);

/** Les mêmes sujets pour un mois à venir ; leurs lignes ont des gestes, l'écran les tient de `flux`. */
export function mouvementsPrevus(f: FluxDuMois): readonly MouvementDuMois[] {
  const sujets: readonly MouvementDuMois[] = [
    { sujet: 'rentrees', montant: f.totalEntre, lignes: [] }, { sujet: 'perso', montant: -f.verse, lignes: [] },
    { sujet: 'charges', montant: -f.sorties.reduce((s, x) => s + x.montant, 0), lignes: [] },
    { sujet: 'depenses', montant: -f.depenses, lignes: [] }
  ];
  return sujets.filter((s) => Math.abs(s.montant) >= 0.5).sort(ordre);
}

export interface CascadeDuMois {
  /** En euros entiers : leur somme est `balance`, à l'euro affiché. */
  readonly mouvements: readonly MouvementDuMois[];
  readonly balance: number;
  /** Rentré, sans réponse au relevé : dans la balance, ni à toi ni provisionné. */
  readonly aConfirmer: number;
  /** Négatif : mis en provisions. Positif : pris dessus. */
  readonly provisions: number;
  /** Ce que la trésorerie nette a gagné ou perdu dans le mois. */
  readonly nette: number;
  /** Ce que le mois a mis de côté, et ce qu'il a payé : leur différence est `-provisions`. */
  readonly misDeCote: number;
  readonly paye: number;
}

/**
 * Des montants en euros entiers dont la somme est `total`. Arrondis chacun de
 * leur côté, 2 791 et 811 faisaient 3 602 sous une balance de 3 601 : l'écart
 * va au plus gros, où il se voit le moins.
 */
export function arrondis(montants: readonly number[], total = Math.round(montants.reduce((s, x) => s + x, 0))): readonly number[] {
  const ronds = montants.map((x) => Math.round(x));
  const reste = total - ronds.reduce((s, x) => s + x, 0);
  const gros = montants.reduce((g, x, i) => (Math.abs(x) > Math.abs(montants[g] ?? 0) ? i : g), 0);
  return ronds.map((x, i) => (i === gros ? x + reste : x));
}

/** La cascade, en euros entiers. */
export function cascadeDuMois(m: MoisDuCompte, mouvements: readonly MouvementDuMois[]): CascadeDuMois {
  const ronds = arrondis(mouvements.map((x) => x.montant));
  const balance = ronds.reduce((s, x) => s + x, 0);
  // La ligne et la barre disent la même trésorerie nette : l'écart entre leurs deux montants affichés.
  const nette = Math.round(m.aToi) - Math.round(m.avant);
  const aConfirmer = Math.round(m.nature === 'prevu' ? 0 : m.sansReponse - (m.veille?.sansReponse ?? 0));
  const provisions = nette - balance + aConfirmer;
  const paye = Math.max(0, -(ronds[mouvements.findIndex((x) => x.sujet === 'charges')] ?? 0));
  return {
    mouvements: mouvements.map((x, i) => ({ ...x, montant: ronds[i] ?? 0 })),
    balance, aConfirmer, provisions, nette, misDeCote: paye - provisions, paye
  };
}
