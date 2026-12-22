import type { DateISO } from '../../domain/types';
import type { Obligation } from '../../domain/calculs/obligations';
import { Montant } from '../components/Montant';
import { auCentime, eur } from '../format';
import { type MotsDEtat, montantLisible, motsDEtat, nomCourt } from './Obligations.lecture';
import styles from './Obligations.module.css';

/**
 * L'état d'une démarche, en mots : « 45 jours de retard, limite le 31 octobre ».
 * Le même dans la liste et en tête d'un dossier ouvert ailleurs : deux rendus
 * auraient fini par ne pas dire la même date.
 */
export function Mots({ mots }: { readonly mots: MotsDEtat }) {
  return (
    <>
      {mots.fort !== null && <b className={styles[`ton_${mots.ton}`]}>{mots.fort}</b>}
      {mots.fort !== null && mots.suite !== '' && ', '}
      {mots.suite}
    </>
  );
}

/** Une ligne : le nom et le montant, l'état dessous. Le dossier porte le reste. */
export function LigneObligation({ obligation: o, aujourdhui, ouverte = false, onOuvrir }: {
  readonly obligation: Obligation;
  readonly aujourdhui: DateISO;
  /** Son dossier est affiché à côté : la ligne lui sert d'en-tête. */
  readonly ouverte?: boolean;
  readonly onOuvrir: (o: Obligation) => void;
}) {
  // Au centime : c'est le montant qu'on compare au site et au relevé, et le
  // dossier d'à côté ne le répète pas. Une estimation n'a pas de centimes.
  const montant = montantLisible(o, o.montant?.statut === 'hypothese' ? eur : auCentime);
  return (
    <Ligne nom={nomCourt(o, aujourdhui)} mots={motsDEtat(o, aujourdhui)} montant={montant === '—' ? null : montant}
      ouverte={ouverte} onOuvrir={() => onOuvrir(o)} />
  );
}

export function Ligne({ nom, mots, montant = null, ouverte = false, onOuvrir }: {
  readonly nom: string;
  readonly mots: MotsDEtat;
  readonly montant?: string | null;
  readonly ouverte?: boolean;
  readonly onOuvrir: () => void;
}) {
  return (
    <button type="button" className={ouverte ? `${styles.ligne} ${styles.ligneOuverte}` : styles.ligne}
      aria-current={ouverte ? 'true' : undefined} onClick={onOuvrir}>
      <span className={styles.tete}>
        <span>{nom}</span>
        {montant !== null && <span className={styles.montant}><Montant>{montant}</Montant></span>}
      </span>
      <span className={styles.mots}><Mots mots={mots} /></span>
    </button>
  );
}
