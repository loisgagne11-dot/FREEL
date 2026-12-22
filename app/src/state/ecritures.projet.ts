import { type ProjetImmobilier, PROJET_MONTANT_MAX } from '../domain/calculs/financement';
import { ecrireFaits, useFaits } from './store';

/**
 * L'écriture du projet immobilier (Synthèse › Emprunter), chargée avec son
 * onglet et jamais au premier rendu.
 *
 * Bornée comme la relecture d'un fichier : un prix à treize chiffres tapé par
 * erreur s'enregistrait, et la sauvegarde du dossier entier était ensuite
 * refusée à la restauration.
 */
const POURCENTS: ReadonlySet<string> = new Set(['notairePourcent', 'tauxPourcent']);

export function modifierLeProjet(p: Partial<ProjetImmobilier>): void {
  const borne = Object.fromEntries(Object.entries(p).map(([k, v]) =>
    [k, typeof v === 'number' ? Math.min(v, POURCENTS.has(k) ? 100 : PROJET_MONTANT_MAX) : v])) as Partial<ProjetImmobilier>;
  const actuel = useFaits.getState().faits;
  ecrireFaits({ ...actuel, projetImmobilier: { ...actuel.projetImmobilier, ...borne } });
}
