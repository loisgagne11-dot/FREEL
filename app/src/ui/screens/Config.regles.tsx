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
import styles from './Config.module.css';

/** Ce que FREEL fait de la ligne, en deux mots puis une précision. */
const suiteDite = (r: RegleClassement): readonly [string, string] => (r.suite.type === 'ignorer' ? ['Écarté', 'sans lien avec ton activité']
  : r.suite.type === 'autre' ? ['Frais ou remboursement', 'rien à justifier']
    : ['Achat', r.suite.categorie === null ? 'sans catégorie' : nomDeCategorie(r.suite.categorie)]);

const DepenseQuiRevient = composantALaDemande(() => import('../components/DepenseQuiRevient').then((m) => m.DepenseQuiRevient), false);

/**
 * Ce que FREEL classe tout seul (décisions 41 et 84) : ce que tes réponses au
 * relevé feront des lignes à venir. Une règle qui agit sans se voir serait
 * l'appariement silencieux de l'ancienne version ; ici, elle se relit et s'enlève.
 *
 * L'écran disait « Tes règles de classement » : le propriétaire n'a pas compris
 * de quoi il s'agissait. Il dit maintenant l'effet, pas le mécanisme, et le
 * bouton dit ce qui se passera (« Me redemander ») plutôt que ce qu'il supprime.
 */
export function ClasseToutSeul() {
  const regles = useFaits((e) => e.faits.reglesClassement);
  const rangees = [...regles].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));
  return (
    <section aria-label="Ce que FREEL classe tout seul" className={styles.regles}>
      <p className={styles.aide}>
        {regles.length === 0
          ? 'Rien pour l’instant. Quand tu réponds sur une ligne de ton relevé, FREEL retient ta réponse et classe pareil la même ligne, au même montant, la fois suivante.'
          : 'Tu as répondu une fois. Quand la même ligne revient dans ton relevé, au même montant, FREEL la classe pareil sans te redemander.'}
      </p>
      {regles.length > 0 && (
        <>
          <ul className={styles.classees}>
            {rangees.map((r) => {
              const [quoi, precision] = suiteDite(r);
              return (
                <li key={r.id}>
                  <span className={styles.ligneRelevee}>
                    <b>{r.cle.toUpperCase()}</b>
                    <small><Montant>{eurExact(r.montant)}</Montant>, depuis le {dateCourte(r.poseeLe)}</small>
                  </span>
                  <span className={styles.fleche} aria-hidden="true">→</span>
                  <span><b>{quoi}</b><small>{precision}</small></span>
                  <button type="button" aria-label={`Me redemander pour ${r.cle.toUpperCase()}`} onClick={() => retirerRegle(r.id)}>Me redemander</button>
                </li>
              );
            })}
          </ul>
          <p className={styles.aide}>« Me redemander »&nbsp;: la prochaine fois, FREEL te pose la question. Ce qui est déjà classé ne bouge pas.</p>
        </>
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
      <p className={styles.aide}>
        Au relevé, la ligne qui porte ce nom et ce montant se range seule dans
        tes achats. D’ici là, ta prévision de solde la compte à sa date.
      </p>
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
