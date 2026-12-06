import styles from './FoyerAIncompleter.module.css';

/**
 * À la place de « Tu peux te verser », tant que le foyer fiscal est incomplet
 * au barème (décision du propriétaire, 6/12) : rien de faux ne s'affiche, et
 * le lien mène au formulaire. Sans elle, le versable comptait l'impôt pour zéro.
 */
export function FoyerAIncompleter({ manquants }: { readonly manquants: readonly string[] }) {
  return (
    <a className={styles.lien} href="#/reglages/impot" title={`À compléter : ${manquants.join(', ')}`}>
      ◇ À compléter&nbsp;: ton foyer fiscal
    </a>
  );
}
