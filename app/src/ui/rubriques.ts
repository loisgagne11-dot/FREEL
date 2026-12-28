import { type CategorieDepense, nomDeCategorie } from '../domain/calculs/depenses.categories';
import { fournisseurDepuisLibelle } from '../state/selecteurs.achats.suivi';
import type { RubriqueDuMois } from '../state/selecteurs.releveDuMois';

/** Les rubriques du relevé, en mots et en couleurs (décision 64) : les mêmes dans le mois et dans « Changer de rubrique ». */
export type RubriqueNommee = RubriqueDuMois;

export const NOM_RUBRIQUE: Readonly<Record<RubriqueNommee, string>> = {
  rentree: 'Factures clients', remuneration: 'Rémunération', urssaf: 'URSSAF', impot: 'Impôt', tva: 'TVA', cfe: 'CFE',
  revient: 'Dépenses qui reviennent', ponctuelle: 'Autres dépenses', autre_compte: 'Mon autre compte pro',
  banque: 'Frais de banque, remboursements', interets: 'Intérêts de ton compte', hors: 'Rien à voir avec mon activité', a_verifier: 'À vérifier'
};

export const TEINTE_RUBRIQUE: Readonly<Record<RubriqueNommee, string>> = {
  rentree: 'var(--green)', remuneration: 'var(--green-lite)', urssaf: 'var(--c-urssaf)', impot: 'var(--c-impot)', tva: 'var(--c-tva)', cfe: 'var(--c-cfe)',
  revient: 'var(--c-revient)', ponctuelle: 'var(--c-depense)', autre_compte: 'var(--slate)', banque: 'var(--muted-2)', interets: 'var(--slate)', hors: 'var(--muted-2)', a_verifier: 'var(--amber)'
};

/** Les achats les plus courants d'un indépendant : proposés sur la question même (propriétaire, 23/12). */
export const EN_UN_CLIC: readonly CategorieDepense[] = ['Repas', 'Matériel', 'Logiciels'];

/** Ce que la réponse a fait, et ce que FREEL en retient. */
export function noteeEn(libelle: string, categorie: CategorieDepense | null): string {
  const chez = fournisseurDepuisLibelle(libelle);
  return `${categorie === null ? 'Notée dans tes achats' : `Notée en « ${nomDeCategorie(categorie)} »`}.`
    + `${categorie === null || chez === '' ? '' : ` Le prochain achat chez ${chez} s’y rangera seul.`} Sa facture s’ajoute quand tu l’as.`;
}
