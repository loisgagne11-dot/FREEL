import { type ReactNode, useId, useState } from 'react';
import styles from './Activite.clients.module.css';

/* Partagés par la fiche et l'année : deux plis dessinés à part ne se ressembleraient bientôt plus. */

export function Partie({ titre, sous, valeur, ouverte = false, children }: {
  readonly titre: string;
  readonly sous: ReactNode;
  readonly valeur: ReactNode;
  readonly ouverte?: boolean;
  readonly children: ReactNode;
}) {
  const [depliee, setDepliee] = useState(ouverte);
  const id = useId();
  return (
    <section>
      <h3 className={styles.titrePli}>
        <button type="button" className={styles.rangee} aria-expanded={depliee} aria-controls={id}
          onClick={() => setDepliee(!depliee)}>
          <span><strong>{titre}</strong>{sous !== null && <small>{sous}</small>}</span>
          {valeur ?? <span />}
          <Chevron ouvert={depliee} />
        </button>
      </h3>
      <div id={id} className={styles.contenuPli} hidden={!depliee}>{children}</div>
    </section>
  );
}

export function Chevron({ ouvert }: { readonly ouvert: boolean }) {
  return (
    <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d={ouvert ? 'M3 10l5-5 5 5' : 'M3 6l5 5 5-5'} />
    </svg>
  );
}
