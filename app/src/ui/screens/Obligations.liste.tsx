import type { DateISO } from '../../domain/types';
import type { Obligation } from '../../domain/calculs/obligations';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { type Signe, etatDeLigne, montantLisible, nomCourt, signeDe } from './Obligations.lecture';
import { SigneDEtat } from './Obligations.signe';
import styles from './Obligations.module.css';

/**
 * Une ligne : le nom, l'état et sa date, le montant. Le dossier porte le reste.
 *
 * La même dans « À faire » et sous un mois du calendrier au téléphone (planche
 * `obligations-a-faire.html`) : deux rendus d'une même obligation auraient fini
 * par ne pas dire la même date.
 */
export function LigneObligation({ obligation: o, aujourdhui, ouverte = false, avant = '', onOuvrir }: {
  readonly obligation: Obligation;
  readonly aujourdhui: DateISO;
  /** Son dossier est affiché à côté : la ligne le dit. */
  readonly ouverte?: boolean;
  /** « Ensuite : » devant la prochaine qui vient. */
  readonly avant?: string;
  readonly onOuvrir: (o: Obligation) => void;
}) {
  const nom = nomCourt(o, aujourdhui);
  const { etat, quand } = etatDeLigne(o, aujourdhui);
  const montant = montantLisible(o, eur);
  return (
    <Ligne
      nom={avant === '' ? nom : `${avant}${nom.replace(/^(Déclarer|Émettre)/u, (v) => v.toLowerCase())}`}
      signe={etat === null ? null : signeDe(o)}
      etat={etat}
      quand={quand}
      montant={montant === '—' ? null : montant}
      ouverte={ouverte}
      onOuvrir={() => onOuvrir(o)}
    />
  );
}

export function Ligne({ nom, signe, etat, quand, montant = null, ouverte = false, onOuvrir }: {
  readonly nom: string;
  readonly signe: Signe | null;
  readonly etat: string | null;
  readonly quand: string;
  readonly montant?: string | null;
  readonly ouverte?: boolean;
  readonly onOuvrir: () => void;
}) {
  return (
    <button
      type="button"
      className={ouverte ? `${styles.ligne} ${styles.ligneOuverte}` : styles.ligne}
      aria-current={ouverte ? 'true' : undefined}
      onClick={onOuvrir}
    >
      <span className={styles.intitule}>
        {nom}
        <small>
          {signe !== null && <><span className={`${styles.etat} ${styles[signe] ?? ''}`}><SigneDEtat signe={signe} /> {etat}</span> · </>}
          {quand}
        </small>
      </span>
      {montant !== null && <span className={styles.montant}><Montant>{montant}</Montant></span>}
      <span className={styles.fleche} aria-hidden="true">›</span>
    </button>
  );
}
