import { type ReactNode, useMemo } from 'react';
import { useFaits } from '../../state/store';
import { joursNecessaires, journeeFacturee } from '../../state/selecteurs.analyse.besoin';
import { poidsParClientEntre, previsionDuMoisParMission } from '../../state/selecteurs.activite';
import { type Periode, bornesDeLaPeriode, exerciceDeLaPeriode } from '../../state/selecteurs.periode';
import { plafondDeLAnnee } from '../../state/selecteurs.tresorerie';
import { totaliserPrevisions } from '../../domain/calculs/prevision';
import type { Mois } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur, formaterJours } from '../format';
import { joursEntiers, moisSeul } from './Activite.analyse.lecture';
import { CarteMois } from './Activite.analyse.mois';
import type { Ouvrir } from './Activite.analyse.pieces';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/**
 * Le troisième onglet : ce que ton travail produit. Le chiffre d'affaires à
 * gauche ; à droite, quatre repères, chacun avec sa barre — la carte entière est
 * derrière.
 */
export function OngletJournees({ periode, telephone, mois, onOuvrir }: {
  readonly periode: Periode; readonly telephone: boolean; readonly mois: Mois; readonly onOuvrir: Ouvrir;
}) {
  const faits = useFaits((e) => e.faits);
  const exercice = exerciceDeLaPeriode(periode);
  const plafond = useMemo(() => (exercice === null ? null : plafondDeLAnnee(faits, new Date(), exercice)), [faits, exercice]);
  const prevu = useMemo(() => totaliserPrevisions(previsionDuMoisParMission(faits, mois).map((p) => p.prevision), mois), [faits, mois]);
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

  const d = journee.statut === 'refuse' || journee.valeur.missions.length !== 1 ? null : journee.valeur.missions[0]?.maintenant ?? null;
  const parts = d === null ? [] : [
    { nom: 'cotisations', v: d.cotisations + d.formation, fond: 'var(--c-urssaf)' }, { nom: 'impôt', v: d.impot ?? 0, fond: 'var(--c-impot)' },
    { nom: 'dépenses', v: d.depenses + d.cfe, fond: 'var(--muted-2)' }
  ].filter((x) => x.v >= 0.5).sort((x, y) => y.v - x.v);
  const utiles = jours === null || jours === undefined ? null : joursEntiers(jours.jours);
  const tenus = prevu.joursRetenus;

  return (
    <div className={st.rangee}>
      <CarteMois telephone={telephone} periode={periode} />
      <section className={`${st.carte} ${o.reperes}`} aria-label="Ton activité, en bref">
        <Repere
          nom={d === null ? 'Sur une journée' : <>Sur une journée à <Montant>{eur(d.tjm)}</Montant></>}
          valeur={nets.length === 0 ? '—' : <Montant>{Math.round(netMin) === Math.round(netMax) ? eur(netMin) : <>{Math.round(netMin)} à {eur(netMax)}</>}</Montant>}
          note={nets.length === 0 ? 'aucune mission en cours' : `te restent${d?.impot === null ? ', avant impôt' : ''}${nets.length > 1 ? `, ${nets.length} missions` : ''}`}
          barre={d === null ? [] : [{ v: Math.max(0, d.reste), fond: 'var(--green)' }, ...parts]} onOuvrir={() => onOuvrir('tjm')}
        >
          {parts.length > 0 && (
            <span className={o.legende}>
              {parts.map((x) => <span key={x.nom}><i className={o.cle} style={{ background: x.fond }} aria-hidden="true" />{x.nom} <Montant>{Math.round(x.v)}</Montant></span>)}
            </span>
          )}
        </Repere>
        <Repere
          nom={`${moisSeul(mois).charAt(0).toUpperCase()}${moisSeul(mois).slice(1)}, au planning`}
          valeur={`${formaterJours(tenus)} jour${tenus >= 2 ? 's' : ''}`}
          note={<><Montant>{eur(prevu.montantRetenu)}</Montant> HT à facturer</>}
          barre={utiles === null || tenus <= 0 ? [] : [
            { v: Math.min(tenus, utiles), fond: 'var(--green)' }, { v: tenus - utiles, fond: 'var(--green-lite)' }, { v: utiles - tenus, fond: 'var(--tint-3)' }
          ]}
          onOuvrir={() => onOuvrir('prevu')}
        />
        <button type="button" className={o.repereSuite} aria-haspopup="dialog" onClick={() => onOuvrir('besoin')}>
          <span>{utiles === null || besoin.statut === 'refuse' ? 'Jours à travailler par mois\u00a0: pas encore calculable'
            : <>{utiles} jour{utiles > 1 ? 's' : ''} par mois suffi{utiles > 1 ? 'sent' : 't'} pour <Montant>{eur(besoin.valeur.besoin)}</Montant> {besoin.valeur.avantImpot ? 'avant impôt' : 'net'}</>}</span>
          <span className={o.chevron} aria-hidden="true">›</span>
        </button>
        <Repere
          nom={marge < 0 ? 'Au-dessus du seuil de CA micro' : 'Avant le seuil de CA micro'}
          valeur={p === null ? '—' : <Montant>{eur(Math.abs(marge))}</Montant>}
          note={p === null ? 'se lit sur une année' : marge < 0 ? 'HT de dépassement prévu' : 'HT de marge prévue'}
          barre={p === null ? [] : [
            { v: p.encaisse, fond: 'var(--green)' }, { v: p.projete - p.encaisse, fond: 'var(--green-lite)' }, { v: marge, fond: 'var(--tint-3)' }
          ]}
          onOuvrir={() => onOuvrir('seuil')}
        >
          {p !== null && (p.alerte === 'aucune'
            ? <><Montant>{eur(p.projete)}</Montant> HT projetés sur <Montant>{eur(p.plafond)}</Montant> HT</>
            : <span className={o.mauvais}>{p.alerte === 'deux_annees' ? '▲ deux années au-dessus' : `◇ ${p.alerte === 'cette_annee' ? p.annee : p.annee - 1} au-dessus`}</span>)}
        </Repere>
        <Repere
          nom="Ton premier client" valeur={premier === undefined ? '—' : `${Math.round(premier.part * 100)} %`}
          note={premier === undefined ? 'rien d’encaissé' : 'de ton chiffre d’affaires'}
          barre={premier === undefined ? [] : [{ v: premier.part, fond: 'var(--amber)' }, { v: 1 - premier.part, fond: 'var(--tint-3)' }]}
          onOuvrir={() => onOuvrir('clients')}
        />
      </section>
    </div>
  );
}

/** Un nombre, ce qu'il veut dire, et sa mesure en barre : cinq lignes de même poids ne disaient pas laquelle lire. */
function Repere({ nom, valeur, note, barre, onOuvrir, children }: {
  readonly nom: ReactNode; readonly valeur: ReactNode; readonly note: ReactNode; readonly children?: ReactNode;
  readonly barre: readonly { readonly v: number; readonly fond: string }[]; readonly onOuvrir: () => void;
}) {
  return (
    <button type="button" className={o.repereCarte} aria-haspopup="dialog" onClick={onOuvrir}>
      <span className={o.repereNom}>{nom}</span>{' '}
      <span className={o.repereValeur}><b>{valeur}</b>{' '}<span>{note}</span><span className={o.chevron} aria-hidden="true">›</span></span>
      {barre.length > 0 && (
        <span className={o.repereBarre} aria-hidden="true">
          {barre.filter((x) => x.v > 0).map((x) => <i key={x.fond} style={{ flexGrow: x.v, background: x.fond }} />)}
        </span>
      )}
      {children !== undefined && children !== null && <span className={o.repereNote}>{children}</span>}
    </button>
  );
}
