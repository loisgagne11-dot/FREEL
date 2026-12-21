import type { PartImpot } from '../domain/calculs/banque';
import { type Euros, euros } from '../domain/types';
import type { Faits } from './schema';
import { etatPilote } from './selecteurs.pilote';

/**
 * De combien le dû baisse si ce virement comprend cette part d'impôt.
 *
 * « Ton dû baisse d'autant », disait la planche. Faux dès que des acomptes sont
 * payés : l'argent viré est celui qui les règle, et le dû les avait déjà
 * retranchés. Au jeu d'essai, 600 € virés ne changent rien et 1 000 € le baissent
 * de 400. Calculé, donc : le dû sans la part, moins le dû avec elle.
 */
export function baisseDuDu(faits: Faits, mouvementId: string, part: PartImpot, maintenant: Date = new Date()): Euros {
  const avec = (impot: PartImpot | null): number => etatPilote({
    ...faits,
    mouvementsBancaires: faits.mouvementsBancaires.map((m) =>
      (m.id === mouvementId ? { ...m, sansContrepartie: 'remuneration' as const, impot, rapprocheAvec: null, ignoree: false } : m))
  }, undefined, maintenant).tresorerie.provisions;
  return euros(Math.round((avec(null) - avec(part)) * 100) / 100);
}
