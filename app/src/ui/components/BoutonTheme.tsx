import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { themesDisponibles } from '../theme';
import { useTheme } from '../useTheme';
import barre from './PastillesSysteme.module.css';
import styles from './BoutonTheme.module.css';

/**
 * Le thème, à portée de main sur toutes les pages (décision 84, planche
 * `docs/design/direction/theme-et-classement.html`).
 *
 * Il avait quitté la barre au lot 51 : « on le choisit une fois ». Le
 * propriétaire en change selon l'heure et la lumière, et devait traverser les
 * Réglages à chaque fois.
 *
 * Le menu RESTE OUVERT après un choix : comparer deux thèmes, c'est passer de
 * l'un à l'autre, et un menu qui se referme ferait rouvrir à chaque essai.
 *
 * Des boutons à bascule et non un `role="menu"` : le menu ARIA promet qu'un
 * choix le referme.
 */
export function BoutonTheme() {
  const [ouvert, setOuvert] = useState(false);
  const [theme, choisir] = useTheme();
  const enveloppe = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!ouvert) return undefined;
    function dehors(e: Event): void {
      if (e.target instanceof Node && enveloppe.current?.contains(e.target) === true) return;
      setOuvert(false);
    }
    // `focusin` : au clavier, sortir du menu le ferme, sinon il couvrirait la page qu'on parcourt.
    document.addEventListener('mousedown', dehors);
    document.addEventListener('focusin', dehors);
    return () => {
      document.removeEventListener('mousedown', dehors);
      document.removeEventListener('focusin', dehors);
    };
  }, [ouvert]);

  function surTouche(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !ouvert) return;
    e.preventDefault();
    e.stopPropagation();
    setOuvert(false);
    bouton.current?.focus();
  }

  return (
    <div className={styles.enveloppe} ref={enveloppe} onKeyDown={surTouche}>
      <button ref={bouton} type="button" className={`${barre.icone} ${styles.bouton} ${ouvert ? barre.actif : ''}`}
        aria-expanded={ouvert} title="Changer de thème" onClick={() => setOuvert((o) => !o)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" className={styles.moitie} />
        </svg>
        <span className={barre.horsEcran}>Changer de thème</span>
      </button>
      {ouvert && (
        <div className={styles.menu} role="group" aria-label="Thème">
          <span className={styles.titre} aria-hidden="true">Thème</span>
          {themesDisponibles.map((t) => (
            <button key={t.id} type="button" className={styles.choix} aria-pressed={t.id === theme} onClick={() => choisir(t.id)}>
              {/* Les couleurs viennent du thème montré, par ses propres jetons. */}
              <span className={styles.apercu} data-theme={t.id} aria-hidden="true"><i /><i /><i /></span>
              <span className={styles.nom}>{t.libelle}{' '}<small>{t.description}</small></span>
              {t.id === theme && <span className={styles.coche} aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
