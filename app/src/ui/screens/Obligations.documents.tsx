import type { DateISO } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { AvecInfo } from '../components/Intitule';
import { PiecesAFournir } from './Obligations.pieces';
import styles from './Obligations.module.css';

export type Registre = 'livre' | 'des' | 'tva';

/** À quoi chacun sert, à côté de son nom : le sigle « DES » ne disait rien. */
const REGISTRES: readonly (readonly [Registre, string, string])[] = [
  ['livre', 'Livre des recettes', 'chaque encaissement'],
  ['tva', 'Déclaration de TVA', 'lignes à recopier'],
  ['des', 'Déclaration européenne de services', 'ventes dans l’Union']
];

/**
 * « Documents » : ce qu'un client te demande, ce qu'un contrôle te demande.
 * Les deux étaient derrière deux portes en pied de page : il fallait les ouvrir
 * pour savoir ce qu'il y manquait.
 */
export function DocumentsObligations({ faits, aujourdhui, onRegistre }: {
  readonly faits: Faits; readonly aujourdhui: DateISO; readonly onRegistre: (r: Registre) => void;
}) {
  return (
    <div className={styles.documents}>
      <section className={styles.carte} aria-labelledby="titre-pieces">
        <AvecInfo libelle="À quoi servent ces pièces"
          info="Ce qu’un client ou un intermédiaire te demande avant de signer. Il veut une attestation de vigilance de moins de six mois. L’avis SIRENE n’a pas de durée de validité.">
          <h2 id="titre-pieces" className={styles.titreCarte}>Pièces pour tes clients</h2>
        </AvecInfo>
        <PiecesAFournir faits={faits} aujourdhui={aujourdhui} />
      </section>
      <section className={styles.carte} aria-labelledby="titre-registres">
        <AvecInfo libelle="D’où viennent ces registres"
          info="Tenus par FREEL à partir de tes factures et de tes achats. À présenter en cas de contrôle.">
          <h2 id="titre-registres" className={styles.titreCarte}>Registres, en cas de contrôle</h2>
        </AvecInfo>
        <ul className={styles.pieces}>
          {REGISTRES.map(([r, nom, usage]) => (
            <li key={r} className={styles.piece}>
              <button type="button" className={styles.pieceBouton} onClick={() => onRegistre(r)}>
                <span className={styles.pieceNom}>{nom}</span>
                <span className={styles.pieceDate}>{usage}</span>
                <span className={styles.fleche} aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
