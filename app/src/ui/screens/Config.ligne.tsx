import {
  createContext, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode
} from 'react';
import type { ControleIdentifiant } from '../../domain/calculs/identifiants';
import { Info } from '../components/Info';
import styles from './Config.ligne.module.css';

/**
 * La ligne de réglage (planche `docs/design/direction/reglages.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ON LIT, PUIS ON TOUCHE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un réglage se relit cent fois pour une fois où on le change. Les sections
 * étaient des formulaires ouverts : au téléphone, « Profil » faisait 2 369 px
 * de champs vides ou remplis qui se ressemblaient, et une explication derrière
 * un « i » à côté de chacun. Chaque ligne montre donc sa valeur ; la toucher
 * ouvre le champ ET son explication, et referme celle d'à côté.
 *
 * Rien ne change à l'écriture : la saisie s'enregistre à la frappe. « OK »
 * referme, il n'enregistre pas — sortir sans l'avoir touché ne perd rien.
 */
interface Ouverture {
  readonly ouverte: string;
  readonly ouvrir: (id: string) => void;
}
const Contexte = createContext<Ouverture | null>(null);

/** Les lignes d'une section : une seule ouverte. `initiale` vient de l'adresse. */
export function Lignes({ initiale = '', children }: { readonly initiale?: string; readonly children: ReactNode }) {
  const [ouverte, ouvrir] = useState(initiale);
  const valeur = useMemo(() => ({ ouverte, ouvrir }), [ouverte]);
  return <Contexte value={valeur}>{children}</Contexte>;
}

export type Souci = { readonly texte: string; readonly ton: 'rouge' | 'ambre' };

export interface ProprietesLigne {
  /** L'identifiant dans l'adresse : `#/reglages/identite/siret` ouvre cette ligne. */
  readonly id: string;
  readonly libelle: ReactNode;
  /** Ce qui est réglé, ou `null` quand rien ne l'est. */
  readonly valeur?: ReactNode;
  /** Une précision sous la valeur : une date, une conséquence. */
  readonly detail?: ReactNode;
  /** Ce qui se lit à la place d'une valeur absente : « facultatif ». */
  readonly vide?: string;
  /** Ce qui ne va pas, en mots. */
  readonly souci?: Souci | null;
  readonly chiffre?: boolean;
  /** Le champ. */
  readonly children: ReactNode;
  /** L'explication, visible une fois la ligne ouverte. */
  readonly aide?: ReactNode;
  readonly controle?: ControleIdentifiant;
  /** Le champ porte ses propres boutons : « OK » fermerait sur une saisie pas encore confirmée. */
  readonly sansOk?: boolean;
  /** Le contenu prend toute la largeur de la carte : une liste, un texte. */
  readonly large?: boolean;
}

export function Ligne(
  { id, libelle, valeur = null, detail, vide, souci = null, chiffre = false, children, aide, controle, sansOk = false, large = false }: ProprietesLigne
) {
  // Montée seule (un test, un écran qui n'a pas de groupe), la ligne garde son propre état.
  const [seule, setSeule] = useState('');
  const { ouverte, ouvrir } = useContext(Contexte) ?? { ouverte: seule, ouvrir: setSeule };
  const ouvert = ouverte === id;
  const bouton = useRef<HTMLButtonElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const idZone = useId();

  // Toucher une ligne, c'est vouloir la changer : le champ prend le focus, et
  // la ligne visée par « À régler » vient à l'écran.
  useEffect(() => {
    if (!ouvert) return;
    const champ = zone.current?.querySelector<HTMLElement>('input:not([type="radio"]):not([type="checkbox"]), select');
    champ?.focus({ preventScroll: true });
    zone.current?.scrollIntoView?.({ block: 'nearest' });
  }, [ouvert]);

  function fermer(): void {
    ouvrir('');
    bouton.current?.focus();
  }
  function auClavier(e: KeyboardEvent<HTMLDivElement>): void {
    const champ = e.target instanceof HTMLInputElement && e.target.form === null;
    if ((e.key === 'Enter' && champ && !sansOk && !large) || e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      fermer();
    }
  }

  return (
    <div className={styles.bloc} data-ligne={id}>
      <button ref={bouton} type="button" className={styles.ligne} aria-expanded={ouvert}
        aria-controls={ouvert ? idZone : undefined} onClick={() => ouvrir(ouvert ? '' : id)}>
        <span className={styles.libelle}>{libelle}</span>
        <span className={styles.valeur}>
          {valeur !== null
            ? <span className={chiffre ? styles.chiffre : undefined}>{valeur}</span>
            : vide !== undefined && souci === null && <span className={styles.vide}>{vide}</span>}
          {detail !== undefined && <small>{detail}</small>}
          {souci !== null && !(ouvert && controle?.statut === 'suspect') && (
            <span className={`${styles.souci} ${souci.ton === 'rouge' ? styles.rouge : ''}`}>{souci.texte}</span>
          )}
        </span>
        <Chevron ouvert={ouvert} />
      </button>
      {ouvert && (
        <div ref={zone} id={idZone} className={large ? styles.zoneLarge : styles.zone} onKeyDown={auClavier}>
          <div className={styles.saisie}>
            {children}
            {!sansOk && !large && <button type="button" className={styles.ok} onClick={fermer}>OK</button>}
          </div>
          {controle?.statut === 'suspect' && <p className={styles.suspect} role="status">{controle.motif}</p>}
          {aide !== undefined && <div className={styles.aide}>{aide}</div>}
        </div>
      )}
    </div>
  );
}

/** Une ligne qui se lit et ne se change pas ici : la loi, ou un calcul. */
export function LigneLue(
  { libelle, valeur, detail, chiffre = false }: {
    readonly libelle: ReactNode; readonly valeur: ReactNode; readonly detail?: ReactNode; readonly chiffre?: boolean;
  }
) {
  return (
    <div className={`${styles.bloc} ${styles.ligne} ${styles.lue}`}>
      <span className={styles.libelle}>{libelle}</span>
      <span className={styles.valeur}>
        <span className={chiffre ? styles.chiffre : undefined}>{valeur}</span>
        {detail !== undefined && <small>{detail}</small>}
      </span>
    </div>
  );
}

/** Un groupe qui s'ouvre sur place : le rare, rangé sous son nom. */
export function Repli(
  { id, titre, resume, children }: {
    readonly id: string; readonly titre: string; readonly resume: ReactNode; readonly children: ReactNode;
  }
) {
  const [seul, setSeul] = useState('');
  const { ouverte, ouvrir } = useContext(Contexte) ?? { ouverte: seul, ouvrir: setSeul };
  const ouvert = ouverte === id;
  const idZone = useId();
  return (
    <div className={styles.bloc} data-ligne={id}>
      <button type="button" className={`${styles.ligne} ${styles.repli}`} aria-expanded={ouvert}
        aria-controls={ouvert ? idZone : undefined} onClick={() => ouvrir(ouvert ? '' : id)}>
        <span className={styles.titreRepli}>{titre}<small>{resume}</small></span>
        <Chevron ouvert={ouvert} />
      </button>
      {ouvert && <div id={idZone} className={styles.contenuRepli}>{children}</div>}
    </div>
  );
}

function Chevron({ ouvert }: { readonly ouvert: boolean }) {
  return (
    <svg className={`${styles.chevron} ${ouvert ? styles.tourne : ''}`} viewBox="0 0 16 16" width="14" height="14"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6 3l5 5-5 5" />
    </svg>
  );
}

/** Le titre d'une section, dans sa carte, et le sous-titre d'un groupe. */
export function TitreSection({ titre, info }: { readonly titre: string; readonly info?: ReactNode }) {
  return (
    <div className={styles.titreSection}>
      <h2>{titre}</h2>
      {info !== undefined && <Info libelle={`À propos : ${titre}`}>{info}</Info>}
    </div>
  );
}
export function SousTitre(
  { children, cote, info }: { readonly children: ReactNode; readonly cote?: ReactNode; readonly info?: ReactNode }
) {
  return (
    <div className={styles.sousTitre}>
      <div><h3>{children}</h3>{info !== undefined && <Info libelle="D’où viennent ces valeurs">{info}</Info>}</div>
      {cote !== undefined && <span>{cote}</span>}
    </div>
  );
}

/**
 * Quelques réponses, toutes visibles. Un groupe radio : une seule position
 * dans l'ordre de tabulation, les flèches passent à la suivante.
 */
export function Segments<T extends string>(
  { libelle, valeur, options, onChange }: {
    readonly libelle: string;
    /** `null` : rien n'est choisi. */
    readonly valeur: T | null;
    readonly options: readonly (readonly [T, string])[];
    readonly onChange: (v: T) => void;
  }
) {
  const groupe = useRef<HTMLDivElement>(null);
  const rang = options.findIndex(([v]) => v === valeur);
  function auClavier(e: KeyboardEvent): void {
    const pas = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
    if (pas === 0) return;
    e.preventDefault();
    const suivant = (Math.max(rang, 0) + pas + options.length) % options.length;
    onChange(options[suivant]![0]);
    groupe.current?.querySelectorAll<HTMLElement>('button')[suivant]?.focus();
  }
  return (
    <div ref={groupe} role="radiogroup" aria-label={libelle} className={styles.segments}>
      {options.map(([v, texte], n) => (
        <button key={v} type="button" role="radio" aria-checked={v === valeur}
          tabIndex={n === Math.max(rang, 0) ? 0 : -1} onKeyDown={auClavier} onClick={() => onChange(v)}>
          {texte}
        </button>
      ))}
    </div>
  );
}
