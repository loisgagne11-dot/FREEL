import { useMemo } from 'react';
import { useFaits } from '../../state/store';
import { realiseEtEncaisse } from '../../state/selecteurs.analyse';
import { type TravailSansPlanning, prevuEtEncaisse } from '../../state/selecteurs.analyse.prevu';
import { type Periode, moisDessines } from '../../state/selecteurs.periode';
import type { Mois } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur, formaterJours } from '../format';
import { deMoisAMois, libellePeriode, moisSeul } from './Activite.analyse.lecture';
import { MOIS_COURTS, rangDuMois } from './Activite.missions.titre';
import st from './Activite.analyse.module.css';
import v from './Activite.analyse.dues.module.css';

/**
 * « D'où vient le prévu », mission par mission (planche
 * `analyse-retours-28-decembre.html`) : « sur quoi est basé le prévu ? je le
 * comprends pas » (propriétaire, 28/12). Les lignes font le total, et ce qui
 * n'y est pas se dit : une mission sans jour y valait zéro en silence.
 */

const jours = (n: number): string => `${formaterJours(n)} jour${n >= 2 ? 's' : ''}`;
const moisEtAnnee = (m: Mois): string => `${MOIS_COURTS[rangDuMois(m)] ?? ''} ${m.slice(0, 4)}`;

export function CarteComposition({ periode }: { readonly periode: Periode }) {
  const faits = useFaits((e) => e.faits);
  const x = useMemo(() => {
    const maintenant = new Date();
    return prevuEtEncaisse(faits, realiseEtEncaisse(faits, maintenant, moisDessines(faits, periode) ?? null), maintenant);
  }, [faits, periode]);
  if (x === null) return <p className={st.indication}>Aucune mission n’a de jours sur cette période.</p>;
  const { missions, conges, sansPlanning, du, au } = x.composition;
  const nomPeriode = periode.pas === 'creation' ? 'depuis la création' : `${periode.pas === 'trimestre' ? 'au' : 'en'} ${libellePeriode(periode)}`;
  const tarif = new Map(faits.missions.map((m) => [m.id, m.tjm]));
  const compte = new Set(missions.map((m) => m.clientNom.trim().toLowerCase()));
  return (
    <section className={st.carte}>
      <h2>D’où vient le prévu</h2>
      <p className={v.total}><Montant>{eur(x.prevu)}</Montant> <small>HT</small></p>
      {missions.length === 0
        ? <p className={v.etat}>Aucun jour au planning sur cette période</p>
        : (<>
          <p className={v.etat}>Travail {du === au ? `de ${moisEtAnnee(du)}` : `de ${moisEtAnnee(du)} à ${moisEtAnnee(au)}`}, payé {nomPeriode}</p>
          <dl className={v.compte}>
            {missions.map((m) => {
              const t = m.jours > 0 ? m.montant / m.jours : 0;
              const seul = Math.abs(t - (tarif.get(m.missionId) ?? 0)) < 0.5;
              return (
                <div key={m.missionId}>
                  <dt>{m.nom}<small>{m.nom === m.clientNom ? '' : `${m.clientNom}, `}{jours(m.jours)} à <Montant>{eur(t)}</Montant>{seul ? '' : ' en moyenne'}</small></dt>
                  <dd><Montant>{eur(m.montant)}</Montant></dd>
                </div>
              );
            })}
            {conges.montant > 0 && (
              <div>
                <dt>Tes congés<small>{faits.joursDeReposParAn} par an, {formaterJours(conges.jours)} tombe{conges.jours >= 2 ? 'nt' : ''} un jour de mission</small></dt>
                <dd><Montant>−{eur(conges.montant)}</Montant></dd>
              </div>
            )}
            <div className={v.somme}><dt>Prévu {nomPeriode}</dt><dd><Montant>{eur(x.prevu)}</Montant></dd></div>
          </dl>
        </>)}
      {sansPlanning.map((s) => <Manque key={s.clientNom} s={s} partiel={compte.has(s.clientNom.trim().toLowerCase())} />)}
    </section>
  );
}

/** Des factures payées que rien n'annonçait : on ne devine pas les jours, on les demande. */
function Manque({ s, partiel }: { readonly s: TravailSansPlanning; readonly partiel: boolean }) {
  const [premier, dernier] = [s.mois[0], s.mois[s.mois.length - 1]];
  if (premier === undefined || dernier === undefined) return null;
  const suivis = (Number(dernier.slice(0, 4)) - Number(premier.slice(0, 4))) * 12 + Number(dernier.slice(5)) - Number(premier.slice(5)) + 1 === s.mois.length;
  const quand = suivis ? deMoisAMois(premier, dernier) : `en ${s.mois.map((m) => moisSeul(m)).join(', ')}`;
  return (
    <div className={v.manque}>
      <b>◇ {s.clientNom} ne compte pas{partiel ? ' en entier' : ''}</b>
      <p>Aucun planning {quand}, alors que {s.factures > 1 ? `${s.factures} factures sont payées` : 'une facture est payée'}, <Montant>{eur(s.montant)}</Montant> HT.</p>
      <a className={v.action} href={s.missionId === null ? '#/activite/missions' : `#/activite/mission-${encodeURIComponent(s.missionId)}`}>
        {s.missionId === null ? 'Voir tes missions' : 'Renseigner ses jours'}
      </a>
    </div>
  );
}
