import type { MouvementBancaire } from './banque';
import { cleDeLibelle } from './banque.regles';
import { ecrituresDeLaLigne, type Regroupement } from './banque.regroupements';
import { type CategorieDepense, REPAS as CATEGORIE_REPAS } from './depenses.categories';

/**
 * Ce que FREEL demande d'une ligne qu'il ne sait pas classer (planche
 * `mouvements.html`, 1). Un mot du libellé suffit pour POSER la question ; il ne
 * suffit jamais pour y répondre.
 */
export type Question = 'perso' | 'repas' | 'assurance' | 'urssaf' | 'achat' | 'inconnu';

export interface Demande {
  readonly question: Question;
  /** Pourquoi FREEL demande : ce qu'il a remarqué, ou `null`. */
  readonly raison: string | null;
}

const REPAS = /\b(?:restaurants?|restos?|bistrots?|bistro|brasserie|pizzeria|pizza|sushi|traiteur|boulangerie|cafe|creperie|cantine|burger|kebab|snack|trattoria|auberge)\b/;
const ASSURANCE = /\b(?:assurances?|assur|assureur|mutuelle|rc pro)\b/;
/** Ce que la banque écrit devant un paiement par carte : quelqu'un a vendu quelque chose. */
const CARTE = /^(?:cb|carte|achat|paiement cb|paiement par carte|paiement carte)\b/;
/* Des mots qui disent la catégorie, puis des enseignes et des éditeurs connus de
   tous : un abonnement s'écrit au nom de l'éditeur, jamais « logiciel ». L'ordre
   compte : « Adobe Creative Cloud » n'est pas un hébergeur. Absents exprès : les
   noms qui sont aussi des prénoms ou des patronymes, un virement à une personne
   y passerait pour un achat ; et les places de marché, qui vendent de tout. */
const CATEGORIES: readonly (readonly [RegExp, CategorieDepense])[] = [
  [/\b(?:mutuelles?|mutuelle sante|complementaire sante|mgen)\b/, 'Mutuelle'],
  [/\b(?:rc pro|rcp|responsabilite civile)\b/, 'Assurance RC Pro'],
  [/\b(?:frais bancaires?|frais de tenue|cotisation carte|commission bancaire)\b/, 'Frais bancaires'],
  [/\b(?:logiciels?|software|licence|saas|adobe|microsoft|github|gitlab|notion|figma|jetbrains|openai|chatgpt|anthropic|slack|zoom|dropbox|canva|google workspace)\b/, 'Logiciels'],
  [/\b(?:hebergement|hebergeur|hosting|cloud|domaine|ovh|ovhcloud|gandi|ionos|scaleway|hetzner|vercel|netlify)\b/, 'Hébergement'],
  [/\b(?:informatique|ordinateurs?|electronique|bureautique|fournitures?|papeterie|mobilier|clavier|souris|imprimante|fnac|darty|ldlc|ikea)\b/, 'Matériel'],
  [/\b(?:peages?|autoroutes?|parking|stationnement)\b/, 'Péage et parking'],
  [/\b(?:sncf|trains?|taxi|vtc|uber|metro|ratp|aerien|airlines?|air france)\b/, 'Billet de transport'],
  [/\b(?:telecom|mobile|internet|fibre|sfr|sosh|bouygues telecom)\b/, 'Télécom'],
  [/\bcoworking\b/, 'Coworking'],
  [/\b(?:expert comptable|comptable|avocat|notaire)\b/, 'Honoraires'],
  [/\b(?:formations?|udemy|openclassrooms)\b/, 'Formation']
];

/** Le mot tel qu'il est écrit : « hébergement », pas « hebergement ». Montré à l'utilisateur, il doit s'y retrouver. */
const motDuTexte = (texte: string, trouve: string): string => {
  const nu = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return trouve.includes(' ') ? trouve : texte.split(/[^\p{L}\p{M}\p{N}]+/u).find((x) => nu(x) === trouve) ?? trouve;
};

export interface MotReconnu { readonly categorie: CategorieDepense; readonly mot: string }

const motParmi = (texte: string, regles: readonly (readonly [RegExp, CategorieDepense])[]): MotReconnu | null => {
  const mots = cleDeLibelle(texte) ?? '';
  for (const [r, categorie] of regles) {
    const trouve = r.exec(mots)?.[0];
    if (trouve !== undefined) return { categorie, mot: motDuTexte(texte, trouve) };
  }
  return null;
};

/** La catégorie que le libellé laisse deviner, ou `null`. Un repas se demande à part : voir `demandePour`. */
export const categorieDevinee = (libelle: string): CategorieDepense | null => motParmi(libelle, CATEGORIES)?.categorie ?? null;

/** Un repas d'abord : « Uber Eats » est un dîner, pas une course. */
const TOUTES: readonly (readonly [RegExp, CategorieDepense])[] = [[/\b(?:uber eats|deliveroo)\b/, CATEGORIE_REPAS], [REPAS, CATEGORIE_REPAS], ...CATEGORIES];

/** Le mot qui range un achat noté, avec la catégorie : l'écran dit POURQUOI, et on peut le contredire. */
export const motReconnu = (texte: string): MotReconnu | null => motParmi(texte, TOUTES);

/** « Assurance », sans dire laquelle : RC Pro ou mutuelle ? On ne choisit pas. */
export const assuranceSansNom = (texte: string): boolean => ASSURANCE.test(cleDeLibelle(texte) ?? '') && categorieDevinee(texte) === null;
const PERSO = /\b(?:compte perso|compte personnel|comptes? cheques? perso)\b/;

/** `null` : un crédit, ou une ligne que des candidats expliquent déjà — l'appelant les montre d'abord. */
export function demandePour(
  m: MouvementBancaire, mouvements: readonly MouvementBancaire[],
  categories: ReadonlyMap<string, CategorieDepense | null>, regroupements: readonly Regroupement[] = []
): Demande {
  const cle = cleDeLibelle(m.libelle);
  const mots = cle ?? '';
  const memes = cle === null ? [] : mouvements.filter((x) => x.id !== m.id && cleDeLibelle(x.libelle) === cle);
  const versements = memes.filter((x) => x.sansContrepartie === 'remuneration').length;
  const revient = memes.some((x) => Math.abs(x.montant - m.montant) < 0.005 && x.date.slice(0, 7) !== m.date.slice(0, 7));
  const dejaVu = revient ? 'revient au même montant d’un mois à l’autre'
    : memes.length > 0 ? 'déjà vu, à un autre montant' : null;

  if (m.montant >= 0) return { question: 'inconnu', raison: dejaVu };
  if (/\burssaf\b/.test(mots)) return { question: 'urssaf', raison: null };
  if (versements > 0 || PERSO.test(mots)) {
    return {
      question: 'perso',
      raison: versements === 0 ? null
        : versements === 1 ? 'même bénéficiaire qu’un virement déjà classé'
          : `même bénéficiaire que ${versements} virements déjà classés`
    };
  }
  const dejaRepas = memes.some((x) => ecrituresDeLaLigne(x, regroupements).some((id) => categories.get(id) === 'Repas'));
  if (dejaRepas || REPAS.test(mots)) {
    return { question: 'repas', raison: memes.length === 0 ? 'première fois chez ce commerçant' : dejaRepas ? 'tu y as déjà mangé' : null };
  }
  if (ASSURANCE.test(mots)) return { question: 'assurance', raison: dejaVu ?? 'première fois que ce libellé apparaît' };
  if (CARTE.test(mots) || categorieDevinee(m.libelle) !== null) return { question: 'achat', raison: dejaVu };
  return { question: 'inconnu', raison: dejaVu ?? 'première fois que ce libellé apparaît' };
}
