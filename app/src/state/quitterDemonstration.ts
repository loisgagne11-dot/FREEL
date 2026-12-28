import { estLeJeuDeDemonstration } from '../domain/calculs/demonstration';
import { lireSession, type StockageLocal } from '../infra/session';
import { ecrireBase } from '../infra/synchro.appareil';
import { publierEtatSynchro } from '../infra/synchro.etat';
import { dossierVide } from './dossierVide';
import { type Faits, faitsVides } from './schema';
import { instantaneAvantRemplacement, useFaits } from './store';

/** Où l'on retombe : son compte, ce qu'on avait mis de côté, ou l'écran de connexion. */
export type ApresDemonstration = '#/reglages/compte' | '#/reglages/donnees' | '#/pilote';

/** Un vrai dossier attend-il dans « Revenir à l'état d'avant » ? */
function vraiDossierDeCote(): boolean {
  try {
    const brut = JSON.parse(instantaneAvantRemplacement()?.brut ?? 'null') as Faits | null;
    return brut !== null && !dossierVide(brut) && !estLeJeuDeDemonstration(brut.entreprise);
  } catch {
    return false;
  }
}

/**
 * Retire la démonstration, et dit où aller ensuite (lot 137).
 *
 * Le bandeau menait à Réglages › Données, où il fallait deviner que « Repartir
 * de zéro » était la sortie : quelqu'un venu essayer FREEL restait dans la
 * démonstration, ou y saisissait ses vraies factures.
 *
 * Un appareil CONNECTÉ oublie sa dernière synchronisation avant de se vider.
 * Sans cela, la règle lisait « cet appareil a été vidé » et demandait s'il
 * fallait effacer le compte ; sans base, l'écran du compte recharge le
 * dossier de lui-même, comme sur un appareil neuf.
 */
export async function quitterDemonstration(
  local: StockageLocal
): Promise<{ readonly refus: string } | { readonly vers: ApresDemonstration }> {
  const connecte = lireSession(local) !== null;
  const vers = connecte ? '#/reglages/compte' : vraiDossierDeCote() ? '#/reglages/donnees' : '#/pilote';
  if (connecte) {
    ecrireBase(local, null);
    publierEtatSynchro({ phase: 'inactif' });
  }
  const refus = await useFaits.getState().adopterFaitsDistants(faitsVides());
  return refus === null ? { vers } : { refus };
}
