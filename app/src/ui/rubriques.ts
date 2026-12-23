import type { RubriqueDuMois } from '../state/selecteurs.releveDuMois';

/** Les rubriques du relevé, en mots et en couleurs (décision 64) : les mêmes dans le mois et dans « Changer de rubrique ». */
export type RubriqueNommee = RubriqueDuMois;

export const NOM_RUBRIQUE: Readonly<Record<RubriqueNommee, string>> = {
  rentree: 'Factures clients', remuneration: 'Rémunération', urssaf: 'URSSAF', impot: 'Impôt', tva: 'TVA', cfe: 'CFE',
  revient: 'Dépenses qui reviennent', ponctuelle: 'Autres dépenses', autre_compte: 'Mon autre compte pro',
  banque: 'Frais de banque, remboursements', hors: 'Rien à voir avec mon activité', a_verifier: 'À vérifier'
};

export const TEINTE_RUBRIQUE: Readonly<Record<RubriqueNommee, string>> = {
  rentree: 'var(--green)', remuneration: 'var(--green-lite)', urssaf: 'var(--c-urssaf)', impot: 'var(--c-impot)', tva: 'var(--c-tva)', cfe: 'var(--c-cfe)',
  revient: 'var(--c-revient)', ponctuelle: 'var(--c-depense)', autre_compte: 'var(--slate)', banque: 'var(--muted-2)', hors: 'var(--muted-2)', a_verifier: 'var(--amber)'
};
