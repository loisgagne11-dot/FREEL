import { useId, useMemo, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { type RealiseEtEncaisse, realiseEtEncaisse } from '../../state/selecteurs.analyse';
import { type CauseDEcart, type MoisPrevu, type PrevuEtEncaisse, prevuEtEncaisse } from '../../state/selecteurs.analyse.prevu';
import { type Periode, moisDessines } from '../../state/selecteurs.periode';
import { type Mois, euros } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur, formaterJours } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { deMoisAMois, moisSeul, signe } from './Activite.analyse.lecture';
import { ChoixDuCumul, type Ouvrir, Phrase, Titre, enK } from './Activite.analyse.pieces';
import { enMilliers, graduations, useMoisLu } from './Tresorerie.survol';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/**
 * Le chiffre d'affaires, mois par mois (planche `analyse-trois-sections.html`).
 *
 * L'ENCAISSÉ est toujours là, le RÉALISÉ s'ajoute d'un bouton (propriétaire,
 * 21/12) : les deux notions restent celles de la décision 27 — reçu sur le
 * compte, produit au planning —, et l'écart entre elles est le délai de
 * paiement. Dessinées ensemble d'emblée, vingt-quatre barres demandaient de
 * trier avant de lire. Ce qui n'est pas encore arrivé reste en pointillé :
 * jamais du même trait qu'un fait.
 *
 * Le PRÉVU et ses causes (planche `analyse-propositions.html`, 22/12) se lisent
 * contre l'encaissé : c'est la seule comparaison qui dit si l'année tient.
 *
 * Les montants sont écrits en k€. Au téléphone, deux nombres côte à côte ne
 * tiennent pas sur 27 px : avec le réalisé, ils passent sous le mois, un par
 * ligne, chacun derrière la couleur de sa série.
 *
 * Le graphe entier est focusable : la souris ou le doigt lit le mois le plus
 * proche, les flèches passent au suivant (`useMoisLu`). Ses nombres existent
 * en texte dessous — et en tableau, à la demande.
 */
export function CarteMois({ telephone, periode, onOuvrir }: { readonly telephone: boolean; readonly periode: Periode; readonly onOuvrir: Ouvrir }) {
  const faits = useFaits((e) => e.faits);
  const parAn = periode.pas === 'creation';
  /* Les mois de la période, mois à venir compris ; depuis la création, une
     barre par exercice — vingt-quatre mois ne se liraient plus. */
  const { r, x: lu } = useMemo(() => {
    const maintenant = new Date();
    const brut = realiseEtEncaisse(faits, maintenant, moisDessines(faits, periode) ?? null);
    return { r: parAn ? parExercice(brut) : brut, x: prevuEtEncaisse(faits, brut, maintenant) };
  }, [faits, periode, parAn]);
  // Un prévu à zéro n'a ni courbe ni écart : seulement une mission sans ses jours, à dire.
  const x = lu !== null && lu.prevu > 0 ? lu : null;
  const [voirPrevu, setVoirPrevu] = useState(true);
  const [realise, setRealise] = useState(false);
  const [cumule, setCumule] = useState(true);
  const [tableau, setTableau] = useState(false);
  const plusieurs = r.mois.length > 1;
  const close = !parAn && (r.mois[r.mois.length - 1]?.mois ?? r.moisCourant) < r.moisCourant;
  const prevus = useMemo(() => {
    if (x === null) return null;
    return r.mois.map((m) => x.mois.filter((p) => (parAn ? p.mois.slice(0, 4) === m.mois.slice(0, 4) : p.mois === m.mois))
      .reduce((t, p) => ({ prevu: t.prevu + p.prevu, alerte: parAn ? null : p.alerte }), { prevu: 0, alerte: null as MoisPrevu['alerte'] }));
  }, [x, r, parAn]);
  const prevu = voirPrevu ? prevus : null;

  return (
    <section className={`${st.carte} ${st.colonne}`} aria-labelledby="an-ca">
      <div className={o.teteCa}>
        <div>
          <Titre
            id="an-ca" libelleInfo="Comprendre encaissé, prévu et réalisé"
            info={<>
              <Phrase><b>Encaissé</b>&nbsp;: ce qui est arrivé sur ton compte dans le mois, hors taxes. C’est lui qui compte pour le micro-BNC.</Phrase>
              <Phrase><b>Projection</b>&nbsp;: l’encaissé, plus tes factures à recevoir et ton planning signé.</Phrase>
              <Phrase><b>Prévu</b>&nbsp;: les jours de tes missions, moins tes congés de l’année répartis sur douze mois, payé au délai de chaque client. ▼ marque un mois nettement en dessous.</Phrase>
              <Phrase><b>Réalisé</b>&nbsp;: ce que tu as produit dans le mois, d’après ton planning.</Phrase>
            </>}
          >{telephone ? 'CA HT, en k€' : 'Chiffre d’affaires HT, en k€'}</Titre>
          {plusieurs && <ChoixDuCumul cumule={cumule} onCumule={setCumule} libelle="Chiffre d’affaires" />}
        </div>
        <dl className={o.valeurs}>
          <div className={o.valeurTete}><dt><i className={o.traitPlein} aria-hidden="true" />encaissé</dt><dd><Montant>{eur(r.encaisseADate)}</Montant></dd></div>
          {!close && <div><dt><i className={o.traitProjete} aria-hidden="true" />projection</dt><dd><Montant>{eur(r.encaisseADate + r.aEncaisser)}</Montant></dd></div>}
          {voirPrevu && x !== null && <div><dt><i className={o.traitPrevu} aria-hidden="true" />prévu</dt><dd><Montant>{eur(x.prevu)}</Montant></dd></div>}
          {realise && <div><dt><i className={o.traitRealise} aria-hidden="true" />réalisé{close || telephone ? '' : ' à ce jour'}</dt><dd><Montant>{eur(r.realiseADate)}</Montant></dd></div>}
        </dl>
      </div>
      <Graphe r={r} telephone={telephone} parAn={parAn} realise={realise} cumule={cumule && plusieurs} prevus={prevu} />
      <div className={o.options}>
        {x !== null && <Serie nom="Prévu" active={voirPrevu} onChange={setVoirPrevu} />}
        <Serie nom="Réalisé" active={realise} onChange={setRealise} />
        <button type="button" className={o.serie} aria-expanded={tableau} onClick={() => setTableau((v) => !v)}>Tableau</button>
      </div>
      {tableau && <Tableau r={r} parAn={parAn} prevus={prevu} />}
      {lu !== null && (voirPrevu || x === null) && <DOuVientLePrevu x={lu} onOuvrir={() => onOuvrir('composition')} />}
      {voirPrevu && x !== null && <Ecart x={x} fini={close} dernier={r.mois[r.mois.length - 1]?.mois ?? r.moisCourant} courant={r.moisCourant} parAn={parAn} />}
    </section>
  );
}

/** Ce que le prévu compte, et ce qui n'y est pas ; mission par mission au clic. */
function DOuVientLePrevu({ x, onOuvrir }: { readonly x: PrevuEtEncaisse; readonly onOuvrir: () => void }) {
  const { missions, conges, sansPlanning } = x.composition;
  const manque = sansPlanning.length;
  const total = missions.reduce((t, m) => t + m.jours, 0);
  return (
    <button type="button" className={`${o.porte} ${o.provenance}`} aria-haspopup="dialog" onClick={onOuvrir}>
      <span className={o.porteNom}>D’où vient le prévu
        <small>{missions.length === 0 ? 'aucun jour au planning sur cette période'
          : `${missions.length} mission${missions.length > 1 ? 's' : ''}, ${jours(total)}${conges.montant > 0 ? ', moins tes congés' : ''}`}</small>
        {manque > 0 && <small className={o.attention}>◇ {manque > 1 ? `${manque} clients sans planning` : `${sansPlanning[0]?.clientNom ?? ''} : des mois sans planning`}</small>}
      </span>{' '}
      <span className={o.porteValeur}><Montant>{eur(x.prevu)}</Montant></span>
      <span className={o.chevron} aria-hidden="true">›</span>
    </button>
  );
}

function Serie({ nom, active, onChange }: { readonly nom: string; readonly active: boolean; readonly onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={o.serie} aria-pressed={active} onClick={() => onChange(!active)}>
      {active && <span aria-hidden="true">✓</span>}{nom}
    </button>
  );
}

const jours = (n: number): string => `${formaterJours(n)} jour${n >= 2 ? 's' : ''}`;
const enListe = (l: readonly string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}`);

function direLaCause(c: CauseDEcart, conges: number): { readonly nom: string; readonly note: string; readonly lien: string } {
  const j = c.jours ?? 0;
  const annees = new Set(c.mois.map((m) => m.slice(0, 4)));
  const mois = enListe(c.mois.map((m) => (annees.size > 1 && m.slice(0, 4) !== [...annees].sort().pop() ? `${moisSeul(m)} ${m.slice(0, 4)}` : moisSeul(m))));
  const surtout = c.mois.length > 1 ? `surtout ${mois}` : mois;
  switch (c.cle) {
    case 'jours_en_moins': return {
      nom: `${jours(j)} travaillé${j >= 2 ? 's' : ''} en moins`, note: conges > 0 ? `en plus de tes congés, ${surtout}` : surtout, lien: '#/activite'
    };
    case 'jours_en_plus': return { nom: `${jours(j)} travaillé${j >= 2 ? 's' : ''} en plus`, note: surtout, lien: '#/activite' };
    case 'conges_en_plus': return { nom: `${jours(j)} de congé de plus que prévu`, note: surtout, lien: '#/activite' };
    case 'conges_restants': return { nom: `${jours(j)} de congé pas pris`, note: 'travaillés à la place', lien: '#/activite' };
    case 'non_facture': return { nom: `${jours(j)} jamais facturé${j >= 2 ? 's' : ''}`, note: surtout, lien: '#/factures' };
    case 'factures': return { nom: 'Factures hors de ton planning', note: 'ou payées sur une autre période', lien: '#/factures' };
  }
}

/**
 * D'où vient l'écart, et le nombre de congés qui le fait. Le réglage est celui
 * de Réglages › Objectifs de l’année, posé ici aussi : c'est en lisant l'écart qu'on voit
 * qu'il compte des vacances (propriétaire, 22/12).
 */
function Ecart({ x, fini, dernier, courant, parAn }: {
  readonly x: PrevuEtEncaisse; readonly fini: boolean; readonly dernier: Mois; readonly courant: Mois; readonly parAn: boolean;
}) {
  const id = useId();
  const conges = useFaits((e) => e.faits.joursDeReposParAn);
  const definir = useFaits((e) => e.definirJoursDeRepos);
  const moisAvant = new Date(Date.UTC(Number(courant.slice(0, 4)), Number(courant.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7) as Mois;
  return (
    <div className={o.ecart}>
      <div className={o.conges}>
        <label htmlFor={`${id}-conges`}>Congés retirés du prévu</label>
        <span>
          <button type="button" className={st.fleche} aria-label="Un jour de moins" disabled={conges <= 0} onClick={() => definir(conges - 1)}>−</button>
          <input
            id={`${id}-conges`} type="number" inputMode="numeric" min="0" max="261" step="1" value={conges}
            onChange={(e) => definir(e.target.value === '' ? Number.NaN : Number(e.target.value))}
          />
          <button type="button" className={st.fleche} aria-label="Un jour de plus" disabled={conges >= 261} onClick={() => definir(conges + 1)}>+</button>
          <small>jours par an</small>
        </span>
      </div>
      <dl>
        <div><dt>{fini ? 'Écart avec le prévu' : `Écart à fin ${parAn ? 'décembre' : moisSeul(dernier)}`}</dt><dd><Montant>{signe(x.ecart)}</Montant></dd></div>
        {x.ecartADate !== null && !parAn && <div className={o.ecartADate}><dt>à fin {moisSeul(moisAvant)}</dt><dd><Montant>{signe(x.ecartADate)}</Montant></dd></div>}
      </dl>
      <ul>
        {x.causes.map((c) => {
          const d = direLaCause(c, conges);
          return (
            <li key={c.cle}>
              <a href={d.lien}>
                <i className={c.montant < 0 ? o.sousPrevu : o.bon} aria-hidden="true">{c.montant < 0 ? '▼' : '▲'}</i>
                <span className={o.porteNom}>{d.nom}<small>{d.note}</small></span>{' '}
                <b><Montant>{signe(c.montant)}</Montant></b>
                <span className={o.chevron} aria-hidden="true">›</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}


/** Les mêmes nombres, en tableau : le graphe n'en est jamais la seule place. */
type Prevus = readonly { readonly prevu: number; readonly alerte: MoisPrevu['alerte'] }[] | null;

function Tableau({ r, parAn, prevus }: { readonly r: RealiseEtEncaisse; readonly parAn: boolean; readonly prevus: Prevus }) {
  return (
    <div className={st.defile}>
      <table className={`${st.tableau} ${st.serre}`} style={{ marginTop: 12 }}>
        <caption className={st.horsEcran}>Réalisé, encaissé et à encaisser, {parAn ? 'exercice par exercice' : `mois par mois, ${r.annee}`}</caption>
        <thead>
          <tr><th scope="col">{parAn ? 'Exercice' : 'Mois'}</th>{prevus !== null && <th scope="col" className={st.d}>Prévu</th>}<th scope="col" className={st.d}>Réalisé</th>
            <th scope="col" className={st.d}>Encaissé</th><th scope="col" className={st.d}>À encaisser</th></tr>
        </thead>
        <tbody>
          {r.mois.map((m, i) => (
            <tr key={m.mois} className={m.realisePrevu ? st.prevu : undefined}>
              <th scope="row">{parAn ? m.mois.slice(0, 4) : moisSeul(m.mois)}{m.mois === r.moisCourant ? ', en cours' : m.realisePrevu ? ', prévu' : ''}</th>
              {prevus !== null && <td className={`${st.d} ${st.m}`}><Montant>{eur(prevus[i]?.prevu ?? 0)}</Montant></td>}
              <td className={`${st.d} ${st.m}`}><Montant>{eur(m.realise)}</Montant></td>
              <td className={`${st.d} ${st.m}`}>{m.realisePrevu ? '—' : <Montant>{eur(m.encaisse)}</Montant>}</td>
              <td className={`${st.d} ${st.m}`}>{m.attendu > 0 ? <Montant>{eur(m.attendu)}</Montant> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Graphe({ r, telephone, parAn, realise, cumule, prevus }: {
  readonly r: RealiseEtEncaisse; readonly telephone: boolean; readonly parAn: boolean;
  readonly realise: boolean; readonly cumule: boolean; readonly prevus: Prevus;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const [confidentiel] = useConfidentialite();
  const l = useLargeur(cadre) ?? (telephone ? 322 : 596);
  const n = Math.max(1, r.mois.length);
  const lu = useMoisLu(n);
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));
  const h = telephone ? 224 : 280;
  const gauche = telephone ? (cumule ? 38 : 30) : 44;
  const base = h - 30;
  const pas = (l - gauche) / n;
  const etroit = pas < 40;
  const centre = (i: number): number => gauche + pas * (i + 0.5);
  const courant = r.mois.findIndex((m) => m.mois === r.moisCourant);
  /* Deux nombres par colonne : sous le mois dès qu'ils ne tiennent plus côte à côte. */
  const dessous = realise && pas < 64;
  const total = h + (dessous ? 34 : 0);

  /* Le cumul de l'encaissé court plein jusqu'au mois en cours, puis en
     pointillé avec ce qui est attendu ; il s'arrête au dernier mois qui porte
     quelque chose — un plateau jusqu'en décembre dirait « plus rien », quand
     rien n'est encore signé. */
  const dernier = r.mois.reduce((d, m, i) => (m.realise > 0 || m.attendu > 0 || m.encaisse > 0 ? i : d), -1);
  let e = 0; let p = 0; let q = 0;
  const cumuls = r.mois.map((m, i) => ({ encaisse: (e += m.encaisse + m.attendu), realise: (p += m.realise), prevu: (q += prevus?.[i]?.prevu ?? 0) }));
  const valeurs = cumule ? cumuls : r.mois.map((m, i) => ({ encaisse: m.encaisse + m.attendu, realise: m.realise, prevu: prevus?.[i]?.prevu ?? 0 }));

  const max = Math.max(1, ...valeurs.map((v) => Math.max(v.encaisse, realise ? v.realise : 0, v.prevu)));
  const ticks = graduations(max);
  // Le plus haut point, pas la plus haute graduation : 91 k€ sous un axe à 120 perdaient un quart du graphe.
  const plafond = max * 1.03;
  const y = (v: number): number => base - (v / plafond) * (base - (cumule ? 30 : 22));
  const bloc = (x: number, bas: number, haut: number, large: number, classe: string | undefined, creux = false) => {
    const t = Math.max(2, bas - haut);
    const d = creux ? 0.8 : 0;
    return <rect className={classe} x={x + d} y={bas - t} width={large - 2 * d} height={t} rx={Math.min(large, t) / 2} />;
  };
  const large = realise ? Math.min(19, pas * 0.36) : Math.min(30, pas * 0.72);
  const ligne = (de: number, a: number, cle: 'encaisse' | 'realise' | 'prevu'): string => cumuls
    .map((v, i) => ({ v: v[cle], i })).filter(({ i }) => i >= de && i <= a)
    .map(({ v, i }, k) => `${k === 0 ? 'M' : 'L'}${centre(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  // Le dernier mois dont l'encaissé est un fait : après lui, le trait devient pointillé.
  const acquis = r.mois.reduce((d, m, i) => (m.attendu > 0 || m.realisePrevu ? d : i), -1);

  const dernierSigne = r.mois.reduce((d, m, i) => (m.realise > 0 ? i : d), -1);
  const vide = !parAn && n === 12 && courant >= 0 && dernierSigne >= courant && dernier < 10;
  const dernierMois = r.mois[dernierSigne]?.mois ?? r.moisCourant;
  const liste = (cle: 'encaisse' | 'realise' | 'prevu'): string => r.mois
    .flatMap((m, i) => (i <= dernier && (valeurs[i]?.[cle] ?? 0) > 0
      ? [`${nom(m.mois)} ${eur(valeurs[i]?.[cle] ?? 0)}${cle === 'encaisse' ? (m.attendu > 0 ? ', attendu compris' : '') : cle === 'realise' && m.realisePrevu ? ' prévus' : ''}`]
      : [])).join(' ; ') || 'rien';
  const bornes = r.mois.length === 0 ? '' : parAn ? `, exercice par exercice depuis ${r.mois[0]?.mois.slice(0, 4)}`
    : `, ${deMoisAMois(r.mois[0]?.mois ?? r.moisCourant, r.mois[r.mois.length - 1]?.mois ?? r.moisCourant)} ${r.mois[0]?.mois.slice(0, 4)}`;
  const phrase = `Chiffre d’affaires encaissé${realise ? ' et réalisé' : ''}${prevus === null ? '' : ', et prévu'}${cumule ? ', en cumul' : ''}, hors taxes${bornes}`
    + (confidentiel ? '' : `. Encaissé : ${liste('encaisse')}${prevus === null ? '' : `. Prévu : ${liste('prevu')}`}${realise ? `. Réalisé : ${liste('realise')}` : ''}`)
    + (vide ? `. Rien de signé après ${moisSeul(dernierMois)}` : '')
    + (parAn ? '. Les flèches lisent chaque exercice.' : '. Les flèches lisent chaque mois.');
  const actif = lu.actif === null ? null : r.mois[lu.actif] ?? null;

  return (
    <div className={o.cadre} ref={cadre}>
      <svg
        className={o.graphe} viewBox={`0 0 ${l} ${total}`} height={total} role="img" aria-label={phrase} tabIndex={0}
        onPointerMove={(ev) => lu.auPointeur(ev, centre, l)}
        onPointerDown={(ev) => lu.auPointeur(ev, centre, l)}
        onPointerLeave={() => lu.choisir(null)}
        onKeyDown={lu.auClavier}
        onBlur={() => lu.choisir(null)}
      >
        {courant >= 0 && <rect className={o.bande} x={centre(courant) - pas / 2 + 1} y={4} width={pas - 2} height={total - 4} rx={10} />}
        {lu.actif !== null && lu.actif !== courant && (
          <rect className={st.repereActif} x={centre(lu.actif) - pas / 2 + 1} y={4} width={pas - 2} height={total - 4} rx={10} />
        )}
        {ticks.filter((v) => v <= plafond).map((v) => (
          <g key={v}>
            <line className={o.grille} x1={gauche} x2={l} y1={y(v)} y2={y(v)} />
            <text className={o.texteAxe} x={gauche - 8} y={y(v) + 4} textAnchor="end" data-montant="">{enMilliers(v)}</text>
          </g>
        ))}
        <line className={o.axe} x1={gauche} x2={l} y1={base} y2={base} />

        {cumule && dernier >= 0 && (
          <>
            {prevus !== null && acquis >= 0 && (
              <path className={o.ecartAire} d={`${ligne(0, acquis, 'prevu')} ${[...cumuls].map((v, i) => ({ v, i })).slice(0, acquis + 1).reverse()
                .map(({ v, i }) => `L${centre(i).toFixed(1)} ${y(v.encaisse).toFixed(1)}`).join(' ')} Z`} />
            )}
            {prevus !== null && <path className={o.lignePrevue} d={ligne(0, n - 1, 'prevu')} />}
            {realise && <path className={o.ligneRealise} d={ligne(0, dernier, 'realise')} />}
            <path className={o.ligneVerte} d={ligne(0, acquis, 'encaisse')} />
            {acquis < dernier && <path className={o.ligneAttendue} d={ligne(Math.max(0, acquis), dernier, 'encaisse')} />}
          </>
        )}
        {r.mois.map((m, i) => {
          const v = valeurs[i];
          if (v === undefined || (cumule && i > dernier)) return null;
          const c = centre(i);
          const xe = realise ? c + 1.5 : c - large / 2;
          const tropBas = y(v.encaisse) + 24 > base;
          const ecrit = (cle: 'encaisse' | 'realise', x: number, yy: number) => (v[cle] <= 0 ? null : (
            <text
              className={`${o.valeur} ${o.halo} ${cle === 'realise' || (m.encaisse === 0 && m.attendu > 0) ? o.valeurMuette : ''}`}
              x={x} y={yy} textAnchor="middle" data-montant=""
            >{enK(v[cle], etroit)}</text>
          ));
          return (
            <g key={m.mois}>
              {!cumule && realise && m.realise > 0
                && bloc(c - large - 1.5, base, y(m.realise), large, m.realisePrevu ? o.sortieAttendue : o.pale, m.realisePrevu)}
              {!cumule && m.encaisse > 0 && bloc(xe, base, y(m.encaisse), large, o.vert)}
              {!cumule && m.attendu > 0 && bloc(xe, m.encaisse > 0 ? y(m.encaisse) - 2 : base, y(m.encaisse + m.attendu), large, o.attendu, true)}
              {!cumule && prevus !== null && v.prevu > 0 && <line className={o.lignePrevue} x1={c - pas * 0.42} x2={c + pas * 0.42} y1={y(v.prevu)} y2={y(v.prevu)} />}
              {cumule && realise && <circle className={`${o.point} ${o.realise}`} cx={c} cy={y(v.realise)} r={4} />}
              {cumule && <circle className={`${o.point} ${o.pointVert}`} cx={c} cy={y(v.encaisse)} r={4} />}
              {prevus?.[i]?.alerte != null && (() => {
                // Sous le montant en cumulé, dans la barre au mois : jamais sur la courbe du prévu.
                const ty = cumule && !dessous && y(v.encaisse) + 44 < base ? y(v.encaisse) + 33 : cumule ? y(v.prevu) - (tropBas ? 28 : 14) : base - 14;
                return <path className={o.triangle} d={`M${c} ${ty + 6}L${c + 6} ${ty - 5}L${c - 6} ${ty - 5}Z`} />;
              })()}
              {dessous ? (
                <>{ecrit('encaisse', c, h + 11)}{ecrit('realise', c, h + 28)}</>
              ) : (
                <>
                  {ecrit('encaisse', cumule ? c : xe + large / 2, !cumule || !(realise || prevus !== null) ? y(v.encaisse) - (cumule ? 11 : 6)
                    // Trop près de l'axe, le montant passe au-dessus des deux courbes.
                    : tropBas ? y(Math.max(v.encaisse, v.prevu)) - 10 : y(v.encaisse) + 20)}
                  {realise && ecrit('realise', cumule ? c : c - large / 2 - 1.5, y(v.realise) - (cumule ? 11 : 6))}
                </>
              )}
              <text className={i === courant ? `${o.texteAxe} ${o.texteCourant}` : o.texteAxe} x={c} y={h - 8} textAnchor="middle">
                {parAn ? m.mois.slice(0, 4) : (telephone && n > 6 ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m.mois)]}
              </text>
            </g>
          );
        })}
        {cumule && r.mois.map((m, i) => (i <= dernier ? null : (
          <text key={m.mois} className={o.texteAxe} x={centre(i)} y={h - 8} textAnchor="middle">
            {(telephone && n > 6 ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m.mois)]}
          </text>
        )))}
        {dessous && (
          <>
            <rect className={o.vert} x={gauche - 22} y={h + 2} width={10} height={10} rx={3} />
            <rect className={o.pale} x={gauche - 22} y={h + 19} width={10} height={10} rx={3} />
          </>
        )}
        {vide && (
          <text className={st.texteMuet} x={(centre(dernier + 1) + centre(n - 1)) / 2} y={base - 12} textAnchor="middle">
            {telephone ? 'rien de signé' : `rien de signé après ${moisSeul(dernierMois)}`}
          </text>
        )}
      </svg>
      <div aria-live="polite" className={actif === null ? st.horsEcran : undefined}>
        {actif !== null && lu.actif !== null && (
          <div className={st.bulle} style={{ left: `${(centre(lu.actif) / l) * 100}%`, top: 8 }}>
            <strong>
              {parAn ? actif.mois.slice(0, 4) : `${moisSeul(actif.mois)} ${actif.mois.slice(0, 4)}`}
              {actif.mois === r.moisCourant ? ', en cours' : actif.realisePrevu ? ', prévu' : ''}
            </strong>
            {!actif.realisePrevu && <span>encaissé <Montant>{eur(actif.encaisse)}</Montant></span>}
            {actif.attendu > 0 && <span>attendu <Montant>{eur(actif.attendu)}</Montant></span>}
            {prevus !== null && <span>prévu <Montant>{eur(prevus[lu.actif]?.prevu ?? 0)}</Montant></span>}
            {(prevus?.[lu.actif]?.alerte?.jours ?? 0) > 0 && <span>▼ {jours(prevus?.[lu.actif]?.alerte?.jours ?? 0)} en moins</span>}
            {(prevus?.[lu.actif]?.alerte?.enRetard ?? 0) > 0 && <span>▼ en retard <Montant>{eur(prevus?.[lu.actif]?.alerte?.enRetard ?? 0)}</Montant></span>}
            <span>réalisé <Montant>{eur(actif.realise)}</Montant></span>
            {cumule && <span>en cumul <Montant>{eur(cumuls[lu.actif]?.encaisse ?? 0)}</Montant>{prevus !== null && <> sur <Montant>{eur(cumuls[lu.actif]?.prevu ?? 0)}</Montant> prévus</>}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Depuis la création : les mois regroupés par exercice, sous la forme des mois
 * (`mois` = janvier de l'exercice) pour que le graphe et le tableau les lisent
 * sans seconde implémentation. L'exercice en cours est « le mois courant ».
 */
function parExercice(r: RealiseEtEncaisse): RealiseEtEncaisse {
  const parAnnee = new Map<string, { realise: number; encaisse: number; attendu: number; prevu: boolean }>();
  for (const m of r.mois) {
    const a = m.mois.slice(0, 4);
    const acc = parAnnee.get(a) ?? { realise: 0, encaisse: 0, attendu: 0, prevu: true };
    acc.realise += m.realise;
    acc.encaisse += m.encaisse;
    acc.attendu += m.attendu;
    acc.prevu &&= m.realisePrevu;
    parAnnee.set(a, acc);
  }
  return {
    ...r,
    moisCourant: `${r.moisCourant.slice(0, 4)}-01` as Mois,
    mois: [...parAnnee.entries()].map(([a, v]) => ({
      mois: `${a}-01` as Mois, realise: euros(v.realise), realisePrevu: v.prevu, encaisse: euros(v.encaisse), attendu: euros(v.attendu)
    }))
  };
}
