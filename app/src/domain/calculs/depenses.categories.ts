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
 * non classée. La liste ne porte donc que les neuf catégories réelles.
 *
 * La catégorie ne sert qu'à LIRE le registre (la ligne grise sous le
 * fournisseur) : aucun calcul fiscal n'en dépend — en micro-BNC, les dépenses
 * ne se déduisent pas, elles servent au bénéfice réel et à la TVA.
 */
export const CATEGORIES_DEPENSE = [
  'Logiciels', 'Hébergement', 'Matériel', 'Déplacement', 'Coworking',
  'Assurance RC Pro', 'Honoraires', 'Formation', 'Télécom'
] as const;

export type CategorieDepense = (typeof CATEGORIES_DEPENSE)[number];

/** `true` si la valeur est l'une des catégories connues. */
export function estCategorieDepense(v: unknown): v is CategorieDepense {
  return typeof v === 'string' && (CATEGORIES_DEPENSE as readonly string[]).includes(v);
}
