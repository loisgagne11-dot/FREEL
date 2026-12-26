import type { DateISO, Euros } from '../domain/types';
import { euros } from '../domain/types';
import { verificationDuSolde } from './selecteurs.reglages';
import { ecrireFaits, useFaits } from './store';

/** Le solde lu sur la banque, au soir de la dernière ligne du relevé (schéma 53). */
export function constaterSolde(le: DateISO, montant: Euros): void {
  const { faits } = useFaits.getState();
  ecrireFaits({ ...faits, soldeConstate: { le, montant } });
}

/** Pour corriger un chiffre mal recopié : la question se repose. */
export function oublierSoldeConstate(): void {
  const { faits } = useFaits.getState();
  ecrireFaits({ ...faits, soldeConstate: null });
}

/**
 * « Partir du solde de ma banque » : l'écart passe dans le solde de départ.
 * Aucune facture ni dépense ne bouge. Une écriture « d'ajustement » aurait
 * inventé un mouvement que la banque n'a jamais vu.
 */
export function partirDuSoldeDeLaBanque(): void {
  const { faits } = useFaits.getState();
  const v = verificationDuSolde(faits);
  if (v === null || v.etat !== 'ecart') return;
  ecrireFaits({ ...faits, soldeInitial: euros(Math.round((faits.soldeInitial - v.ecart) * 100) / 100) });
}
