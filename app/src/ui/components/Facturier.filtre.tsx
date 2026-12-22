import type { ReactNode } from 'react';
import { type FiltreFactures, AUCUN_FILTRE } from '../../domain/calculs/partiesDesFactures';
import type { Euros } from '../../domain/types';
import { eur } from '../format';
import { type ProprietesFiltre, missionsUtiles, nomMission } from './Facturier.parties';
import { Montant } from './Montant';
import styles from './Facturier.parties.module.css';

/**
 * Les choix au téléphone : chaque client et ses missions, avec leur montant.
 * Chargé au toucher de l'icône : le bureau, qui a ses deux listes, s'en passe.
 */
export function PanneauFiltre({ choix, missions, filtre, onFiltre, total }: ProprietesFiltre & { readonly total: Euros }) {
  const ligne = (nom: string, montant: number, f: FiltreFactures, sous = false): ReactNode => {
    const actif = f.client === filtre.client && f.mission === filtre.mission;
    return (
      <li key={`${f.client ?? ''}·${f.mission ?? ''}`}>
        <button type="button" className={sous ? styles.sousChoix : undefined} aria-pressed={actif} onClick={() => onFiltre(f)}>
          <span>{nom}{actif && <span aria-hidden="true"> ✓</span>}</span>
          <Montant>{eur(montant)}</Montant>
        </button>
      </li>
    );
  };
  return (
    <ul className={styles.panneauFiltre} aria-label="Clients et missions">
      {ligne('Tous les clients', total, AUCUN_FILTRE)}
      {choix.flatMap((c) => [
        ligne(c.nom, c.montant, { client: c.cle, mission: null }),
        ...missionsUtiles(c).map((m) => ligne(nomMission(m.id, missions), m.montant, { client: c.cle, mission: m.id }, true))
      ])}
    </ul>
  );
}
