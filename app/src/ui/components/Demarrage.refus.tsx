import type { ReactNode } from 'react';
import { Etape, Fiche, Question } from './Demarrage.pieces';
import styles from './Demarrage.module.css';

/** Société ou régime réel : dit tout de suite, plutôt que des chiffres faux ensuite. */
export function NonCalculable({ titre, lignes = [], action, onAction, onDemonstration, children }: {
  readonly titre: string;
  readonly lignes?: readonly (readonly [string, ReactNode])[];
  readonly action: string;
  readonly onAction: () => void;
  readonly onDemonstration: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Etape action={action} onValider={onAction} second={{ libelle: 'Voir la démonstration', onClic: onDemonstration }}>
      <Question titre={titre} />
      {lignes.length > 0 && <Fiche lignes={lignes} />}
      <p className={styles.sous}>{children}</p>
    </Etape>
  );
}
