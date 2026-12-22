import { useId, useRef } from 'react';
import { type FluxDuMois, type Natures, balanceCumulee } from '../../state/selecteurs.natures';
import type { Mois } from '../../domain/types';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { moisSeul } from './Activite.analyse.lecture';
import { HACHURE, Hachures, enK } from './Activite.analyse.pieces';
import { enMilliers } from './Tresorerie.survol';
import o from './Activite.analyse.onglets.module.css';

/** Les sorties d'un mois, de l'axe vers le bas, dans l'ordre de la légende. */
export const NATURES: readonly { readonly cle: Exclude<keyof Natures, 'entrees' | 'sorties'>; readonly nom: string; readonly fond: string; readonly classe: string | undefined }[] = [
  { cle: 'urssaf', nom: 'URSSAF', fond: 'var(--c-urssaf)', classe: o.urssaf },
  { cle: 'tva', nom: 'TVA', fond: 'var(--c-tva)', classe: o.tva },
  { cle: 'impot', nom: 'impôt', fond: 'var(--c-impot)', classe: o.impot },
  { cle: 'achats', nom: 'achats et CFE', fond: 'var(--muted-2)', classe: o.achats },
  { cle: 'versement', nom: 'versé à toi', fond: 'var(--bar-soft)', classe: o.versement }
];

export const LEGENDE_DES_NATURES = [
  { nom: 'entrées', fond: 'var(--green)' },
  ...NATURES.map(({ nom, fond }) => ({ nom, fond })),
  { nom: 'à classer', fond: HACHURE },
  { nom: 'balance', fond: 'var(--text)', trait: true },
  { nom: 'attendu', fond: 'var(--green-deep)' }
] as const;

/**
 * Ce qui entre au-dessus de l'axe, ce qui sort dessous, nature par nature, et
 * la balance en courbe sur le MÊME axe : elle est la différence des deux, une
 * seconde échelle la ferait monter quand le compte descend.
 *
 * Elle est toujours chiffrée, sous chaque mois, en vert ou en rouge — et son
 * signe écrit : la couleur seule ne se lit pas partout. En cumulé, les barres
 * restent et la courbe devient la somme : l'échelle s'ajuste au cumul.
 */
export function GrapheDesNatures({ flux, cumule, parAn, moisCourant, telephone, onMois }: {
  readonly flux: readonly FluxDuMois[]; readonly cumule: boolean; readonly parAn: boolean;
  readonly moisCourant: Mois; readonly telephone: boolean;
  /** Toucher une colonne ouvre le détail de son mois. Au clavier, c'est le titre de la carte. */
  readonly onMois?: (m: Mois) => void;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const idMotif = useId();
  const [confidentiel] = useConfidentialite();
  const l = useLargeur(cadre) ?? (telephone ? 322 : 404);
  const n = Math.max(1, flux.length);
  const gauche = telephone ? 34 : 40;
  const pas = (l - gauche) / n;
  const large = Math.min(16, pas * 0.66);
  const etroit = pas < 34;
  const haut = 20;
  const bas = 236;
  /* Le mois entamé n'a pas de balance sur la courbe : au 10, il a ses dépenses
     et pas encore ses factures, et la courbe plongerait chaque début de mois. */
  const fini = (f: FluxDuMois): boolean => parAn || f.mois < moisCourant;
  const seul = !flux.some((f) => f.balance !== null && fini(f));
  const suivis = flux.map((f) => (f.balance !== null && (seul || fini(f)) ? f : { ...f, balance: null }));
  const courbe = cumule ? balanceCumulee(suivis) : suivis.map((f) => f.balance);
  const entree = (f: FluxDuMois): number => (f.arrive?.entrees ?? 0) + (f.attendu?.entrees ?? 0);
  const sortie = (f: FluxDuMois): number => (f.arrive?.sorties ?? 0) + (f.attendu?.sorties ?? 0) + f.aClasser.montant;
  const max = Math.max(1, ...flux.map(entree), ...courbe.map((v) => v ?? 0));
  const min = Math.min(0, ...flux.map((f) => -sortie(f)), ...courbe.map((v) => v ?? 0));
  const k = (bas - haut) / (max - min);
  const zero = haut + max * k;
  const y = (v: number): number => zero - v * k;
  const x = (i: number): number => gauche + pas * (i + 0.5);
  // Un seul repère de chaque côté de zéro : les valeurs sont écrites sur les barres.
  const rond = (v: number): number => { const p = 10 ** Math.floor(Math.log10(v)); return Math.floor(v / p) * p; };
  // Le signe se pose avant le tri : après, un mois sans entrée donnait son repère de sortie au-dessus du graphe.
  const reperes = [...(max > 100 ? [rond(max)] : []), ...(-min > 100 ? [-rond(-min)] : [])];
  const court = (m: Mois): string => (parAn ? m.slice(0, 4) : (n > 6 ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m)] ?? '');
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));
  const points = courbe.flatMap((v, i) => (v === null ? [] : [{ i, v, x: x(i), y: y(v) }]));
  const chemin = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const signe = (v: number): string => `${v > 0 && !etroit ? '+' : ''}${enK(v, etroit)}`;
  const phrase = `Entrées et sorties du compte par nature, ${parAn ? 'par exercice' : 'mois par mois'}, et la balance${cumule ? ' cumulée' : ''}`
    + (confidentiel ? '' : ` : ${points.map((p) => `${nom(flux[p.i]?.mois ?? moisCourant)} ${eur(p.v)}`).join(', ')}`);
  return (
    <div className={o.cadre} ref={cadre}>
      <svg
        className={o.graphe} viewBox={`0 0 ${l} ${bas + 42}`} height={bas + 42} role="img" aria-label={phrase}
        style={onMois === undefined ? undefined : { cursor: 'pointer' }}
        onClick={(e) => {
          if (onMois === undefined) return;
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.floor((((e.clientX - r.left) / Math.max(1, r.width)) * l - gauche) / pas);
          const f = flux[Math.max(0, Math.min(n - 1, i))];
          if (f !== undefined) onMois(f.mois);
        }}
      >
        <Hachures id={idMotif} />
        {flux.map((f, i) => (f.mois === moisCourant || (parAn && f.mois.slice(0, 4) === moisCourant.slice(0, 4))
          ? <rect key={f.mois} className={o.bande} x={x(i) - pas / 2 + 1} y={4} width={pas - 2} height={bas + 36} rx={8} /> : null))}
        {reperes.map((v) => (
          <g key={v}>
            <line className={o.grille} x1={gauche} x2={l} y1={y(v)} y2={y(v)} />
            <text className={o.texteAxe} x={gauche - 7} y={y(v) + 4} textAnchor="end" data-montant="">{enMilliers(v)}</text>
          </g>
        ))}
        <line className={o.axe} x1={gauche} x2={l} y1={zero} y2={zero} />
        {flux.map((f, i) => {
          const gx = x(i) - large / 2;
          const arrive = (f.arrive?.entrees ?? 0) * k;
          const attendu = (f.attendu?.entrees ?? 0) * k;
          let dessous = zero + 1;
          const piece = (cle: string, v: number, classe: string | undefined, fond?: string) => {
            if (v <= 0) return null;
            const h = Math.max(2, v * k - 1);
            const r = <rect key={cle} className={classe} x={gx} y={dessous} width={large} height={h} {...(fond === undefined ? {} : { fill: fond })} />;
            dessous += h + 1;
            return r;
          };
          const total = entree(f);
          return (
            <g key={f.mois}>
              {arrive > 0 && <rect className={o.vert} x={gx} y={zero - 1 - arrive} width={large} height={arrive} rx={Math.min(4, arrive / 2)} />}
              {attendu > 0 && <rect className={o.attendu} x={gx + 0.8} y={zero - 1 - arrive - attendu} width={large - 1.6} height={Math.max(2, attendu)} rx={4} />}
              {NATURES.map((s) => piece(s.cle, f.arrive?.[s.cle] ?? 0, s.classe))}
              {piece('classer', f.aClasser.montant, o.audela, `url(#${idMotif})`)}
              {piece('attendu', f.attendu?.sorties ?? 0, o.sortieAttendue)}
              {!cumule && total > 0 && (
                <text className={`${o.valeur} ${o.halo} ${arrive > 0 ? '' : o.valeurMuette}`} x={x(i)} y={y(total) - 6} textAnchor="middle" data-montant="">{enK(total, etroit)}</text>
              )}
              <text className={f.mois === moisCourant ? `${o.texteAxe} ${o.texteCourant}` : o.texteAxe} x={x(i)} y={bas + 36} textAnchor="middle">{court(f.mois)}</text>
            </g>
          );
        })}
        <path className={o.courbeFond} d={chemin} />
        <path className={o.courbe} d={chemin} />
        {points.map((p) => (
          <g key={p.i}>
            <circle className={`${o.point} ${p.v < 0 ? o.pointRouge : o.pointVert}`} cx={p.x} cy={p.y} r={4} />
            <text className={`${o.valeur} ${p.v < 0 ? o.valeurRouge : o.valeurVerte}`} x={p.x} y={bas + 18} textAnchor="middle" data-montant="">{signe(p.v)}</text>
          </g>
        ))}
        <line x1={2} x2={18} y1={bas + 14} y2={bas + 14} stroke="var(--text)" strokeWidth={3} strokeLinecap="round" />
      </svg>
    </div>
  );
}
