import styles from './PasAnnee.module.css';

/**
 * « ‹ 2026 › » : l'année d'un écran, à côté de son titre. Les flèches
 * s'éteignent là où il n'y a rien. Une seule année proposable : pas de
 * commande qui ne commande rien.
 */
export function PasAnnee({ annees, valeur, onChange }: {
  readonly annees: readonly number[];
  readonly valeur: number;
  readonly onChange: (annee: number) => void;
}) {
  const rang = annees.indexOf(valeur);
  if (annees.length <= 1) return null;
  const aller = (pas: number) => { const a = annees[rang + pas]; if (a !== undefined) onChange(a); };
  return (
    <div className={styles.pas} role="group" aria-label="Année">
      <button type="button" aria-label="Année précédente" disabled={rang <= 0} onClick={() => aller(-1)}>‹</button>
      <output>{valeur}</output>
      <button type="button" aria-label="Année suivante" disabled={rang >= annees.length - 1} onClick={() => aller(1)}>›</button>
    </div>
  );
}
