import type { EcartNormal } from './schema';
import { ecrireFaits, useFaits } from './store';

/** « C'est normal » : l'alerte se tait tant que l'écart reste de ce montant. */
export function accepterEcart(ecart: EcartNormal): void {
  const { faits } = useFaits.getState();
  ecrireFaits({ ...faits, ecartsNormaux: [...(faits.ecartsNormaux ?? []).filter((e) => e.cle !== ecart.cle), ecart] });
}

/** Le geste inverse : dit par erreur, il cacherait l'argent à réclamer pour toujours. */
export function signalerDeNouveau(cle: string): void {
  const { faits } = useFaits.getState();
  ecrireFaits({ ...faits, ecartsNormaux: (faits.ecartsNormaux ?? []).filter((e) => e.cle !== cle) });
}
