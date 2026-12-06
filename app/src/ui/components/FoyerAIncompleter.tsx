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

/**
 * L'ALERTE DU DISPONIBLE, foyer incomplet au barème (décision du propriétaire,
 * 6/12 : « autant mettre l'info en alerte pour amener à compléter l'info
 * manquante »). Une mention « ◇ sans ton impôt » laissait lire le disponible
 * comme un compte juste : il est surévalué de tout l'impôt de l'année, et le
 * geste qui le corrige est à un clic. L'alerte dit le sens de l'erreur — trop
 * haut, jamais trop bas —, ce qui manque, et mène au formulaire.
 */
export function AlerteFoyerIncomplet({ manquants }: { readonly manquants: readonly string[] }) {
  return (
    <p className={styles.alerte} role="note">
      <strong>▲ Ton disponible est surévalué</strong>&nbsp;: ton impôt sur le revenu n’y est pas
      retranché, faute de foyer fiscal complet
      {manquants.length > 0 && <> (manque&nbsp;: {manquants.join(', ')})</>}.{' '}
      <a className={styles.lien} href="#/reglages/impot">Compléter ton foyer fiscal</a>
    </p>
  );
}
