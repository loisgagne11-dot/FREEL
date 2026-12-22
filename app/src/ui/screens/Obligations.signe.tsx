import type { ReactNode } from 'react';
import { type Pastille, SIGNE_EN_COURS, type Signe } from './Obligations.lecture';
import styles from './Obligations.module.css';

/**
 * ◐ dessiné, et non écrit : le caractère sortait de la pile de polices système
 * comme un « ‹ » de quatre pixels.
 */
export function SigneEnCours() {
  return (
    <svg className={styles.signeDessine} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <circle cx="6" cy="6" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6 1.25A4.75 4.75 0 0 0 6 10.75Z" fill="currentColor" />
    </svg>
  );
}

const SIGNES: Readonly<Record<Exclude<Signe, 'en_cours'>, string>> = {
  fait: '●', a_faire: '◇', en_retard: '▲', a_venir: '○', non_suivi: '?'
};

/** Le signe d'un état : une forme par état, la couleur ne le dit jamais seule. */
export function SigneDEtat({ signe }: { readonly signe: Signe }) {
  return signe === 'en_cours' ? <SigneEnCours /> : <span aria-hidden="true">{SIGNES[signe]}</span>;
}

/** Le signe d'une pastille tel qu'il s'affiche : dessiné pour « en cours », écrit sinon. */
export const signeAffiche = (p: Pastille): ReactNode =>
  (p.signe === SIGNE_EN_COURS ? <SigneEnCours /> : p.signe);
