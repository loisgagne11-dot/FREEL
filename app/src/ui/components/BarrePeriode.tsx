import type { ReactNode } from 'react';
import type { Granularite, Periode } from '../../domain/calculs/periode';
import styles from './BarrePeriode.module.css';

const CHOIX: readonly { readonly id: Granularite; readonly libelle: string; readonly court?: string }[] = [
  { id: 'mois', libelle: 'Mois' },
  { id: 'trimestre', libelle: 'Trimestre', court: 'Trim.' },
  { id: 'annee', libelle: 'Année' },
  { id: 'tout', libelle: 'Tout' }
];

/**
 * La barre de période — `PeriodBar` de la spec de design.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * QUATRE MAILLES PARCE QU'ON DÉCLARE DANS TROIS D'ENTRE ELLES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le mois, le trimestre et l'année ne sont pas des commodités de tri : ce sont
 * les mailles dans lesquelles on déclare. Pouvoir lire ses dépenses dans la
 * maille de la déclaration qu'on prépare évite de recomposer un total à la
 * main — l'opération où l'on se trompe.
 *
 * « Tout » est la quatrième, et elle a une fonction précise : une dépense sans
 * date de paiement n'appartient à aucune période bornée, et c'est là qu'on la
 * retrouve pour la corriger.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES FLÈCHES DISPARAISSENT SUR « TOUT »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Naviguer dans un ensemble qui contient déjà tout ne mène nulle part. Une
 * flèche inerte apprend que les flèches ne servent parfois à rien, et on
 * cesse de les essayer là où elles marchent.
 */
export function BarrePeriode(
  { periode, onGranularite, onDecaler, droite }: {
    readonly periode: Periode;
    readonly onGranularite: (g: Granularite) => void;
    readonly onDecaler: (pas: number) => void;
    /** Un second filtre de l'écran (le compte), à droite de la barre — comme dans le handoff. */
    readonly droite?: ReactNode;
  }
) {
  return (
    <div className={styles.barre}>
      <SegmentsPeriode granularite={periode.granularite} onGranularite={onGranularite} />
      <NavigationPeriode periode={periode} onDecaler={onDecaler} />
      {droite}
    </div>
  );
}

/**
 * Les quatre mailles, seules : Factures les pose à côté de son titre, et garde
 * la navigation dans la carte qu'elle déplace (lot 95).
 */
export function SegmentsPeriode(
  { granularite, onGranularite, serre = false }: {
    readonly granularite: Granularite;
    readonly onGranularite: (g: Granularite) => void;
    /** À côté d'un titre : au téléphone, « Trim. », et des segments plus étroits. */
    readonly serre?: boolean;
  }
) {
  return (
    <div className={`${styles.segments} ${serre ? styles.serre : ''}`} role="group" aria-label="Granularité de la période">
      {CHOIX.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`${styles.segment} ${granularite === c.id ? styles.actif : ''}`}
          aria-pressed={granularite === c.id}
          {...(serre && c.court !== undefined ? { 'aria-label': c.libelle } : {})}
          onClick={() => onGranularite(c.id)}
        >
          {serre && c.court !== undefined
            ? <><span className={styles.long}>{c.libelle}</span><span className={styles.court}>{c.court}</span></>
            : c.libelle}
        </button>
      ))}
    </div>
  );
}

/** Les flèches et la période qu'elles déplacent. Rien sur « Tout ». */
export function NavigationPeriode(
  { periode, onDecaler, discrete = false }: {
    readonly periode: Periode;
    readonly onDecaler: (pas: number) => void;
    /** Sans cadre autour des flèches au téléphone : sur la rangée d'un titre, la place manque. */
    readonly discrete?: boolean;
  }
) {
  /* Elle se taisait sur Achats quand la barre du haut portait le mois, pour ne
     pas montrer deux paires de flèches qui déplaçaient deux périodes. La barre
     du haut n'en porte plus (lot 51) : ses flèches sont les seules, partout. */
  if (periode.granularite === 'tout') return null;
  return (
    <div className={`${styles.navigation} ${discrete ? styles.discrete : ''}`}>
      <button
        type="button"
        className={styles.pas}
        onClick={() => onDecaler(-1)}
        aria-label="Période précédente"
      >
        <span aria-hidden="true">‹</span>
      </button>
      {/* Annoncé à chaque changement : sans cela, les flèches déplacent une
          vue dont on n'entend jamais l'état. */}
      <span className={styles.courante} role="status">{periode.libelle}</span>
      <button
        type="button"
        className={styles.pas}
        onClick={() => onDecaler(1)}
        aria-label="Période suivante"
      >
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
