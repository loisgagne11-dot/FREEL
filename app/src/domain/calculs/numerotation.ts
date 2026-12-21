/**
 * La numérotation des factures : lire un numéro, déduire la suite, la continuer.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN SEUL ANALYSEUR, POUR LE NUMÉRO SUIVANT ET POUR LES TROUS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `prochainNumero` lisait `AAAA-NNN` sur tout le livre ; le contrôle des trous
 * lisait la même forme, mais seulement sur les factures de FREEL. Un
 * « 2026-012 » recopié de l'autre logiciel avançait donc la suite sans que le
 * contrôle la voie avancer. Les deux lisent désormais `numerosDeLaSuite`, et
 * rien d'autre.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA FORME SE DÉDUIT DU LIVRE, ELLE NE SE CHOISIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le propriétaire veut « garder la même suite que sur ses factures » (5/12) :
 * celui qui reprend l'ancienne version a des numéros `2026-07-31-000007`, et
 * FREEL qui repartait à `2026-001` ouvrait une seconde suite. Le client, lui,
 * voit deux numérotations ; le contrôleur, une série qui recommence. La forme
 * est donc celle de la facture la plus récente de la suite, son préfixe et sa
 * largeur compris — « F-2026-0042 » se continue en « F-2026-0043 », pas en
 * « F-2026-043 ».
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE COMPTEUR NE REVIENT À 1 AU 1ER JANVIER QUE SI LE LIVRE L'A DÉJÀ FAIT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne version tenait un compteur unique (`invoiceGlobalCounter`) : sa
 * facture de janvier suivait celle de décembre. Repartir à 1 chaque année
 * ferait dire à sa suite reprise un trou de 41 numéros. Une suite continue est
 * conforme dans tous les cas (CGI, ann. II, art. 242 nonies A, I-7° : « un
 * numéro unique basé sur une séquence chronologique et continue » — cité de
 * mémoire, Légifrance refusant la lecture automatisée ; à relire) : c'est le
 * défaut.
 *
 * Mais FREEL repartait à `AAAA-001` chaque année jusqu'au lot 41 : un livre
 * qui porte « 2025-004 » puis « 2026-001 » a une suite annuelle, et la rendre
 * continue en plein exercice ferait sauter « 2026-002 » à « 2026-005 ». La
 * remise à 1 n'est donc pas un réglage, ni une règle supposée : elle se
 * CONSTATE dans le livre — une année qui commence à 1 après une année
 * numérotée — et ne se pratique que là, l'année étant dans le numéro.
 *
 * Écrire au livre ne vit pas ici : ce module ne fait que lire et calculer, et
 * reste assez petit pour entrer dans le lot de premier rendu, où le magasin
 * des faits l'appelle.
 */

import type { DateISO, Mois, Resolution } from '../types';

/** Ce qui suit l'éventuel préfixe : l'année, l'année et le mois, ou le jour. */
export type Gabarit = 'annee' | 'annee-mois' | 'jour';

export interface FormeNumero {
  /** « F- », « FA- »… ; vide pour la forme de FREEL. */
  readonly prefixe: string;
  readonly gabarit: Gabarit;
  /** Le nombre de chiffres du rang, zéros de tête compris. */
  readonly largeur: number;
}

export interface NumeroLu {
  readonly forme: FormeNumero;
  readonly rang: number;
  /** L'année que porte le numéro : chaque gabarit en a une. */
  readonly annee: number;
}

/** La forme de FREEL, celle d'un livre qui n'a encore rien à continuer. */
export const FORME_DE_FREEL: FormeNumero = { prefixe: '', gabarit: 'annee', largeur: 3 };

const MOIS = '(?:0[1-9]|1[0-2])';
const JOUR = '(?:0[1-9]|[12]\\d|3[01])';
/*
 * Les formes de l'ancienne version (`formatInvoiceNumber`) et celles d'un
 * préfixe en lettres. Pas davantage : deviner un rang dans « FA-2026/99 »
 * serait l'inventer, et un rang inventé fait un doublon.
 */
const LECTURES: readonly { readonly motif: RegExp; readonly gabarit: Gabarit }[] = [
  { motif: new RegExp(`^([A-Z]{1,4}-)?(\\d{4})-${MOIS}-${JOUR}-(\\d+)$`, 'u'), gabarit: 'jour' },
  { motif: new RegExp(`^([A-Z]{1,4}-)?(\\d{4})${MOIS}-(\\d+)$`, 'u'), gabarit: 'annee-mois' },
  { motif: /^([A-Z]{1,4}-)?(\d{4})-(\d+)$/u, gabarit: 'annee' }
];

/** Le numéro, lu ; `null` quand sa forme n'est pas l'une de celles qu'on sait continuer. */
export function lireNumero(numero: string): NumeroLu | null {
  const n = numero.trim();
  for (const { motif, gabarit } of LECTURES) {
    const m = motif.exec(n);
    if (m === null) continue;
    const chiffres = m[3] as string;
    return {
      forme: { prefixe: m[1] ?? '', gabarit, largeur: chiffres.length },
      rang: Number(chiffres),
      annee: Number(m[2])
    };
  }
  return null;
}

/** Deux numéros sont de la même suite s'ils ont le même préfixe et le même gabarit — pas forcément la même largeur. */
export const memeSuite = (a: FormeNumero, b: FormeNumero): boolean =>
  a.prefixe === b.prefixe && a.gabarit === b.gabarit;

/** Le modèle d'une forme, tel qu'on le montre : « F-AAAA-NNNN ». */
export function modeleDe(f: FormeNumero): string {
  const date = f.gabarit === 'jour' ? 'AAAA-MM-JJ' : f.gabarit === 'annee-mois' ? 'AAAAMM' : 'AAAA';
  return `${f.prefixe}${date}-${'N'.repeat(f.largeur)}`;
}

/** Ce que la suite doit savoir d'une recette. */
export interface RecetteNumerotee {
  /** L'identifiant, pour retrouver la facture qu'un avoir annule (lot 73). */
  readonly id?: string;
  readonly numero: string;
  readonly emiseLe: DateISO | null;
  readonly annuleEcriture?: string | null;
}

/** Ce que la règle du numéro propre lit d'une écriture : ni date ni montant. */
export type PieceNumerotee = Pick<RecetteNumerotee, 'id' | 'numero' | 'annuleEcriture'>;

/** Deux numéros qui désignent la même pièce : sans la casse ni les blancs. */
const memePiece = (a: string, b: string): boolean =>
  a.trim().toLocaleLowerCase('fr-FR') === b.trim().toLocaleLowerCase('fr-FR');

/**
 * L'écriture porte-t-elle un numéro à elle ?
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'AVOIR A SON NUMÉRO (lot 73)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Jusqu'au lot 73, l'avoir recopiait le numéro et la date de la facture qu'il
 * annule : au jeu d'essai, l'avoir et la facture s'appelaient tous deux
 * 2026-013, datés du 5 août. Or un avoir est une facture rectificative : il
 * prend son propre numéro dans la suite chronologique (CGI, annexe II,
 * art. 242 nonies A) et la date du jour où il est établi. Deux documents sous
 * un même numéro ne se distinguent plus chez le client, ni au contrôle.
 *
 * Un avoir émis depuis porte donc un numéro de la suite, et il OCCUPE ce
 * numéro : la facture suivante ne doit pas le reprendre. Les avoirs d'avant
 * gardent leur numéro recopié — on ne renumérote pas un document parti —, et
 * restent hors de la suite : un numéro égal à celui de la facture annulée,
 * c'est un renvoi, pas un rang. Le critère se lit dans le livre lui-même, sans
 * champ de plus : rien à migrer.
 *
 * Un avoir dont la facture n'est plus au livre (une anomalie que le contrôle
 * de conformité signale déjà) est réputé porter son numéro : dans le doute, on
 * le réserve plutôt que de laisser une facture le reprendre.
 */
export function porteSonNumero(r: PieceNumerotee, numeroDe: ReadonlyMap<string, string>): boolean {
  if (r.numero.trim() === '') return false;
  if (typeof r.annuleEcriture !== 'string') return true;
  return !memePiece(r.numero, numeroDe.get(r.annuleEcriture) ?? '');
}

/** Le numéro de chaque écriture, par identifiant : ce que `porteSonNumero` consulte. */
export function numerosParIdentifiant(recettes: readonly PieceNumerotee[]): ReadonlyMap<string, string> {
  const m = new Map<string, string>();
  for (const r of recettes) if (r.id !== undefined) m.set(r.id, r.numero);
  return m;
}

/**
 * Les recettes qui portent la suite : numérotées, et pas les avoirs qui
 * recopiaient le numéro qu'ils annulent (`porteSonNumero`).
 *
 * Les factures d'un autre logiciel EN SONT. Le propriétaire émet dans Tiime
 * et veut, le jour où FREEL produit une facture, que celle-ci suive sa
 * dernière facture Tiime (5/12) : une seule suite, quel que soit le logiciel
 * qui a imprimé le document. Les tenir à part faisait repartir FREEL de la
 * suite de l'ancienne version — deux numérotations chez un même client, et
 * bientôt un même numéro sur deux factures.
 */
export function numerosDeLaSuite<R extends RecetteNumerotee>(recettes: readonly R[]): readonly R[] {
  const numeroDe = numerosParIdentifiant(recettes);
  return recettes.filter((r) => porteSonNumero(r, numeroDe));
}

/**
 * La forme que FREEL continue, déduite du livre.
 *
 * - `publie` : au moins deux numéros de la suite s'accordent sur la forme de
 *   la facture la plus récente ;
 * - `hypothese` : un seul la porte — une faute de frappe sur une reprise
 *   suffirait à la donner ;
 * - `refuse` : la dernière facture de la suite a un numéro qui ne se lit pas.
 *   FREEL ne numérote pas : il ouvrirait une seconde suite à côté de celle
 *   qu'il ne comprend pas.
 *
 * Un livre sans aucun numéro n'est pas un refus : il n'y a rien à continuer,
 * et la forme de FREEL est publiée telle quelle.
 */
export function formeDeLaSuite(
  recettes: readonly RecetteNumerotee[],
  aujourdhui: DateISO
): Resolution<FormeNumero> {
  const suite = numerosDeLaSuite(recettes);
  if (suite.length === 0) {
    return { statut: 'publie', valeur: FORME_DE_FREEL, source: 'Forme de FREEL : ton livre n’a encore aucun numéro à continuer.', verifieLe: aujourdhui };
  }
  /*
   * La plus récente sur TOUTE la suite, lisible ou non. Chercher parmi les
   * seules lisibles faisait continuer en silence l'ancienne version quand la
   * dernière facture de Tiime avait une forme inconnue (« FA-2026/12 ») :
   * l'inverse de la suite voulue, et irréversible.
   */
  const derniere = derniereDeLaSuite(recettes);
  const lu = derniere === null ? null : lireNumero(derniere.numero);
  if (derniere === null || lu === null) {
    return {
      statut: 'refuse',
      motif: `Ta dernière facture porte le numéro « ${derniere?.numero.trim() ?? ''} », dont FREEL ne sait pas `
        + 'continuer la forme : il ne numérote pas, plutôt que d’ouvrir une seconde suite.'
    };
  }
  const lus = suite.map((r) => lireNumero(r.numero)).filter((x): x is NumeroLu => x !== null);
  const forme = lu.forme;
  const accord = lus.filter((x) => memeSuite(x.forme, forme)).length;
  const source = `Suite de ton livre, ${modeleDe(forme)}, lue sur ${accord} numéro${accord > 1 ? 's' : ''}.`;
  return accord >= 2
    ? { statut: 'publie', valeur: forme, source, verifieLe: aujourdhui }
    : { statut: 'hypothese', valeur: forme, source, verifieLe: aujourdhui, depuis: aujourdhui.slice(0, 7) as Mois };
}

/** Le dernier jour d'un mois `AAAA-MM`. */
function dernierJour(mois: Mois): DateISO {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  const j = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mois}-${String(j).padStart(2, '0')}` as DateISO;
}

/**
 * La date que porte le numéro : le dernier jour du mois facturé quand on le
 * connaît, sinon la date d'émission.
 *
 * C'est la date que `moisFactureDe` relit dans un numéro sans mois dit :
 * dater du 2 décembre la facture de novembre ferait croire, à la relecture,
 * que décembre est facturé et novembre encore à faire — le défaut qui a fait
 * enregistrer deux fois des mois déjà facturés.
 */
export function dateDuNumero(emiseLe: DateISO, moisFacture?: Mois | null): DateISO {
  return moisFacture ? dernierJour(moisFacture) : emiseLe;
}

/** Écrit un numéro de la forme, au rang et à la date donnés. */
export function ecrireNumero(forme: FormeNumero, rang: number, date: DateISO): string {
  const [a, m, j] = date.split('-') as [string, string, string];
  const tete = forme.gabarit === 'jour' ? `${a}-${m}-${j}` : forme.gabarit === 'annee-mois' ? `${a}${m}` : a;
  return `${forme.prefixe}${tete}-${String(rang).padStart(forme.largeur, '0')}`;
}

const cleDeSuite = (f: FormeNumero): string => modeleDe({ ...f, largeur: 1 });

/** Une année qui repart à 1 après une année déjà numérotée : la suite est annuelle. */
function constateeAnnuelle(lus: readonly NumeroLu[]): boolean {
  const premiers = new Map<number, number>();
  for (const l of lus) premiers.set(l.annee, Math.min(premiers.get(l.annee) ?? Infinity, l.rang));
  const annees = [...premiers.keys()].sort((a, b) => a - b);
  return annees.slice(1).some((a) => premiers.get(a) === 1);
}

/**
 * Les rangs de chaque série : une par suite, ou une par année quand le livre
 * montre que la suite repart à 1 (voir l'en-tête). La clé est lisible — elle
 * nomme la série dans le message d'un trou.
 */
export function seriesDeLaSuite(recettes: readonly RecetteNumerotee[]): ReadonlyMap<string, readonly number[]> {
  return new Map([...piecesParSerie(recettes)].map(([cle, pieces]) => [cle, pieces.map((p) => p.lu.rang)]));
}

/** Une pièce de la suite, avec son numéro lu. */
export interface PieceLue<R> {
  readonly recette: R;
  readonly lu: NumeroLu;
}

/**
 * Les mêmes séries, avec leurs pièces : le contrôle des dates a besoin de la
 * facture derrière le rang. Un second découpage, à côté, finirait par ranger
 * une facture dans une autre série que celle où ses trous se comptent.
 */
export function piecesParSerie<R extends RecetteNumerotee>(
  recettes: readonly R[]
): ReadonlyMap<string, readonly PieceLue<R>[]> {
  const parSuite = new Map<string, PieceLue<R>[]>();
  for (const recette of numerosDeLaSuite(recettes)) {
    const lu = lireNumero(recette.numero);
    if (lu === null) continue;
    const cle = cleDeSuite(lu.forme);
    const pieces = parSuite.get(cle);
    if (pieces) pieces.push({ recette, lu }); else parSuite.set(cle, [{ recette, lu }]);
  }
  const series = new Map<string, PieceLue<R>[]>();
  for (const [cle, pieces] of parSuite) {
    const annuelle = constateeAnnuelle(pieces.map((p) => p.lu));
    for (const piece of pieces) {
      const serie = annuelle ? `${cle} de ${piece.lu.annee}` : cle;
      const rangees = series.get(serie);
      if (rangees) rangees.push(piece); else series.set(serie, [piece]);
    }
  }
  return series;
}

/**
 * Le numéro suivant de la suite, pour une facture émise à `emiseLe`.
 *
 * Le rang suit le plus grand déjà émis dans la même suite, toutes années
 * confondues — compter les écritures refermerait un trou, et deux factures
 * porteraient le même numéro.
 */
export function prochainNumero(
  recettes: readonly RecetteNumerotee[],
  facture: { readonly emiseLe: DateISO; readonly moisFacture?: Mois | null }
): Resolution<string> {
  const forme = formeDeLaSuite(recettes, facture.emiseLe);
  if (forme.statut === 'refuse') return forme;
  const date = dateDuNumero(facture.emiseLe, facture.moisFacture);
  const series = seriesDeLaSuite(recettes);
  const cle = cleDeSuite(forme.valeur);
  const annuelle = [...series.keys()].some((k) => k.startsWith(`${cle} de `));
  // Une année neuve d'une suite annuelle n'a pas encore de série : elle commence à 1.
  const rangs = (annuelle ? series.get(`${cle} de ${date.slice(0, 4)}`) : series.get(cle)) ?? [];
  const maximum = rangs.reduce((m, n) => Math.max(m, n), 0);
  return { ...forme, valeur: ecrireNumero(forme.valeur, maximum + 1, date) };
}


/**
 * La dernière facture de la suite — celle que le prochain numéro continue, et
 * que les Réglages nomment pour qu'on le vérifie sans ouvrir le livre. La
 * seule règle de « plus récente » : `formeDeLaSuite` la lit aussi. Par date
 * d'émission ; à date égale, le rang lisible le plus haut, puis l'ordre du livre.
 */
export function derniereDeLaSuite<R extends RecetteNumerotee>(recettes: readonly R[]): R | null {
  let derniere: { readonly r: R; readonly rang: number } | null = null;
  for (const r of numerosDeLaSuite(recettes)) {
    const rang = lireNumero(r.numero)?.rang ?? 0;
    const emise = r.emiseLe ?? '';
    const avant = derniere?.r.emiseLe ?? '';
    if (derniere === null || emise > avant || (emise === avant && rang >= derniere.rang)) derniere = { r, rang };
  }
  return derniere?.r ?? null;
}
