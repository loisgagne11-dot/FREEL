import { type DateISO, euros } from '../domain/types';
import {
  type MouvementDuCompte, type NatureMouvementCompte, montantSigne
} from '../domain/calculs/mouvementsCompte';
import { ecrireFaits, useFaits } from './store';

/**
 * Les écritures des mouvements du compte saisis à la main (schéma 30), chargées
 * à la demande par le volet de la Trésorerie.
 *
 * Le montant se saisit en valeur ABSOLUE et le sens vient de la nature
 * (`montantSigne`) : demander un signe faisait écrire « 12 » pour des frais, et
 * le solde montait. Un montant nul n'est pas un mouvement : rien n'est écrit.
 */
export function ajouterMouvementDuCompte(saisie: {
  readonly date: DateISO;
  readonly montant: number;
  readonly nature: NatureMouvementCompte;
  readonly libelle: string;
}): string | null {
  if (!Number.isFinite(saisie.montant) || saisie.montant === 0) return null;
  const actuel = useFaits.getState().faits;
  const id = `compte-${saisie.date}-${Date.now().toString(36)}-${actuel.mouvementsDuCompte.length}`;
  const mouvement: MouvementDuCompte = {
    id, date: saisie.date, nature: saisie.nature,
    montant: euros(montantSigne(saisie.nature, saisie.montant)),
    libelle: saisie.libelle.trim()
  };
  ecrireFaits({ ...actuel, mouvementsDuCompte: [...actuel.mouvementsDuCompte, mouvement] });
  return id;
}

export function supprimerMouvementDuCompte(id: string): void {
  const actuel = useFaits.getState().faits;
  ecrireFaits({
    ...actuel,
    mouvementsDuCompte: actuel.mouvementsDuCompte.filter((m) => m.id !== id),
    // Une ligne de relevé rapprochée à la saisie supprimée ne doit pas rester
    // « rapprochée » à rien : elle sortirait du solde ET de la file à traiter,
    // et l'argent disparaîtrait (même règle que `supprimerDepense`).
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) =>
      (m.rapprocheAvec === id ? { ...m, rapprocheAvec: null } : m))
  });
}

/**
 * Remplace une saisie à la main par la ligne du relevé qui porte le même
 * versement : la saisie part, la ligne est nommée « rémunération ».
 *
 * UNE seule écriture, pas `marquerSansContrepartie` puis
 * `supprimerMouvementDuCompte` : entre les deux, le versement compterait deux
 * fois — dans le versé et dans le solde calculé —, et c'est cet état
 * intermédiaire qui serait persisté si l'onglet se fermait. La ligne du relevé
 * est gardée plutôt que la saisie : elle est le fait de la banque, la saisie
 * n'en était que l'annonce.
 */
export function remplacerSaisieParLeReleve(saisieId: string, mouvementId: string): void {
  const actuel = useFaits.getState().faits;
  ecrireFaits({
    ...actuel,
    mouvementsDuCompte: actuel.mouvementsDuCompte.filter((m) => m.id !== saisieId),
    mouvementsBancaires: actuel.mouvementsBancaires.map((m) => {
      if (m.id === mouvementId) return { ...m, sansContrepartie: 'remuneration' as const, impot: null, rapprocheAvec: null, ignoree: false };
      // Même règle que `supprimerMouvementDuCompte` : rien ne reste rapproché à une saisie disparue.
      return m.rapprocheAvec === saisieId ? { ...m, rapprocheAvec: null } : m;
    })
  });
}
