/**
 * Lecture d'un relevé bancaire au format OFX (lot 39).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI PAS UN ANALYSEUR XML
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les banques françaises exportent encore de l'OFX 1.x, qui est du SGML : un
 * en-tête `CLÉ:VALEUR` avant la balise `<OFX>`, puis des balises dont les
 * FEUILLES NE SE FERMENT PAS —
 *
 *     <STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260715<TRNAMT>-12.50<NAME>PRLV DEMO</STMTTRN>
 *
 * Donné à `DOMParser`, ce fichier est refusé en bloc (balise `TRNTYPE` jamais
 * fermée) ; et l'OFX 2.x, lui, est du XML bien formé. On ne choisit pas : on
 * découpe sur `<STMTTRN>…</STMTTRN>` — les agrégats, eux, se ferment dans les
 * deux versions — et on lit chaque feuille jusqu'à la balise ou au saut de
 * ligne suivant. Même résultat pour les deux versions, sans bibliothèque.
 *
 * Même sortie que le CSV (`LigneReleve`), même compte rendu de ce qui a été
 * compris : le reste de l'import — empreinte, doublons, compte — ne sait pas
 * d'où vient la ligne.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'EMPREINTE N'UTILISE PAS `FITID`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `FITID` identifie une opération pour LA banque qui l'émet, et rien d'autre :
 * le même relevé en CSV n'en porte pas. S'en servir ferait d'une opération
 * vue dans les deux formats deux opérations — le solde doublerait au premier
 * import de l'autre format. L'empreinte reste date, montant, libellé : c'est
 * ce que les deux formats ont en commun (`empreinteMouvement`).
 */

import { type DateISO, euros } from '../domain/types';
import type { LigneReleve, RapportLecture, ResultatLecture } from './releveCsv';
import { MONTANT_MAX, OPERATIONS_MAX_RELEVE } from './bornes';

/** Longueur maximale d'un libellé retenu : un libellé de banque n'en approche pas. */
const LIBELLE_MAX = 200;

/** Le contenu est-il de l'OFX ? Sert à choisir l'analyseur d'après le contenu, pas l'extension. */
export function ressembleAOfx(contenu: string): boolean {
  return /<OFX[\s>]/i.test(contenu) || /^\s*OFXHEADER\s*:/i.test(contenu);
}

/* ── Encodage ──────────────────────────────────────────────────────────── */

/**
 * Décode les octets d'un fichier OFX d'après ce que son en-tête DÉCLARE.
 *
 * `CHARSET:1252` accompagne `ENCODING:USASCII` dans les exports 1.x : ce sont
 * des octets Windows-1252, où « € » vaut 0x80 — que latin-1 lirait comme un
 * caractère de contrôle. Un fichier sans déclaration est lu en UTF-8, puis
 * repris en Windows-1252 s'il n'est pas de l'UTF-8 valide : même repli que le
 * CSV (`decoderFichier`), pour la même raison.
 */
export function decoderOfx(octets: ArrayBuffer): string {
  // L'en-tête est de l'ASCII : on le lit avant de savoir comment lire le reste.
  const debut = new TextDecoder('iso-8859-1').decode(octets.slice(0, 512));
  const charset = /CHARSET\s*:\s*(\S+)/i.exec(debut)?.[1]?.toLowerCase();
  const xml = /^\s*<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(debut)?.[1]?.toLowerCase();
  const declare = charset ?? xml ?? '';
  if (/^(1252|windows-1252|cp1252)$/.test(declare)) return new TextDecoder('windows-1252').decode(octets);
  if (/^(8859-1|iso-8859-1|latin1)$/.test(declare)) return new TextDecoder('iso-8859-1').decode(octets);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder('windows-1252').decode(octets);
  }
}

/* ── Lecture des feuilles ──────────────────────────────────────────────── */

/**
 * La valeur de la feuille `balise` dans un bloc — jusqu'à la balise suivante
 * ou à la fin de la ligne —, ou `null` si elle est absente.
 *
 * Une balise fermée (`<NAME>X</NAME>`, OFX 2.x) et une balise ouverte
 * (`<NAME>X`, OFX 1.x) donnent la même valeur : on s'arrête au premier `<`.
 */
function feuille(bloc: string, balise: string): string | null {
  const m = new RegExp(`<${balise}>([^<\\r\\n]*)`, 'i').exec(bloc);
  return m === null ? null : (m[1] ?? '').trim();
}

/** Les entités que l'OFX 1.x échappe (`&amp;` et trois autres) et les références numériques. */
function sansEntites(texte: string): string {
  return texte
    .replace(/&#(\d{1,6});/g, (_, n: string) => caractere(Number(n)))
    .replace(/&#x([0-9a-f]{1,5});/gi, (_, n: string) => caractere(parseInt(n, 16)))
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
    // `&amp;` en dernier : « &amp;lt; » doit donner « &lt; », pas « < ».
    .replace(/&amp;/gi, '&');
}

/** Un point de code lisible, ou l'espace : un caractère de contrôle n'a rien à faire dans un libellé. */
function caractere(code: number): string {
  if (!Number.isInteger(code) || code < 32 || code === 127 || code > 0x10ffff) return ' ';
  return String.fromCodePoint(code);
}

/**
 * La date d'une opération : les HUIT premiers caractères de `DTPOSTED`.
 *
 * Le champ s'écrit `20260715`, `20260715120000` ou `20260715120000.000[+1:CET]`.
 * Le passer à `new Date` ferait lire « 20260715120000[0:GMT] » à minuit UTC puis
 * le recaler dans le fuseau du poste : une opération du 15 à 23 h se datait du
 * 16 au Japon et du 14 à Los Angeles. On lit la date TELLE QUE LA BANQUE L'A
 * ÉCRITE, sans jamais construire de `Date`.
 */
function lireDateOfx(brut: string | null): DateISO | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(brut ?? '');
  if (m === null) return null;
  const [a, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // Un jour qui n'existe pas (31 février) est refusé, comme pour le CSV.
  const d = new Date(Date.UTC(a, mois - 1, jour));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mois - 1 || d.getUTCDate() !== jour) return null;
  return `${m[1]}-${m[2]}-${m[3]}` as DateISO;
}

/**
 * Le montant de `TRNAMT` : `-12.50` ou `-12,50`, JAMAIS de séparateur de milliers.
 *
 * Le format OFX n'en admet pas : « 1,234 » est donc 1,234 € — le CSV, lui, doit
 * deviner entre « 1,234 » et « 1 234 » (`lireMontant`) ; ici, pas d'ambiguïté,
 * et la lever avec les règles du CSV aurait lu 1 234 €. Une valeur qui n'est pas
 * un nombre est refusée plutôt que lue à zéro.
 */
function lireMontantOfx(brut: string | null): number | null {
  if (brut === null) return null;
  const t = brut.replace(',', '.').trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) && Math.abs(v) <= MONTANT_MAX ? v : null;
}

/**
 * Types qui disent le SENS de l'opération. Un `DEBIT` au montant positif est un
 * fichier qui se contredit : le sens décide du solde, et inverser une ligne le
 * fausse de deux fois son montant. Elle est écartée, et le compte rendu le dit.
 */
const TYPES_DEBIT = new Set(['DEBIT', 'CHECK', 'ATM', 'POS', 'FEE', 'SRVCHG', 'PAYMENT']);
const TYPES_CREDIT = new Set(['CREDIT', 'DEP', 'DIRECTDEP']);

/** Le libellé : `NAME`, complété de `MEMO` quand celui-ci apporte autre chose. */
function libelleDe(bloc: string): string {
  const nom = sansEntites(feuille(bloc, 'NAME') ?? '');
  const memo = sansEntites(feuille(bloc, 'MEMO') ?? '');
  // Beaucoup de banques recopient le nom dans le mémo : le répéter doublerait le libellé.
  const brut = memo === '' || nom.toLowerCase().includes(memo.toLowerCase()) ? nom
    : nom === '' || memo.toLowerCase().includes(nom.toLowerCase()) ? memo
      : `${nom} ${memo}`;
  return brut.replace(/\s+/g, ' ').trim().slice(0, LIBELLE_MAX);
}

/* ── Lecture ───────────────────────────────────────────────────────────── */

/**
 * Le numéro de la ligne PHYSIQUE où commence chaque enregistrement, pour le
 * compte rendu — compté de proche en proche.
 *
 * Recompté depuis le début du fichier pour chaque bloc, il coûtait le carré de
 * la taille : un relevé de 3,9 Mo et 10 000 opérations, sous les bornes
 * acceptées, figeait la page 101 secondes. `matchAll` rend les blocs dans
 * l'ordre : il suffit de reprendre là où le bloc précédent s'est arrêté.
 */
function compteurDeLignes(contenu: string): (decalage: number) => number {
  let position = 0;
  let ligne = 1;
  return (decalage) => {
    for (; position < decalage; position++) if (contenu.charCodeAt(position) === 10) ligne++;
    return ligne;
  };
}

/**
 * Le solde de `LEDGERBAL`, s'il est celui de la dernière opération du fichier.
 *
 * Plusieurs banques y écrivent le solde DU JOUR DE L'EXPORT, même pour une
 * période ancienne : le lire comme celui de fin août faisait un faux écart de
 * tout ce qui a bougé depuis. Il ne compte que si la période du fichier
 * (`DTEND`) va jusqu'à lui.
 */
function soldeDuFichier(contenu: string, lignes: readonly LigneReleve[]): RapportLecture['soldeFinal'] {
  const bloc = /<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>)/i.exec(contenu)?.[1] ?? null;
  if (bloc === null) return null;
  const montant = lireMontantOfx(feuille(bloc, 'BALAMT'));
  const arrete = lireDateOfx(feuille(bloc, 'DTASOF'));
  const fin = lireDateOfx(feuille(contenu, 'DTEND'));
  const le = lignes.reduce<DateISO | null>((d, l) => (d === null || l.date > d ? l.date : d), null);
  if (montant === null || arrete === null || fin === null || le === null || arrete < le || fin < arrete) return null;
  return { le, montant: euros(montant) };
}

/**
 * Lit un relevé OFX.
 *
 * Un fichier qui porte PLUSIEURS comptes (plusieurs `ACCTID` distincts) est
 * refusé : l'import choisit UN compte pour tout le fichier, et en verser deux
 * dans le même rendrait chaque solde faux sans que rien ne le signale. On ne
 * devine pas la répartition — on dit d'exporter les comptes un par un.
 */
export function lireOfx(contenu: string): ResultatLecture {
  if (!ressembleAOfx(contenu)) {
    return { statut: 'refuse', motif: 'Ce fichier n’est pas un relevé OFX : aucune balise <OFX> trouvée.' };
  }

  const comptes = new Set(
    [...contenu.matchAll(/<ACCTID>([^<\r\n]*)/gi)].map((m) => (m[1] ?? '').trim()).filter((v) => v !== '')
  );
  if (comptes.size > 1) {
    return {
      statut: 'refuse',
      motif: `Ce fichier porte ${comptes.size} comptes. Exporte-les un par un : `
        + 'l’import range tout un fichier sur un seul compte.'
    };
  }

  const blocs = [...contenu.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)];
  if (blocs.length > OPERATIONS_MAX_RELEVE) {
    return {
      statut: 'refuse',
      motif: `Ce relevé compte plus de ${OPERATIONS_MAX_RELEVE.toLocaleString('fr-FR')} opérations : `
        + 'importe-le par périodes plus courtes, une année par exemple.'
    };
  }

  const ligneDe = compteurDeLignes(contenu);
  const retenues: LigneReleve[] = [];
  const ignorees: { ligne: number; motif: string }[] = [];

  for (const m of blocs) {
    const bloc = m[1] ?? '';
    const ligne = ligneDe(m.index ?? 0);

    const date = lireDateOfx(feuille(bloc, 'DTPOSTED'));
    if (date === null) {
      ignorees.push({ ligne, motif: `date illisible (« ${feuille(bloc, 'DTPOSTED') ?? ''} »)` });
      continue;
    }
    const montant = lireMontantOfx(feuille(bloc, 'TRNAMT'));
    if (montant === null) { ignorees.push({ ligne, motif: 'montant illisible ou absent' }); continue; }
    if (montant === 0) { ignorees.push({ ligne, motif: 'montant nul' }); continue; }

    const type = (feuille(bloc, 'TRNTYPE') ?? '').toUpperCase();
    if ((TYPES_DEBIT.has(type) && montant > 0) || (TYPES_CREDIT.has(type) && montant < 0)) {
      ignorees.push({ ligne, motif: `sens ambigu : type ${type} mais montant ${montant > 0 ? 'positif' : 'négatif'}` });
      continue;
    }

    retenues.push({ date, libelle: libelleDe(bloc), montant: euros(montant) });
  }

  if (retenues.length === 0) {
    return {
      statut: 'refuse',
      motif: blocs.length === 0
        ? 'Aucune opération (<STMTTRN>) dans ce fichier OFX.'
        : `Aucune opération exploitable dans le fichier : ${ignorees.length} ligne(s) écartée(s).`
    };
  }

  return {
    statut: 'lu',
    rapport: {
      lignes: retenues,
      soldeFinal: ignorees.some((x) => x.motif !== 'montant nul') ? null : soldeDuFichier(contenu, retenues),
      interpretation: {
        separateur: 'OFX',
        colonneDate: 'DTPOSTED',
        colonneLibelle: 'NAME, MEMO',
        colonneMontant: 'TRNAMT',
        formatDate: 'AAAAMMJJ'
      },
      ignorees
    }
  };
}
