import type { DateISO } from '../../domain/types';
import type { JourDeLaSemaine, PlanningPeriode } from '../../state/selecteurs.activite';
import { formaterJours } from '../format';
import {
  type Lecture, type Moitie, NOM_LIEU, TEINTE_NEUTRE, etatDuJour, jourEnToutesLettres, memesMoities, moities
} from './planning.lecture';
import styles from './VueSemaine.module.css';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const JOUR_ET_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

interface Proprietes {
  readonly planning: PlanningPeriode;
  readonly aujourdhui: DateISO;
  readonly lecture: Lecture;
  /** Les jours choisis, ou que le geste en cours va choisir. */
  readonly choisis: ReadonlySet<string>;
  /** Les jours posés en congé ET travaillés (décision 35). */
  readonly aTrancher: ReadonlySet<string>;
}

/**
 * La semaine : la même lecture que le mois, avec la place d'écrire.
 *
 * Une journée d'un seul tenant est UN bloc ; une journée partagée se coupe en
 * deux, le matin au-dessus. La vue d'avant dessinait toujours deux cases, et
 * répétait le client, la mission et le lieu de chaque journée entière — sept
 * jours sur dix.
 */
export function VueSemaine({ etroit, ...p }: Proprietes & { readonly etroit: boolean }) {
  return etroit ? <Liste {...p} /> : <Colonnes {...p} />;
}

/** Le week-end sans travail ni congé : il se resserre. */
const repos = (j: JourDeLaSemaine): boolean => j.weekEnd && j.retenu === 0 && j.conge === 0;

const classes = (...c: readonly (string | false | undefined)[]): string => c.filter(Boolean).join(' ');

function Colonnes({ planning, aujourdhui, lecture, choisis, aTrancher }: Proprietes) {
  return (
    <div
      className={styles.grille} role="group" aria-label="Planning de la semaine"
      style={{ gridTemplateColumns: `78px ${planning.jours.map((j) => (repos(j) ? '72px' : 'minmax(0, 1fr)')).join(' ')}` }}
    >
      <div className={styles.moments} aria-hidden="true"><span>Matin</span><span>Après-midi</span></div>
      {planning.jours.map((jour, i) => {
        const deux = moities(jour, lecture);
        const unBloc = memesMoities(deux);
        const auj = jour.date === aujourdhui;
        return (
          <div key={jour.date} className={styles.colonne}>
            <p className={classes(styles.entete, auj && styles.enteteDuJour)} aria-hidden="true">
              {repos(jour) ? `${(JOURS[i] ?? '').slice(0, 3)}.` : JOURS[i]}
              <small>{auj ? 'aujourd’hui' : JOUR_ET_MOIS.format(new Date(`${jour.date}T00:00:00Z`))}</small>
            </p>
            {(unBloc ? [deux[0]] : deux).map((m) => (
              <Bloc
                key={m.creneau} jour={jour} moitie={m} entier={unBloc} lecture={lecture} aujourdhui={aujourdhui}
                choisi={choisis.has(jour.date)} aTrancher={aTrancher.has(jour.date)}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Bloc(
  { jour, moitie, entier, lecture, aujourdhui, choisi, aTrancher }: {
    readonly jour: JourDeLaSemaine; readonly moitie: Moitie; readonly entier: boolean;
    readonly lecture: Lecture; readonly aujourdhui: DateISO; readonly choisi: boolean; readonly aTrancher: boolean;
  }
) {
  const [premier] = moitie.occupants;
  const fait = jour.date <= aujourdhui;
  const teinte = lecture.teintes.get(premier?.cle ?? '') ?? TEINTE_NEUTRE;
  const moment = entier ? '' : moitie.creneau === 'matin' ? ', matin' : ', après-midi';
  return (
    <button
      type="button"
      className={classes(
        styles.bloc, entier && styles.entier, choisi && styles.choisi,
        premier === undefined && (moitie.conge ? styles.conge : jour.weekEnd || jour.ferie ? styles.chome : styles.libre)
      )}
      {...(premier !== undefined
        ? { style: fait ? teinte.plein : { ...teinte.clair, boxShadow: choisi ? undefined : teinte.prevu.boxShadow } }
        : {})}
      data-date={jour.date}
      data-portee={entier ? 'journee' : moitie.creneau}
      aria-pressed={choisi}
      aria-label={`${jourEnToutesLettres(jour.date)}${moment}, ${etatDuJour(jour, lecture, aujourdhui, entier ? null : moitie.creneau)}${aTrancher ? ', à trancher' : ''}`}
    >
      {moitie.occupants.map((o) => (
        <span key={o.cle} className={styles.occupant}>
          <b>{o.nom}</b>
          {o.description !== '' && <small>{o.description}</small>}
        </span>
      ))}
      {jour.nomDuFerie !== null && <span className={premier === undefined ? undefined : styles.pied}>{jour.nomDuFerie.nom}</span>}
      {premier === undefined
        ? moitie.conge ? 'Congé' : jour.ferie || jour.weekEnd ? null : 'Libre'
        : (
          <span className={styles.pied}>
            {aTrancher ? 'À trancher'
              : jour.retenu > 1.01 ? `${formaterJours(jour.retenu)} j posés`
                : premier.lieu !== null ? majuscule(NOM_LIEU[premier.lieu])
                  : fait ? 'Lieu à préciser' : 'Prévu'}
          </span>
        )}
    </button>
  );
}

/** Au téléphone : une ligne par jour, ce qu'on y fait à droite de sa date. */
function Liste({ planning, aujourdhui, lecture, choisis, aTrancher }: Proprietes) {
  /* Un week-end libre tient sur une ligne : deux lignes vides en bas de la
     semaine repoussaient les chiffres du mois hors de l'écran. */
  const [enSemaine, libres] = [planning.jours.filter((j) => !repos(j)), planning.jours.filter(repos)];
  const bouton = (jour: JourDeLaSemaine) => ({
    type: 'button' as const, 'data-date': jour.date, 'data-portee': 'journee', 'aria-pressed': choisis.has(jour.date),
    'aria-label': `${jourEnToutesLettres(jour.date)}, ${etatDuJour(jour, lecture, aujourdhui)}${aTrancher.has(jour.date) ? ', à trancher' : ''}`
  });
  const nom = (j: JourDeLaSemaine): string => (JOURS[planning.jours.indexOf(j)] ?? '').slice(0, 3);
  return (
    <div className={styles.liste} role="group" aria-label="Planning de la semaine">
      {enSemaine.map((jour) => {
        const deux = moities(jour, lecture);
        const parts = memesMoities(deux) ? [deux[0]] : deux;
        const fait = jour.date <= aujourdhui;
        return (
          <button key={jour.date} {...bouton(jour)} className={classes(styles.ligne, choisis.has(jour.date) && styles.choisi)}>
            <span className={classes(styles.date, jour.date === aujourdhui && styles.enteteDuJour)}>
              {nom(jour)}<small>{Number(jour.date.slice(8, 10))}</small>
            </span>
            <span className={styles.contenu}>
              {jour.nomDuFerie !== null && <span className={styles.mot}>{jour.nomDuFerie.nom}</span>}
              {parts.flatMap((m) => {
                const quand = parts.length === 1 ? '' : m.creneau === 'matin' ? 'matin, ' : 'après-midi, ';
                if (m.occupants.length === 0) {
                  const mot = m.conge ? 'Congé' : jour.ferie || jour.weekEnd ? '' : 'Libre';
                  return mot === '' ? [] : [<span key={m.creneau} className={styles.mot}>{quand === '' ? mot : `${majuscule(quand)}${mot.toLowerCase()}`}</span>];
                }
                return m.occupants.map((o) => {
                  const teinte = lecture.teintes.get(o.cle) ?? TEINTE_NEUTRE;
                  return (
                    <span key={`${m.creneau}${o.cle}`} className={styles.part}>
                      <i style={fait ? { background: teinte.plein.background } : teinte.prevu} aria-hidden="true" />
                      <span>
                        <b>{o.nom}</b>
                        <small className={fait && o.lieu === null ? styles.aPreciser : undefined}>
                          {quand}{o.lieu !== null ? NOM_LIEU[o.lieu] : fait ? 'lieu à préciser' : 'prévu'}
                        </small>
                      </span>
                    </span>
                  );
                });
              })}
              {aTrancher.has(jour.date) && <small className={styles.aPreciser}>à trancher</small>}
            </span>
            {jour.retenu > 0 && (
              <strong className={jour.retenu > 1.01 ? styles.enTrop : undefined}>{formaterJours(jour.retenu)}&nbsp;j</strong>
            )}
          </button>
        );
      })}
      {libres.length > 0 && (
        <div className={styles.reposLigne}>
          {libres.map((jour) => (
            <button key={jour.date} {...bouton(jour)} className={classes(styles.repos, choisis.has(jour.date) && styles.choisi)}>
              {nom(jour)} {Number(jour.date.slice(8, 10))}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
