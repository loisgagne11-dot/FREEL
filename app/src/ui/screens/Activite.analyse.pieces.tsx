import type { ReactNode } from 'react';
import { type Mois, euros } from '../../domain/types';
import type { BeneficeNet } from '../../state/selecteurs.analyse';
import { Info } from '../components/Info';
import o from './Activite.analyse.onglets.module.css';

/**
 * Les pièces communes aux trois onglets de l'Analyse (planche
 * `analyse-trois-sections.html`) : le titre et son « i », la légende, la ligne
 * qui s'ouvre, le choix « Par mois / Cumulé ».
 */

/** Ce que le volet peut montrer. Un mois ouvre ses versements. */
export type CleVolet =
  | 'benefice' | 'impot' | 'urssaf' | 'depenses' | 'cfe' | 'journee' | 'projete' | 'n1'
  | 'dispo' | 'encaisser' | 'seuil' | 'prevu' | 'tjm' | 'besoin' | 'clients' | 'composition' | 'versements';
export interface VoletOuvert { readonly cle: CleVolet; readonly mois?: Mois }
export type Ouvrir = (cle: CleVolet, mois?: Mois) => void;

/**
 * Le titre d'une carte et l'explication repliée derrière son « i » : une par
 * carte (règle de `DIRECTION-VISUELLE.md`). Avec `onOuvrir`, le titre est le
 * bouton qui ouvre le détail.
 */
export function Titre(
  { id, children, info, libelleInfo, onOuvrir }: {
    readonly id: string; readonly children: ReactNode; readonly info: ReactNode;
    readonly libelleInfo: string; readonly onOuvrir?: () => void;
  }
) {
  return (
    <div className={o.titre}>
      <h2 id={id}>
        {onOuvrir === undefined ? children : (
          <button type="button" className={o.titreLien} aria-haspopup="dialog" onClick={onOuvrir}>
            {children}<span className={o.chevron} aria-hidden="true">›</span>
          </button>
        )}
      </h2>
      <Info libelle={libelleInfo}>{info}</Info>
    </div>
  );
}

/** Une phrase de l'explication : un `span`, pas un `p` — `Info` est déjà un `span`. */
export const Phrase = ({ children }: { readonly children: ReactNode }) => <span className={o.bloc}>{children}</span>;

export function Legende({ series }: { readonly series: readonly { readonly nom: string; readonly fond: string; readonly trait?: boolean }[] }) {
  return (
    <p className={o.legende}>
      {series.map((s) => (
        <span key={s.nom}>
          <i className={s.trait === true ? `${o.cle} ${o.cleTrait}` : o.cle} style={{ background: s.fond }} aria-hidden="true" />{s.nom}
        </span>
      ))}
    </p>
  );
}

/** Le hachuré rouge des légendes, celui du motif SVG (`Hachures`). */
export const HACHURE = 'repeating-linear-gradient(45deg, var(--red) 0 2px, var(--red-soft) 2px 5px)';

export function Hachures({ id }: { readonly id: string }) {
  return (
    <defs>
      <pattern id={id} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
        <rect className={o.hachureFond} width="6" height="6" />
        <line className={o.hachureTrait} x1="0" y1="0" x2="0" y2="6" />
      </pattern>
    </defs>
  );
}

/** Une ligne : un nom, un nombre, et tout le détail au clic. */
export function Porte(
  { nom, note, valeur, plus, onOuvrir }: {
    readonly nom: string; readonly note?: ReactNode; readonly valeur: ReactNode;
    readonly plus?: ReactNode; readonly onOuvrir: () => void;
  }
) {
  return (
    <li>
      <button type="button" className={o.porte} aria-haspopup="dialog" onClick={onOuvrir}>
        <span className={o.porteNom}>{nom}{note !== undefined && <small>{note}</small>}{plus}</span>{' '}
        <span className={o.porteValeur}>{valeur}</span>
        <span className={o.chevron} aria-hidden="true">›</span>
      </button>
    </li>
  );
}

export function ChoixDuCumul({ cumule, onCumule, libelle }: { readonly cumule: boolean; readonly onCumule: (c: boolean) => void; readonly libelle: string }) {
  return (
    <div className={o.segment} role="group" aria-label={libelle}>
      <button type="button" className={o.option} aria-pressed={!cumule} onClick={() => onCumule(false)}>Par mois</button>
      <button type="button" className={o.option} aria-pressed={cumule} onClick={() => onCumule(true)}>Cumulé</button>
    </div>
  );
}

/**
 * « 4,3 » : des milliers d'euros, l'unité dite une fois par le titre de la
 * carte. Sans décimale à partir de 10 k€ sur une colonne étroite : « −10,2 »
 * y déborde sur le mois voisin.
 */
export function enK(v: number, etroit = false): string {
  const dixiemes = Math.round(Math.abs(v) / 100);
  const signe = v < 0 && dixiemes > 0 ? '−' : '';
  if (etroit && dixiemes >= 100) return `${signe}${Math.round(dixiemes / 10)}`;
  return `${signe}${(dixiemes / 10).toFixed(1).replace('.', ',')}`;
}

/* ── Les parts de l'encaissé : l'anneau et la liste lisent les mêmes ────── */

export type ClePart = 'benefice' | 'impot' | 'urssaf' | 'depenses' | 'cfe';
export interface Part {
  readonly cle: ClePart;
  readonly nom: string;
  readonly montant: number | null;
  readonly fond: string;
  readonly arc: string | undefined;
}
/** Ce qui est versé, et sur combien de mois on le sait : `null` quand on les connaît tous. */
export interface Verse { readonly montant: number; readonly surMois: number | null }

/**
 * Les parts de l'encaissé. Ce qui te reste d'abord, c'est le sujet de la carte ;
 * puis de la plus grande à la plus petite (règle du propriétaire, 22/12). Une
 * part non calculée ferme la marche ; une CFE sans avis ne vaut pas « 0 € ».
 */
export function partsDe(b: BeneficeNet): readonly Part[] {
  const c = b.composition;
  const retraits: readonly Part[] = [
    { cle: 'impot', nom: 'Impôt sur le revenu', montant: c.impot, fond: 'var(--c-impot)', arc: o.arcImpot },
    // À l'euro où le volet les écrit : 2 908 et 45 € y font 2 953 €, pas 2 954.
    { cle: 'urssaf', nom: 'Cotisations et CFP', montant: euros(Math.round(c.cotisations) + Math.round(c.formation)), fond: 'var(--c-urssaf)', arc: o.arcUrssaf },
    { cle: 'depenses', nom: 'Dépenses', montant: c.depenses, fond: 'var(--muted-2)', arc: o.arcAchats },
    { cle: 'cfe', nom: 'CFE', montant: c.cfe, fond: 'var(--c-cfe)', arc: o.arcCfe }
  ];
  return [
    { cle: 'benefice', nom: c.impot === null ? 'Bénéfice avant impôt' : 'Bénéfice après impôt', montant: c.benefice, fond: 'var(--green)', arc: o.arcVert },
    ...[...retraits].sort((x, y) => (y.montant ?? -1) - (x.montant ?? -1))
  ];
}

/** « 23 % », « < 1 % » : une CFE à « 0 % » se lisait comme gratuite. */
export function partEntiere(v: number, total: number): string {
  const p = Math.round((v / total) * 100);
  return p === 0 && v > 0 ? '< 1 %' : `${p} %`;
}
