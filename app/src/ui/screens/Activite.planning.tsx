import { type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import { repartirJours } from '../../domain/calculs/activite';
import { decaler } from '../../domain/calculs/calendrier';
import { decalerMois } from '../../domain/calculs/periode';
import { annulerAuPinceau, poserAuPinceau } from '../../state/ecritures.activite';
import { type Changements, type Pinceau, aucunChangement } from '../../state/pinceau';
import { dateDuJour } from '../../state/selecteurs';
import {
  congesTravailles, etatActivite, moisEnChiffres, planningDeLaSemaine, planningDuMois
} from '../../state/selecteurs.activite';
import { lieuxDuMois } from '../../state/selecteurs.planning';
import { useFaits } from '../../state/store';
import { composantALaDemande } from '../composantALaDemande';
import { Info } from '../components/Info';
import { VueMois } from '../components/VueMois';
import { lireLePlanning } from '../components/planning.lecture';
import { formaterJours, moisLong } from '../format';
import { useTelephone } from '../useTelephone';
import { CongesATrancher } from './Activite.aTrancher';
import type { JoursChoisis, Retour } from './Activite.choix';
import { type CaseVisee, type Plage, joursDeLaPlage, useChoixDesJours } from './Activite.geste';
import { BarreDesJours, Indicateurs } from './Activite.indicateurs';
import styles from './Activite.planning.module.css';

/**
 * Trois morceaux que le premier affichage ne montre pas, ou pas en premier.
 *
 * L'écran s'ouvre sur le mois : la semaine, le panneau des jours choisis et la
 * colonne de clôture arrivent au repos. Le fragment d'Activité a un plafond de
 * 40 Ko qui ne se relève pas (invariant n° 7).
 */
const VueSemaine = composantALaDemande(() => import('../components/VueSemaine').then((m) => m.VueSemaine), true);
const PanneauDesJours = composantALaDemande(() => import('./Activite.choix').then((m) => m.PanneauDesJours), true);
const MessageDuGeste = composantALaDemande(() => import('./Activite.choix').then((m) => m.MessageDuGeste), true);
const Boucler = composantALaDemande(() => import('./Activite.boucler').then((m) => m.Boucler), true);

/** L'ancre du calendrier, que vise `#/activite/conges`. */
export const ID_CARTE_PLANNING = 'carte-planning';

export type Vue = 'mois' | 'semaine';

/**
 * Ce qu'on vient faire au planning, demandé d'ailleurs : poser des congés,
 * boucler le mois, ou préciser les jours que nomme un compte rendu. Un geste :
 * la page l'exécute, puis l'oublie.
 */
export type Demande =
  | { readonly type: 'conges' | 'cloture' }
  | { readonly type: 'choisir'; readonly dates: readonly DateISO[] };

export interface ProprietesPlanning {
  readonly mois: Mois;
  readonly onMois: (m: Mois) => void;
  readonly vue: Vue;
  readonly onVue: (v: Vue) => void;
  readonly demande: Demande | null;
  readonly onDemandeLue: () => void;
  readonly onCompteRendu: () => void;
  readonly onAller: (ecran: 'factures' | 'obligations') => void;
}

const AUCUN: ReadonlySet<string> = new Set();
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Le lundi de la semaine d'une date, en UTC comme tout le planning. */
const lundiDe = (d: DateISO): DateISO => decaler(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' });
  return (d: DateISO): string => f.format(new Date(`${d}T00:00:00Z`));
};
const JOUR = format({ day: 'numeric' });
const JOUR_MOIS = format({ day: 'numeric', month: 'long' });
const JOUR_MOIS_COURT = format({ day: 'numeric', month: 'short' });
const MOIS_COURT = format({ month: 'short', year: 'numeric' });

/**
 * L'onglet Planning : le mois en cinq nombres, le calendrier, et ce qu'il reste
 * à faire pour le boucler (décision 57, maquette `direction/planning.html`).
 *
 * L'ordre du document est celui de la lecture. Au téléphone, l'empilement le
 * reprend tel quel ; en vue semaine, le calendrier y passe devant les nombres
 * du mois, parce que c'est la semaine qu'on est venu voir.
 */
export function OngletPlanning(
  { mois, onMois, vue, onVue, demande, onDemandeLue, onCompteRendu, onAller }: ProprietesPlanning
) {
  const faits = useFaits((e) => e.faits);
  const etroit = useTelephone();
  const aujourdhui = dateDuJour();

  /* ── Ce qui s'affiche ───────────────────────────────────────────────── */

  /* La semaine suit le mois partagé : si elle n'y touche plus — le mois a
     changé ailleurs —, elle repart d'aujourd'hui, ou du 1ᵉʳ. Calculé et non
     remis d'accord par un effet : l'ancre et le mois ne peuvent pas diverger. */
  const [ancre, setAncre] = useState<DateISO>(aujourdhui);
  const lundi = lundiDe(ancre);
  const ancreVue = lundi.slice(0, 7) === mois || decaler(lundi, 6).slice(0, 7) === mois ? ancre
    : aujourdhui.slice(0, 7) === mois ? aujourdhui : `${mois}-01` as DateISO;

  const lecture = useMemo(() => lireLePlanning(faits), [faits]);
  const planningMois = useMemo(() => planningDuMois(faits, mois), [faits, mois]);
  const semaine = useMemo(() => planningDeLaSemaine(faits, ancreVue), [faits, ancreVue]);
  const chiffres = useMemo(() => moisEnChiffres(faits, mois), [faits, mois]);
  const lieux = useMemo(() => lieuxDuMois(faits, mois, aujourdhui), [faits, mois, aujourdhui]);
  const etat = useMemo(() => etatActivite(faits, mois), [faits, mois]);
  const conflits = useMemo(() => congesTravailles(faits), [faits]);
  const aTrancher = useMemo(() => new Set<string>(conflits.map((c) => c.date)), [conflits]);
  const planning = vue === 'mois' ? planningMois : semaine;
  const { jours } = planning;
  const jourDuMois = useMemo(() => repartirJours(planningMois.jours, aujourdhui), [planningMois, aujourdhui]);
  const joursVus = vue === 'mois' ? jourDuMois : repartirJours(jours, aujourdhui);
  const [nomDuMois = '', annee = ''] = moisLong(mois).split(' ');

  function decalerSemaine(pas: number): void {
    const nouveau = decaler(semaine.lundi, pas * 7);
    setAncre(nouveau);
    /* Le mois suit, sauf si la semaine le touche encore : reculer d'une semaine
       depuis le 1ᵉʳ ne doit pas faire passer les nombres au mois d'avant tant
       qu'on y voit un jour du mois affiché. */
    if (decaler(nouveau, 6).slice(0, 7) !== mois && nouveau.slice(0, 7) !== mois) {
      onMois((pas > 0 ? nouveau : decaler(nouveau, 6)).slice(0, 7) as Mois);
    }
  }

  /* ── Les jours choisis ──────────────────────────────────────────────── */

  /* Ni le choix ni les gestes à annuler ne sont stockés : ce ne sont pas des
     faits, c'est ce qu'on a en main. Un rechargement les repose. */
  const [choix, setChoix] = useState<JoursChoisis | null>(null);
  const [poseDesConges, setPoseDesConges] = useState(false);
  const [annulables, setAnnulables] = useState<readonly Changements[]>([]);
  const [retour, setRetour] = useState<Retour | null>(null);
  const numero = useRef(0);

  /* Seuls comptent les jours À L'ÉCRAN : changer de mois avec six jours choisis
     les laisserait poser sans qu'on les voie. */
  const joursChoisis = useMemo(
    () => (choix === null ? [] : jours.filter((j) => choix.dates.includes(j.date))), [choix, jours]
  );
  const dates = joursChoisis.map((j) => j.date);

  const poser = (pinceau: Pinceau, visees: readonly DateISO[], voulue: JoursChoisis['portee']): void => {
    // Une correction se retire jour par jour, jamais par moitié.
    const portee = pinceau.type === 'effacer' ? 'journee' : voulue;
    const application = poserAuPinceau({ pinceau, portee, dates: visees, isole: true });
    if (!aucunChangement(application.changements)) {
      setAnnulables((pile) => [...pile.slice(-19), application.changements]);
    }
    numero.current += 1;
    setRetour({ id: numero.current, pinceau, portee, application });
  };

  const annuler = useCallback((): void => {
    const dernier = annulables.at(-1);
    if (dernier === undefined) return;
    setAnnulables((pile) => pile.slice(0, -1));
    numero.current += 1;
    setRetour({ id: numero.current, annules: annulerAuPinceau(dernier) });
  }, [annulables]);
  const oublierLeMessage = useCallback(() => setRetour(null), []);

  function toucher(c: CaseVisee): void {
    if (poseDesConges) { poser({ type: 'conge' }, [c.date], c.portee); return; }
    const seul = dates.length === 1 && dates[0] === c.date;
    if (choix === null || dates.length === 0 || (choix.applique && !seul)) {
      // Un geste est posé : le jour suivant ouvre un nouveau choix. L'ajouter au
      // précédent reposerait la mission sur les six jours d'avant.
      setChoix({ dates: [c.date], portee: c.portee, applique: false, sautes: [] });
    } else if (seul && c.portee !== choix.portee && c.portee !== 'journee') {
      setChoix({ ...choix, portee: c.portee, applique: false });
    } else {
      const restent = dates.includes(c.date) ? dates.filter((d) => d !== c.date) : [...dates, c.date];
      setChoix(restent.length === 0 ? null : {
        dates: restent, portee: choix.portee === c.portee ? c.portee : 'journee', applique: false, sautes: choix.sautes
      });
    }
  }

  function choisirPlage({ dates: plage, sautes }: Plage): void {
    if (poseDesConges) { poser({ type: 'conge' }, plage, 'journee'); return; }
    const avant = choix === null || choix.applique ? [] : dates;
    setChoix({ dates: [...new Set([...avant, ...plage])], portee: 'journee', applique: false, sautes });
  }

  const fermer = (): void => { setChoix(null); setPoseDesConges(false); setRetour(null); };
  const geste = useChoixDesJours({ jours, onToucher: toucher, onPlage: choisirPlage, onFermer: fermer });
  const allumes = useMemo(
    () => (geste.apercu === null && choix === null ? AUCUN : new Set<string>([...(choix?.dates ?? []), ...(geste.apercu ?? [])])),
    [geste.apercu, choix]
  );

  /* ── Ce qu'on est venu faire ────────────────────────────────────────── */

  const montrerLeCalendrier = (): void => {
    const carte = document.getElementById(ID_CARTE_PLANNING);
    carte?.scrollIntoView?.({ block: 'start' });
    // Le focus suit le regard : au clavier, la page descendrait sans que la
    // tabulation reparte de là.
    carte?.focus({ preventScroll: true });
  };
  const choisir = useCallback((visees: readonly DateISO[]): void => {
    onVue('mois');
    setPoseDesConges(false);
    setChoix({ dates: visees, portee: 'journee', applique: false, sautes: [] });
    montrerLeCalendrier();
  }, [onVue]);
  useEffect(() => {
    if (demande === null || demande.type === 'cloture') return;
    if (demande.type !== 'choisir') {
      setChoix(null);
      setPoseDesConges(true);
      montrerLeCalendrier();
    } else {
      choisir(demande.dates);
    }
    onDemandeLue();
  }, [demande, onDemandeLue, choisir]);

  /* ── La page ────────────────────────────────────────────────────────── */

  const message = (
    <Suspense fallback={null}>
      <MessageDuGeste retour={retour} faits={faits} peutAnnuler={annulables.length > 0} onAnnuler={annuler} onExpire={oublierLeMessage} />
    </Suspense>
  );
  const fleches = (quoi: 'Mois' | 'Semaine', nom: string, avancer: (pas: number) => void): ReactNode => (
    <div className={styles.periode}>
      <button type="button" onClick={() => avancer(-1)} aria-label={quoi === 'Mois' ? 'Mois précédent' : 'Semaine précédente'}>‹</button>
      {/* Annoncée à chaque changement : sans cela, les flèches déplacent une
          vue dont on n'entend jamais l'état. */}
      <span role="status" aria-label="Période affichée">{nom}</span>
      <button type="button" onClick={() => avancer(1)} aria-label={quoi === 'Mois' ? 'Mois suivant' : 'Semaine suivante'}>›</button>
    </div>
  );
  const semaineAuTelephone = etroit && vue === 'semaine';
  const nomCourt = majuscule(etroit ? MOIS_COURT(`${mois}-01` as DateISO) : moisLong(mois));
  const indicateurs = (
    <Indicateurs
      /* Une seule paire de flèches à l'écran du téléphone : celle de la semaine. */
      periode={semaineAuTelephone ? <h2>{majuscule(moisLong(mois))}</h2> : fleches('Mois', nomCourt, (pas) => onMois(decalerMois(mois, pas)))}
      enCarte={!etroit || semaineAuTelephone}
      chiffres={chiffres} jours={jourDuMois} lieux={lieux}
      feries={planningMois.jours.flatMap((j) => (j.nomDuFerie !== null && !j.weekEnd ? [j.nomDuFerie.nom] : []))}
      nomDuMois={{ mois: nomDuMois, annee }}
    />
  );
  const dimanche = decaler(semaine.lundi, 6);
  const memeMois = semaine.lundi.slice(0, 7) === dimanche.slice(0, 7);
  const nomDeLaSemaine = etroit
    ? `${memeMois ? JOUR(semaine.lundi) : JOUR_MOIS_COURT(semaine.lundi)} – ${JOUR_MOIS_COURT(dimanche)}`
    : `Du ${memeMois ? JOUR(semaine.lundi) : JOUR_MOIS(semaine.lundi)} au ${JOUR_MOIS(dimanche)}`;

  return (
    <div className={styles.page}>
      {!etroit && indicateurs}
      <div className={styles.colonnes}>
        <section id={ID_CARTE_PLANNING} tabIndex={-1} className={`${styles.carte} ${styles.calendrier}`} aria-label={vue === 'mois' ? 'Calendrier du mois' : 'Calendrier de la semaine'}>
          {etroit && vue === 'mois' && indicateurs}
          {vue === 'semaine' && (
            <div className={styles.enteteSemaine}>
              {fleches('Semaine', nomDeLaSemaine, decalerSemaine)}
              <p><b>{formaterJours(semaine.totalRetenu)}&nbsp;j</b> {etroit ? `sur ${joursVus.ouvres} ouvrés` : `au planning, ${joursVus.ouvres} jours ouvrés`}</p>
            </div>
          )}

          {/* Sans planning, l'occupation se déduit d'une division, et se trompe
              dès que la facturation ne suit pas le travail : un mois facturé au
              trimestre s'affiche à 0 %. Le dire vaut mieux que laisser croire à
              un mois creux. */}
          {etat.sourceCharge === 'facturation' && etat.missions.length > 0 && (
            <p className={styles.reserve} role="status">
              Occupation estimée depuis les montants facturés, faute de rythme saisi sur les missions du mois.
              <Info libelle="Pourquoi cette estimation est fragile">
                Sans planning, les jours travaillés se déduisent du montant facturé divisé par le tarif journalier. Un
                mois facturé au trimestre affiche alors 0 % d’occupation alors qu’il a été travaillé, et un forfait au
                résultat ne se convertit pas en jours. Saisir le rythme de la mission remplace cette estimation par les
                journées réellement retenues.
              </Info>
            </p>
          )}
          {etat.recettesSansTarif > 0 && (
            <p className={styles.reserve} role="status">
              {etat.recettesSansTarif > 1
                ? `${etat.recettesSansTarif} recettes du mois n’ont pas de tarif journalier connu : elles ne sont pas comptées dans l’occupation.`
                : '1 recette du mois n’a pas de tarif journalier connu : elle n’est pas comptée dans l’occupation.'}
              <Info libelle="Pourquoi ces recettes ne sont pas comptées">
                Les jours facturés se déduisent du montant divisé par le tarif journalier de la mission. Sans tarif, les
                compter à un montant supposé fabriquerait de l’occupation. Renseigner le TJM de la mission du client
                suffit à les faire entrer dans la mesure.
              </Info>
            </p>
          )}

          <BarreDesJours jours={joursVus} />
          <CongesATrancher conflits={conflits} />
          {poseDesConges && (
            <div className={styles.modeConges}>
              <p role="status"><b>Tes congés</b> Touche un jour, ou glisse sur une période.</p>
              <button type="button" onClick={fermer}>Terminer</button>
            </div>
          )}

          <div {...geste.proprietes}>
            {vue === 'mois'
              ? (
                <VueMois planning={planningMois} libellePeriode={moisLong(mois)} aujourdhui={aujourdhui} lecture={lecture}
                  choisis={allumes} aTrancher={aTrancher} etroit={etroit} />
              )
              : (
                <Suspense fallback={<p role="status" className={styles.sous}>Chargement…</p>}>
                  <VueSemaine planning={semaine} aujourdhui={aujourdhui} lecture={lecture}
                    choisis={allumes} aTrancher={aTrancher} etroit={etroit} />
                </Suspense>
              )}
          </div>

          {choix !== null && joursChoisis.length > 0
            ? (
              <Suspense fallback={null}>
                <PanneauDesJours
                  choix={choix} jours={joursChoisis} faits={faits} lecture={lecture} etroit={etroit} message={message}
                  onPoser={(p) => { poser(p, dates, choix.portee); setChoix({ ...choix, applique: true, sautes: [] }); }}
                  onPortee={(portee) => setChoix({ ...choix, portee, applique: false })}
                  onJoursOuvres={() => {
                    const [premier, dernier] = [jours[0], jours.at(-1)];
                    if (premier !== undefined && dernier !== undefined) {
                      setChoix({ ...joursDeLaPlage(jours, premier.date, dernier.date), portee: 'journee', applique: false });
                    }
                  }}
                  onFermer={fermer}
                />
              </Suspense>
            )
            : <div className={etroit ? styles.messageFlottant : undefined}>{message}</div>}
        </section>

        {semaineAuTelephone && indicateurs}
        <Suspense fallback={null}>
          <Boucler
            mois={mois} aujourdhui={aujourdhui} lecture={lecture} vise={demande?.type === 'cloture'} onVu={onDemandeLue}
            onChoisir={choisir} onCompteRendu={onCompteRendu} onAller={onAller}
          />
        </Suspense>
      </div>
      {/* La feuille couvre le bas de l'écran : sans cette marge, la dernière
          semaine du mois restait dessous, impossible à remonter. */}
      {etroit && joursChoisis.length > 0 && <div className={styles.sousLaFeuille} aria-hidden="true" />}
    </div>
  );
}
