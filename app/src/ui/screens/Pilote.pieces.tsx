import type { ReactNode } from 'react';
import type { DateISO } from '../../domain/types';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { dateLongue, eur } from '../format';
import { useTelephone } from '../useTelephone';
import p from './Pilote.pieces.module.css';

/**
 * Les pièces du Pilote (décision 43, planche `pilote-un-montant.html`) : le titre
 * et son « i », la barre et ses pourcentages, la ligne qui s'ouvre, la
 * soustraction qui se relit.
 */

/** Ce que le Pilote ouvre au clic. Au téléphone, les cartes entières s'y ajoutent. */
export type CleVolet =
  | 'facture' | 'impot' | 'paiements' | 'cloture' | 'benefice' | 'ca' | 'seuil' | 'depassement' | 'finDAnnee'
  | 'aFaire' | 'compte' | 'semaine' | 'annee';
export type Ouvrir = (cle: CleVolet) => void;

/** « 26 novembre », « 5 janvier 2027 » : l'année ne s'écrit que quand elle change. */
export const leJour = (d: string, aujourdhui: string): string =>
  (d.slice(0, 4) === aujourdhui.slice(0, 4) ? dateLongue(d).replace(/ \d{4}$/u, '') : dateLongue(d));

/** « de novembre », « d’avril ». */
export const deMois = (nom: string): string => (/^[aeiouy]/u.test(nom) ? `d’${nom}` : `de ${nom}`);

/** « −900 € » : le moins typographique, et un zéro reste un zéro. */
export const Eur = ({ m, signe = false }: { readonly m: number; readonly signe?: boolean }) =>
  <Montant>{signe && Math.round(m) > 0 ? '+' : ''}{eur(Math.round(m) === 0 ? 0 : m)}</Montant>;

/** Une phrase du « i » : un `span`, pas un `p` — `Info` est déjà un `span`. */
export const Phrase = ({ children }: { readonly children: ReactNode }) => <span className={p.phrase}>{children}</span>;

export function Titre({ id, children, info, lien, mono = false }: {
  readonly id: string;
  readonly children: string;
  readonly info?: ReactNode;
  readonly lien?: ReactNode;
  /** Le surtitre du chiffre : petites capitales à chasse fixe. */
  readonly mono?: boolean;
}) {
  return (
    <div className={p.titre}>
      <h2 id={id} className={mono ? p.etiquette : undefined}>{children}</h2>
      {info !== undefined && <Info libelle={`Comprendre : ${children}`}>{info}</Info>}
      {lien}
    </div>
  );
}

export const Lien = ({ href, children }: { readonly href: string; readonly children: ReactNode }) =>
  <a className={p.lien} href={href}>{children}</a>;

export interface Part {
  readonly nom: string;
  readonly montant: number;
  readonly teinte: 'toi' | 'impot' | 'urssaf' | 'tva' | 'cfe';
  /** Les parts réunies sous ce nom : arrondies une à une, comme là où elles se lisent séparées. */
  readonly reunit?: readonly number[];
}

/**
 * Les pourcentages entiers d'un tout, au plus fort reste : arrondis chacun de
 * leur côté, 50,02 + 11,80 + 21,50 + 16,67 faisaient 101.
 */
export function pourcentages(montants: readonly number[]): readonly number[] {
  const total = montants.reduce((t, m) => t + m, 0);
  if (total <= 0) return montants.map(() => 0);
  const exacts = montants.map((m) => (m / total) * 100);
  const bas = exacts.map(Math.floor);
  const manque = 100 - bas.reduce((t, x) => t + x, 0);
  const servis = new Set(exacts.map((x, i) => ({ i, reste: x - Math.floor(x) }))
    .sort((a, b) => b.reste - a.reste).slice(0, manque).map((x) => x.i));
  return bas.map((x, i) => x + (servis.has(i) ? 1 : 0));
}

/**
 * La TVA et la CFE réunies avant l'arrondi donnaient « 39 % à toi » au Pilote,
 * et « 40 % » à la Trésorerie pour le même compte (15/12, jeu d'essai).
 */
export function pourcentagesDes(parts: readonly Part[]): readonly number[] {
  const groupes = parts.map((x) => x.reunit ?? [x.montant]);
  const pc = [...pourcentages(groupes.flat())];
  return groupes.map((g) => pc.splice(0, g.length).reduce((t, x) => t + x, 0));
}

/** Sous cette part, l'étiquette déborderait sur la voisine ; la phrase du lecteur d'écran la dit. */
const PART_NOMMEE = 7;

/**
 * Un tout en segments, le pourcentage et le nom sous chacun (« indique les
 * pourcentages sur les barres »). Le violet et le bleu se confondent pour un œil
 * protanope : le nom, pas la couleur, dit quelle part c'est.
 */
export function BarreDesParts({ tout, parts, detail = [] }: {
  readonly tout: string; readonly parts: readonly Part[];
  /** La première part, en morceaux et dans leur ordre : chacun s'écrit en euros, le tout se lit au-dessus. */
  readonly detail?: readonly Morceau[];
}) {
  const visibles = duPlusGrand(parts.filter((x) => x.montant > 0));
  if (visibles.length === 0) return null;
  const pc = pourcentagesDes(visibles);
  if (detail.length > 0) return <BarreDetaillee tout={tout} parts={visibles} pc={pc} detail={detail} />;
  return (
    <>
      <div className={p.barre} role="img"
        aria-label={`${tout} : ${visibles.map((x, i) => `${pc[i] === 0 ? 'moins de 1' : pc[i]} % ${x.nom}`).join(', ')}`}>
        {visibles.map((x) => <i key={x.nom} className={p[x.teinte]} style={{ flex: `${x.montant} 1 0` }} />)}
      </div>
      <div className={p.noms} aria-hidden="true" data-testid="pourcentages">
        {visibles.map((x, i) => (
          <span key={x.nom} style={{ flex: `${x.montant} 1 0` }}>
            {(pc[i] ?? 0) >= PART_NOMMEE && <><b>{pc[i]} %</b>{x.nom}</>}
          </span>
        ))}
      </div>
    </>
  );
}

export interface Morceau {
  readonly nom: string;
  readonly montant: number;
  readonly aspect: 'pris' | 'retire' | 'laisse' | 'toi';
}

/** Sous cette part d'une barre, un morceau n'a pas la place de son nom : la carte l'écrit ailleurs. */
export const seNomme = (montant: number, total: number): boolean => montant / total >= PART_NOMMEE / 100;

/**
 * Ce qui est à toi à gauche, en morceaux — versé, retiré, ce qui reste —, ce qui
 * est provisionné à droite. « 4 322 € » en grand se lisait « à verser » alors que
 * 3 000 € l'étaient déjà : la barre montre où ils sont passés.
 */
function BarreDetaillee({ tout, parts, pc, detail }: {
  readonly tout: string; readonly parts: readonly Part[]; readonly pc: readonly number[]; readonly detail: readonly Morceau[];
}) {
  const telephone = useTelephone();
  const toi = parts.findIndex((x) => x.teinte === 'toi');
  const total = parts.reduce((t, x) => t + x.montant, 0);
  const aToi = parts[toi]?.montant ?? 0;
  const autres = parts.map((x, i) => ({ ...x, pc: pc[i] ?? 0 })).filter((_, i) => i !== toi);
  const morceaux = detail.filter((x) => x.montant > 0);
  return (
    <>
      <div className={p.accolade} aria-hidden="true">
        <span style={{ flex: `${aToi} 1 0` }}><b>{pc[toi]} % à toi · <Eur m={aToi} /></b></span>
        <span style={{ flex: `${total - aToi} 1 0` }}><span>{100 - (pc[toi] ?? 0)} % provisionné{!telephone && <> · <Eur m={total - aToi} /></>}</span></span>
      </div>
      <div className={p.barre} role="img" aria-label={`${tout} : ${pc[toi]} % à toi, dont ${morceaux.map((x) => `${eur(x.montant)} ${x.nom}`).join(', ')} ; ${autres.map((x) => `${x.pc} % ${x.nom}`).join(', ')}`}>
        {morceaux.map((x) => <i key={x.nom} className={p[x.aspect]} style={{ flex: `${x.montant} 1 0` }} />)}
        {autres.map((x) => <i key={x.nom} className={p[x.teinte]} style={{ flex: `${x.montant} 1 0` }} />)}
      </div>
      <div className={p.noms} aria-hidden="true" data-testid="pourcentages">
        {morceaux.map((x) => (
          <span key={x.nom} style={{ flex: `${x.montant} 1 0` }}>
            {x.aspect !== 'toi' && seNomme(x.montant, total) && <><b><Eur m={x.montant} /></b>{x.nom}</>}
          </span>
        ))}
        {autres.map((x) => (
          <span key={x.nom} style={{ flex: `${x.montant} 1 0` }}>{x.pc >= PART_NOMMEE && <>{telephone ? <><b>{x.pc} %</b>{x.nom}</> : <><b><Eur m={x.montant} /></b>{x.nom} {x.pc} %</>}</>}</span>
        ))}
      </div>
    </>
  );
}

/** Une ligne : un nom, une valeur, et la suite au clic — un volet, ou l'écran qui l'explique. */
export function Porte({ nom, note, valeur, geste, onOuvrir, href }: {
  readonly nom: ReactNode;
  readonly note?: ReactNode;
  readonly valeur?: ReactNode;
  /** Le verbe, quand la ligne sert à agir et pas à lire. */
  readonly geste?: string;
  readonly onOuvrir?: () => void;
  readonly href?: string;
}) {
  const contenu = (
    <>
      <span className={p.porteNom}>{nom}{note !== undefined && <small>{note}</small>}</span>{' '}
      {valeur !== undefined && <span className={p.porteValeur}>{valeur}</span>}{' '}
      {geste !== undefined && <span className={p.porteGeste}>{geste}</span>}
      <span className={p.chevron} aria-hidden="true">›</span>
    </>
  );
  return href === undefined
    ? <button type="button" className={p.porte} aria-haspopup="dialog" onClick={onOuvrir}>{contenu}</button>
    : <a className={p.porte} href={href}>{contenu}</a>;
}

/** Une soustraction, ligne à ligne. */
export const Equation = ({ children }: { readonly children: ReactNode }) => <dl className={p.equation}>{children}</dl>;

/** « Toujours classés du plus grand au plus petit, partout » (propriétaire, 22/12). */
const duPlusGrand = <T extends { readonly montant: number }>(liste: readonly T[]): readonly T[] =>
  [...liste].sort((a, b) => b.montant - a.montant);

/** Ce qu'on retire, entre le point de départ et le résultat, qui gardent leur place. */
export const Retraits = ({ lignes, signe = false }: {
  readonly lignes: readonly { readonly nom: string; readonly montant: number }[];
  /** `true` : le moins est au montant, pas au nom. */
  readonly signe?: boolean;
}) => <>{duPlusGrand(lignes).map((l) => <Ligne key={l.nom} nom={signe ? l.nom : `− ${l.nom}`}><Eur m={signe ? -l.montant : l.montant} /></Ligne>)}</>;

export function Ligne({ nom, children, total = false }: {
  readonly nom: ReactNode; readonly children: ReactNode; readonly total?: boolean;
}) {
  return <div className={total ? p.total : undefined}><dt>{nom}</dt><dd>{children}</dd></div>;
}

/** L'état : un signe, un mot, une couleur — jamais la couleur seule. */
export function Etat({ ton, children }: { readonly ton: 'bon' | 'attention' | 'mauvais' | 'neutre'; readonly children: ReactNode }) {
  const signe = { bon: '●', attention: '◇', mauvais: '▲', neutre: '○' }[ton];
  return <span className={`${p.etat} ${p[ton]}`}><span aria-hidden="true">{signe} </span>{children}</span>;
}

export type Jour = DateISO;
