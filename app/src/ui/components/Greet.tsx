import type { ReactNode } from 'react';
import { Info } from './Info';
import styles from './Greet.module.css';

/**
 * L'en-tête d'écran de la spec de design.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN TITRE QUI SITUE, PAS QUI NOMME
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les écrans portaient un `<h1>` nu — « Pilote », « Argent ». Le nom de
 * l'écran est déjà dans le rail : le répéter n'apprend rien. La spec y met autre chose — une phrase qui
 * dit ce qui attend, et un repère chiffré à droite.
 *
 * C'est ce qui fait la différence entre un écran qu'on ouvre et un écran qui
 * vous accueille : « quatre décisions t'attendent » se lit en une seconde,
 * là où quatre tuiles demandent d'être comparées.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE TITRE RESTE UN `H1`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un seul par page, en tête du contenu principal : c'est le repère qu'un
 * lecteur d'écran annonce à l'arrivée, et le point de saut du lien
 * d'évitement. Le sous-titre et le repère chiffré ne sont pas des titres et
 * n'en prennent pas le rôle.
 */
export function Greet(
  { titre, sousTitre, aide, pres, repere, actions, titreVariable = false }: {
    readonly titre: ReactNode;
    /** La phrase qui situe : ce qui attend, ce qui vient de changer. */
    readonly sousTitre?: ReactNode;
    /**
     * Ce que l'écran fait, replié derrière un « i » à droite du titre.
     *
     * Une phrase qui se relit chaque matin sans rien apprendre fatigue l'œil
     * et repousse le premier chiffre : au téléphone, elle prenait deux lignes.
     * Le `sousTitre` reste à ce qui change — une date, un compte.
     */
    readonly aide?: ReactNode;
    /**
     * Une commande posée à côté du titre, sur sa rangée : la maille de temps de
     * Factures. Dans `actions`, elle partait à l'autre bout de l'écran au
     * bureau et prenait une ligne à elle au téléphone.
     */
    readonly pres?: ReactNode;
    /** Le repère chiffré de droite — solde, période, total. Se lit, ne se clique pas. */
    readonly repere?: ReactNode;
    /**
     * Les commandes de l'écran : navigation de mois, ajout.
     *
     * Séparées du repère parce qu'elles ne sont pas de même nature — l'un
     * s'annonce comme du texte, les autres doivent être atteignables au
     * clavier et annoncées comme des commandes.
     */
    readonly actions?: ReactNode;
    /**
     * Le titre change de longueur après le premier rendu (la salutation du
     * Pilote gagne « — six choses à faire » quand « À faire » arrive).
     *
     * Le côté se range alors selon la LARGEUR seule, jamais selon le texte : à
     * 800 px, la salutation allongée poussait « Synthèse de l'année » à la
     * ligne et la page descendait de 52 px sous les yeux (CLS 0,24). Le texte
     * réserve une base assez large pour la salutation entière ; si elle ne
     * tient pas à côté du côté, le côté prend sa ligne dès le premier rendu.
     */
    readonly titreVariable?: boolean;
  }
) {
  return (
    <header className={styles.greet}>
      <div className={titreVariable ? `${styles.texte} ${styles.texteVariable}` : styles.texte}>
        {aide === undefined && pres === undefined ? <h1 className={styles.titre}>{titre}</h1> : (
          <div className={pres === undefined ? styles.ligneTitre : `${styles.ligneTitre} ${styles.avecCommande}`}>
            <h1 className={styles.titre}>{titre}</h1>
            {aide !== undefined && <Info libelle="À quoi sert cet écran">{aide}</Info>}
            {pres !== undefined && <div className={styles.pres}>{pres}</div>}
          </div>
        )}
        {sousTitre !== undefined && <p className={styles.sousTitre}>{sousTitre}</p>}
      </div>
      {(repere !== undefined || actions !== undefined) && (
        <div className={styles.cote}>
          {repere !== undefined && <p className={styles.repere}>{repere}</p>}
          {actions !== undefined && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
    </header>
  );
}
