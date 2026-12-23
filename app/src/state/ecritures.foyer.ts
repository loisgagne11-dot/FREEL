import type { FoyerDeLAnnee, PlafondPer } from './schema';
import { definirDansLeFoyer } from './ecritures.foyer.pur';
import { ecrireFaits, useFaits } from './store';

/** Répondre pour une année. `null` efface : « pas renseigné », jamais zéro. */
export function definirFoyerFiscal(annee: number, modification: Partial<Omit<FoyerDeLAnnee, 'annee'>>): void {
  ecrireFaits(definirDansLeFoyer(useFaits.getState().faits, annee, modification));
}

/** Recopier le plafond d'épargne retraite d'un avis. Tout vidé, l'année redevient « pas renseignée ». */
export function definirPlafondPer(plafond: PlafondPer): void {
  const { faits } = useFaits.getState();
  const autres = (faits.plafondsPer ?? []).filter((p) => p.annee !== plafond.annee);
  const vide = plafond.deLAnnee === null && plafond.nonUtilises.length === 0;
  ecrireFaits({ ...faits, plafondsPer: vide ? autres : [...autres, plafond].sort((a, b) => a.annee - b.annee) });
}
