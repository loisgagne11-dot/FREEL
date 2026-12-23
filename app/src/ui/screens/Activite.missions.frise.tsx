import type { CSSProperties, ReactNode } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import type { FinDeVisibilite } from '../../domain/calculs/carnetDeCommandes';
import { decalerMois } from '../../domain/calculs/periode';
import type { LigneDuCarnet, MoisDuCarnet } from '../../state/selecteurs.carnet';
import type { ClientOperationnel } from '../../state/schema';
import { formaterJours } from '../format';
import { MOIS_COURTS, MOIS_LETTRES, enLettres, jourEtMoisLong, moisLongSeul } from './Activite.missions.lecture';
import { rangDuMois } from './Activite.missions.titre';
import styles from './Activite.missions.module.css';

/**
 * Les barres des douze mois : ce qui est au planning, ce qui est ouvert et vide.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * PLEIN VEUT DIRE « DES JOURS SONT POSÉS »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La frise d'avant dessinait les DATES de la mission. Une mission sans date de
 * fin y tenait en barre pleine jusqu'au bout, alors que son planning s'arrêtait
 * au 30 juin : le trou qu'on ouvrait la page pour voir n'y était pas. Le plein
 * suit maintenant les jours, et le hachuré les dates.
 *
 * Chaque barre est sur la ligne de sa mission, en pourcentage de l'année
 * affichée : la feuille de style fait la largeur, rien ne se mesure.
 */

const joursDansLeMois = (m: string): number =>
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();

/** L'abscisse d'une date, de 0 à 100 : le début du jour, ou sa fin. */
export function position(premier: Mois, d: DateISO, bord: 'debut' | 'fin'): number {
  const mois = (Number(d.slice(0, 4)) - Number(premier.slice(0, 4))) * 12 + rangDuMois(d) - rangDuMois(premier);
  const jour = Number(d.slice(8, 10)) - (bord === 'debut' ? 1 : 0);
  return Math.min(100, Math.max(0, ((mois + jour / joursDansLeMois(d)) / 12) * 100));
}

const surLaLigne = (a: number, b: number): CSSProperties => ({ left: `${a}%`, width: `${b - a}%` });

function Trait({ premier, aujourdhui }: { readonly premier: Mois; readonly aujourdhui: DateISO }) {
  const la = aujourdhui.slice(0, 7);
  if (la < premier || la > decalerMois(premier, 11)) return null;
  return <u className={styles.trait} style={{ left: `${position(premier, aujourdhui, 'debut')}%` }} />;
}

/** Les clients finaux d'une mission : le vert, puis le bleu. Vert et ambre côte à côte sont les teintes de deux missions. */
export const teinteDuClient = (rang: number): number => [1, 3, 4, 2][rang % 4] ?? 1;

/** La barre d'une mission signée ou d'un prospect. */
export function Barre({ ligne: l, premier, aujourdhui, teinte }: {
  readonly ligne: LigneDuCarnet; readonly premier: Mois; readonly aujourdhui: DateISO; readonly teinte: number;
}) {
  const m = l.mission;
  const prospect = m.statut === 'prospect';
  // Reconduite, elle continue sans geste : la barre ouverte va jusqu'au bout.
  const fin = prospect ? m.fin : (m.reconduction?.dureeMois ?? 0) >= 1 ? null : l.echeance;
  const a = m.debut === null ? 0 : position(premier, m.debut, 'debut');
  const b = fin === null ? 100 : position(premier, fin, 'fin');
  return (
    <span className={`${styles.piste} ${styles[`k${teinte}`] ?? ''}`} aria-hidden="true">
      {b > a && <i className={prospect ? styles.prospect : styles.ouvert} style={surLaLigne(a, b)} />}
      {l.suites.map((s) => {
        const x = position(premier, s.du, 'debut');
        const y = position(premier, s.au, 'fin');
        return y > x ? <i key={s.du} className={styles.plein} style={surLaLigne(x, y)} /> : null;
      })}
      <Trait premier={premier} aujourdhui={aujourdhui} />
    </span>
  );
}

export const joursParSemaine = (parJour: Readonly<Record<string, number | undefined>>): number =>
  Object.values(parJour).reduce<number>((s, q) => s + (q ?? 0), 0);

/** Les périodes d'un client final : un segment chacune, et ses jours par semaine. */
export function BarreDuClient({ entite, premier, aujourdhui, teinte }: {
  readonly entite: ClientOperationnel; readonly premier: Mois; readonly aujourdhui: DateISO; readonly teinte: number;
}) {
  return (
    <span className={`${styles.piste} ${styles.haute} ${styles[`k${teinte}`] ?? ''}`} aria-hidden="true">
      {entite.rythmes.map((r, i) => {
        const x = position(premier, r.du, 'debut');
        const y = position(premier, r.au, 'fin');
        const n = joursParSemaine(r.parJour);
        if (y <= x || n === 0) return null;
        return (
          <i key={i} className={styles.plein} style={{ left: `${x}%`, width: `calc(${y - x}% - 2px)` }}>
            {/* Trop étroite, la barre couperait son nombre en deux. */}
            {y - x >= 10 && <em>{formaterJours(n)} j</em>}
          </i>
        );
      })}
      <Trait premier={premier} aujourdhui={aujourdhui} />
    </span>
  );
}

export function Axe({ mois, courant, telephone }: {
  readonly mois: readonly MoisDuCarnet[]; readonly courant: Mois; readonly telephone: boolean;
}) {
  return (
    <div className={styles.axe} aria-hidden="true">
      {mois.map(({ mois: m }, i) => (
        <span key={m} data-axe="" className={m === courant ? styles.courant : undefined}>
          {!telephone && <small>{i === 0 || rangDuMois(m) === 0 ? m.slice(0, 4) : ''}</small>}
          {(telephone ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m)]}
        </span>
      ))}
    </div>
  );
}

/** Les jours de chaque mois et leur part des jours ouvrés : l'occupation, mois par mois. */
export function Charge({ mois, courant, resume, telephone }: {
  readonly mois: readonly MoisDuCarnet[]; readonly courant: Mois; readonly resume: string; readonly telephone: boolean;
}) {
  return (
    <div className={styles.charge} role="img" aria-label={resume}>
      {mois.map((m) => (
        <span key={m.mois}>
          <i><u style={{ height: `${Math.min(1, m.occupation ?? 0) * 100}%` }} /></i>
          <b className={m.jours === 0 && m.mois >= courant ? styles.attente : undefined}>
            {m.jours === null ? '—' : `${m.estime ? '≈' : ''}${formaterJours(Math.round(m.jours * 10) / 10)}`}
          </b>
          <small>{m.jours === null || m.occupation === null ? '' : `${Math.round(m.occupation * 100)}${telephone ? '' : ' %'}`}</small>
        </span>
      ))}
    </div>
  );
}

export function Legende({ vide, prospect, estime, semaine }: {
  readonly vide: boolean; readonly prospect: boolean; readonly estime: boolean; readonly semaine: boolean;
}) {
  const cle = (classe: string | undefined, texte: ReactNode) => (
    <span><i className={`${styles.k1} ${classe ?? ''}`} aria-hidden="true" />{texte}</span>
  );
  return (
    <p className={styles.legende}>
      {cle(styles.plein, semaine ? 'jours au planning, et combien par semaine' : 'jours au planning')}
      {vide && cle(styles.ouvert, 'mission ouverte, aucun jour posé')}
      {prospect && cle(styles.prospect, 'prospect, non compté')}
      {estime && <span>≈ déduit de tes factures, faute de planning</span>}
    </p>
  );
}

/** « déc. 2026 à nov. 2027 ». */
export function periodeEnMots(mois: readonly MoisDuCarnet[], longs = false): string {
  const dire = (m: Mois): string =>
    `${longs ? moisLongSeul(m) : MOIS_COURTS[rangDuMois(m)] ?? ''} ${m.slice(0, 4)}`;
  const a = mois[0];
  const b = mois.at(-1);
  return a === undefined || b === undefined ? '' : `${dire(a.mois)} à ${dire(b.mois)}`;
}

/**
 * La phrase qui dit la carte à qui ne la voit pas : ce qui est signé, jusqu'à
 * quand, le prospect, et les jours de chaque mois.
 */
export function resumeDesDouzeMois(
  lignes: readonly LigneDuCarnet[], mois: readonly MoisDuCarnet[], visibilite: FinDeVisibilite, aujourdhui: DateISO
): string {
  const signees = lignes.filter((l) => l.mission.statut === 'active').length;
  const parties = [signees === 0
    ? 'aucune mission signée'
    : `${enLettres(signees)} mission${signees > 1 ? 's signées' : ' signée'}`
      + (visibilite.type === 'date'
        ? `, la dernière s’arrête le ${jourEtMoisLong(visibilite.date, aujourdhui)}`
        : visibilite.type === 'sans_fin' ? ', dont une sans date de fin' : '')];
  for (const { mission: m } of lignes.filter((l) => l.mission.statut === 'prospect')) {
    parties.push(m.debut !== null && m.fin !== null
      ? `un prospect de ${moisLongSeul(m.debut)} à ${moisLongSeul(m.fin)}, non compté`
      : 'un prospect sans dates, non compté');
  }
  const jours = mois.flatMap((m) => (m.jours === null ? [] : [`${moisLongSeul(m.mois)} ${formaterJours(Math.round(m.jours * 10) / 10)}`
    + (m.occupation === null ? '' : ` (${Math.round(m.occupation * 100)} %)`)]));
  return `Carnet de ${periodeEnMots(mois, true)} : ${parties.join(' ; ')}.`
    + (jours.length > 0 ? ` Jours au planning et part des jours ouvrés : ${jours.join(', ')}.` : '');
}

