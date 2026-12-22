import styles from './PasDAnnee.module.css';

/**
 * « ‹ 2026 › », à côté du titre : l'année que l'écran raconte.
 *
 * Les flèches vont à l'année voisine DU DOSSIER et s'éteignent là où il n'y a
 * plus rien. Une année tenue par un autre écran peut être hors du dossier :
 * elle s'affiche, et les flèches ramènent dedans.
 */
export function PasDAnnee({ annee, annees, onAnnee }: {
  readonly annee: number;
  readonly annees: readonly number[];
  readonly onAnnee: (annee: number) => void;
}) {
  const avant = Math.max(...annees.filter((a) => a < annee));
  const apres = Math.min(...annees.filter((a) => a > annee));
  return (
    <span className={styles.pas} role="group" aria-label="Année">
      <button type="button" aria-label="Année précédente" disabled={!Number.isFinite(avant)}
        onClick={() => onAnnee(avant)}>‹</button>
      <output>{annee}</output>
      <button type="button" aria-label="Année suivante" disabled={!Number.isFinite(apres)}
        onClick={() => onAnnee(apres)}>›</button>
    </span>
  );
}
