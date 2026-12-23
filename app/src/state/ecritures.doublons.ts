import type { Depense } from './schema';
import { type SerieDeDoublons, doublonsDeDepenses } from './selecteurs.doublons';
import { ecrireFaits, useFaits } from './store';

/**
 * Supprime d'un geste les dépenses en trop d'une série, et rend ce qui a été
 * retiré : « Annuler » les remet telles quelles.
 *
 * La série est RELUE ici, pas reprise de l'écran : reliée au relevé entre
 * l'affichage et le clic (un import, une synchronisation), une dépense n'est
 * plus un doublon, et l'effacer aurait délié une ligne de banque.
 */
export function supprimerDoublons(cle: SerieDeDoublons['cle'], garderUne: boolean): readonly Depense[] {
  const { faits } = useFaits.getState();
  const serie = doublonsDeDepenses(faits).find((s) => s.cle === cle);
  if (serie === undefined) return [];
  const retirees = serie.supprimables.slice(garderUne && serie.prouvees === 0 ? 1 : 0);
  const ids = new Set(retirees.map((d) => d.id));
  ecrireFaits({ ...faits, depenses: faits.depenses.filter((d) => !ids.has(d.id)) });
  return retirees;
}

export function retablirDepenses(retirees: readonly Depense[]): void {
  const { faits } = useFaits.getState();
  const la = new Set(faits.depenses.map((d) => d.id));
  ecrireFaits({ ...faits, depenses: [...faits.depenses, ...retirees.filter((d) => !la.has(d.id))] });
}

/** « Ce ne sont pas des doublons » : deux cafés le même jour. La réponse se garde, sinon la question reviendrait. */
export function ecarterDoublons(cle: SerieDeDoublons['cle']): void {
  const { faits } = useFaits.getState();
  ecrireFaits({ ...faits, pasDesDoublons: [...new Set([...(faits.pasDesDoublons ?? []), cle])] });
}
