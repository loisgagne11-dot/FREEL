import { type ReactNode, useId, useRef, useState } from 'react';
import { cibleAuClavier } from './Onglets';
import styles from './UnEtatALaFois.module.css';

/**
 * Une liste rangée par état : un bouton par état, une seule liste dessous
 * (décision 61, planche `listes-groupees.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE ÇA REMPLACE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Cinq écrans empilaient des parties repliables, chacun avec ses propres
 * tailles. Titres et lignes y avaient presque la même graisse, sur le même
 * fond, séparés par un filet à 1,23 de contraste : le propriétaire les
 * trouvait « confus » (23/12). Ici le total de chaque état reste à l'écran, et
 * les lignes d'un état ne touchent jamais celles d'un autre.
 *
 * Un état ne se lit pas par la couleur seule : son nom, et un signe.
 */
export type Signe = 'souci' | 'attente' | 'question' | 'ajouter' | 'envoyer' | 'fait' | 'neutre' | 'plus_tard';

export interface EtatDeListe<T extends string> {
  readonly id: T;
  readonly titre: string;
  readonly montant?: ReactNode;
  /** Ce que l'état recouvre, en tête de sa liste. */
  readonly sous?: ReactNode;
  /** Absent quand la partie est un sujet et non un état : la Synthèse. */
  readonly signe?: Signe | undefined;
  /** Ce qui presse, en mots, même quand on regarde ailleurs. */
  readonly alerte?: string | undefined;
  readonly contenu: ReactNode;
}

const TRACES: Readonly<Record<Signe, string>> = {
  souci: 'M12 6v7M12 17.5v.1',
  attente: 'M6.5 12h.1M12 12h.1M17.5 12h.1',
  question: 'M9 9.5a3 3 0 1 1 4.2 2.7c-.8.4-1.2.9-1.2 1.8M12 17.6v.1',
  ajouter: 'M12 6v12M6 12h12',
  envoyer: 'M6 12h12M13 7l5 5-5 5',
  fait: 'M6 12.5l4 4 8-9',
  neutre: 'M7 12h10',
  plus_tard: 'M6.5 12h.1M12 12h.1M17.5 12h.1'
};

export function UnEtatALaFois<T extends string>({ libelle, etats, actif, onActif, depart, garder = false, dansUneCarte = false, serre = false }: {
  /** Nom du groupe de boutons, pour les lecteurs d'écran. */
  readonly libelle: string;
  readonly etats: readonly EtatDeListe<T>[];
  /** L'état montré à l'arrivée ; sinon, le premier. */
  readonly depart?: T | undefined;
  /** Pour un écran qui choisit lui-même l'état montré. */
  readonly actif?: T | undefined;
  readonly onActif?: (id: T) => void;
  /**
   * Garde les listes cachées dans la page : le papier les imprime toutes, et
   * une saisie commencée survit à un aller-retour. Ailleurs elles se démontent,
   * quatre cents factures cachées coûtant autant que montrées.
   */
  readonly garder?: boolean;
  /** La carte de l'écran cadre déjà la liste : un second cadre lui prenait au téléphone la largeur des réponses. */
  readonly dansUneCarte?: boolean;
  /** Trois états comptés en nombres, pas en euros : ils tiennent sur une rangée au téléphone. */
  readonly serre?: boolean;
}) {
  const id = useId();
  const boutons = useRef(new Map<T, HTMLButtonElement>());
  const [choisi, setChoisi] = useState<T | null>(depart ?? null);
  // Le dernier élément d'un état traité, l'état disparaît : on retombe sur le premier.
  const vu = etats.find((e) => e.id === (actif ?? choisi)) ?? etats[0];
  if (vu === undefined) return null;
  const montrer = (cle: T): void => { setChoisi(cle); onActif?.(cle); };
  return (
    <div className={styles.ensemble}>
      <div role="tablist" aria-label={libelle} className={serre ? `${styles.boutons} ${styles.serre}` : styles.boutons}>
        {etats.map((e, i) => (
          <button
            key={e.id} type="button" role="tab" id={`${id}-${e.id}`} className={styles.bouton}
            ref={(b) => { if (b) boutons.current.set(e.id, b); else boutons.current.delete(e.id); }}
            aria-selected={e === vu} aria-controls={`${id}-panneau-${e.id}`} tabIndex={e === vu ? 0 : -1}
            onClick={() => montrer(e.id)}
            onKeyDown={(ev) => {
              const cible = etats[cibleAuClavier(ev.key, i, etats.length) ?? -1];
              if (cible === undefined) return;
              ev.preventDefault();
              montrer(cible.id);
              boutons.current.get(cible.id)?.focus();
            }}
          >
            <span className={styles.titre}>{e.titre}</span>{' '}
            {e.alerte !== undefined && <><span className={styles.alerte}>{e.alerte}</span>{' '}</>}
            {(e.montant !== undefined || e.signe !== undefined) && (
              <span className={styles.bas}>
                <span className={styles.montant}>{e.montant}</span>
                {e.signe !== undefined && (
                  <span className={styles.signe} data-signe={e.signe} aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d={TRACES[e.signe]} /></svg>
                  </span>
                )}
              </span>
            )}
          </button>
        ))}
      </div>
      {etats.filter((e) => garder || e === vu).map((e) => (
        <div key={e.id} role="tabpanel" id={`${id}-panneau-${e.id}`} aria-label={e.titre} tabIndex={0} hidden={e !== vu} className={dansUneCarte ? `${styles.liste} ${styles.nue}` : styles.liste}>
          {/* Au papier, les boutons s'effacent : chaque liste y reprend son titre et son montant. */}
          {garder && <p className={styles.auPapier} aria-hidden="true"><b>{e.titre}</b><span>{e.montant}</span></p>}
          {e.sous !== undefined && <div className={styles.sous}>{e.sous}</div>}
          {e.contenu}
        </div>
      ))}
    </div>
  );
}
