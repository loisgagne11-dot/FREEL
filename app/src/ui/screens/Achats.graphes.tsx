import { useState } from 'react';
import { type FiltrePoste, type GrapheAchats, type MoisDAchats, type PageAchats, SANS_POSTE, TOUS_LES_POSTES } from '../../state/selecteurs.achats.page';
import { AvecMontants, Montant } from '../components/Montant';
import { eur, moisLong } from '../format';
import { nomDuPoste } from './Achats.carte';
import { enK, graduationsDe } from '../graduations';
import styles from './Achats.graphes.module.css';

/**
 * Les deux graphes d'Achats (lot 136, planche `achats-categories.html`) : mois
 * par mois, et par catégorie. Les mêmes deux couleurs partout : ce qui revient,
 * ce qui est ponctuel.
 */

const total = (m: MoisDAchats): number => m.revient + m.ponctuel;
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const abrege = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const nomCourt = (m: string): string => abrege.format(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));

export function MoisParMois({ titre, graphe, telephone, dansLaPeriode }: {
  readonly titre: string;
  readonly graphe: GrapheAchats;
  readonly telephone: boolean;
  /** Les mois hors de la période choisie s'effacent, ils ne disparaissent pas : c'est à eux qu'on la compare. */
  readonly dansLaPeriode: (m: string) => boolean;
}) {
  const [vu, setVu] = useState<string | null>(null);
  const { mois, moyenne } = graphe;
  const max = mois.reduce((x, m) => Math.max(x, total(m)), 0);
  // De l'air au-dessus de la plus haute barre, pour son montant.
  const haut = max * 1.12;
  const pct = (v: number): string => `${haut > 0 ? (v / haut) * 100 : 0}%`;
  const plusHaut = mois.find((m) => total(m) === max && max > 0);
  const montre = mois.find((m) => m.mois === vu) ?? null;
  const fin = mois.findIndex((m) => m === montre) > 5;
  return (
    <section className={styles.graphe} aria-label="Mois par mois">
      <h3><AvecMontants>{titre}</AvecMontants></h3>
      <p className={styles.legende}>
        {mois.some((m) => m.revient > 0) && <span><i data-part="revient" aria-hidden="true" />revient</span>}
        {mois.some((m) => m.ponctuel > 0) && <span><i data-part="ponctuel" aria-hidden="true" />ponctuel</span>}
        {moyenne !== null && <span><i data-part="moyenne" aria-hidden="true" /><Montant>{eur(moyenne)}</Montant>&nbsp;{telephone ? 'en moyenne' : 'par mois en moyenne'}</span>}
      </p>
      <div className={styles.cadre}>
        <div className={styles.axe} aria-hidden="true">
          {[...graduationsDe(0, haut), 0].map((v) => <span key={v} data-axe="" style={{ bottom: pct(v) }}><Montant>{enK(v)}</Montant></span>)}
        </div>
        <div className={styles.trace}>
          {[...graduationsDe(0, haut), 0].map((v) => <hr key={v} aria-hidden="true" data-zero={v === 0} style={{ bottom: pct(v) }} />)}
          <ul onPointerLeave={() => setVu(null)}>
            {mois.map((m) => (
              <li key={m.mois} data-hors={!dansLaPeriode(m.mois)} data-vu={vu === m.mois}
                onPointerEnter={() => setVu(m.mois)} onPointerDown={() => setVu(m.mois)}>
                <span className={styles.horsEcran}>
                  {majuscule(moisLong(m.mois))}&nbsp;: <Montant>{eur(total(m))}</Montant>{m.revient > 0 && <>, dont <Montant>{eur(m.revient)}</Montant> qui revient</>}
                </span>
                {m === plusHaut && montre === null && <b aria-hidden="true" style={{ bottom: pct(max) }}><Montant>{eur(max)}</Montant></b>}
                {m.ponctuel > 0 && <i data-part="ponctuel" style={{ height: pct(m.ponctuel) }} />}
                {m.revient > 0 && <i data-part="revient" style={{ height: pct(m.revient) }} />}
              </li>
            ))}
          </ul>
          {moyenne !== null && <hr aria-hidden="true" className={styles.moyenne} style={{ bottom: pct(moyenne) }} />}
          {montre !== null && (
            <p className={styles.bulle} data-fin={fin} aria-hidden="true">
              <b>{majuscule(moisLong(montre.mois))}</b> <Montant>{eur(total(montre))}</Montant>
              {montre.revient > 0 && montre.ponctuel > 0 && <small><Montant>{eur(montre.revient)}</Montant> revient, <Montant>{eur(montre.ponctuel)}</Montant> ponctuel</small>}
            </p>
          )}
        </div>
        <div className={styles.mois} aria-hidden="true">
          {mois.map((m) => <span key={m.mois} data-axe="">{telephone ? nomCourt(m.mois).charAt(0).toUpperCase() : nomCourt(m.mois)}</span>)}
        </div>
      </div>
    </section>
  );
}

/** Une barre par catégorie, de la plus chère à la moins chère. La toucher montre ses mois et ses achats. */
export function ParCategorie({ postes, choisi, telephone, onChoisir }: {
  readonly postes: PageAchats['postes'];
  readonly choisi: FiltrePoste;
  readonly telephone: boolean;
  readonly onChoisir: (p: FiltrePoste) => void;
}) {
  const max = postes[0]?.montant ?? 0;
  const tout = postes.reduce((s, p) => s + p.montant, 0);
  if (!(max > 0)) return null;
  return (
    <section className={styles.graphe} aria-label="Par catégorie">
      {!telephone && <h3>Par catégorie</h3>}
      <ul className={styles.categories}>
        {postes.map((p) => {
          const filtre: FiltrePoste = p.categorie ?? SANS_POSTE;
          return (
            <li key={filtre}>
              <button type="button" aria-pressed={choisi === filtre} data-efface={choisi !== TOUS_LES_POSTES && choisi !== filtre}
                onClick={() => onChoisir(choisi === filtre ? TOUS_LES_POSTES : filtre)}>
                <span data-vide={p.categorie === null}>{nomDuPoste(p.categorie)}</span>
                <span className={styles.barre} aria-hidden="true">
                  {p.revient > 0 && <i data-part="revient" style={{ width: `${(p.revient / max) * 100}%` }} />}
                  {p.montant - p.revient > 0.005 && <i data-part="ponctuel" style={{ width: `${((p.montant - p.revient) / max) * 100}%` }} />}
                </span>
                <b><Montant>{eur(p.montant)}</Montant></b>
                {!telephone && <small>{Math.round((p.montant / tout) * 100)}&nbsp;%</small>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
