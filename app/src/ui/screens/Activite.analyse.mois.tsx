import { useMemo, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { type RealiseEtEncaisse, realiseEtEncaisse } from '../../state/selecteurs.analyse';
import { type Periode, moisDessines } from '../../state/selecteurs.periode';
import { type Mois, euros } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { deMoisAMois, moisSeul } from './Activite.analyse.lecture';
import { ChoixDuCumul, Legende, Phrase, Titre, enK } from './Activite.analyse.pieces';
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
 * Les montants sont écrits en k€. Au téléphone, deux nombres côte à côte ne
 * tiennent pas sur 27 px : avec le réalisé, ils passent sous le mois, un par
 * ligne, chacun derrière la couleur de sa série.
 *
 * Le graphe entier est focusable : la souris ou le doigt lit le mois le plus
 * proche, les flèches passent au suivant (`useMoisLu`). Ses nombres existent
 * en texte dessous — et en tableau, à la demande.
 */
export function CarteMois({ telephone, periode }: { readonly telephone: boolean; readonly periode: Periode }) {
  const faits = useFaits((e) => e.faits);
  const parAn = periode.pas === 'creation';
  /* Les mois de la période, mois à venir compris ; depuis la création, une
     barre par exercice — vingt-quatre mois ne se liraient plus. */
  const r = useMemo(() => {
    const brut = realiseEtEncaisse(faits, new Date(), moisDessines(faits, periode) ?? null);
    return parAn ? parExercice(brut) : brut;
  }, [faits, periode, parAn]);
  const [realise, setRealise] = useState(false);
  const [cumule, setCumule] = useState(false);
  const [tableau, setTableau] = useState(false);
  const close = !parAn && (r.mois[r.mois.length - 1]?.mois ?? r.moisCourant) < r.moisCourant;

  return (
    <section className={`${st.carte} ${st.colonne}`} aria-labelledby="an-ca">
      <Titre
        id="an-ca" libelleInfo="Comprendre encaissé et réalisé"
        info={<>
          <Phrase><b>Encaissé</b>&nbsp;: ce qui est arrivé sur ton compte dans le mois, hors taxes. C’est lui qui compte pour le micro-BNC.</Phrase>
          <Phrase><b>Réalisé</b>&nbsp;: ce que tu as produit dans le mois, d’après ton planning. Il arrive au délai de paiement de chaque client.</Phrase>
        </>}
      >Chiffre d’affaires, en k€</Titre>
      <div className={o.options}>
        <button type="button" className={o.serie} aria-pressed={realise} onClick={() => setRealise((v) => !v)}>
          <i className={o.cle} style={{ background: 'var(--bar-soft)' }} aria-hidden="true" />Réalisé
        </button>
        {r.mois.length > 1 && <ChoixDuCumul cumule={cumule} onCumule={setCumule} libelle="Chiffre d’affaires" />}
      </div>
      <Legende series={[
        { nom: 'encaissé', fond: 'var(--green)' },
        ...(realise ? [{ nom: 'réalisé', fond: 'var(--bar-soft)' }] : []),
        ...(close ? [] : [{ nom: 'attendu', fond: 'var(--green-deep)' }])
      ]} />
      <Graphe r={r} telephone={telephone} parAn={parAn} realise={realise} cumule={cumule} />
      <dl className={o.totaux}>
        <div><dt>Encaissé</dt><dd><Montant>{eur(r.encaisseADate)}</Montant></dd></div>
        {!close && <div><dt>Attendu</dt><dd><Montant>{eur(r.aEncaisser)}</Montant></dd></div>}
        {realise && <div><dt>Réalisé{close ? '' : ' à ce jour'}</dt><dd><Montant>{eur(r.realiseADate)}</Montant></dd></div>}
      </dl>
      <div className={o.pied}>
        <button type="button" className={st.plus} aria-expanded={tableau} onClick={() => setTableau((v) => !v)}>
          {tableau ? 'Masquer le tableau' : 'Voir en tableau'}
        </button>
      </div>
      {tableau && <Tableau r={r} parAn={parAn} />}
    </section>
  );
}

/** Les mêmes nombres, en tableau : le graphe n'en est jamais la seule place. */
function Tableau({ r, parAn }: { readonly r: RealiseEtEncaisse; readonly parAn: boolean }) {
  return (
    <div className={st.defile}>
      <table className={`${st.tableau} ${st.serre}`} style={{ marginTop: 12 }}>
        <caption className={st.horsEcran}>Réalisé, encaissé et à encaisser, {parAn ? 'exercice par exercice' : `mois par mois, ${r.annee}`}</caption>
        <thead>
          <tr><th scope="col">{parAn ? 'Exercice' : 'Mois'}</th><th scope="col" className={st.d}>Réalisé</th>
            <th scope="col" className={st.d}>Encaissé</th><th scope="col" className={st.d}>À encaisser</th></tr>
        </thead>
        <tbody>
          {r.mois.map((m) => (
            <tr key={m.mois} className={m.realisePrevu ? st.prevu : undefined}>
              <th scope="row">{parAn ? m.mois.slice(0, 4) : moisSeul(m.mois)}{m.mois === r.moisCourant ? ', en cours' : m.realisePrevu ? ', prévu' : ''}</th>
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

function Graphe({ r, telephone, parAn, realise, cumule }: {
  readonly r: RealiseEtEncaisse; readonly telephone: boolean; readonly parAn: boolean;
  readonly realise: boolean; readonly cumule: boolean;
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
  let e = 0; let p = 0;
  const cumuls = r.mois.map((m) => ({ encaisse: (e += m.encaisse + m.attendu), realise: (p += m.realise) }));
  const valeurs = cumule ? cumuls : r.mois.map((m) => ({ encaisse: m.encaisse + m.attendu, realise: m.realise }));

  const max = Math.max(1, ...valeurs.map((v) => Math.max(v.encaisse, realise ? v.realise : 0)));
  const ticks = graduations(max);
  const plafond = Math.max(ticks[2] ?? 0, max);
  const y = (v: number): number => base - (v / plafond) * (base - (cumule ? 30 : 22));
  const bloc = (x: number, bas: number, haut: number, large: number, classe: string | undefined, creux = false) => {
    const t = Math.max(2, bas - haut);
    const d = creux ? 0.8 : 0;
    return <rect className={classe} x={x + d} y={bas - t} width={large - 2 * d} height={t} rx={Math.min(large, t) / 2} />;
  };
  const large = realise ? Math.min(19, pas * 0.36) : Math.min(30, pas * 0.72);
  const ligne = (de: number, a: number, cle: 'encaisse' | 'realise'): string => cumuls
    .map((v, i) => ({ v: v[cle], i })).filter(({ i }) => i >= de && i <= a)
    .map(({ v, i }, k) => `${k === 0 ? 'M' : 'L'}${centre(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  // Le dernier mois dont l'encaissé est un fait : après lui, le trait devient pointillé.
  const acquis = r.mois.reduce((d, m, i) => (m.attendu > 0 || m.realisePrevu ? d : i), -1);

  const dernierSigne = r.mois.reduce((d, m, i) => (m.realise > 0 ? i : d), -1);
  const vide = !parAn && n === 12 && courant >= 0 && dernierSigne >= courant && dernier < 10;
  const signe = r.mois[dernierSigne]?.mois ?? r.moisCourant;
  const liste = (cle: 'encaisse' | 'realise'): string => r.mois
    .flatMap((m, i) => (i <= dernier && (valeurs[i]?.[cle] ?? 0) > 0
      ? [`${nom(m.mois)} ${eur(valeurs[i]?.[cle] ?? 0)}${cle === 'encaisse' ? (m.attendu > 0 ? ', attendu compris' : '') : m.realisePrevu ? ' prévus' : ''}`]
      : [])).join(' ; ') || 'rien';
  const bornes = r.mois.length === 0 ? '' : parAn ? `, exercice par exercice depuis ${r.mois[0]?.mois.slice(0, 4)}`
    : `, ${deMoisAMois(r.mois[0]?.mois ?? r.moisCourant, r.mois[r.mois.length - 1]?.mois ?? r.moisCourant)} ${r.mois[0]?.mois.slice(0, 4)}`;
  const phrase = `Chiffre d’affaires encaissé${realise ? ' et réalisé' : ''}${cumule ? ', en cumul' : ''}, hors taxes${bornes}`
    + (confidentiel ? '' : `. Encaissé : ${liste('encaisse')}${realise ? `. Réalisé : ${liste('realise')}` : ''}`)
    + (vide ? `. Rien de signé après ${moisSeul(signe)}` : '')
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
        {ticks.map((v) => (
          <g key={v}>
            <line className={o.grille} x1={gauche} x2={l} y1={y(v)} y2={y(v)} />
            <text className={o.texteAxe} x={gauche - 8} y={y(v) + 4} textAnchor="end" data-montant="">{enMilliers(v)}</text>
          </g>
        ))}
        <line className={o.axe} x1={gauche} x2={l} y1={base} y2={base} />

        {cumule && dernier >= 0 && (
          <>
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
              {cumule && realise && <circle className={`${o.point} ${o.realise}`} cx={c} cy={y(v.realise)} r={4} />}
              {cumule && <circle className={`${o.point} ${o.pointVert}`} cx={c} cy={y(v.encaisse)} r={4} />}
              {dessous ? (
                <>{ecrit('encaisse', c, h + 11)}{ecrit('realise', c, h + 28)}</>
              ) : (
                <>
                  {ecrit('encaisse', cumule ? c : xe + large / 2, cumule && realise ? y(v.encaisse) + 20 : y(v.encaisse) - (cumule ? 11 : 6))}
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
            {telephone ? 'rien de signé' : `rien de signé après ${moisSeul(signe)}`}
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
            <span>réalisé <Montant>{eur(actif.realise)}</Montant></span>
            {cumule && <span>encaissé, cumulé <Montant>{eur(cumuls[lu.actif]?.encaisse ?? 0)}</Montant></span>}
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
