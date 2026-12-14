import type { ReactNode } from 'react';
import { type Pastille, SIGNE_EN_COURS } from './Obligations.lecture';
import styles from './Obligations.module.css';

/**
 * Le signe d'« en cours », DESSINÉ — le même rond à moitié plein que sur la
 * frise, dans la pastille et dans la légende.
 *
 * Écrit, le caractère ◐ dépendait de la police : la pile système (décision 6)
 * ne le porte pas partout, et la capture du 29/11 le montrait réduit à un
 * « ‹ » de quatre pixels, dans la pastille comme dans la légende — un signe
 * qu'on ne lit pas ne distingue rien (règle 4). ●, ○, ◇ et ▲ se lisent dans
 * toutes les polices ; celui-ci se dessine, à la couleur du texte qu'il
 * accompagne.
 */
export function SigneEnCours() {
  return (
    <svg className={styles.signeDessine} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <circle cx="6" cy="6" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6 1.25A4.75 4.75 0 0 0 6 10.75Z" fill="currentColor" />
    </svg>
  );
}

/**
 * Le signe de « non suivi », dessiné lui aussi (ligne 258) : le ◌ écrit
 * tombait dans la même pile système que ◐, réduit à un point. Un rond en
 * pointillé, à la couleur du texte — celui de la frise (`.inconnu`).
 */
export function SigneNonSuivi() {
  return (
    <svg className={styles.signeDessine} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <circle cx="6" cy="6" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 1.75" />
    </svg>
  );
}

/** Le signe d'une pastille tel qu'il s'affiche : dessiné pour « en cours », écrit sinon. */
export const signeAffiche = (p: Pastille): ReactNode =>
  (p.signe === SIGNE_EN_COURS ? <SigneEnCours /> : p.signe);
