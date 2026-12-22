import type { ReactNode } from 'react';
import { eur } from '../format';
import { Montant } from './Montant';
import styles from './JaugeFrais.module.css';

/** L'abattement forfaitaire du micro-BNC (CGI art. 102 ter) : 34 % des recettes. */
export const ABATTEMENT_BNC = 0.34;

/**
 * La jauge du poids des frais : de 0 à 34 % des recettes, les frais en plein,
 * l'équilibre en trait (lot 43, reprise sur Achats au lot 43 bis).
 *
 * Une seule jauge pour les deux écrans : deux dessins du même chiffre
 * finiraient par ne pas placer l'équilibre au même endroit.
 *
 * `equilibre` : les frais au-delà desquels le réel l'emporte, calculés par le
 * comparateur ; `null` quand le réel ne l'emporte jamais ou que le calcul
 * s'abstient — la jauge garde alors ses bornes, sans trait.
 */
export function JaugeFrais({ libelle, recettes, frais, equilibre, className }: {
  /** Absent quand le titre de la carte le dit déjà (Achats, lot 102). */
  readonly libelle?: ReactNode;
  readonly recettes: number;
  readonly frais: number;
  readonly equilibre: number | null;
  readonly className?: string;
}) {
  // L'échelle s'arrête à 34 % — ou plus loin si l'équilibre ou les frais y
  // sont : un repère hors de la barre ne se lirait plus.
  const borne = Math.max(ABATTEMENT_BNC, frais / recettes, equilibre === null ? 0 : equilibre / recettes);
  const position = (montant: number): string => `${Math.min(100, (montant / recettes / borne) * 100)}%`;
  return (
    <div className={`${styles.jauge} ${className ?? ''}`}>
      {libelle !== undefined && <span className={styles.libelle}>{libelle}</span>}
      <div className={styles.barre} aria-hidden="true">
        <div className={styles.plein} style={{ width: position(frais) }} />
        {equilibre !== null && <div className={styles.repere} style={{ left: position(equilibre) }} />}
      </div>
      <div className={styles.axe} aria-hidden="true">
        <span>0</span>
        {/* Au téléphone, l'axe se réduit à ses bornes : l'équilibre est dans la phrase. */}
        {equilibre !== null && <span className={styles.axeEquilibre}>équilibre <Montant>{eur(equilibre)}</Montant></span>}
        <span>34&nbsp;% · <Montant>{eur(Math.round(recettes * ABATTEMENT_BNC))}</Montant></span>
      </div>
    </div>
  );
}
