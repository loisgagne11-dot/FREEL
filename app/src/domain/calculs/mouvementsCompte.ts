import type { DateISO, Euros } from '../types';

/**
 * Un mouvement du compte saisi À LA MAIN : ce qu'aucune facture, aucune
 * dépense ni aucune échéance ne porte, mais qui a bien bougé le solde — des
 * frais de tenue de compte, des intérêts, un versement à soi.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE LISTE À PART, PAS `mouvementsBancaires`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ranger ces saisies dans le relevé importé paraissait gratuit — rien à
 * migrer — et faussait trois choses : un frais daté AVANT la date du solde de
 * départ y aurait été compté une seconde fois (le relevé ne se filtre pas par
 * date : il est présumé postérieur) ; une seule saisie aurait fait croire à un
 * relevé importé (`soldeEstSuivi`, la provenance « rapproché », le libellé
 * « avant le premier mouvement importé ») ; et la NATURE — frais, intérêts —
 * se serait perdue dans un libellé qu'on ne relit pas.
 *
 * Ces mouvements ne touchent QUE le solde. Un intérêt créditeur n'est pas une
 * recette BNC ni une assiette de cotisations ; en micro, les frais bancaires ne
 * changent pas la base. Les compter ailleurs que dans le solde ferait payer
 * des cotisations sur des intérêts.
 */
export type NatureMouvementCompte = 'frais' | 'interets' | 'versementASoi' | 'autre';

export interface MouvementDuCompte {
  readonly id: string;
  readonly date: DateISO;
  /** Signé : négatif au débit, positif au crédit. */
  readonly montant: Euros;
  readonly nature: NatureMouvementCompte;
  readonly libelle: string;
}

export const NATURES_MOUVEMENT_COMPTE: readonly NatureMouvementCompte[] = [
  'frais', 'interets', 'versementASoi', 'autre'
];

export const LIBELLE_NATURE_MOUVEMENT: Readonly<Record<NatureMouvementCompte, string>> = {
  frais: 'Frais bancaires',
  interets: 'Intérêts gagnés',
  versementASoi: 'Versement à moi',
  autre: 'Autre'
};

/**
 * Le montant tel qu'il s'écrit dans les faits, depuis ce que tape l'utilisateur.
 *
 * La nature dit le sens : des frais et un versement SORTENT du compte, des
 * intérêts y ENTRENT. Demander un signe à la saisie faisait écrire « 12 » pour
 * des frais, et le solde montait. Seul `autre` garde le signe tapé.
 */
export function montantSigne(nature: NatureMouvementCompte, saisi: number): number {
  const absolu = Math.abs(saisi);
  if (nature === 'frais' || nature === 'versementASoi') return -absolu;
  if (nature === 'interets') return absolu;
  return saisi;
}
