import { useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { origineDuPassage, type Franchissement } from '../../state/selecteurs.passageTva';
import { dateCourte, eur, moisLong } from '../format';
import { Montant } from '../components/Montant';
import { jourMoisAnnee, moisSeul } from './Tresorerie.lecture';
import type { DateISO } from '../../domain/types';
import st from './Config.tva.passage.module.css';

/** Les derniers seulement : c'est là que le seuil est dépassé, et un an d'encaissements ferait une page. */
const MONTRES = 3;
const NOMS = { base: 'de base', majore: 'majoré' } as const;

/**
 * « D'où vient cette date » (lot 105, planche `tva-due-ou-pas`, vue 3) : les
 * encaissements un par un jusqu'au dépassement. Une ligne fausse se voit ici,
 * et la date avec elle — l'application l'affirmait sans rien montrer.
 */
export function OrigineDeLaDate() {
  const faits = useFaits((e) => e.faits);
  const o = useMemo(() => origineDuPassage(faits), [faits]);
  const [tout, setTout] = useState(false);
  if (o === null) return <p>La TVA n’est pas due : aucun seuil n’est dépassé.</p>;
  const f = o.franchissement;
  const lignes = f === null ? [] : [...f.encaissements].reverse();
  const montrees = tout ? lignes : lignes.slice(0, Math.max(MONTRES, 1 + lignes.findIndex((l) => l.depasse !== null)));
  const { debutActivite } = faits.entreprise;
  return (
    <div className={st.passage}>
      {o.option !== null && <p>Tu as opté pour la TVA depuis {moisLong(o.option).toLowerCase()}, avant d’y être tenu.</p>}
      {f !== null && (
        <>
          <p>
            Le {jourMoisAnnee(f.le)}, tu avais encaissé <Montant>{eur(f.cumul)}</Montant> HT dans l’année, plus que le
            seuil {NOMS[f.seuil]}. {f.seuil === 'majore'
              ? 'La TVA est due depuis ce jour-là.'
              : `La TVA est due à partir du ${jourMoisAnnee(f.due)}.`}
          </p>
          <Graphe f={f} />
          <table className={st.tableau}>
            <thead><tr><th scope="col">Encaissé</th><th scope="col">Client</th><th scope="col">HT</th><th scope="col">Cumul HT</th></tr></thead>
            <tbody>
              {montrees.map((l) => (
                <tr key={l.id}>
                  <td>{dateCourte(l.le)}<small className={st.sousDate}>{l.clientNom}</small></td>
                  <td className={st.client}>{l.clientNom || 'non renseigné'}</td>
                  <td><Montant>{eur(l.montant)}</Montant></td>
                  <td><Montant>{eur(l.cumul)}</Montant>{l.depasse !== null && <small>dépasse le seuil {NOMS[l.depasse]}</small>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {montrees.length < lignes.length && (
            <button type="button" className={st.plus} onClick={() => setTout(true)}>
              {lignes.length - montrees.length === 1 ? 'Voir le précédent' : `Voir les ${lignes.length - montrees.length} précédents`}
            </button>
          )}
        </>
      )}
      <dl className={st.faits}>
        {o.horsSeuil !== 0 && (
          <div><dt>Non compté<small>client hors de France, activité exonérée</small></dt><dd><Montant>{eur(o.horsSeuil)}</Montant> HT</dd></div>
        )}
        <div>
          <dt>Début d’activité<small>{f === null ? 'il fixe le prorata des seuils la première année'
            : f.prorata ? `seuils réduits aux jours d’activité de ${f.annee}` : `seuils entiers, pas de prorata en ${f.annee}`}</small></dt>
          <dd>{debutActivite === null ? 'pas saisi' : dateCourte(debutActivite)}</dd>
        </div>
      </dl>
      <p>Une ligne fausse&nbsp;? Corrige-la : la date se recalcule.</p>
    </div>
  );
}

/** « janv. », « mars » : un mois de cinq lettres ou plus s'abrège. */
const abrege = (m: string): string => (m.length > 5 ? `${m.slice(0, 4)}.` : m);

/** Le cumul en marches, une par encaissement, sous les deux seuils. */
function Graphe({ f }: { readonly f: Franchissement }) {
  const debut = Date.parse(`${f.annee}-01-01T00:00:00Z`);
  // Un mois après le dépassement au plus : le graphe finit sur ce qu'il montre.
  const fin = Math.min(Date.parse(`${f.le.slice(0, 10)}T00:00:00Z`) + 20 * 86_400_000, Date.parse(`${f.annee}-12-31T00:00:00Z`));
  const x = (d: DateISO | string): number => Math.round((Date.parse(`${d.slice(0, 10)}T00:00:00Z`) - debut) / (fin - debut) * 10000) / 100;
  const haut = Math.max(f.cumul, f.seuils.majore, ...f.encaissements.map((e) => e.cumul)) * 1.12;
  const y = (v: number): number => Math.round((1 - v / haut) * 10000) / 100;
  const marches = f.encaissements.map((e) => `H${x(e.le)}V${y(e.cumul)}`).join('');
  const point = { x: x(f.le), y: y(f.cumul) };
  const nbMois = Number(f.le.slice(5, 7));
  const pas = nbMois > 6 ? 3 : nbMois > 3 ? 2 : 1;
  return (
    <div className={st.graphe} role="img"
      aria-label={`Encaissé HT cumulé en ${f.annee} : ${eur(f.cumul)} le ${jourMoisAnnee(f.le)}, pour un seuil de base de ${eur(f.seuils.franchise)} et un seuil majoré de ${eur(f.seuils.majore)}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className={st.aire} d={`M0 100${marches}H100V100Z`} />
        <path className={st.courbe} d={`M0 100${marches}H100`} />
        {[f.seuils.franchise, f.seuils.majore].map((s) => (
          <line key={s} className={st.trait} x1="0" x2="100" y1={y(s)} y2={y(s)} />
        ))}
      </svg>
      <span className={st.seuil} style={{ top: `calc(${y(f.seuils.majore)}% - 18px)` }}>Seuil majoré <Montant>{eur(f.seuils.majore)}</Montant> HT</span>
      <span className={st.seuil} style={{ top: `calc(${y(f.seuils.franchise)}% + 2px)` }}>Seuil de base <Montant>{eur(f.seuils.franchise)}</Montant> HT</span>
      <span className={st.point} style={{ left: `${point.x}%`, top: `${point.y}%` }} />
      {/* À gauche du point : à droite, il ne reste que vingt jours de place. */}
      {point.x > 55 && <span className={st.legende} style={{ left: `${point.x}%`, top: `${point.y}%` }}><Montant>{eur(f.cumul)}</Montant> HT</span>}
      {Array.from({ length: Math.ceil(nbMois / pas) }, (_, i) => `${f.annee}-${String(1 + i * pas).padStart(2, '0')}-01`).map((d) => (
        <span key={d} className={st.mois} style={{ left: `${x(d)}%` }}>{abrege(moisSeul(d as DateISO))}</span>
      ))}
    </div>
  );
}
