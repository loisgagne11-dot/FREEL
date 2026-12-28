/**
 * La catégorie d'une dépense (schéma 32, lot 39).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « NON CLASSÉE » EST `null`, PAS UNE CATÉGORIE « AUTRE »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le handoff proposait dix catégories, dont « Autre ». Un « Autre » est une
 * réponse : il dit « j'ai regardé, ça n'entre nulle part ». Or une dépense
 * reprise de l'ancienne version, ou saisie sans y penser, n'a pas été regardée.
 * Les ranger en « Autre » ferait croire à un classement qui n'a pas eu lieu —
 * et un jour un filtre « Autre » mélangerait les deux. `null` dit la vérité :
 * non classée. La liste ne porte donc que les catégories réelles.
 *
 * La catégorie sert à LIRE le registre — en micro-BNC, les dépenses ne se
 * déduisent pas. Une exception depuis le lot 102 : la TVA d'un billet de
 * transport de personnes ne se récupère jamais, même avec la pièce (CGI,
 * annexe II, art. 206, IV-2-5° ; BOI-TVA-DED-30-30-30, § 10). « Déplacement »
 * ne disait pas s'il s'agissait d'un train ou d'un péage, dont la TVA, elle, se
 * récupère : 8 € de TVA s'affichaient « à récupérer » sur un billet de train.
 * D'où deux catégories, et « Déplacement » gardé pour ce qui a été saisi avant
 * — l'application pose alors la question au lieu de choisir.
 */
export const CATEGORIES_DEPENSE = [
  'Logiciels', 'Hébergement', 'Matériel', 'Déplacement', 'Coworking',
  'Assurance RC Pro', 'Honoraires', 'Formation', 'Télécom', 'Repas',
  'Billet de transport', 'Péage et parking', 'Mutuelle', 'Frais bancaires'
] as const;

export type CategorieDepense = (typeof CATEGORIES_DEPENSE)[number];

/** Le transport de personnes : train, avion, taxi, métro. Sa TVA ne se récupère jamais. */
export const BILLET: CategorieDepense = 'Billet de transport';
export const REPAS: CategorieDepense = 'Repas';
export const RC_PRO: CategorieDepense = 'Assurance RC Pro';
/** Une dépense personnelle, que le propriétaire veut suivre avec les autres (28/12). Aucune TVA. */
export const MUTUELLE: CategorieDepense = 'Mutuelle';
/** Les autres frais de route, dont la TVA suit la règle ordinaire. */
export const PEAGE: CategorieDepense = 'Péage et parking';
/** L'ancienne catégorie, qui mélangeait les deux : la question reste à poser. */
export const DEPLACEMENT_A_PRECISER: CategorieDepense = 'Déplacement';

/**
 * Le nom qu'on lit. « Restaurant » et « RC Pro » sont les mots du propriétaire
 * (28/12) ; la valeur gardée ne change pas, sinon chaque dossier serait à
 * migrer pour un libellé.
 */
export const nomDeCategorie = (c: CategorieDepense): string => (c === REPAS ? 'Restaurant' : c === RC_PRO ? 'RC Pro' : c);

/**
 * Ce que la saisie propose. « Déplacement » n'y figure que s'il est déjà choisi :
 * le retirer d'office effacerait un classement que l'utilisateur a fait.
 */
export function categoriesProposees(actuelle: string | null): readonly CategorieDepense[] {
  return CATEGORIES_DEPENSE.filter((c) => c !== DEPLACEMENT_A_PRECISER || c === actuelle);
}

/** `true` si la valeur est l'une des catégories connues. */
export function estCategorieDepense(v: unknown): v is CategorieDepense {
  return typeof v === 'string' && (CATEGORIES_DEPENSE as readonly string[]).includes(v);
}

const sansAccent = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/**
 * Les noms que l'ancienne version a pu saisir à la main pour la même chose :
 * le pluriel, ou le nom sans l'accent. Rien d'autre — « Banque » (des frais),
 * « Autres » et même « Assurance » (multirisque, prévoyance, auto : pas
 * forcément une RC Pro) ne vont dans aucune catégorie : les y ranger serait
 * choisir à la place de l'utilisateur.
 */
const SYNONYMES_LEGACY: ReadonlyMap<string, CategorieDepense> = new Map([
  ...CATEGORIES_DEPENSE.map((c): [string, CategorieDepense] => [sansAccent(c), c]),
  ['logiciel', 'Logiciels'], ['deplacements', 'Déplacement'], ['telecoms', 'Télécom'],
  ['formations', 'Formation'], ['mutuelles', 'Mutuelle']
]);

/**
 * La catégorie d'une charge de l'ancienne version, ou `null`. Traduire un nom de
 * même sens n'est pas deviner ; tout le reste reste « non classé ».
 */
export function categorieDepuisLegacy(libre: string): CategorieDepense | null {
  return SYNONYMES_LEGACY.get(sansAccent(libre)) ?? null;
}
