import { useMemo } from 'react';
import type { DateISO } from '../../domain/types';
import type { Lieu } from '../../domain/calculs/planning';
import type { JourDeLaSemaine, PlanningPeriode } from '../../state/selecteurs.activite';
import { formaterJours } from '../format';
import { type Lecture, type Teinte, TEINTE_NEUTRE, etatDuJour, jourEnToutesLettres, moities } from './planning.lecture';
import styles from './VueMois.module.css';

const ENTETES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

/** Ce qui occupe une demi-case d'une ligne de semaine. */
interface Morceau {
  readonly cle: string;
  readonly nom: string;
  readonly lieu: Lieu | null;
  readonly fait: boolean;
  readonly conge: boolean;
}

/**
 * Le mois entier, en barres.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE TEMPS VA DE GAUCHE À DROITE, UNE DEMI-JOURNÉE EST UNE DEMI-CASE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Trois jours de suite chez le même client sont UNE barre, son nom écrit une
 * fois : la grille d'avant répétait des initiales dans deux bandes par jour, et
 * demandait une légende pour savoir que « CD » était un nom. Le matin tient la
 * moitié gauche de la case, l'après-midi la droite — on lit où la journée se
 * partage sans ouvrir rien.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE LIGNE PAR MISSION, QUAND LA SEMAINE EN PORTE PLUSIEURS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Deux clients le même mardi se superposaient sur la même bande. Chacun a sa
 * ligne dans la semaine, et la même du lundi au dimanche : le jour où les deux
 * se chevauchent, on voit deux barres l'une sous l'autre — et « 2 j posés ».
 *
 * PLEIN = FAIT, HACHURÉ = À VENIR. Le rythme remplit le mois d'avance ; sans
 * cette différence, le 15 décembre, la semaine prochaine se lisait comme déjà
 * travaillée.
 *
 * Chaque jour est UN bouton. Les barres sont peintes par-dessus et laissent
 * passer le pointeur : la donnée est dans le nom accessible du jour.
 */
export function VueMois(
  { planning, libellePeriode, aujourdhui, lecture, choisis, aTrancher, etroit }: {
    readonly planning: PlanningPeriode;
    /** « juin 2026 » : le nom accessible du groupe. */
    readonly libellePeriode: string;
    readonly aujourdhui: DateISO;
    readonly lecture: Lecture;
    /** Les jours choisis, ou que le geste en cours va choisir. */
    readonly choisis: ReadonlySet<string>;
    /** Les jours posés en congé ET travaillés (décision 35). */
    readonly aTrancher: ReadonlySet<string>;
    /** Au téléphone : une case de 50 px, des mots plus courts. */
    readonly etroit: boolean;
  }
) {
  /* Le rang des missions vaut pour tout le mois : une mission qui changerait de
     ligne d'une semaine à l'autre obligerait à relire son nom à chaque fois. */
  const { semaines, rangs } = useMemo(() => decouper(planning.jours, lecture, aujourdhui), [planning, lecture, aujourdhui]);

  return (
    <div className={styles.calendrier} role="group" aria-label={`Planning de ${libellePeriode}`}>
      <div className={styles.entetes} aria-hidden="true">
        {ENTETES.map((e) => <span key={e}>{e}</span>)}
        <span className={styles.total}>Total</span>
      </div>
      {semaines.map((s) => {
        const presentes = rangs.filter((cle) => s.demis.some((d) => d.some((m) => m.cle === cle)));
        const voies = Math.max(1, presentes.length);
        const jours = s.jours.reduce((t, j) => t + (j?.retenu ?? 0), 0);
        return (
          <div key={s.cle} className={styles.semaine} style={{ ['--voies' as string]: voies }}>
            {s.jours.map((j, i) => (j === null
              ? <div key={i} className={styles.vide} aria-hidden="true" />
              : (
                <Jour
                  key={j.date} jour={j} aujourdhui={aujourdhui} lecture={lecture} etroit={etroit}
                  choisi={choisis.has(j.date)} aTrancher={aTrancher.has(j.date)}
                />
              )))}
            <div className={styles.total}>{jours > 0 && <>{formaterJours(jours)}&nbsp;j</>}</div>
            <div className={styles.barres} aria-hidden="true">
              {Array.from({ length: voies }, (_, v) => (
                <Voie
                  key={v} rang={v} teinte={lecture.teintes.get(presentes[v] ?? '') ?? TEINTE_NEUTRE} etroit={etroit}
                  demis={s.demis.map((d) => d.find((m) => m.cle === presentes[v] || (v === 0 && m.conge)) ?? null)}
                  libres={s.demis.map((d) => d.length === 0)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface Semaine {
  readonly cle: string;
  readonly jours: readonly (JourDeLaSemaine | null)[];
  /** Quatorze demi-cases, du lundi matin au dimanche après-midi. */
  readonly demis: readonly (readonly Morceau[])[];
}

function decouper(
  jours: readonly JourDeLaSemaine[], lecture: Lecture, aujourdhui: DateISO
): { readonly semaines: readonly Semaine[]; readonly rangs: readonly string[] } {
  const premier = jours[0];
  if (premier === undefined) return { semaines: [], rangs: [] };
  /* Calculé en UTC comme partout ailleurs. En heure locale, `new Date` sur une
     date nue tombe la veille au soir en heure d'hiver, et toute la grille
     glisserait d'un jour. */
  const decalage = (new Date(`${premier.date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cases: (JourDeLaSemaine | null)[] = [...Array.from({ length: decalage }, () => null), ...jours];
  while (cases.length % 7 !== 0) cases.push(null);

  const poids = new Map<string, number>();
  const semaines: Semaine[] = [];
  for (let i = 0; i < cases.length; i += 7) {
    const ligne = cases.slice(i, i + 7);
    const demis = ligne.flatMap((j): (readonly Morceau[])[] => {
      if (j === null) return [[], []];
      const fait = j.date <= aujourdhui;
      return moities(j, lecture).map((m) => (m.conge
        ? [{ cle: 'conge', nom: 'Congé', lieu: null, fait, conge: true }]
        : m.occupants.map((o) => {
          poids.set(o.cle, (poids.get(o.cle) ?? 0) + 1);
          return { cle: o.cle, nom: o.nom, lieu: o.lieu, fait, conge: false };
        })));
    });
    semaines.push({ cle: jours[Math.max(0, i - decalage)]?.date ?? String(i), jours: ligne, demis });
  }
  return { semaines, rangs: [...poids.entries()].sort((a, b) => b[1] - a[1]).map(([cle]) => cle) };
}

function Jour(
  { jour, aujourdhui, lecture, choisi, aTrancher, etroit }: {
    readonly jour: JourDeLaSemaine; readonly aujourdhui: DateISO; readonly lecture: Lecture;
    readonly choisi: boolean; readonly aTrancher: boolean; readonly etroit: boolean;
  }
) {
  const ferie = jour.nomDuFerie;
  /* Une case de téléphone tient sept lettres : « Armistice » y serait tronqué,
     elle dit « férié », et le nom entier est dans les chiffres du mois. */
  const motFerie = ferie === null ? null : etroit && ferie.court.length > 7 ? 'férié' : ferie.court;
  const enTrop = jour.retenu > 1.01;
  return (
    <button
      type="button"
      className={[
        styles.jour, jour.weekEnd || jour.ferie ? styles.chome : '', choisi ? styles.choisi : ''
      ].filter((c) => c !== '').join(' ')}
      data-date={jour.date}
      data-portee="journee"
      aria-pressed={choisi}
      aria-label={`${jourEnToutesLettres(jour.date)}, ${etatDuJour(jour, lecture, aujourdhui)}${aTrancher ? ', à trancher' : ''}`}
      {...(ferie !== null ? { title: ferie.nom } : {})}
    >
      <span className={jour.date === aujourdhui ? styles.aujourdhui : undefined}>{Number(jour.date.slice(8, 10))}</span>
      {motFerie !== null && <em className={styles.mention}>{motFerie}</em>}
      {enTrop && <em className={`${styles.mention} ${styles.enTrop}`}>{formaterJours(jour.retenu)} j{etroit ? '' : ' posés'}</em>}
      {aTrancher && <em className={`${styles.mention} ${styles.trancher}`}>{etroit ? '!' : 'à trancher'}</em>}
    </button>
  );
}

const memeSuite = (a: Morceau, b: Morceau | null | undefined): boolean =>
  b != null && a.cle === b.cle && a.fait === b.fait;

/** Une ligne de barres : une mission dans la semaine, et les congés sur la première. */
function Voie(
  { demis, libres, rang, teinte, etroit }: {
    readonly demis: readonly (Morceau | null)[];
    /** Les demi-cases que rien n'occupe : le nom d'une barre trop courte peut s'y écrire. */
    readonly libres: readonly boolean[];
    readonly rang: number;
    readonly teinte: Teinte;
    readonly etroit: boolean;
  }
) {
  const elements: React.ReactNode[] = [];
  const pc = (demi: number): string => `${(demi / 14) * 100}%`;
  let nomme = false;
  for (let i = 0; i < 14;) {
    const m = demis[i];
    if (m == null) { i += 1; continue; }
    let fin = i + 1;
    while (fin < 14 && memeSuite(m, demis[fin])) fin += 1;
    const n = fin - i;

    /* Le nom s'écrit DANS la barre dès qu'elle a de quoi le tenir, sinon à sa
       droite quand la place est libre. Une seule fois par semaine et par ligne :
       répété sur chaque demi-journée, il noyait les barres qu'il nomme. */
    const dedans = m.conge ? !etroit || n > 1 : n >= (etroit ? 3 : 2);
    let place = 0;
    while (fin + place < 14 && libres[fin + place] === true) place += 1;
    const aCote = !dedans && !m.conge && !nomme && place >= (etroit ? 3 : 2);
    if (!m.conge && (dedans || aCote)) nomme = true;

    elements.push(
      <span
        key={`b${i}`}
        className={`${styles.barre} ${m.conge ? styles.conge : ''}`}
        style={{
          ['--rang' as string]: rang, left: `calc(${pc(i)} + 2px)`, width: `calc(${pc(n)} - 4px)`,
          ...(m.conge ? {} : m.fait ? teinte.plein : teinte.prevu)
        }}
      >
        {dedans && (m.fait || m.conge ? m.nom : <span className={styles.etiquette} style={teinte.clair}>{m.nom}</span>)}
      </span>
    );
    if (aCote) {
      elements.push(
        <span
          key={`n${i}`} className={styles.nom}
          style={{ ['--rang' as string]: rang, left: `calc(${pc(fin)} + 4px)`, maxWidth: `calc(${pc(place)} - 6px)`, color: teinte.clair.color }}
        >
          {m.nom}
        </span>
      );
    }
    /* Le lieu, sous la barre, une fois par suite. Ce qui n'a pas encore eu lieu
       n'a rien à préciser : seul un jour FAIT sans lieu réclame. */
    for (let a = i; !m.conge && a < fin;) {
      const lieu = demis[a]?.lieu ?? null;
      let b = a + 1;
      while (b < fin && (demis[b]?.lieu ?? null) === lieu) b += 1;
      if (lieu !== null || m.fait) {
        const court = etroit || b - a < 2;
        elements.push(
          <span
            key={`l${a}`} className={`${styles.lieu} ${lieu === null ? styles.aPreciser : ''}`}
            style={{ ['--rang' as string]: rang, left: pc(a) }}
          >
            {lieu === null ? (court ? 'lieu ?' : 'lieu à préciser')
              : lieu === 'teletravail' ? (court ? 'télétr.' : 'télétravail') : 'sur site'}
          </span>
        );
      }
      a = b;
    }
    i = fin;
  }
  return <>{elements}</>;
}
