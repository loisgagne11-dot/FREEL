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
 * La catégorie ne sert qu'à LIRE le registre (la ligne grise sous le
 * fournisseur) : aucun calcul fiscal n'en dépend — en micro-BNC, les dépenses
 * ne se déduisent pas, elles servent au bénéfice réel et à la TVA.
 */
export const CATEGORIES_DEPENSE = [
  'Logiciels', 'Hébergement', 'Matériel', 'Déplacement', 'Coworking',
  'Assurance RC Pro', 'Honoraires', 'Formation', 'Télécom', 'Repas'
] as const;

export type CategorieDepense = (typeof CATEGORIES_DEPENSE)[number];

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
  ['formations', 'Formation']
]);

/**
 * La catégorie d'une charge de l'ancienne version, ou `null`. Traduire un nom de
 * même sens n'est pas deviner ; tout le reste reste « non classé ».
 */
export function categorieDepuisLegacy(libre: string): CategorieDepense | null {
  return SYNONYMES_LEGACY.get(sansAccent(libre)) ?? null;
}
