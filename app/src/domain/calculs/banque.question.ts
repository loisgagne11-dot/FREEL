import type { MouvementBancaire } from './banque';
import { cleDeLibelle } from './banque.regles';
import { ecrituresDeLaLigne, type Regroupement } from './banque.regroupements';
import type { CategorieDepense } from './depenses.categories';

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

const REPAS = /\b(?:restaurant|resto|bistrots?|bistro|brasserie|pizzeria|pizza|sushi|traiteur|boulangerie|cafe|creperie|cantine|burger|kebab|snack|trattoria|auberge)\b/;
const ASSURANCE = /\b(?:assurances?|assur|assureur|mutuelle|rc pro)\b/;
/** Ce que la banque écrit devant un paiement par carte : quelqu'un a vendu quelque chose. */
const CARTE = /^(?:cb|carte|achat|paiement cb|paiement par carte|paiement carte)\b/;
/* Des mots qui disent la catégorie. Ils PRÉREMPLISSENT le formulaire que
   l'utilisateur relit ; ils ne classent rien. */
const CATEGORIES: readonly (readonly [RegExp, CategorieDepense])[] = [
  [/\b(?:informatique|ordinateurs?|electronique|bureautique|fournitures?|papeterie|mobilier)\b/, 'Matériel'],
  [/\b(?:hebergement|hosting|cloud|domaine)\b/, 'Hébergement'],
  [/\b(?:logiciels?|software|licence|saas)\b/, 'Logiciels'],
  [/\b(?:sncf|trains?|taxi|vtc|metro|ratp|aerien|airlines?)\b/, 'Billet de transport'],
  [/\b(?:peages?|autoroutes?|parking|stationnement)\b/, 'Péage et parking'],
  [/\b(?:telecom|mobile|internet|fibre)\b/, 'Télécom'],
  [/\bcoworking\b/, 'Coworking'],
  [/\bformations?\b/, 'Formation']
];

/** La catégorie que le libellé laisse deviner, ou `null`. */
export const categorieDevinee = (libelle: string): CategorieDepense | null => {
  const mots = cleDeLibelle(libelle) ?? '';
  return CATEGORIES.find(([r]) => r.test(mots))?.[1] ?? null;
};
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
