import { useMemo } from 'react';
import { useFaits } from '../../state/store';
import { joursNecessaires, journeeFacturee } from '../../state/selecteurs.analyse.besoin';
import { poidsParClientEntre, previsionDuMoisParMission } from '../../state/selecteurs.activite';
import { type Periode, bornesDeLaPeriode, exerciceDeLaPeriode } from '../../state/selecteurs.periode';
import { plafondDeLAnnee } from '../../state/selecteurs.tresorerie';
import { totaliserPrevisions } from '../../domain/calculs/prevision';
import type { Mois } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { joursEntiers, moisSeul } from './Activite.analyse.lecture';
import { CarteMois } from './Activite.analyse.mois';
import { type Ouvrir, Porte } from './Activite.analyse.pieces';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/**
 * Le troisième onglet : ce que ton travail produit. Le chiffre d'affaires à
 * gauche ; à droite, cinq lignes, chacune avec le nombre qui décide — la carte
 * entière est derrière.
 */
export function OngletJournees({ periode, telephone, mois, onOuvrir }: {
  readonly periode: Periode; readonly telephone: boolean; readonly mois: Mois; readonly onOuvrir: Ouvrir;
}) {
  const faits = useFaits((e) => e.faits);
  const exercice = exerciceDeLaPeriode(periode);
  const plafond = useMemo(() => (exercice === null ? null : plafondDeLAnnee(faits, new Date(), exercice)), [faits, exercice]);
  const prevu = useMemo(() => totaliserPrevisions(previsionDuMoisParMission(faits, mois).map((p) => p.prevision), mois).montantPrevu, [faits, mois]);
  const journee = useMemo(() => journeeFacturee(faits), [faits]);
  const besoin = useMemo(() => joursNecessaires(faits), [faits]);
  const premier = useMemo(() => {
    const b = bornesDeLaPeriode(faits, periode);
    return b === null ? undefined : poidsParClientEntre(faits, b.du, b.au)[0];
  }, [faits, periode]);

  const p = plafond === null || plafond.statut === 'refuse' ? null : plafond.valeur;
  const marge = p === null ? 0 : p.plafond - p.projete;
  const jours = besoin.statut === 'refuse' ? null : besoin.valeur.periodes[0];
  /* Deux missions, deux nets : une moyenne des deux ne serait le net d'aucune
     journée travaillée. */
  const nets = journee.statut === 'refuse' ? [] : journee.valeur.missions.map((m) => m.maintenant.reste);
  const netMin = Math.min(...nets);
  const netMax = Math.max(...nets);

  return (
    <div className={st.rangee}>
      <CarteMois telephone={telephone} periode={periode} />
      <section className={`${st.carte} ${o.colonnePortes}`} aria-label="Ton activité, en bref">
        <ul className={o.portes}>
          <Porte
            nom={marge < 0 ? 'Au-dessus du seuil de CA' : 'Marge sous le seuil de CA'}
            note={p === null ? 'l’exercice, seulement'
              : p.alerte === 'aucune' ? <><span className={o.bon} aria-hidden="true">●</span> année {p.annee}, projetée</>
                : <span className={o.mauvais}>{p.alerte === 'deux_annees' ? '▲ deux années au-dessus' : `◇ ${p.alerte === 'cette_annee' ? p.annee : p.annee - 1} au-dessus`}</span>}
            valeur={p === null ? '—' : <Montant>{eur(Math.abs(marge))}</Montant>}
            plus={p === null ? undefined : (
              <span className={o.jauge} aria-hidden="true">
                <i className={o.plein} style={{ flex: `${p.encaisse} 1 0` }} />
                {p.projete > p.encaisse && <i className={o.pointille} style={{ flex: `${p.projete - p.encaisse} 1 0` }} />}
                {marge > 0 && <i style={{ flex: `${marge} 1 0` }} />}
              </span>
            )}
            onOuvrir={() => onOuvrir('seuil')}
          />
          <Porte nom={`CA prévu en ${moisSeul(mois)}`} valeur={<Montant>{eur(prevu)}</Montant>} onOuvrir={() => onOuvrir('prevu')} />
          <Porte
            nom="TJM net, tout payé"
            {...(nets.length > 1 ? { note: `${nets.length} missions` } : {})}
            valeur={nets.length === 0 ? '—' : (
              <Montant>{Math.round(netMin) === Math.round(netMax) ? eur(netMin) : <>{Math.round(netMin)} à {eur(netMax)}</>}</Montant>
            )}
            onOuvrir={() => onOuvrir('tjm')}
          />
          <Porte
            nom="Jours à travailler par mois"
            note={besoin.statut === 'refuse' ? 'pas encore calculable'
              : <>pour <Montant>{eur(besoin.valeur.besoin)}</Montant> {besoin.valeur.avantImpot ? 'avant impôt' : 'net'}</>}
            valeur={jours === null || jours === undefined ? '—' : `${joursEntiers(jours.jours)} jour${joursEntiers(jours.jours) > 1 ? 's' : ''}`}
            onOuvrir={() => onOuvrir('besoin')}
          />
          <Porte
            nom="Part du premier client" {...(premier === undefined ? { note: 'rien d’encaissé' } : {})}
            valeur={premier === undefined ? '—' : `${Math.round(premier.part * 100)} %`}
            onOuvrir={() => onOuvrir('clients')}
          />
        </ul>
      </section>
    </div>
  );
}
