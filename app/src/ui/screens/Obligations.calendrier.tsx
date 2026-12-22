import { useState } from 'react';
import type { DateISO } from '../../domain/types';
import type { Obligation } from '../../domain/calculs/obligations';
import { AvecInfo } from '../components/Intitule';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useTelephone } from '../useTelephone';
import {
  type Signe, etatDeLigne, moisCourt, moisDuCalendrier, moisLongDe, montantLisible, nomCourt, nomDeCase, signeDe
} from './Obligations.lecture';
import { LigneObligation } from './Obligations.liste';
import { SigneDEtat } from './Obligations.signe';
import styles from './Obligations.module.css';

/**
 * Le calendrier d'une année : un mois par colonne, chaque démarche écrite.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * IL REMPLACE LA FRISE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La frise croisait cinq lignes, douze mois et un signe : il fallait lire les
 * trois pour savoir ce qui tombait en octobre, et deviner combien. Ici, le nom
 * et le montant sont dans la case. Le fait est PLEIN, le prévu est en tirets :
 * les deux ne se confondent pas, même en gris.
 *
 * Au téléphone, une case de 27 px ne porterait ni nom ni cible : douze boutons
 * sur deux rangs, un signe par démarche, et le mois touché écrit les siennes
 * dessous. Le mois en cours est ouvert d'office — un calendrier qui n'écrit rien
 * tant qu'on ne l'a pas touché ne dit pas qu'il se touche.
 */
export function CalendrierObligations({ obligations, annee, annees, aujourdhui, choisie, onAnnee, onOuvrir, onAgenda }: {
  readonly obligations: readonly Obligation[];
  readonly annee: number;
  readonly annees: readonly number[];
  readonly aujourdhui: DateISO;
  /** La démarche qu'on vient d'ouvrir d'ici, cernée. */
  readonly choisie: string | null;
  readonly onAnnee: ((annee: number) => void) | undefined;
  readonly onOuvrir: (o: Obligation) => void;
  readonly onAgenda: () => void;
}) {
  const telephone = useTelephone();
  const mois = moisDuCalendrier(obligations, annee);
  const courant = annee === Number(aujourdhui.slice(0, 4)) ? Number(aujourdhui.slice(5, 7)) - 1 : null;
  /* Le mois touché, pour SON année : changer d'année rouvre le mois en cours,
     ou aucun, sans effet à écrire. */
  const [touche, setTouche] = useState<{ readonly annee: number; readonly mois: number } | null>(null);
  const ouvert = touche?.annee === annee ? touche.mois : courant;
  const jour = (i: number): string => `${annee}-${String(i + 1).padStart(2, '0')}-01`;
  const portes = new Set(mois.flat().map(signeDe));

  return (
    <section className={styles.carte} aria-labelledby="titre-calendrier">
      <div className={styles.entete}>
        <AvecInfo
          libelle="Comment lire le calendrier"
          info={(
            <>
              Chaque démarche est au mois où tu l’as faite, ou à sa date limite. Plein&nbsp;: fait. Tirets&nbsp;: prévu.
              «&nbsp;≈&nbsp;»&nbsp;: estimé sur ce que tu as encaissé à ce jour. «&nbsp;?&nbsp;»&nbsp;: une date passée avant que
              FREEL la suive&nbsp;; ouvre-la pour répondre.
            </>
          )}
        >
          <h2 id="titre-calendrier" className={styles.titreCarte}>{telephone ? 'Calendrier' : `Le calendrier de ${annee}`}</h2>
        </AvecInfo>
        {onAnnee !== undefined && (
          <div className={styles.segment} role="group" aria-label="Année">
            {annees.map((a) => (
              <button key={a} type="button" className={a === annee ? `${styles.option} ${styles.choisie}` : styles.option}
                aria-pressed={a === annee} onClick={() => onAnnee(a)}>{a}</button>
            ))}
          </div>
        )}
      </div>

      <ul className={telephone ? styles.grilleTelephone : styles.grille} aria-label={`Démarches de ${annee}`}>
        {mois.map((demarches, i) => (telephone
          ? (
            <li key={i}>
              <button type="button" className={`${styles.touche} ${i === ouvert ? styles.toucheOuverte : ''} ${i === courant ? styles.moisCourant : ''}`}
                aria-expanded={i === ouvert}
                aria-label={`${moisLongDe(jour(i))}, ${demarches.length === 0 ? 'aucune démarche' : `${demarches.length} démarche${demarches.length > 1 ? 's' : ''}`}`}
                onClick={() => setTouche({ annee, mois: i })}>
                <span className={styles.nomMois}>{moisCourt(jour(i))}</span>
                {demarches.map((o) => (
                  <span key={o.id} className={`${styles.jeton} ${styles[o.nature] ?? ''} ${styles[`jeton_${signeDe(o)}`] ?? ''}`} aria-hidden="true" />
                ))}
              </button>
            </li>
          )
          : (
            <li key={i} className={i === courant ? `${styles.mois} ${styles.moisCourant}` : styles.mois}
              aria-label={moisLongDe(jour(i))}>
              <span className={styles.nomMois}>{moisCourt(jour(i))}</span>
              {demarches.map((o) => <Case key={o.id} o={o} aujourdhui={aujourdhui} choisie={o.id === choisie} onOuvrir={onOuvrir} />)}
            </li>
          )))}
      </ul>

      {telephone && (
        <div className={styles.duMois} role="region" aria-label={ouvert === null ? 'Démarches du mois' : `Démarches de ${moisLongDe(jour(ouvert))}`}>
          {ouvert === null
            ? <p className={styles.vide}>Touche un mois pour voir ses démarches.</p>
            : (mois[ouvert] ?? []).length === 0
              ? <p className={styles.vide}>Rien en {moisLongDe(jour(ouvert))}.</p>
              : (mois[ouvert] ?? []).map((o) => (
                <LigneObligation key={o.id} obligation={o} aujourdhui={aujourdhui} onOuvrir={onOuvrir} />
              ))}
        </div>
      )}

      <div className={styles.pied}>
        {!telephone && (
          <p className={styles.legende}>
            {LEGENDE.filter(([s]) => portes.has(s)).map(([s, mot]) => <span key={s}><SigneDEtat signe={s} /> {mot}</span>)}
          </p>
        )}
        <AvecInfo libelle="Ce que contient le fichier" info="Un fichier à importer dans ton agenda. Sans serveur, il ne se met pas à jour seul.">
          <button type="button" className={styles.lienVert} onClick={onAgenda}>Mettre dans mon agenda</button>
        </AvecInfo>
      </div>
    </section>
  );
}

const LEGENDE: readonly (readonly [Signe, string])[] = [
  ['fait', 'fait'], ['en_retard', 'en retard'], ['a_faire', 'à faire'], ['en_cours', 'paiement attendu'],
  ['a_venir', 'prévu'], ['non_suivi', 'pas noté']
];

function Case({ o, aujourdhui, choisie, onOuvrir }: {
  readonly o: Obligation; readonly aujourdhui: DateISO; readonly choisie: boolean; readonly onOuvrir: (o: Obligation) => void;
}) {
  const signe = signeDe(o);
  const montant = montantLisible(o, eur);
  const { etat, quand } = etatDeLigne(o, aujourdhui);
  return (
    <button type="button"
      className={`${styles.case} ${styles[o.nature] ?? ''} ${styles[`case_${signe}`] ?? ''} ${choisie ? styles.caseChoisie : ''}`}
      title={`${nomCourt(o, aujourdhui)}, ${etat === null ? '' : `${etat}, `}${quand}`}
      onClick={() => onOuvrir(o)}>
      <span className={styles.nomCase}><SigneDEtat signe={signe} />{' '}{nomDeCase(o)}</span>
      <span className={styles.horsEcran}>, {etat === null ? '' : `${etat}, `}{quand}</span>
      {montant !== '—' && <span className={styles.montantCase}><Montant>{montant}</Montant></span>}
    </button>
  );
}
