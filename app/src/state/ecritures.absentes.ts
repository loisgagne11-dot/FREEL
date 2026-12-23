import { delierEcritures } from './liensDuReleve';
import { ecrireFaits, useFaits } from './store';

/** Retire d'un geste des dépenses que le relevé ne montre pas : une par une, il en fallait des dizaines. */
export function retirerDepenses(ids: ReadonlySet<string>): void {
  const actuel = useFaits.getState().faits;
  ecrireFaits({ ...actuel, depenses: actuel.depenses.filter((d) => !ids.has(d.id)), ...delierEcritures(actuel, ids) });
}
