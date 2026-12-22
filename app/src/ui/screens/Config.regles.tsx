import type { RegleClassement } from '../../domain/calculs/banque.regles';
import { retirerRegle } from '../../state/ecritures.classement';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { dateCourte, eurExact } from '../format';
import { AvecInfo } from '../components/Intitule';
import styles from './Config.module.css';

const suiteDite = (r: RegleClassement): string => (r.suite.type === 'ignorer' ? 'ignorée'
  : r.suite.type === 'autre' ? 'sans contrepartie'
    : `achat, ${r.suite.categorie ?? 'non classé'}`);

/**
 * Tes règles de classement (décision 41) : ce que tes réponses au relevé feront
 * des lignes à venir. Une règle qui agit sans se voir serait l'appariement
 * silencieux de l'ancienne version ; ici, elle se relit et s'efface.
 */
export function ReglesDuReleve() {
  const regles = useFaits((e) => e.faits.reglesClassement);
  return (
    <section aria-label="Tes règles de classement" className={styles.regles}>
      <AvecInfo libelle="D’où viennent ces règles, et ce qu’elles font" info={<>
          Elles viennent de tes réponses dans le relevé, jamais d’un libellé deviné.
          À l’import, une ligne qui porte ce libellé et ce montant se classe seule.
          Effacer une règle ne change pas les lignes déjà classées.
        </>}>
        <h4 className={styles.titreCarte}>Tes règles de classement</h4>
      </AvecInfo>
      {regles.length === 0 && <p className={styles.aide}>Aucune pour l’instant.</p>}
      {regles.length > 0 && (
        <ul>
          {regles.map((r) => (
            <li key={r.id}>
              <span>
                <b>{r.cle.toUpperCase()}</b>
                <small><Montant>{eurExact(r.montant)}</Montant> · {suiteDite(r)} · posée le {dateCourte(r.poseeLe)}</small>
              </span>
              <button type="button" aria-label={`Effacer la règle ${r.cle.toUpperCase()}`} onClick={() => retirerRegle(r.id)}>Effacer</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
