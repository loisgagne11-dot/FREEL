/**
 * Lecture d'un relevé bancaire au format CSV.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE MODULE EST PLUS LONG QU'IL N'EN A L'AIR
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Il n'existe pas de format d'export bancaire. Chaque banque produit le sien,
 * et les différences ne sont pas cosmétiques :
 *
 *   · séparateur `;` chez la plupart des banques françaises, `,` ailleurs ;
 *   · montant signé sur une colonne, ou réparti sur deux colonnes Débit et
 *     Crédit — et alors le débit est tantôt positif, tantôt négatif ;
 *   · décimale à la virgule, milliers à l'espace insécable ou au point ;
 *   · dates en JJ/MM/AAAA, JJ-MM-AA ou AAAA-MM-JJ ;
 *   · encodage ISO-8859-1 chez plusieurs banques, encore aujourd'hui ;
 *   · lignes d'en-tête décoratives avant la vraie ligne de titres.
 *
 * Un import qui échoue sans dire pourquoi conduit à ressaisir un relevé à la
 * main, ou à renoncer au rapprochement. Ce module DIT donc ce qu'il a compris
 * — colonnes reconnues, format de date retenu, lignes ignorées et pourquoi —
 * pour que l'utilisateur puisse constater une erreur d'interprétation avant
 * qu'elle n'entre dans ses comptes.
 *
 * Rien n'est deviné en silence : une colonne non trouvée est un refus, pas
 * une valeur par défaut.
 */

import { type DateISO, type Euros, euros } from '../domain/types';
import { MONTANT_MAX, OPERATIONS_MAX_RELEVE, TAILLE_MAX_RELEVE, motifTropVolumineux } from './bornes';

export interface LigneReleve {
  readonly date: DateISO;
  readonly libelle: string;
  /** Montant signé : négatif pour un débit, positif pour un crédit. */
  readonly montant: Euros;
}

export interface RapportLecture {
  readonly lignes: readonly LigneReleve[];
  /**
   * Le solde que le fichier affiche après sa dernière opération, ou `null` : il
   * n'en porte pas, ou rien ne dit de quel jour il est. Il vérifie le solde de
   * FREEL sans rien demander (lot 126).
   */
  readonly soldeFinal: { readonly le: DateISO; readonly montant: Euros } | null;
  /** Ce que la lecture a compris, à faire relire par l'utilisateur. */
  readonly interpretation: {
    readonly separateur: string;
    readonly colonneDate: string;
    readonly colonneLibelle: string;
    readonly colonneMontant: string;
    readonly formatDate: string;
  };
  /** Lignes écartées, avec leur numéro et le motif. */
  readonly ignorees: readonly { readonly ligne: number; readonly motif: string }[];
}

export type ResultatLecture =
  | { readonly statut: 'lu'; readonly rapport: RapportLecture }
  | { readonly statut: 'refuse'; readonly motif: string };

/* ── Découpage ─────────────────────────────────────────────────────────── */

/**
 * Le séparateur, déduit de la ligne de titres.
 *
 * On compte les occurrences plutôt que de tester un ordre de préférence : un
 * libellé contenant une virgule ferait choisir le mauvais séparateur si on se
 * contentait de « `,` d'abord ».
 */
export function detecterSeparateur(ligneTitres: string): string {
  const candidats = [';', ',', '\t', '|'];
  let meilleur = ';';
  let maximum = 0;
  for (const c of candidats) {
    const n = ligneTitres.split(c).length - 1;
    if (n > maximum) { maximum = n; meilleur = c; }
  }
  return meilleur;
}

/**
 * Découpe une ligne CSV en respectant les guillemets.
 *
 * Les libellés bancaires contiennent régulièrement le séparateur — « VIR SEPA
 * DUPONT, JEAN » — et un `split` naïf décalerait toutes les colonnes suivantes
 * sans que rien ne le signale.
 */
export function decouper(ligne: string, separateur: string): readonly string[] {
  const champs: string[] = [];
  let courant = '';
  let entreGuillemets = false;

  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (c === '"') {
      // Deux guillemets consécutifs à l'intérieur d'un champ en représentent un.
      if (entreGuillemets && ligne[i + 1] === '"') { courant += '"'; i++; }
      else entreGuillemets = !entreGuillemets;
      continue;
    }
    if (c === separateur && !entreGuillemets) { champs.push(courant); courant = ''; continue; }
    courant += c;
  }
  champs.push(courant);
  return champs.map((v) => v.trim());
}

/**
 * Découpe le contenu en enregistrements, en respectant les guillemets (RFC 4180).
 *
 * Un `split` sur les sauts de ligne coupe en deux un libellé cité qui en
 * contient un — « "VIR SEPA\nLOYER" » — et la seconde moitié devient une ligne
 * « à date illisible » : l'opération disparaît et son libellé est tronqué.
 * Le numéro rendu est celui de la ligne PHYSIQUE où l'enregistrement commence,
 * pour que le compte rendu renvoie au bon endroit du fichier.
 */
export function decouperEnregistrements(
  contenu: string
): readonly { readonly texte: string; readonly ligne: number }[] {
  const enregistrements: { texte: string; ligne: number }[] = [];
  let courant = '';
  let entreGuillemets = false;
  let ligneCourante = 1;
  let ligneDebut = 1;

  for (let i = 0; i < contenu.length; i++) {
    const c = contenu[i] as string;
    if (c === '"') entreGuillemets = !entreGuillemets;
    if (c === '\n') {
      ligneCourante++;
      if (!entreGuillemets) {
        enregistrements.push({ texte: courant.replace(/\r$/, ''), ligne: ligneDebut });
        courant = '';
        ligneDebut = ligneCourante;
        continue;
      }
    }
    courant += c;
  }
  enregistrements.push({ texte: courant.replace(/\r$/, ''), ligne: ligneDebut });
  return enregistrements;
}

/* ── Reconnaissance des colonnes ───────────────────────────────────────── */

const normaliser = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/**
 * Intitulés reconnus, par rôle.
 *
 * La liste est volontairement large : un intitulé non reconnu bloque l'import
 * entier, et l'utilisateur n'a aucun moyen de le corriger depuis l'écran.
 */
const INTITULES = {
  date: ['date', 'date operation', "date d'operation", 'date de valeur', 'date valeur',
    'date comptable', 'operation date'],
  libelle: ['libelle', 'libelle operation', 'intitule', 'description', 'nature',
    'nature operation', 'motif', 'label', 'communication'],
  montant: ['montant', 'montant operation', 'amount', 'valeur', 'montant eur',
    'montant en euros'],
  debit: ['debit', 'debits', 'retrait', 'sortie'],
  credit: ['credit', 'credits', 'depot', 'entree']
} as const;

/** La colonne du solde après chaque opération. Correspondance exacte : « solde précédent » dirait autre chose. */
const SOLDES = ['solde', 'balance', 'solde apres operation', 'solde eur', 'solde en euros'];

/**
 * Les colonnes de retenue, à côté d'une colonne de montant signée.
 *
 * Un export de banque en ligne porte des intérêts bruts dans `amount` et
 * l'impôt prélevé à la source dans `tax`, négatif : lu sur `amount` seul,
 * le solde reconstitué d'un relevé réel dépassait de quelques centaines
 * d'euros celui que la banque affiche — l'écart était exactement la somme de
 * la colonne `tax`. Le net d'une ligne est donc `amount + tax + fee`.
 *
 * Correspondance EXACTE seulement : une colonne « taxe » ou « frais » d'une
 * autre banque n'a pas de signe connu (« frais : 2,00 » se retranche-t-il ou
 * est-il déjà compté dans le montant ?) — l'ajouter serait deviner. `fee`
 * suit la même convention que `tax` dans l'export qui l'a motivé, mais n'y
 * était renseigné sur aucune ligne : son signe est supposé, pas constaté.
 */
const RETENUES = ['tax', 'fee'] as const;

function trouverColonne(titres: readonly string[], candidats: readonly string[]): number {
  const normalises = titres.map(normaliser);
  // Correspondance exacte d'abord : « date » ne doit pas être capté par
  // « date de valeur » quand les deux colonnes existent.
  for (const candidat of candidats) {
    const i = normalises.indexOf(candidat);
    if (i !== -1) return i;
  }
  for (const candidat of candidats) {
    const i = normalises.findIndex((t) => t.includes(candidat));
    if (i !== -1) return i;
  }
  return -1;
}

/* ── Conversion des valeurs ────────────────────────────────────────────── */

/**
 * Un montant bancaire en nombre.
 *
 * Gère la virgule décimale, les espaces de milliers (y compris l'insécable et
 * l'insécable étroite), le point de milliers à la française, le symbole euro,
 * et les négatifs entre parenthèses. Rend `null` sur ce qu'il ne comprend pas
 * plutôt que zéro : un montant lu à zéro fausserait le solde en silence.
 */
export function lireMontant(brut: string): number | null {
  let texte = brut.replace(/[\s  €]/g, '').trim();
  if (texte === '') return null;

  let signe = 1;
  if (/^\(.*\)$/.test(texte)) { signe = -1; texte = texte.slice(1, -1); }
  if (texte.startsWith('-')) { signe = -1; texte = texte.slice(1); }
  else if (texte.startsWith('+')) texte = texte.slice(1);

  const virgule = texte.lastIndexOf(',');
  const point = texte.lastIndexOf('.');
  if (virgule !== -1 && point !== -1) {
    // Le séparateur décimal est le dernier des deux ; l'autre marque les
    // milliers. « 1.234,56 » et « 1,234.56 » se distinguent ainsi.
    texte = virgule > point
      ? texte.replace(/\./g, '').replace(',', '.')
      : texte.replace(/,/g, '');
  } else if (virgule !== -1) {
    texte = texte.replace(',', '.');
  } else if (point !== -1) {
    // Un point suivi de trois chiffres exactement, sans autre point, est
    // ambigu ; le traiter en milliers ferait lire 1.234 comme 1234 alors que
    // c'est souvent 1,234 €. On tranche en faveur du décimal, plus fréquent
    // dans les exports de montants.
    const apres = texte.length - point - 1;
    if (apres === 3 && /^\d{1,3}\.\d{3}$/.test(texte)) texte = texte.replace('.', '');
  }

  // `parseFloat` s'arrête au premier caractère qu'il ne comprend pas : « 12abc »
  // donnerait 12 et « 1e5 » donnerait 100 000, sans que rien ne signale que la
  // cellule n'était pas un montant. Un relevé lu avec un zéro de trop est pire
  // qu'une ligne refusée, car le refus, lui, est dit dans le compte rendu.
  if (!/^(\d+\.?\d*|\.\d+)$/.test(texte)) return null;
  const valeur = Number(texte);
  // Un montant que les flottants ne comptent plus au centime ferait refuser
  // le dossier entier au prochain envoi vers le compte : la ligne est écartée,
  // et le compte rendu le dit.
  return Number.isFinite(valeur) && valeur <= MONTANT_MAX ? signe * valeur : null;
}

export type FormatDate = 'JJ/MM/AAAA' | 'AAAA-MM-JJ' | 'JJ-MM-AA';

/** Reconnaît le format d'une date, ou `null` si aucun ne correspond. */
export function formatDe(brut: string): FormatDate | null {
  const t = brut.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return 'AAAA-MM-JJ';
  if (/^\d{2}[/.]\d{2}[/.]\d{4}/.test(t)) return 'JJ/MM/AAAA';
  if (/^\d{2}[-/.]\d{2}[-/.]\d{2}$/.test(t)) return 'JJ-MM-AA';
  return null;
}

/**
 * Convertit une date selon le format retenu pour tout le fichier.
 *
 * Le format est décidé une fois et appliqué partout : le déduire ligne par
 * ligne ferait lire 03/04 comme le 3 avril sur une ligne et le 4 mars sur la
 * suivante, selon les valeurs rencontrées.
 */
export function lireDate(brut: string, format: FormatDate): DateISO | null {
  const t = brut.trim();
  if (format === 'AAAA-MM-JJ') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    return m === null ? null : validerDate(`${m[1]}-${m[2]}-${m[3]}`);
  }
  if (format === 'JJ/MM/AAAA') {
    const m = /^(\d{2})[/.](\d{2})[/.](\d{4})/.exec(t);
    return m === null ? null : validerDate(`${m[3]}-${m[2]}-${m[1]}`);
  }
  const m = /^(\d{2})[-/.](\d{2})[-/.](\d{2})$/.exec(t);
  if (m === null) return null;
  // Année sur deux chiffres : le siècle est choisi par la règle usuelle des
  // relevés bancaires, qui ne remontent pas au siècle dernier.
  const annee = Number(m[3]) <= 79 ? `20${m[3]}` : `19${m[3]}`;
  return validerDate(`${annee}-${m[2]}-${m[1]}`);
}

/** Rejette une date syntaxiquement correcte mais inexistante (31 février). */
function validerDate(iso: string): DateISO | null {
  const [a, m, j] = iso.split('-').map(Number);
  if (a === undefined || m === undefined || j === undefined) return null;
  const d = new Date(Date.UTC(a, m - 1, j));
  const correspond = d.getUTCFullYear() === a
    && d.getUTCMonth() === m - 1
    && d.getUTCDate() === j;
  return correspond ? iso as DateISO : null;
}

/* ── Lecture ───────────────────────────────────────────────────────────── */

/** Nombre de lignes examinées à la recherche de la ligne de titres. */
const LIGNES_ENTETE_TOLEREES = 12;

/**
 * Lit un relevé.
 *
 * La ligne de titres n'est pas supposée être la première : plusieurs banques
 * font précéder leurs exports d'un bloc d'identification du compte. On cherche
 * donc la première ligne qui porte à la fois une colonne de date et une
 * colonne de montant.
 */
export function lireReleve(contenu: string): ResultatLecture {
  const enregistrements = decouperEnregistrements(contenu);
  // Lot 59 : 100 000 lignes s'importaient, et le dossier dépassait ensuite ce
  // que le compte et le navigateur acceptent d'enregistrer — les saisies
  // suivantes se perdaient, loin de leur cause. Le refus se dit ici.
  if (enregistrements.length > OPERATIONS_MAX_RELEVE + LIGNES_ENTETE_TOLEREES) {
    return {
      statut: 'refuse',
      motif: `Ce relevé compte plus de ${OPERATIONS_MAX_RELEVE.toLocaleString('fr-FR')} lignes : `
        + 'importe-le par périodes plus courtes, une année par exemple.'
    };
  }
  const lignes = enregistrements.map((e) => e.texte);
  const numeros = enregistrements.map((e) => e.ligne);
  const limite = Math.min(LIGNES_ENTETE_TOLEREES, lignes.length);

  for (let i = 0; i < limite; i++) {
    const brute = lignes[i];
    if (brute === undefined || brute.trim() === '') continue;

    const separateur = detecterSeparateur(brute);
    const titres = decouper(brute, separateur);
    const iDate = trouverColonne(titres, INTITULES.date);
    const iMontant = trouverColonne(titres, INTITULES.montant);
    const iDebit = trouverColonne(titres, INTITULES.debit);
    const iCredit = trouverColonne(titres, INTITULES.credit);
    const iLibelle = trouverColonne(titres, INTITULES.libelle);

    const aUnMontant = iMontant !== -1 || (iDebit !== -1 && iCredit !== -1);
    if (iDate === -1 || !aUnMontant) continue;

    // En Débit / Crédit, le signe d'une retenue n'est pas connu : on ne lit
    // les retenues qu'à côté d'un montant signé.
    const normalises = titres.map(normaliser);
    const iRetenues = iMontant === -1
      ? []
      : RETENUES.map((r) => normalises.indexOf(r)).filter((k) => k !== -1);

    return lireCorps(lignes, numeros, i + 1, {
      separateur, titres, iDate, iLibelle, iMontant, iDebit, iCredit, iRetenues,
      iSolde: normalises.findIndex((t) => SOLDES.includes(t))
    });
  }

  return {
    statut: 'refuse',
    motif: 'Aucune ligne de titres reconnue dans les douze premières lignes. '
      + 'Le fichier doit comporter une colonne de date et une colonne de montant '
      + '(ou deux colonnes Débit et Crédit).'
  };
}

interface Reperes {
  readonly separateur: string;
  readonly titres: readonly string[];
  readonly iDate: number;
  readonly iLibelle: number;
  readonly iMontant: number;
  readonly iDebit: number;
  readonly iCredit: number;
  readonly iRetenues: readonly number[];
  readonly iSolde: number;
}

function lireCorps(
  lignes: readonly string[],
  numeros: readonly number[],
  depart: number,
  reperes: Reperes
): ResultatLecture {
  const { separateur, titres, iDate, iLibelle, iMontant, iDebit, iCredit, iRetenues, iSolde } = reperes;

  // Le format de date est décidé sur la première ligne exploitable, puis
  // appliqué à tout le fichier.
  let format: FormatDate | null = null;
  for (let i = depart; i < lignes.length && format === null; i++) {
    const champs = decouper(lignes[i] ?? '', separateur);
    const brut = champs[iDate];
    if (brut !== undefined && brut !== '') format = formatDe(brut);
  }
  if (format === null) {
    return {
      statut: 'refuse',
      motif: 'Aucune date exploitable : formats acceptés JJ/MM/AAAA, AAAA-MM-JJ '
        + 'ou JJ-MM-AA.'
    };
  }

  const retenues: LigneReleve[] = [];
  const ignorees: { ligne: number; motif: string }[] = [];
  const soldes: (number | null)[] = [];

  for (let i = depart; i < lignes.length; i++) {
    const brute = lignes[i];
    if (brute === undefined || brute.trim() === '') continue;

    const champs = decouper(brute, separateur);
    const date = lireDate(champs[iDate] ?? '', format);
    if (date === null) {
      ignorees.push({ ligne: numeros[i] ?? i + 1, motif: `date illisible (« ${champs[iDate] ?? ''} »)` });
      continue;
    }

    const brut = montantDeLigne(champs, iMontant, iDebit, iCredit);
    if (brut === null) {
      ignorees.push({ ligne: numeros[i] ?? i + 1, motif: 'montant illisible ou absent' });
      continue;
    }
    const retenue = retenueDeLigne(champs, iRetenues);
    if (retenue === null) {
      ignorees.push({ ligne: numeros[i] ?? i + 1, motif: 'retenue illisible' });
      continue;
    }
    // Au centime : 6,85 + (−2,05) en flottants ne vaut pas 4,80.
    const montant = Math.round((brut + retenue) * 100) / 100;
    // Une opération à zéro n'a rien à rapprocher et fausserait les compteurs.
    // Le NET est jugé : une correction d'impôt porte 0 en montant et −0,38
    // en retenue, et c'est bien une sortie du compte.
    if (montant === 0) {
      ignorees.push({ ligne: numeros[i] ?? i + 1, motif: 'montant nul' });
      continue;
    }

    retenues.push({
      date,
      // Un saut de ligne cité reste DANS le libellé à la lecture, mais il est
      // replié ici : affiché ou rapproché, il ne doit pas casser la mise en page.
      libelle: (iLibelle === -1 ? '' : champs[iLibelle] ?? '').replace(/\s+/g, ' ').trim(),
      montant: euros(montant)
    });
    soldes.push(iSolde === -1 ? null : lireMontant(champs[iSolde] ?? ''));
  }

  if (retenues.length === 0) {
    return {
      statut: 'refuse',
      motif: 'Aucune opération exploitable dans le fichier : '
        + `${ignorees.length} ligne(s) écartée(s).`
    };
  }

  return {
    statut: 'lu',
    rapport: {
      lignes: retenues,
      soldeFinal: ignorees.some((x) => x.motif !== 'montant nul') ? null : soldeApresLaDerniere(retenues, soldes),
      interpretation: {
        separateur: separateur === '\t' ? 'tabulation' : separateur,
        colonneDate: titres[iDate] ?? '',
        colonneLibelle: iLibelle === -1 ? '(aucune)' : titres[iLibelle] ?? '',
        colonneMontant: iMontant !== -1
          ? [iMontant, ...iRetenues].map((k) => titres[k] ?? '').join(' + ')
          : `${titres[iDebit] ?? ''} / ${titres[iCredit] ?? ''}`,
        formatDate: format
      },
      ignorees
    }
  };
}

/**
 * Le solde après la dernière opération, lu dans la colonne du solde.
 *
 * Les banques rangent leurs lignes du plus récent au plus ancien, ou l'inverse,
 * et plusieurs tombent le même jour : lire la première ou la dernière ligne au
 * hasard annonçait un écart d'une opération. L'ordre se PROUVE : chaque solde
 * doit être le précédent plus le montant. S'il ne l'est dans aucun des deux
 * sens, on ne lit rien.
 */
function soldeApresLaDerniere(lignes: readonly LigneReleve[], soldes: readonly (number | null)[]): RapportLecture['soldeFinal'] {
  const suivi = (l: readonly LigneReleve[], s: readonly (number | null)[]): boolean => l.every((x, i) => {
    const [ici, avant] = [s[i] ?? null, s[i - 1] ?? null];
    return ici !== null && (i === 0 || (avant !== null && Math.abs(avant + x.montant - ici) < 0.005 && x.date >= (l[i - 1] as LigneReleve).date));
  });
  const aLEndroit = suivi(lignes, soldes);
  const aLEnvers = suivi([...lignes].reverse(), [...soldes].reverse());
  if (aLEndroit === aLEnvers && lignes.length > 1) return null;
  const rang = aLEndroit ? lignes.length - 1 : aLEnvers ? 0 : -1;
  const [ligne, solde] = [lignes[rang], soldes[rang] ?? null];
  return ligne === undefined || solde === null ? null : { le: ligne.date, montant: euros(solde) };
}

/**
 * Le montant signé d'une ligne.
 *
 * Sur deux colonnes, le débit est rendu négatif quel que soit son signe
 * d'origine : certaines banques l'exportent positif, d'autres négatif, et
 * additionner les deux conventions donnerait un solde faux dans un cas sur
 * deux.
 */
function montantDeLigne(
  champs: readonly string[],
  iMontant: number,
  iDebit: number,
  iCredit: number
): number | null {
  if (iMontant !== -1) return lireMontant(champs[iMontant] ?? '');

  const debit = lireMontant(champs[iDebit] ?? '');
  const credit = lireMontant(champs[iCredit] ?? '');
  if (debit !== null && debit !== 0) return -Math.abs(debit);
  if (credit !== null && credit !== 0) return Math.abs(credit);
  return null;
}

/**
 * La somme des retenues d'une ligne, déjà signées. Vide vaut zéro (la plupart
 * des lignes n'en portent pas) ; illisible vaut `null`, et la ligne est
 * écartée avec son motif plutôt que comptée sans sa retenue.
 */
function retenueDeLigne(champs: readonly string[], iRetenues: readonly number[]): number | null {
  let somme = 0;
  for (const k of iRetenues) {
    const brut = (champs[k] ?? '').trim();
    if (brut === '') continue;
    const v = lireMontant(brut);
    if (v === null) return null;
    somme += v;
  }
  return somme;
}

/**
 * Le refus d'un relevé trop lourd, AVANT de le lire : la taille annoncée par
 * le navigateur suffit, le fichier n'est pas chargé en mémoire.
 */
export function motifReleveTropVolumineux(fichier: Blob): string | null {
  return motifTropVolumineux(fichier.size, TAILLE_MAX_RELEVE, 'relevé');
}

/**
 * Décode un fichier en tenant compte des encodages bancaires.
 *
 * Plusieurs banques françaises exportent encore en ISO-8859-1. Décodé en
 * UTF-8, un tel fichier produit des caractères de remplacement (U+FFFD) dans
 * les libellés — « VIREMENT SOCI�T� ». On relit alors en latin-1, où les
 * mêmes octets ont un sens.
 */
export async function decoderFichier(fichier: Blob): Promise<string> {
  const octets = await fichier.arrayBuffer();
  const enUtf8 = new TextDecoder('utf-8').decode(octets);
  if (!enUtf8.includes('�')) return enUtf8;
  return new TextDecoder('iso-8859-1').decode(octets);
}
