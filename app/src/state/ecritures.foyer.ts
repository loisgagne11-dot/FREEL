import type { FoyerDeLAnnee } from './schema';
import { foyerSaisi } from './selecteurs.foyer';
import { ecrireFaits, useFaits } from './store';

/**
 * Répondre pour une année. `null` efface : « pas renseigné », jamais zéro.
 *
 * Les réponses d'avant, sans année, prennent celle qu'on corrige : sinon
 * corriger 2025 laisserait 2026 lire des réponses qui valent « pour toutes ».
 */
export function definirFoyerFiscal(annee: number, modification: Partial<Omit<FoyerDeLAnnee, 'annee'>>): void {
  const { faits } = useFaits.getState();
  if (faits.foyerAnnee === undefined || faits.foyerAnnee === annee) {
    ecrireFaits({ ...faits, ...modification, foyerAnnee: annee });
    return;
  }
  const autres = (faits.foyersParAnnee ?? []).filter((f) => f.annee !== annee);
  ecrireFaits({
    ...faits,
    foyersParAnnee: [...autres, { ...foyerSaisi(faits, annee), ...modification }].sort((a, b) => a.annee - b.annee)
  });
}
