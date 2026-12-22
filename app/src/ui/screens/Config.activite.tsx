import { useId } from 'react';
import { useFaits } from '../../state/store';
import { zoneFeriesDe } from '../../state/schema';
import { Champ } from '../components/Champ';
import { formaterJours } from '../format';
import styles from './Config.module.css';

/**
 * Réglages › Activité (lot 52 quater, planche `lot52quater-tour2.html`, (a)) :
 * les jours de repos de l'année, et les jours fériés qui s'appliquent (lot 71).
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
  const zone = useFaits((e) => zoneFeriesDe(e.faits));
  const modifierEntreprise = useFaits((e) => e.modifierEntreprise);
  const id = useId();
  return (
    <div className={styles.carte}>
      <div className={styles.formulaire}>
        <Champ
          id={`${id}-repos`}
          libelle="Jours de repos sur l’année"
          etat={`${formaterJours(joursDeRepos)} jours ouvrés, soit ${formaterJours(joursDeRepos / 5)} semaines.`}
          aide={'Tes congés posés s’en décomptent, ils ne s’y ajoutent pas. Ils fixent l’objectif en jours du '
            + 'Pilote, ton TJM plancher et le CA prévu de l’Analyse.'}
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
        {/* Ligne 240 : le calendrier savait l'Alsace-Moselle, aucun réglage ne
            la choisissait — le Vendredi saint et le 26 décembre s'y comptaient
            facturables. Ici, parce que les fériés font l'année de travail,
            comme les jours de repos juste au-dessus. */}
        <Champ
          id={`${id}-feries`}
          libelle="Jours fériés"
          aide="Ceux que le planning, le compte rendu et le TJM plancher sautent."
        >
          <select
            id={`${id}-feries`}
            value={zone}
            onChange={(e) => modifierEntreprise({ zoneFeries: e.target.value === 'alsace_moselle' ? 'alsace_moselle' : 'general' })}
          >
            <option value="general">France</option>
            <option value="alsace_moselle">Alsace-Moselle (Vendredi saint, 26 décembre)</option>
          </select>
        </Champ>
      </div>
    </div>
  );
}
