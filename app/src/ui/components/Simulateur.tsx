import type { ReactNode } from 'react';
import styles from './Simulateur.module.css';

/**
 * Le gabarit commun des trois simulateurs (versement libératoire, CFE, impôt).
 *
 * Avant le lot 55, la saisie était en haut de chaque carte et le résultat
 * plusieurs écrans plus bas : on changeait un chiffre sans voir ce qu'il
 * faisait. Au bureau, la saisie est maintenant à gauche et le résultat à
 * droite, collant ; au téléphone, un bandeau collant porte le chiffre qui
 * compte pendant qu'on saisit, le détail restant sous la saisie.
 *
 * Un seul gabarit pour les trois : trois mises en page propres à chaque carte
 * se seraient écartées dès la deuxième retouche, et l'utilisateur aurait dû
 * réapprendre où lire le résultat à chaque simulateur.
 *
 * Le bandeau est décoratif pour les lecteurs d'écran (`aria-hidden`) : il
 * répète un chiffre que le résultat porte déjà, et le lire deux fois serait du
 * bruit. Absent tant qu'il n'y a pas de résultat — un bandeau qui afficherait
 * « 0 € » avant toute saisie dirait que l'impôt est nul.
 */
export interface BandeauSimulateur {
  readonly libelle: string;
  readonly valeur: string;
}

export function Simulateur({ idTitre, titre, intro, saisie, resultat, bandeau, className }: {
  readonly idTitre: string;
  readonly titre: ReactNode;
  /** Ce qui précède les deux colonnes : une date limite, un régime. */
  readonly intro?: ReactNode;
  /** Absente (régime sans rien à saisir) : le résultat prend toute la largeur. */
  readonly saisie: ReactNode | null;
  readonly resultat: ReactNode;
  readonly bandeau?: BandeauSimulateur | null;
  readonly className?: string;
}) {
  return (
    <section className={`${styles.simulateur} ${className ?? ''}`} aria-labelledby={idTitre}>
      {bandeau != null && (
        /* Le texte est posé par CSS (`attr()`), pas dans le DOM : le résultat
           porte déjà ce chiffre, et un second exemplaire dans l'arbre
           ferait lire — et trouver — deux fois le même montant. La marque
           `data-montant` suffit à le flouter en mode confidentialité. */
        <div className={styles.bandeau} aria-hidden="true" data-bandeau-simulateur="">
          <span className={styles.bandeauLibelle} data-texte={bandeau.libelle} />
          <b className={styles.bandeauValeur} data-montant="" data-texte={bandeau.valeur} />
        </div>
      )}
      <h2 id={idTitre} className={styles.titre}>{titre}</h2>
      {intro}
      <div className={`${styles.colonnes} ${saisie === null ? styles.seule : ''}`}>
        {saisie !== null && <div className={styles.saisie}>{saisie}</div>}
        <aside className={styles.resultat} aria-label="Résultat">{resultat}</aside>
      </div>
    </section>
  );
}
