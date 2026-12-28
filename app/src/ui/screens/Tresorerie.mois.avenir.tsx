import { type ReactNode, Suspense, useState } from 'react';
import type { SortieDeCharge } from '../../domain/calculs/sortiesDeCharges';
import type { DateISO, Mois } from '../../domain/types';
import type { FluxDuMois, JourDuCompte } from '../../state/selecteurs.moisParMois';
import { finDuMoisISO } from '../../state/selecteurs.pipeline';
import { useFaits } from '../../state/store';
import { composantALaDemande } from '../composantALaDemande';
import { leJour } from './Pilote.pieces';
import { GesteDeSortie } from './Tresorerie.gestes';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import { Euro } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

/**
 * Ce qui entre et ce qui sort d'un mois à venir, avec les gestes de chaque
 * ligne. À part du graphe : il amène les formulaires de déclaration et de
 * paiement, que regarder une année passée n'a pas à télécharger.
 */
const Encaissements = composantALaDemande(() => import('../components/Encaissements').then((m) => m.Encaissements), false);

const NOM_SORTIE: Readonly<Record<SortieDeCharge['nature'], string>> = { urssaf: 'URSSAF', cfp: 'Formation professionnelle', impot: 'Impôt', tva: 'TVA', cfe: 'CFE' };

interface LigneDeFlux { readonly cle: string; readonly nom: string; readonly montant: number; readonly note: ReactNode; readonly geste?: ReactNode }

const EnRetard = () => <b className={t.retard}><span aria-hidden="true">▲ </span>en retard</b>;

/** Du plus grand au plus petit : la première ligne est celle qui fait le mois. */
function Lignes({ lignes }: { readonly lignes: readonly LigneDeFlux[] }) {
  return (
    <ul className={t.compte}>
      {[...lignes].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant)).map((l) => (
        <li key={l.cle}>
          <span>{l.nom}<small>{l.note}</small></span>{' '}
          <span className={t.v}><Euro m={l.montant} plus /></span>
          {l.geste}
        </li>
      ))}
    </ul>
  );
}

export function CeQuiEntre({ flux, aujourdhui }: { readonly flux: FluxDuMois; readonly aujourdhui: DateISO }) {
  const [pointage, setPointage] = useState<string | null>(null);
  return (
    <>
      <Lignes lignes={flux.entrees.map((a, i) => ({
        cle: `${a.recetteId ?? a.missionId}-${i}`, nom: a.clientNom || 'Client', montant: a.montant + a.tva,
        note: a.source === 'planning' ? `mission au planning, le ${leJour(a.le, aujourdhui)}`
          : a.le <= aujourdhui ? <><EnRetard /> · facture envoyée</> : `facture envoyée, le ${leJour(a.le, aujourdhui)}`,
        ...(a.recetteId === null ? {} : { geste: <button type="button" className={t.geste} onClick={() => setPointage(a.recetteId)}>Pointer</button> })
      }))} />
      {pointage !== null && <Suspense fallback={null}><Encaissements cible={pointage} onFermer={() => setPointage(null)} /></Suspense>}
    </>
  );
}

/** Un sujet à la fois : la cascade a déjà séparé ce que tu dois, ce que tu dépenses et ce que tu te verses. */
export function CeQuiSort({ sujet, flux, mois, courant, aujourdhui }: {
  readonly sujet: 'charges' | 'depenses' | 'perso';
  readonly flux: FluxDuMois; readonly mois: Mois; readonly courant: Mois; readonly aujourdhui: DateISO;
}) {
  const faits = useFaits((e) => e.faits);
  const autres = flux.depenses - flux.recurrentes.reduce((s, o) => s + o.montant, 0);
  const lignes: readonly LigneDeFlux[] = sujet === 'charges'
    ? flux.sorties.map((s, i): LigneDeFlux => ({
      cle: `${s.nature}-${s.le}-${i}`, nom: NOM_SORTIE[s.nature], montant: -s.montant,
      note: s.le < aujourdhui ? <><EnRetard /> · limite {leJour(s.le, aujourdhui)}</>
        : s.jourInconnu === true ? `courant ${moisSeul(s.le)}` : `le ${leJour(s.le, aujourdhui)}`,
      geste: <GesteDeSortie s={s} faits={faits} />
    }))
    : sujet === 'depenses' ? [
      ...flux.recurrentes.map((o): LigneDeFlux => ({
        cle: `${o.recurrente.id}-${o.le}`, nom: o.recurrente.libelle, montant: -o.montant,
        note: `${o.recurrente.variable ? 'environ, ' : ''}dépense qui revient, le ${leJour(o.le, aujourdhui)}`
      })),
      ...(autres < 0.5 ? [] : [{
        cle: 'depenses', nom: flux.recurrentes.length === 0 ? 'Dépenses prévues' : 'Autres dépenses prévues', montant: -autres, note: 'la moyenne de tes mois'
      }])
    ] : [
      { cle: 'verse', nom: `En ${moisSeul(mois)}`, montant: flux.verseAvant - flux.verse, note: 'ton minimum souhaité' },
      ...(flux.verseAvant < 0.5 ? [] : [{ cle: 'avant', nom: `Encore en ${moisSeul(courant)}`, montant: -flux.verseAvant, note: 'ce qui manque à ton minimum souhaité' }])
    ];
  return (
    <>
      <Lignes lignes={lignes} />
      {sujet === 'charges' && <a className={t.lienVert} href="#/obligations/roadmap">Voir la roadmap&nbsp;›</a>}
    </>
  );
}

/** La trésorerie nette, jour après jour : le creux qu'une fin de mois ne montre pas. */
export function Courbe({ jours, mois, securite, aujourdhui }: {
  readonly jours: readonly JourDuCompte[]; readonly mois: Mois; readonly securite: number; readonly aujourdhui: DateISO;
}) {
  const fin = finDuMoisISO(mois);
  const du = (mois === aujourdhui.slice(0, 7) ? aujourdhui : `${mois}-01`) as DateISO;
  const veille = jours.filter((j) => j.le < du).at(-1);
  const dedans = jours.filter((j) => j.le >= du && j.le <= fin);
  const depart = veille ?? dedans[0];
  if (depart === undefined || du === fin) return null;
  const nb = Number(fin.slice(8));
  const d0 = Number(du.slice(8));
  const x = (d: string): number => 4 + ((Number(d.slice(8)) - d0) / (nb - d0)) * 352;
  const valeurs = [depart.aToi, ...dedans.map((j) => j.aToi)];
  const haut = Math.max(securite, 0, ...valeurs);
  const bas = Math.min(0, ...valeurs);
  const y = (v: number): number => 10 + ((haut - v) / Math.max(1, haut - bas)) * 80;
  /* En marches : entre deux dates, rien ne bouge. Une oblique dirait que
     l'argent s'écoule un peu chaque jour. */
  const trace = dedans.reduce((s, j) => `${s}H${x(j.le).toFixed(1)}V${y(j.aToi).toFixed(1)}`, `M4 ${y(depart.aToi).toFixed(1)}`) + 'H356';
  const creux = [{ le: du, aToi: depart.aToi }, ...dedans].reduce((m, j) => (j.aToi < m.aToi - 0.004 ? j : m));
  return (
    <div className={t.courbe}>
      <div><span>Trésorerie nette, jour après jour</span> <b><Euro m={creux.aToi} /></b></div>
      <p>au plus bas le {leJour(creux.le, aujourdhui)}{securite > 0 && <>, sécurité <Euro m={securite} /></>}</p>
      <svg viewBox="0 0 360 112" role="img" aria-label={`Ta trésorerie nette, jour après jour en ${moisEtAnnee(mois)}, au plus bas le ${leJour(creux.le, aujourdhui)}`}>
        {securite > 0 && <line className={t.securite} x1="4" x2="356" y1={y(securite)} y2={y(securite)} />}
        <line className={t.axe} x1="4" x2="356" y1={y(0)} y2={y(0)} />
        <path d={trace} fill="none" stroke="var(--green)" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx={x(creux.le)} cy={y(creux.aToi)} r="5" fill="var(--card-a)" strokeWidth="2.4"
          stroke={`var(--${creux.aToi < 0 ? 'red' : creux.aToi < securite ? 'amber' : 'text'})`} />
        <text x="4" y="108">{leJour(du, aujourdhui)}</text><text x="356" y="108" textAnchor="end">{leJour(fin, aujourdhui)}</text>
      </svg>
    </div>
  );
}
