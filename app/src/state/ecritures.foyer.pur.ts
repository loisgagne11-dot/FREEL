import type { Faits, FoyerDeLAnnee } from './schema';
import { foyerSaisi } from './selecteurs.foyer';

/**
 * Répondre pour une année, sur des faits donnés : l'écriture du magasin et la
 * simulation d'un versement passent par ici, pour ne pas diverger.
 *
 * Les réponses d'avant, sans année, prennent celle qu'on corrige : sinon
 * corriger 2025 laisserait 2026 lire des réponses qui valent « pour toutes ».
 */
export function definirDansLeFoyer(faits: Faits, annee: number, modification: Partial<Omit<FoyerDeLAnnee, 'annee'>>): Faits {
  if (faits.foyerAnnee === undefined || faits.foyerAnnee === annee) return { ...faits, ...modification, foyerAnnee: annee };
  const autres = (faits.foyersParAnnee ?? []).filter((f) => f.annee !== annee);
  return {
    ...faits,
    foyersParAnnee: [...autres, { ...foyerSaisi(faits, annee), ...modification }].sort((a, b) => a.annee - b.annee)
  };
}
