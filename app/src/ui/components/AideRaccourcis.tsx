import { Fragment } from 'react';
import { lignesDAide } from '../raccourcis';
import { surMac } from '../raccourcis.evenement';
import type { ProprietesAide } from '../useRaccourcis';
import { Sheet } from './Sheet';
import styles from './AideRaccourcis.module.css';

/**
 * L'aide des raccourcis, ouverte par « ? » (lot 45, planche
 * `docs/design/direction/raccourcis.html`).
 *
 * Elle ne s'écrit pas : elle se lit dans la table que l'écouteur applique.
 * L'ancienne version avait une aide rédigée à la main, qui promettait encore
 * « S : salaire » quand la touche n'ouvrait plus rien.
 *
 * Dans le panneau latéral et non au centre : on l'ouvre pour retrouver une
 * lettre en gardant l'écran sous les yeux.
 */
export function AideRaccourcis({ onFermer }: ProprietesAide) {
  const groupes = lignesDAide(surMac());
  return (
    <Sheet ouvert titre="Raccourcis clavier" onFermer={onFermer}>
      {groupes.map((g) => (
        <section key={g.titre} aria-label={g.titre}>
          <h3 className={styles.groupe}>{g.titre}</h3>
          <dl className={styles.liste}>
            {g.lignes.map((l) => (
              <div key={l.libelle} className={styles.ligne}>
                <dt>{l.libelle}</dt>
                <dd>
                  {l.touches.map((combinaison, i) => (
                    <Fragment key={combinaison.join('+')}>
                      {i > 0 && <span className={styles.puis}>ou</span>}
                      {combinaison.map((t) => <kbd key={t} className={styles.touche}>{t}</kbd>)}
                    </Fragment>
                  ))}
                  {l.suite !== undefined && <span className={styles.puis}>{l.suite}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      {/* Les deux questions qu'on se pose devant une touche qui ne répond pas,
          ou qui répond trop : pourquoi rien ne se passe dans un champ, et
          comment les faire taire. */}
      <p className={styles.note}>
        Inactifs pendant la saisie dans un champ. Tu peux les couper dans Réglages › Affichage.
      </p>
    </Sheet>
  );
}
