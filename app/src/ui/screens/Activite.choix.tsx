import { useEffect, useMemo, useRef } from 'react';
import type { DateISO } from '../../domain/types';
import { type Lieu, type Portee, creneauxDeLaPortee } from '../../domain/calculs/planning';
import { arretDuClient } from '../../domain/calculs/clientsOperationnels.lecture';
import { type Pinceau, aucunChangement } from '../../state/pinceau';
import type { Application } from '../../state/pinceau';
import type { JourDeLaSemaine } from '../../state/selecteurs.activite';
import { cleAffectation, lieuPropose } from '../../state/selecteurs.planning';
import type { Faits } from '../../state/schema';
import {
  type Lecture, type Moitie, NOM_LIEU, TEINTE_NEUTRE, jourEnToutesLettres, memesMoities, moities
} from '../components/planning.lecture';
import type { Plage } from './Activite.geste';
import styles from './Activite.choix.module.css';

/**
 * Ce qu'on fait des jours choisis : où, quoi, quand (décision 58).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN BOUTON POSE, « ANNULER » DÉFAIT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Pas d'« Enregistrer » : le bouton touché écrit, la grille change au-dessus,
 * et la phrase dit combien de jours ont changé, avec « Annuler ». L'éditeur
 * d'une demi-journée demandait quatre gestes et une confirmation pour chaque
 * jour ; six jours « sur site » faisaient vingt-quatre gestes, ici sept.
 *
 * Les boutons montrent ce que les jours choisis portent DÉJÀ : celui qui est
 * allumé est commun à tous. Aucun d'allumé dit qu'ils ne sont pas pareils.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE FEUILLE QUI LAISSE LA GRILLE VIVANTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Au téléphone, le panneau monte du bas sans voile ni piège de focus : on
 * continue de toucher des jours au-dessus pour les ajouter. Un dialogue modal
 * aurait obligé à le fermer entre deux jours.
 */
export interface JoursChoisis {
  readonly dates: readonly DateISO[];
  readonly portee: Portee;
  /** Un geste a déjà été posé dessus : le prochain jour touché ouvre un nouveau choix. */
  readonly applique: boolean;
  readonly sautes: Plage['sautes'];
}

const LIEUX = [['sur_site', 'Sur site'], ['teletravail', 'Télétravail'], [null, 'Non précisé']] as const;
const PORTEES = [['journee', 'Journée'], ['matin', 'Matin'], ['apresMidi', 'Après-midi']] as const;

/** Où des journées PEUVENT être rattachées : voir `affectationsPossibles`. */
interface Affectation {
  readonly cle: string;
  readonly nom: string;
  readonly titre: string;
  readonly pinceau: Pinceau;
}

/**
 * Les missions proposées pour ces jours.
 *
 * Toutes les missions ACTIVES, et une mission terminée quand elle tient déjà
 * l'un des jours : sans elle, rien ne s'allumait et on croyait la journée à
 * personne. Un client ARRÊTÉ avant le premier jour choisi n'est plus proposé
 * (lot 31) — le choisir recréerait une journée chez un client parti, que le
 * compte rendu et la facture compteraient.
 */
function affectationsPossibles(faits: Faits, dejaLa: ReadonlySet<string>, premier: DateISO): readonly Affectation[] {
  const liste = faits.missions
    .filter((m) => m.statut === 'active' || m.entites.some((e) => dejaLa.has(cleAffectation(m.id, e.id))))
    .flatMap((m) => m.entites
      .filter((e) => { const arret = arretDuClient(m, e); return arret === null || arret >= premier; })
      .map((e) => ({
        cle: cleAffectation(m.id, e.id),
        nom: e.nom !== '' ? e.nom : m.clientNom,
        titre: m.description !== '' ? m.description : m.clientNom,
        pinceau: { type: 'travail', missionId: m.id, entiteId: e.id, lieu: lieuPropose(faits, m, e) } as const
      })));
  // Deux missions chez le même client : le nom seul ne les distinguerait plus.
  return liste.map((a) => (liste.filter((b) => b.nom === a.nom).length > 1 ? { ...a, nom: `${a.nom}, ${a.titre}` } : a));
}

/** Ce que porte une moitié, d'une clé : une mission, un congé, ou rien. */
const etatDe = (m: Moitie): string => m.occupants.map((o) => o.cle).join('+') || (m.conge ? 'conge' : 'libre');

/** La valeur commune à toutes, ou `undefined` dès que deux diffèrent. */
function commune<T>(valeurs: readonly T[]): T | undefined {
  const [premiere, ...autres] = valeurs;
  return valeurs.length > 0 && autres.every((v) => v === premiere) ? premiere : undefined;
}

export function PanneauDesJours(
  { choix, jours, faits, lecture, etroit, message, onPoser, onPortee, onJoursOuvres, onFermer }: {
    readonly choix: JoursChoisis;
    /** Les jours choisis, tels que la grille les montre. */
    readonly jours: readonly JourDeLaSemaine[];
    readonly faits: Faits;
    readonly lecture: Lecture;
    readonly etroit: boolean;
    /** Ce que le dernier geste a fait, avec son « Annuler ». */
    readonly message: React.ReactNode;
    readonly onPoser: (p: Pinceau) => void;
    readonly onPortee: (p: Portee) => void;
    readonly onJoursOuvres: () => void;
    readonly onFermer: () => void;
  }
) {
  const panneau = useRef<HTMLElement | null>(null);
  const premier = jours[0] as JourDeLaSemaine;
  const parJour = useMemo(() => jours.map((j) => moities(j, lecture)), [jours, lecture]);
  const vises = creneauxDeLaPortee(choix.portee);
  const visees = parJour.flatMap((deux) => deux.filter((m) => vises.includes(m.creneau)));
  const etat = commune(visees.map(etatDe));
  const occupants = visees.flatMap((m) => m.occupants);
  const lieu = occupants.length === 0 ? undefined : commune(occupants.map((o) => o.lieu));
  const affectations = useMemo(
    () => affectationsPossibles(faits, new Set(parJour.flatMap((d) => d.flatMap((m) => m.occupants.map((o) => o.cle)))), premier.date),
    [faits, parJour, premier.date]
  );
  const corriges = jours.some((j) => j.parMission.some((l) => l.ajuste));
  const partagee = jours.length === 1 && parJour[0] !== undefined && !memesMoities(parJour[0]) ? parJour[0] : null;
  const enTrop = jours.filter((j) => j.retenu > 1.01).length;

  /* Le panneau couvre le bas de l'écran, au téléphone comme à l'ordinateur : le
     24 décembre qu'on venait de toucher passait dessous. On remonte le premier
     jour choisi au-dessus de lui, une fois. */
  const date = premier.date;
  useEffect(() => {
    const jour = document.querySelector<HTMLElement>(`[data-date="${date}"]`);
    const haut = panneau.current?.getBoundingClientRect().top ?? 0;
    const bas = jour?.getBoundingClientRect().bottom ?? 0;
    if (bas > haut && haut > 0) window.scrollBy({ top: bas - haut + 24 });
  }, [date]);

  const titre = jours.length > 1 ? `${jours.length} jours choisis`
    : majuscule(etroit ? JOUR_COURT.format(new Date(`${premier.date}T00:00:00Z`)) : jourEnToutesLettres(premier.date));
  const chome = jours.length > 1 ? null : premier.nomDuFerie !== null ? `férié, ${premier.nomDuFerie.nom}` : premier.weekEnd ? 'week-end' : null;

  const puce = (allume: boolean, nom: string, onClick: () => void, pastille?: string, infobulle?: string) => (
    <button
      key={nom} type="button" className={allume ? `${styles.puce} ${styles.allumee}` : styles.puce}
      aria-pressed={allume} onClick={onClick} {...(infobulle !== undefined ? { title: infobulle } : {})}
    >
      {pastille !== undefined && <i style={{ background: pastille }} aria-hidden="true" />}
      {nom}
    </button>
  );

  return (
    <section
      ref={panneau} className={`${styles.panneau} ${etroit ? styles.feuille : ''}`} aria-label="Jours choisis" data-hors-graphe=""
      onKeyDown={(e) => { if (e.key === 'Escape') onFermer(); }}
    >
      <div className={styles.tete}>
        <b role="status">{titre}{chome !== null && <small>{chome}</small>}</b>
        <button type="button" className={styles.lien} onClick={onJoursOuvres}>
          {etroit ? 'Tous les jours ouvrés' : 'Choisir tous les jours ouvrés'}
        </button>
        {message}
        <button type="button" className={`${styles.lien} ${styles.fermer}`} onClick={onFermer}>Fermer</button>
      </div>
      {choix.sautes.length > 0 && !choix.applique && <p className={styles.note}>Laissés de côté : {direLesSauts(choix.sautes)}.</p>}
      {enTrop > 0 && (
        <p className={styles.trop}>
          {enTrop === 1 ? 'Plus d’une journée posée le même jour' : `${enTrop} jours portent plus d’une journée`} : touche la mission qui garde la place.
        </p>
      )}

      {partagee !== null && (
        <div className={styles.moities} role="group" aria-label="Moitié de la journée">
          {partagee.map((m) => (
            <button
              key={m.creneau} type="button" aria-pressed={choix.portee === m.creneau}
              className={choix.portee === m.creneau ? `${styles.moitie} ${styles.moitieChoisie}` : styles.moitie}
              onClick={() => onPortee(m.creneau)}
            >
              <span>{m.creneau === 'matin' ? 'Matin' : 'Après-midi'}</span>
              <span>
                {m.occupants.length === 0 ? <b>{m.conge ? 'Congé' : 'Libre'}</b> : m.occupants.map((o) => (
                  <span key={o.cle}>
                    <b><i style={{ background: (lecture.teintes.get(o.cle) ?? TEINTE_NEUTRE).pastille }} aria-hidden="true" />{o.nom}</b>
                    <small className={o.lieu === null ? styles.aPreciser : undefined}>{o.lieu === null ? 'lieu à préciser' : NOM_LIEU[o.lieu]}</small>
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className={styles.cote}>
      {occupants.length > 0 && (
        <div className={styles.groupe} role="group" aria-label="Où">
          <span aria-hidden="true">Où</span>
          {LIEUX.map(([l, nom]) => puce(lieu === l, nom, () => onPoser({ type: 'lieu', lieu: l as Lieu | null })))}
        </div>
      )}
      <div className={styles.groupe} role="group" aria-label="Quand">
        <span aria-hidden="true">Quand</span>
        {(partagee === null ? PORTEES : PORTEES.slice(0, 1)).map(([p, nom]) => (
          puce(choix.portee === p, partagee === null ? nom : 'Toute la journée', () => onPortee(p))
        ))}
      </div>
      </div>
      <div className={styles.groupe} role="group" aria-label="Quoi">
        <span aria-hidden="true">Quoi</span>
        {affectations.map((a) => (
          puce(etat === a.cle, a.nom, () => onPoser(a.pinceau), (lecture.teintes.get(a.cle) ?? TEINTE_NEUTRE).pastille, a.titre)
        ))}
        {puce(etat === 'conge', 'Congé', () => onPoser({ type: 'conge' }), 'color-mix(in srgb, var(--sable) 45%, var(--panel))')}
        {puce(etat === 'libre', 'Libre', () => onPoser({ type: 'libre' }), 'var(--tint-3)')}
        {/* Seulement s'il y a quelque chose à défaire : un bouton toujours là
            qui ne fait rien apprend à ne plus le regarder. */}
        {corriges && puce(false, 'Remettre comme prévu', () => onPoser({ type: 'effacer' }), undefined, 'Retire tes corrections : les jours reprennent le rythme de la mission')}
      </div>
      {affectations.length === 0 && (
        <p className={styles.note}>
          Aucune mission active : rien à quoi rattacher ces jours. <a href="#/activite/nouvelle-mission">Ajouter une mission</a>
        </p>
      )}
    </section>
  );
}

const JOUR_COURT = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

function direLesSauts(sautes: Plage['sautes']): string {
  const combien = (motif: string): number => sautes.filter((s) => s.motif === motif).length;
  return [
    combien('weekEnd') > 0 ? `${pluriel(combien('weekEnd'), 'jour')} de week-end` : '',
    ...sautes.filter((s) => s.motif === 'ferie').map((s) => s.nom ?? 'un férié'),
    combien('conge') > 0 ? `${pluriel(combien('conge'), 'jour')} de congé` : ''
  ].filter((x) => x !== '').join(', ');
}

/** Ce que la page dit du dernier geste. */
export type Retour =
  | { readonly id: number; readonly pinceau: Pinceau; readonly portee: Portee; readonly application: Application }
  | { readonly id: number; readonly annules: number };

const DUREE_DU_MESSAGE = 8000;

/**
 * Le dernier geste en une phrase, avec « Annuler » — et Ctrl+Z.
 *
 * Six jours changent d'un coup : le message le dit, et « Annuler » les rétablit
 * tous ensemble. Le message s'efface au bout de huit secondes ; Ctrl+Z reste
 * valable après, et remonte vingt gestes.
 *
 * Toujours dans le document, vide entre deux gestes : une région annoncée doit
 * exister AVANT que son texte change, sinon le lecteur d'écran ne dit rien.
 */
export function MessageDuGeste({ retour, faits, peutAnnuler, onAnnuler, onExpire }: {
  readonly retour: Retour | null;
  readonly faits: Faits;
  readonly peutAnnuler: boolean;
  readonly onAnnuler: () => void;
  readonly onExpire: () => void;
}) {
  const id = retour?.id ?? null;
  useEffect(() => {
    if (id === null) return undefined;
    const minuteur = window.setTimeout(onExpire, DUREE_DU_MESSAGE);
    return () => window.clearTimeout(minuteur);
  }, [id, onExpire]);

  /* Ctrl+Z (⌘Z) défait le dernier geste du planning — pas la frappe d'un champ,
     ni ce qui se passe dans un panneau ouvert par-dessus la grille. */
  useEffect(() => {
    if (!peutAnnuler) return undefined;
    const ecouter = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
      const cible = e.target instanceof Element ? e.target : null;
      if (cible?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]') != null) return;
      e.preventDefault();
      onAnnuler();
    };
    document.addEventListener('keydown', ecouter);
    return () => document.removeEventListener('keydown', ecouter);
  }, [peutAnnuler, onAnnuler]);

  return (
    <p className={styles.message} role="status">
      {retour !== null && (
        <>
          {'annules' in retour
            ? (retour.annules === 0 ? 'Rien à annuler : ces jours ont été réécrits depuis.' : 'Annulé : les jours sont revenus à leur état d’avant.')
            : phrase(retour, faits)}
          {'application' in retour && peutAnnuler && !aucunChangement(retour.application.changements) && (
            <button type="button" className={styles.lien} onClick={onAnnuler}>Annuler</button>
          )}
        </>
      )}
    </p>
  );
}

function phrase({ application: a, pinceau: p, portee }: Extract<Retour, { readonly application: Application }>, faits: Faits): string {
  const n = a.jours.length;
  const apresArret = a.sautes.length === 0 ? '' : ` ${majuscule(pluriel(a.sautes.length, 'jour'))} après l’arrêt du client, laissé${a.sautes.length > 1 ? 's' : ''} de côté.`;
  if (n === 0) return `Rien de posé.${apresArret}`;
  if (aucunChangement(a.changements)) {
    return `${p.type === 'effacer' ? 'Rien à retirer : ces jours suivent déjà le rythme.' : 'Rien à changer : c’était déjà le cas.'}${apresArret}`;
  }
  const quoi = portee === 'journee' || p.type === 'effacer' ? pluriel(n, 'jour')
    : portee === 'matin' ? pluriel(n, 'matin') : `${n} après-midi`;
  const e = p.type === 'travail'
    ? faits.missions.find((m) => m.id === p.missionId) : undefined;
  const nom = p.type !== 'travail' ? '' : (e?.entites.find((x) => x.id === p.entiteId)?.nom || e?.clientNom) ?? 'la mission';
  const suite = p.type === 'travail' ? `pour ${nom}${p.lieu !== null ? `, ${NOM_LIEU[p.lieu]}` : ''}`
    : p.type === 'lieu' ? (p.lieu === null ? 'sans lieu précisé' : NOM_LIEU[p.lieu])
      : p.type === 'conge' ? 'en congé'
        : p.type === 'libre' ? `libéré${n > 1 ? 's' : ''}` : `remis au rythme de la mission`;
  return `${quoi} ${suite}.${apresArret}`;
}
