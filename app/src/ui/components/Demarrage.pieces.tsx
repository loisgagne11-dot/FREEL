import { type ReactNode, useId } from 'react';
import { Segments } from '../screens/Config.ligne';
import styles from './Demarrage.module.css';

/** Le titre de l'étape : une question, et au plus une ligne dessous. */
export function Question({ titre, children }: { readonly titre: string; readonly children?: ReactNode }) {
  return (
    <div className={styles.question}>
      <h3>{titre}</h3>
      {children !== undefined && <p className={styles.sous}>{children}</p>}
    </div>
  );
}

export function Champ({ libelle, precision, note, valeur, onChange, type = 'text', ...reste }: {
  readonly libelle: string;
  /** À côté de l'intitulé, plus discret : « HT », « si tu la connais ». */
  readonly precision?: string;
  readonly note?: ReactNode;
  readonly valeur: string;
  readonly onChange: (v: string) => void;
  readonly type?: 'text' | 'date' | 'month';
  readonly inputMode?: 'numeric' | 'decimal';
  readonly autoComplete?: string;
  readonly max?: string;
  readonly min?: string;
  readonly placeholder?: string;
}) {
  const id = useId();
  return (
    <div className={styles.champ}>
      <label htmlFor={id}>{libelle}{precision !== undefined && <> <em>{precision}</em></>}</label>
      <input id={id} type={type} value={valeur} onChange={(e) => onChange(e.target.value)} {...reste} />
      {note !== undefined && <span className={styles.note}>{note}</span>}
    </div>
  );
}

export function Liste<T extends string>({ libelle, valeur, options, onChange }: {
  readonly libelle: string; readonly valeur: T;
  readonly options: readonly (readonly [T, string])[]; readonly onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className={styles.champ}>
      <label htmlFor={id}>{libelle}</label>
      <select id={id} value={valeur} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, texte]) => <option key={v} value={v}>{texte}</option>)}
      </select>
    </div>
  );
}

export function Choix<T extends string>({ libelle, note, ...reste }: {
  readonly libelle: string; readonly note?: ReactNode; readonly valeur: T | null;
  readonly options: readonly (readonly [T, string])[]; readonly onChange: (v: T) => void;
}) {
  return (
    <div className={styles.choix}>
      <span aria-hidden="true">{libelle}</span>
      <Segments libelle={libelle} {...reste} />
      {note !== undefined && <span className={styles.note}>{note}</span>}
    </div>
  );
}

/** Deux champs côte à côte. */
export const Deux = ({ children }: { readonly children: ReactNode }) => <div className={styles.deux}>{children}</div>;

/** Les lignes « nom · valeur » d'une fiche. */
export function Fiche({ lignes }: { readonly lignes: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className={styles.fiche}>
      {lignes.map(([nom, valeur]) => <div key={nom}><dt>{nom}</dt><dd>{valeur}</dd></div>)}
    </dl>
  );
}

/** Une étape : ses questions, ce qui manque en rouge, un bouton plein, un lien. À droite sur ordinateur, ce que ça donne. */
export function Etape({ children, erreur = null, action, onValider, enCours = false, second, cote }: {
  readonly children: ReactNode;
  readonly erreur?: string | null;
  readonly action: string;
  readonly onValider: () => void;
  readonly enCours?: boolean;
  readonly second?: { readonly libelle: string; readonly onClic: () => void };
  readonly cote?: ReactNode;
}) {
  return (
    <>
      <form className={styles.etape} noValidate onSubmit={(e) => { e.preventDefault(); onValider(); }}>
        {children}
        {erreur !== null && <p role="alert" className={styles.refus}>{erreur}</p>}
        <div className={styles.pied}>
          <button type="submit" className={styles.principal} disabled={enCours}>{action}</button>
          {second !== undefined && <button type="button" className={styles.second} onClick={second.onClic}>{second.libelle}</button>}
        </div>
      </form>
      {cote !== undefined && <div className={styles.cote}>{cote}</div>}
    </>
  );
}
