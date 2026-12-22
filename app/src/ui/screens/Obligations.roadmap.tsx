import { type CSSProperties, useLayoutEffect, useMemo, useRef } from 'react';
import type { DateISO } from '../../domain/types';
import type { Obligation } from '../../domain/calculs/obligations';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { useTelephone } from '../useTelephone';
import { type Signe, dateAuCalendrier, jourSitue, moisCourt, moisLongDe, nomCourt } from './Obligations.lecture';
import { type Jalon, type Pose, moisDePos, phraseDe, posDe, roadmap } from './Obligations.roadmap.lecture';
import { SigneDEtat } from './Obligations.signe';
import ob from './Obligations.module.css';
import styles from './Obligations.roadmap.module.css';

/**
 * La roadmap : une ligne par organisme, le temps de gauche à droite (planche
 * `obligations-trois-vues.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ELLE REMPLACE LE CALENDRIER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Douze cases de mois répétaient le nom de l'organisme à chaque démarche et ne
 * disaient pas DEPUIS quand on pouvait agir. Ici, le nom s'écrit une fois, et
 * la longueur d'une barre est une durée vraie : la période pour déclarer, ou le
 * retard qui court jusqu'à aujourd'hui.
 *
 * Aujourd'hui est au milieu : en décembre, une année civile ne montrait plus
 * rien de ce qui vient. Les années restent au choix. Au téléphone, cinq mois à
 * l'écran, le mois en cours au centre, le reste au doigt (demande du
 * propriétaire, 22/12).
 */
const AVANT = 5;
const MOIS_AU_BUREAU = 12;
const MOIS_AU_TELEPHONE = 5;

export function RoadmapObligations({ obligations, annee, annees, aujourdhui, jusquau, onAnnee, onOuvrir, onAgenda }: {
  readonly obligations: readonly Obligation[];
  /** L'année montrée, ou `null` : douze mois autour d'aujourd'hui. */
  readonly annee: number | null;
  readonly annees: readonly number[];
  readonly aujourdhui: DateISO;
  /** Jusqu'où les obligations sont lues : la bande du téléphone s'arrête là. */
  readonly jusquau: DateISO;
  readonly onAnnee: ((annee: number | null) => void) | undefined;
  readonly onOuvrir: (o: Obligation) => void;
  readonly onAgenda: () => void;
}) {
  const telephone = useTelephone();
  const auj = posDe(aujourdhui);
  const courant = Math.floor(auj);
  const debut = useMemo(() => {
    if (!telephone) return annee === null ? courant - AVANT : annee * 12;
    // Deux mois au moins avant le mois en cours : il doit pouvoir être au centre.
    return obligations.reduce((d, o) => Math.min(d, Math.floor(posDe(dateAuCalendrier(o)))), courant - AVANT);
  }, [telephone, annee, courant, obligations]);
  const nombre = telephone ? Math.floor(posDe(jusquau)) - debut + 1 : MOIS_AU_BUREAU;
  const rangees = useMemo(
    () => roadmap(obligations, aujourdhui, { debut, nombre, pixelsParMois: telephone ? 72 : 84 }),
    [obligations, aujourdhui, debut, nombre, telephone]
  );
  const signes = new Set(rangees.flatMap((r) => r.elements.flatMap((e) => e.jalons.map((j) => j.signe))));
  const mois = Array.from({ length: nombre }, (_, i) => debut + i);
  const dansLaVue = auj >= debut && auj < debut + nombre;
  const passe = Math.max(0, Math.min(nombre, auj - debut));

  const bande = useRef<HTMLDivElement>(null);
  const versAujourdhui = (el: HTMLDivElement): number => (courant - 2 - debut) * (el.clientWidth / MOIS_AU_TELEPHONE);
  useLayoutEffect(() => {
    const el = bande.current;
    if (el === null) return;
    /* Sur une petite fenêtre, douze mois débordent : sans ce calage, la bande
       s'ouvrait sur l'été et aujourd'hui touchait le bord droit. */
    el.scrollLeft = telephone
      ? (courant - 2 - debut) * (el.clientWidth / MOIS_AU_TELEPHONE)
      : annee === null ? (auj - debut) * (el.scrollWidth / nombre) - el.clientWidth / 2 : 0;
  }, [telephone, courant, debut, auj, annee, nombre]);
  const defiler = (pas: number): void => {
    const el = bande.current;
    if (el === null) return;
    const sansMouvement = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo?.({
      left: pas === 0 ? versAujourdhui(el) : el.scrollLeft + pas * 3 * (el.clientWidth / MOIS_AU_TELEPHONE),
      behavior: sansMouvement ? 'auto' : 'smooth'
    });
  };

  const legende = (
    <p className={ob.legende}>
      {LEGENDE.filter(([s]) => signes.has(s)).map(([s, mot]) => <span key={s}><SigneDEtat signe={s} /> {mot}</span>)}
    </p>
  );
  const agenda = (
    <button type="button" className={ob.lienVert} aria-label="Mettre dans mon agenda" onClick={onAgenda}>
      {telephone ? 'Agenda' : 'Mettre dans mon agenda'}
    </button>
  );

  return (
    <section className={ob.carte} aria-label="Roadmap">
      <div className={styles.barre}>
        {telephone
          ? (
            <div className={styles.pas}>
              <button type="button" aria-label="Mois précédents" onClick={() => defiler(-1)}>‹</button>
              <button type="button" onClick={() => defiler(0)}>Aujourd’hui</button>
              <button type="button" aria-label="Mois suivants" onClick={() => defiler(1)}>›</button>
            </div>
          )
          : onAnnee !== undefined && (
            <div className={ob.segment} role="group" aria-label="Période">
              {[null, ...annees].map((a) => (
                <button key={a ?? 'autour'} type="button" className={a === annee ? `${ob.option} ${ob.choisie}` : ob.option}
                  aria-pressed={a === annee} onClick={() => onAnnee(a)}>{a ?? 'Autour d’aujourd’hui'}</button>
              ))}
            </div>
          )}
        {!telephone && legende}
        {agenda}
        <Info libelle="Comment lire la roadmap">
          La forme est au jour où c’est fait, sinon à la date limite. Barre pleine&nbsp;: la période pour déclarer. Rouge&nbsp;:
          le retard, jusqu’à aujourd’hui. Tirets&nbsp;: ce qui vient. «&nbsp;Jour à venir&nbsp;»&nbsp;: l’administration ne l’a pas encore publié.
          «&nbsp;≈&nbsp;»&nbsp;: estimé sur ce que tu as encaissé à ce jour. «&nbsp;?&nbsp;»&nbsp;: une date passée avant que FREEL la
          suive&nbsp;; ouvre-la pour répondre. Tes acomptes d’impôt gardent leur montant jusqu’en août, il est refixé chaque septembre.
          L’agenda est un fichier à importer. Sans serveur, il ne se met pas à jour seul.
        </Info>
      </div>

      <div className={styles.roadmap}>
        {!telephone && (
          <div className={styles.noms} aria-hidden="true">
            {rangees.map((r) => <span key={r.organisme} style={hauteurDe(r.rangs)}>{r.organisme}</span>)}
          </div>
        )}
        <div ref={bande} className={styles.bande}
          {...(telephone ? { tabIndex: 0, role: 'region', 'aria-label': 'Les mois, à faire défiler' } : {})}>
          <div className={styles.piste} style={{ '--n': nombre } as CSSProperties}>
            {passe > 0 && <div className={styles.passe} style={place(0, passe)} />}
            {dansLaVue && (
              <div className={styles.aujourdhui} style={place(auj - debut)}><span>aujourd’hui</span></div>
            )}
            <div className={styles.mois} aria-hidden="true">
              {mois.map((m, i) => (
                <span key={m} className={m === courant ? styles.enCours : undefined}>
                  {majuscule(moisCourt(moisDePos(m)))}
                  {(telephone || annee === null) && (
                    <small>{i === 0 || m % 12 === 0 || (telephone && m === courant) ? Math.floor(m / 12) : '\u00a0'}</small>
                  )}
                </span>
              ))}
            </div>
            {rangees.map((r) => (
              <div key={r.organisme} className={styles.rangee} style={hauteurDe(r.rangs)} role="group" aria-label={r.organisme}>
                {telephone && <span className={styles.nom} aria-hidden="true">{r.organisme}</span>}
                {r.elements.map((e) => (
                  <Barre key={e.cle} e={e} debut={debut} aujourdhui={aujourdhui} onOuvrir={onOuvrir} />
                ))}
              </div>
            ))}
            {rangees.length === 0 && <p className={styles.rien}>Rien sur ces douze mois.</p>}
          </div>
        </div>
      </div>
      {telephone && legende}
    </section>
  );
}

const LEGENDE: readonly (readonly [Signe, string])[] = [
  ['en_retard', 'en retard'], ['a_faire', 'à faire'], ['en_cours', 'paiement attendu'], ['a_venir', 'prévu'], ['fait', 'fait'],
  ['non_suivi', 'pas noté']
];

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/**
 * Une position et une longueur, en mois : la feuille de style les multiplie par
 * la largeur d'une colonne. Les nombres seuls passent ici, pas des calculs.
 */
const place = (x: number, l = 0): CSSProperties => ({ '--x': arrondi(x), '--l': arrondi(l) }) as CSSProperties;
const arrondi = (n: number): number => Math.round(n * 1000) / 1000;
const hauteurDe = (rangs: number): CSSProperties => ({ '--rangs': rangs }) as CSSProperties;

function Barre({ e, debut, aujourdhui, onOuvrir }: {
  readonly e: Pose; readonly debut: number; readonly aujourdhui: DateISO; readonly onOuvrir: (o: Obligation) => void;
}) {
  const gauche = Math.min(e.de, e.etiquette);
  const ici = { ...place(gauche - debut, e.a - gauche), '--rang': e.rang } as CSSProperties;
  const principal = e.jalons.at(-1)?.signe ?? 'fait';
  const traits = e.traces.map((t) => (
    <span key={`${t.sorte}-${t.de}`} className={`${styles.trace} ${styles[t.sorte] ?? ''}`}
      style={place(t.de - gauche, t.a - t.de)} />
  ));
  const etiquette = (
    <span className={`${styles.etiquette} ${styles[`e_${principal}`] ?? ''} ${e.a - e.de < 1 ? styles.courte ?? '' : ''}`} style={place(e.etiquette - gauche)}>
      <span className={e.estMontant ? `${styles.titre} ${styles.chiffre}` : styles.titre}>
        {e.estMontant ? <Montant>{e.titre}</Montant> : e.titre}
      </span>
      {e.sous !== '' && <small>{e.sous}</small>}
    </span>
  );
  const seule = e.seule;
  if (seule !== null) {
    return (
      <button type="button" className={styles.element} style={ici}
        aria-label={phraseDe(seule, nomCourt(seule, aujourdhui), aujourdhui)} onClick={() => onOuvrir(seule)}>
        {traits}
        {e.jalons.map((j) => <Forme key={j.cle} j={j} gauche={gauche} />)}
        {etiquette}
      </button>
    );
  }
  // Une série : chaque forme ouvre SON prélèvement, celui qu'on pointe.
  return (
    <div className={`${styles.element} ${styles.serie}`} style={ici}>
      {traits}
      {etiquette}
      {e.jalons.map((j) => {
        const o = j.obligation;
        return o === null
          ? <span key={j.cle} title={`Prévu le ${jourSitue(j.le, aujourdhui)}`}><Forme j={j} gauche={gauche} /></span>
          : (
            <button key={j.cle} type="button" className={styles.cible} style={place(j.pos - gauche)}
              aria-label={phraseDe(o, `${nomCourt(o, aujourdhui)}, ${moisLongDe(j.le)}`, aujourdhui)} onClick={() => onOuvrir(o)}>
              <span className={`${styles.jalon} ${styles[`j_${j.signe}`] ?? ''}`}><SigneDEtat signe={j.signe} /></span>
            </button>
          );
      })}
    </div>
  );
}

function Forme({ j, gauche }: { readonly j: Jalon; readonly gauche: number }) {
  return (
    <span className={`${styles.jalon} ${styles[`j_${j.signe}`] ?? ''}`} style={place(j.pos - gauche)}>
      <SigneDEtat signe={j.signe} />
    </span>
  );
}
