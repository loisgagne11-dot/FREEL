import { Suspense, useState } from 'react';
import type { RegleClassement } from '../../domain/calculs/banque.regles';
import { nomDeCategorie } from '../../domain/calculs/depenses.categories';
import type { DepenseRecurrente } from '../../domain/calculs/depenses.prevues';
import { retirerRegle } from '../../state/ecritures.classement';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { composantALaDemande } from '../composantALaDemande';
import { auCentime, dateCourte, eurExact } from '../format';
import { TOUS_LES } from '../rythmes';
import { AvecInfo } from '../components/Intitule';
import styles from './Config.module.css';

const suiteDite = (r: RegleClassement): string => (r.suite.type === 'ignorer' ? 'rien à voir avec ton activité'
  : r.suite.type === 'autre' ? 'frais ou remboursement'
    : `achat, ${r.suite.categorie === null ? 'non classé' : nomDeCategorie(r.suite.categorie)}`);

const DepenseQuiRevient = composantALaDemande(() => import('../components/DepenseQuiRevient').then((m) => m.DepenseQuiRevient), false);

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
        <h3 className={styles.titreCarte}>Tes règles de classement</h3>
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

/**
 * Tes dépenses qui reviennent (décision 63) : les mêmes que dans « Pas encore
 * passé » au relevé, arrêtées comprises. Le relevé n'en montre que les
 * prochaines ; celle qui n'est plus attendue ne se retrouvait nulle part.
 */
export function DepensesQuiReviennent() {
  const toutes = useFaits((e) => e.faits.depensesRecurrentes);
  const [ouverte, setOuverte] = useState<DepenseRecurrente | 'neuve' | null>(null);
  const [dit, setDit] = useState<string | null>(null);
  const rangees = [...toutes].sort((a, b) => Number(a.jusquAu !== null) - Number(b.jusquAu !== null) || b.montantTtc - a.montantTtc);
  return (
    <section aria-label="Tes dépenses qui reviennent" className={styles.regles}>
      <AvecInfo libelle="Ce que FREEL fait de ces dépenses" info={<>
          Au relevé, la ligne qui porte ce nom et ce montant se range seule dans
          tes achats. D’ici là, ta prévision de solde la compte à sa date.
        </>}>
        <h3 className={styles.titreCarte}>Tes dépenses qui reviennent</h3>
      </AvecInfo>
      {rangees.length === 0 && <p className={styles.aide}>Aucune pour l’instant&nbsp;: ta RC Pro, un logiciel…</p>}
      {rangees.length > 0 && (
        <ul>
          {rangees.map((r) => (
            <li key={r.id}>
              <span>
                <b>{r.libelle}</b>
                <small><Montant>{auCentime(r.montantTtc)}</Montant> TTC{r.variable ? ' environ' : ''} · {r.jusquAu === null ? TOUS_LES[r.rythme] : `arrêtée le ${dateCourte(r.jusquAu)}`}</small>
              </span>
              <button type="button" aria-haspopup="dialog" aria-label={`Corriger ${r.libelle}`} onClick={() => setOuverte(r)}>Corriger</button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" aria-haspopup="dialog" onClick={() => setOuverte('neuve')}>Ajouter une dépense qui revient</button>
      <p role="status" className={styles.aide}>{dit}</p>
      {ouverte !== null && (
        <Sheet ouvert titre="Une dépense qui revient" onFermer={() => setOuverte(null)}>
          <Suspense fallback={null}>
            <DepenseQuiRevient recurrente={ouverte === 'neuve' ? undefined : ouverte} onFini={(s) => { setOuverte(null); setDit(s); }} />
          </Suspense>
        </Sheet>
      )}
    </section>
  );
}
