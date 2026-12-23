import type { AvisImpot } from './schema';
import { ecrireFaits, useFaits } from './store';

/** Un avis par année de revenus : le recopier à nouveau le remplace. */
export function noterAvisImpot(avis: AvisImpot): void {
  const { faits } = useFaits.getState();
  const autres = (faits.avisImpot ?? []).filter((a) => a.annee !== avis.annee);
  ecrireFaits({ ...faits, avisImpot: [...autres, avis].sort((a, b) => a.annee - b.annee) });
}
