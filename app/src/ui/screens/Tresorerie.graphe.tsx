import { useMemo, useRef } from 'react';
import type { MoisDeTresorerie } from '../../state/selecteurs.tresorerie';
import type { DateISO, Mois } from '../../domain/types';
import { cheminMonotone } from '../components/courbe';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import { enMilliers, graduations, useMoisLu } from './Tresorerie.survol';
import tr from './Tresorerie.module.css';

/* ─────────────────────────────────────────────────────────────────────────
   La courbe
   ───────────────────────────────────────────────────────────────────────── */

interface Point {
  readonly x: number;
  readonly valeur: number;
  readonly nature: 'constate' | 'aujourdhui' | 'prevu';
  readonly mois: Mois;
  readonly solde: number | null;
  readonly si: number | null;
}

const HAUT = 40;
const BAS = 34;

/**
 * La courbe du disponible — celle de l'Analyse, sur l'année choisie. Les mois sans valeur — avant
 * le solde de départ, au-delà des douze mois prévus — ne se tracent pas.
 */
export function CourbeDuDisponible(
  { mois, aujourdhui, reserve, pointBas, si, largeur, confidentiel, libelleSi }: {
    readonly mois: readonly MoisDeTresorerie[];
    readonly aujourdhui: {
      readonly date: DateISO; readonly mois: Mois; readonly disponible: number; readonly solde: number
    } | null;
    readonly reserve: number;
    readonly pointBas: { readonly mois: Mois; readonly montant: number } | null;
    /** Le disponible des mois prévus selon un « et si », dans leur ordre. */
    readonly si: readonly number[] | null;
    readonly largeur: number;
    readonly confidentiel: boolean;
    readonly libelleSi: string | null;
  }
) {
  const etroit = largeur < 600;
  const hauteur = etroit ? 280 : 330;
  const gauche = etroit ? 30 : 48;
  const droite = etroit ? 8 : 20;
  const n = mois.length;
  const xDe = (i: number): number => gauche + (i * (largeur - gauche - droite)) / Math.max(1, n - 1);
  const k = mois.findIndex((m) => m.nature === 'prevu');

  /* « Aujourd'hui » à son jour : entre la fin du mois dernier et celle du mois
     courant — le premier mois prévu. */
  const xAujourdhui = aujourdhui === null || k < 0 ? null : (() => {
    const jour = Number(aujourdhui.date.slice(8, 10));
    const joursDuMois = new Date(Number(aujourdhui.date.slice(0, 4)), Number(aujourdhui.date.slice(5, 7)), 0).getDate();
    const avant = k === 0 ? xDe(0) - (xDe(1) - xDe(0)) : xDe(k - 1);
    return Math.max(gauche, avant + ((xDe(k) - avant) * jour) / joursDuMois);
  })();

  let rangPrevu = -1;
  const points: Point[] = [];
  mois.forEach((m, i) => {
    if (m.nature === 'prevu') rangPrevu += 1;
    if (m.nature === 'prevu' && i === k && aujourdhui !== null && xAujourdhui !== null) {
      points.push({
        x: xAujourdhui, valeur: aujourdhui.disponible, nature: 'aujourdhui', mois: aujourdhui.mois,
        solde: aujourdhui.solde, si: null
      });
    }
    if (m.disponible === null) return;
    points.push({
      x: xDe(i), valeur: m.disponible, nature: m.nature, mois: m.mois, solde: m.solde,
      si: m.nature === 'prevu' ? si?.[rangPrevu] ?? null : null
    });
  });
  const lu = useMoisLu(points.length);

  const valeurs = [...points.map((p) => p.valeur), ...points.flatMap((p) => (p.si === null ? [] : [p.si])), reserve];
  const ticks = graduations(Math.max(...valeurs));
  const haut = Math.max(ticks[2] ?? 0, ...valeurs, 1);
  const bas = Math.min(0, ...valeurs);
  const y = (v: number): number => HAUT + ((haut - v) / (haut - bas)) * (hauteur - HAUT - BAS);
  const yBase = y(Math.max(bas, 0));

  const passe = points.filter((p) => p.nature !== 'prevu');
  const avenir = points.filter((p) => p.nature !== 'constate');
  const trace = (ps: readonly Point[], v: (p: Point) => number) => cheminMonotone(ps.map((p) => ({ x: p.x, y: y(v(p)) })));
  const aire = (ps: readonly Point[]) => (ps.length < 2 ? ''
    : `${trace(ps, (p) => p.valeur)} L${ps[ps.length - 1]?.x ?? 0},${yBase} L${ps[0]?.x ?? 0},${yBase} Z`);
  const siPoints = si === null ? [] : avenir.filter((p) => p.nature === 'aujourdhui' || p.si !== null);

  /* Deux points nommés au plus : le pic et le creux (`DIRECTION-VISUELLE.md`). */
  const bas_ = pointBas === null ? undefined : points.find((p) => p.nature === 'prevu' && p.mois === pointBas.mois);
  const prevusPoints = points.filter((p) => p.nature === 'prevu');
  const pic = prevusPoints.reduce<Point | undefined>((m, p) => (m === undefined || p.valeur > m.valeur ? p : m), undefined);
  const montrerPic = pic !== undefined && aujourdhui !== null && pic.valeur > aujourdhui.disponible && pic !== bas_;

  /* Le point bas touche la réserve par construction (le versement tenable l'y
     amène) : les deux étiquettes partagent la même ligne. Au téléphone, elles
     se touchaient — à 360 px, « réserve 2 470 € » finissait où commençait
     « point bas · 2 474 € en mai ». Le point bas perd alors son montant,
     comme sur la maquette téléphone (`pilote-telephone.html`, « point bas en
     mai ») : il vaut la réserve à quelques euros près, et la réserve garde le
     sien. Largeur estimée à 6,5 px par signe (12,5 px demi-gras) : le SVG ne
     mesure pas son texte avant de le dessiner. */
  const SIGNE = 6.5;
  /* « sécurité », pour « trésorerie de sécurité » (décision 38) : le nom
     entier ne tient pas sur la ligne au téléphone, le sous-titre le dit. */
  const texteDeLaReserve = `sécurité ${eur(reserve)}`;
  const yEtiquetteBas = bas_ === undefined ? null : Math.min(y(bas_.valeur) + 20, hauteur - BAS - 2);
  const basLong = pointBas === null ? '' : `point bas · ${eur(pointBas.montant)} en ${moisSeul(pointBas.mois)}`;
  const basCourt = bas_ !== undefined && pointBas !== null && yEtiquetteBas !== null
    && bas_.x > largeur / 2 && Math.abs(yEtiquetteBas - (y(reserve) + 18)) < 16
    && bas_.x - 6 - basLong.length * SIGNE < gauche + 4 + texteDeLaReserve.length * SIGNE + 24;
  const texteDuPointBas = pointBas === null ? '' : basCourt ? `point bas en ${moisSeul(pointBas.mois)}` : basLong;

  const indexCourant = k;
  const etiquette = (i: number, m: Mois): string => (etroit ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m)] ?? String(i);
  const tousLesMois = mois.map((m) => m.mois);
  const actif = lu.actif === null ? null : points[lu.actif] ?? null;

  const phrase = `Ton disponible de ${moisEtAnnee(tousLesMois[0] as Mois)} à ${moisEtAnnee(tousLesMois[n - 1] as Mois)}`
    + (k < 0 ? ', constaté' : k === 0 ? ', prévu' : ' : constaté jusqu’à aujourd’hui, prévu ensuite')
    + (confidentiel || aujourdhui === null ? '' : `, ${eur(aujourdhui.disponible)} aujourd’hui`)
    + (pointBas === null ? '' : `, point bas en ${moisEtAnnee(pointBas.mois)}${confidentiel ? '' : ` à ${eur(pointBas.montant)}`}`)
    + `. Les flèches lisent chaque mois.`;

  return (
    <>
      <svg
        className={tr.graphe}
        viewBox={`0 0 ${largeur} ${hauteur}`}
        width={largeur}
        height={hauteur}
        role="img"
        aria-label={phrase}
        tabIndex={0}
        onPointerMove={(e) => lu.auPointeur(e, (i) => points[i]?.x ?? 0, largeur)}
        onPointerDown={(e) => lu.auPointeur(e, (i) => points[i]?.x ?? 0, largeur)}
        onPointerLeave={() => lu.choisir(null)}
        onKeyDown={lu.auClavier}
        onBlur={() => lu.choisir(null)}
      >
        <defs>
          <linearGradient id="tr-aire" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--green)', stopOpacity: 0.3 }} />
            <stop offset="1" style={{ stopColor: 'var(--green)', stopOpacity: 0 }} />
          </linearGradient>
          <linearGradient id="tr-aire-prevue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--green)', stopOpacity: 0.13 }} />
            <stop offset="1" style={{ stopColor: 'var(--green)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>

        {ticks.map((v) => (
          <g key={v}>
            <line className={tr.graduation} x1={gauche} x2={largeur - droite} y1={y(v)} y2={y(v)} />
            <text className={tr.texteAxe} x={gauche - 8} y={y(v) + 4} textAnchor="end" data-montant="">{enMilliers(v)}</text>
          </g>
        ))}
        <line className={tr.axe} x1={gauche} x2={largeur - droite} y1={yBase} y2={yBase} />

        {passe.length > 1 && <path d={aire(passe)} fill="url(#tr-aire)" />}
        <path d={aire(avenir)} fill="url(#tr-aire-prevue)" />

        {reserve > 0 && (
          <>
            <line className={tr.reserve} x1={gauche} x2={largeur - droite} y1={y(reserve)} y2={y(reserve)} />
            <text className={tr.texteReserve} x={gauche + 4} y={y(reserve) + 18} data-montant="">
              {texteDeLaReserve}
            </text>
          </>
        )}

        {passe.length > 1 && <path className={tr.constate} d={trace(passe, (p) => p.valeur)} />}
        <path className={tr.prevu} d={trace(avenir, (p) => p.valeur)} />
        {siPoints.length > 1 && (
          <path className={tr.scenario} d={trace(siPoints, (p) => (p.nature === 'aujourdhui' ? p.valeur : p.si ?? 0))} />
        )}

        {aujourdhui !== null && xAujourdhui !== null && (
          <>
            {/* Jusqu'à l'axe, comme la maquette — sauf s'il traverse
                l'étiquette de la réserve, ce qu'il faisait au téléphone : il
                s'arrête alors à la réserve (ou à la courbe, si elle passe
                dessous). */}
            <line className={tr.filetAujourdhui} x1={xAujourdhui} x2={xAujourdhui} y1={HAUT - 2}
              y2={reserve > 0 && xAujourdhui < gauche + 4 + texteDeLaReserve.length * SIGNE + 6
                ? y(Math.min(aujourdhui.disponible, reserve)) : yBase} />
            {/* La pastille reste dans le cadre : au téléphone, « aujourd'hui »
                tombe près du bord gauche, et une pastille coupée ne se lit plus. */}
            <rect className={tr.pastilleAujourdhui} x={Math.min(Math.max(xAujourdhui - 41.5, 0), largeur - 83)}
              y={12} width={83} height={24} rx={12} />
            <text className={tr.texteAujourdhui} x={Math.min(Math.max(xAujourdhui, 41.5), largeur - 41.5)} y={28.5}
              textAnchor="middle">aujourd’hui</text>
            <circle className={tr.pointAujourdhui} cx={xAujourdhui} cy={y(aujourdhui.disponible)} r={6.5} />
          </>
        )}

        {montrerPic && pic !== undefined && (
          <Annotation x={pic.x} y={y(pic.valeur)} largeur={largeur}
            haut={`fin ${moisSeul(pic.mois)}, prévu`} bas={eur(pic.valeur)}
            eviter={xAujourdhui === null ? null : Math.min(Math.max(xAujourdhui - 41.5, 0), largeur - 83)} />
        )}

        {bas_ !== undefined && pointBas !== null && (
          <>
            <circle className={tr.pointBas} cx={bas_.x} cy={y(bas_.valeur)} r={5} />
            <text
              className={tr.texteBas}
              x={bas_.x > largeur / 2 ? bas_.x - 6 : bas_.x + 6}
              y={yEtiquetteBas ?? 0}
              textAnchor={bas_.x > largeur / 2 ? 'end' : 'start'}
              data-montant=""
            >
              {texteDuPointBas}
            </text>
          </>
        )}

        {actif !== null && (
          <circle className={tr.pointRepere} cx={actif.x} cy={y(actif.valeur)} r={5} />
        )}

        {tousLesMois.map((m, i) => (
          <text
            key={m}
            className={i === indexCourant ? `${tr.texteAxe} ${tr.texteAxeCourant}` : tr.texteAxe}
            x={xDe(i)}
            y={hauteur - 12}
            textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}
          >
            {etiquette(i, m)}
          </text>
        ))}
      </svg>

      {/* L'infobulle : au survol, au doigt et au clavier — annoncée. */}
      <div aria-live="polite" className={actif === null ? tr.horsEcran : undefined}>
        {actif !== null && (
          <div className={tr.bulle} style={{ left: `${(actif.x / largeur) * 100}%`, top: 44 }}>
            <strong>
              {actif.nature === 'aujourdhui' ? 'Aujourd’hui'
                : `Fin ${moisSeul(actif.mois)} ${actif.mois.slice(0, 4)}, ${actif.nature === 'constate' ? 'constaté' : 'prévu'}`}
            </strong>
            <span>disponible <Montant>{eur(actif.valeur)}</Montant></span>
            {actif.solde !== null && <span>solde <Montant>{eur(actif.solde)}</Montant></span>}
            {actif.si !== null && libelleSi !== null && <span>{libelleSi} : <Montant>{eur(actif.si)}</Montant></span>}
          </div>
        )}
      </div>
    </>
  );
}

/** Une petite carte posée près d'un point : le pic. */
function Annotation(
  { x, y, largeur, haut, bas, eviter }: {
    readonly x: number; readonly y: number; readonly largeur: number; readonly haut: string; readonly bas: string;
    /** Le bord gauche de la pastille « aujourd'hui » (83 × 24, en haut) : la carte ne la recouvre pas. */
    readonly eviter: number | null;
  }
) {
  const l = 136;
  const gauche = Math.min(Math.max(x + 16, 4), largeur - l - 4);
  const auDessus = Math.max(4, y - 54);
  /* Un pic tout près d'aujourd'hui posait sa carte sur la pastille — le jeu
     d'essai, en décembre, n'avait plus de « aujourd'hui » lisible : la carte
     passe alors sous le point. */
  const recouvre = eviter !== null && auDessus < 36 && gauche < eviter + 83 && gauche + l > eviter;
  const sommet = recouvre ? y + 14 : auDessus;
  return (
    <>
      <circle className={tr.pointRepere} cx={x} cy={y} r={5} />
      <rect className={tr.etiquetteFond} x={gauche} y={sommet} width={l} height={50} rx={13} />
      <text className={tr.etiquetteMuet} x={gauche + 13} y={sommet + 20}>{haut}</text>
      <text className={tr.etiquetteFort} x={gauche + 13} y={sommet + 39} data-montant="">{bas}</text>
    </>
  );
}
