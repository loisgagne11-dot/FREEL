import { useEffect, useRef, useState, type ComponentProps } from 'react';
import styles from './Compte.module.css';

/**
 * Un mot de passe, et l'œil qui le montre.
 *
 * Demandé par le propriétaire le 28/12 : une faute de frappe dans des points ne
 * se voit pas, et le refus du serveur ne dit pas laquelle c'est.
 *
 * Il se re-masque dès qu'on valide. Resté lisible, il le serait encore pendant
 * l'envoi et après un refus ; et un navigateur ne propose de retenir que ce qui
 * part d'un champ `password`.
 */
export function MotDePasse(props: Omit<ComponentProps<'input'>, 'type' | 'ref'> & { readonly id: string }) {
  const [visible, setVisible] = useState(false);
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const formulaire = champ.current?.form;
    const masquer = () => setVisible(false);
    formulaire?.addEventListener('submit', masquer);
    return () => formulaire?.removeEventListener('submit', masquer);
  }, []);

  return (
    <span className={styles.motDePasse}>
      {/* En clair, le champ redevient un texte ordinaire : un correcteur
          orthographique peut l'envoyer à un serveur, un clavier de téléphone le
          retenir ou lui mettre une majuscule. */}
      <input {...props} ref={champ} type={visible ? 'text' : 'password'}
        spellCheck={false} autoCapitalize="none" autoCorrect="off" />
      {/* Le nom dit l'action, comme l'œil des montants. `type="button"` : sans
          lui, regarder son mot de passe enverrait le formulaire. */}
      <button type="button" className={styles.oeil} aria-controls={props.id}
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        title={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        onClick={() => setVisible(!visible)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
          <circle cx="12" cy="12" r="2.8" />
          {visible && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  );
}
