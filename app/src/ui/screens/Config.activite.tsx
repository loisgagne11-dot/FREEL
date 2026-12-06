import { useId } from 'react';
import { useFaits } from '../../state/store';
import { Champ } from '../components/Champ';
import { formaterJours } from '../format';
import styles from './Config.module.css';

/**
 * Réglages › Activité (lot 52 quater, planche `lot52quater-tour2.html`, (a)) :
 * les jours de repos de l'année.
 *
 * Une section à part plutôt qu'un champ de plus sous l'objectif de CA : le
 * réglage dit ce que l'année de TRAVAIL doit être, et il nourrit l'objectif en
 * jours du Pilote et le TJM plancher de l'Analyse — rien de la réserve. Stocké
 * en jours ouvrés, dit en semaines : « 25 » seul ne dit pas que c'est cinq
 * semaines, « 5 semaines » seul ne dit pas ce qu'on retire.
 */
export function Activite() {
  const joursDeRepos = useFaits((e) => e.faits.joursDeReposParAn);
  const definirJoursDeRepos = useFaits((e) => e.definirJoursDeRepos);
  const id = useId();
  return (
    <div className={styles.carte}>
      <div className={styles.formulaire}>
        <Champ
          id={`${id}-repos`}
          libelle="Jours de repos sur l’année"
          aide={`${formaterJours(joursDeRepos)} jours ouvrés, soit ${formaterJours(joursDeRepos / 5)} semaines. `
            + 'Tes congés posés s’en décomptent, ils ne s’y ajoutent pas. Ils fixent l’objectif en jours du '
            + 'Pilote et ton TJM plancher.'}
        >
          <input
            id={`${id}-repos`}
            type="number"
            inputMode="numeric"
            step="1"
            min="0"
            max="261"
            value={joursDeRepos}
            onChange={(e) => definirJoursDeRepos(e.target.value === '' ? Number.NaN : Number(e.target.value))}
          />
        </Champ>
      </div>
    </div>
  );
}
