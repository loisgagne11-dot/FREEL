import { useRef } from 'react';
import { type FluxDuMois, type Natures, balanceCumulee } from '../../state/selecteurs.natures';
import type { Mois } from '../../domain/types';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { deMois, moisSeul } from './Activite.analyse.lecture';
import { enK } from './Activite.analyse.pieces';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/** Les natures d'un mois, pour son détail : le graphe, lui, n'en garde que deux — ce que tu te verses, et le reste. */
export const NATURES: readonly { readonly cle: Exclude<keyof Natures, 'entrees' | 'sorties'>; readonly nom: string; readonly fond: string }[] = [
  { cle: 'versement', nom: 'Versé sur ton compte perso', fond: 'var(--bar-soft)' },
  { cle: 'urssaf', nom: 'URSSAF', fond: 'var(--c-urssaf)' },
  { cle: 'tva', nom: 'TVA', fond: 'var(--c-tva)' },
  { cle: 'impot', nom: 'Impôt', fond: 'var(--c-impot)' },
  { cle: 'achats', nom: 'Achats et CFE', fond: 'var(--muted-2)' }
];

/**
 * Ce qui entre au-dessus de l'axe, ce qui sort dessous, et la balance en courbe
 * sur le MÊME axe : elle est la différence des deux, une seconde échelle la
 * ferait monter quand le compte descend.
 *
 * Quatre couleurs, pas neuf (planche `analyse-propositions.html`, validée le
 * 22/12) : cinq natures empilées sur 16 px ne se distinguaient plus. Leur
 * détail s'écrit dessous, pour le mois touché.
 *
 * La balance est toujours chiffrée, sous chaque mois, en vert ou en rouge — et
 * son signe écrit : la couleur seule ne se lit pas partout. En cumulé, les
 * barres restent et la courbe devient la somme : l'échelle s'ajuste au cumul.
 */
export function GrapheDesFlux({ flux, cumule, parAn, moisCourant, telephone, choisi, onMois }: {
  readonly flux: readonly FluxDuMois[]; readonly cumule: boolean; readonly parAn: boolean;
  readonly moisCourant: Mois; readonly telephone: boolean;
  /** Le mois dont le détail s'affiche sous le graphe. */
  readonly choisi: Mois | null; readonly onMois: (m: Mois) => void;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const [confidentiel] = useConfidentialite();
  const l = useLargeur(cadre) ?? (telephone ? 322 : 536);
  const n = Math.max(1, flux.length);
  const pas = l / n;
  const large = Math.min(30, pas * 0.54);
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
  const sortie = (f: FluxDuMois): number => (f.arrive?.sorties ?? 0) + (f.attendu?.sorties ?? 0);
  const max = Math.max(1, ...flux.map(entree), ...courbe.map((v) => v ?? 0));
  const min = Math.min(0, ...flux.map((f) => -sortie(f)), ...courbe.map((v) => v ?? 0));
  const k = (bas - haut) / (max - min);
  const zero = haut + max * k;
  const y = (v: number): number => zero - v * k;
  const x = (i: number): number => pas * (i + 0.5);
  const court = (m: Mois): string => (parAn ? m.slice(0, 4) : (n > 6 && telephone ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m)] ?? '');
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));
  const points = courbe.flatMap((v, i) => (v === null ? [] : [{ i, v, x: x(i), y: y(v) }]));
  const chemin = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const signe = (v: number): string => `${v > 0 && !etroit ? '+' : ''}${enK(v, etroit)}`;
  const phrase = `Entrées et sorties du compte, ${parAn ? 'par exercice' : 'mois par mois'}, et la balance${cumule ? ' cumulée' : ''}`
    + (confidentiel ? '' : ` : ${points.map((p) => `${nom(flux[p.i]?.mois ?? moisCourant)} ${eur(p.v)}`).join(', ')}`);
  return (
    <div className={o.cadre} ref={cadre}>
      <svg
        className={o.graphe} viewBox={`0 0 ${l} ${bas + 42}`} height={bas + 42} role="img" aria-label={phrase}
      >
        {flux.map((f, i) => (f.mois === moisCourant || (parAn && f.mois.slice(0, 4) === moisCourant.slice(0, 4))
          ? <rect key={f.mois} className={o.bande} x={x(i) - pas / 2 + 1} y={4} width={pas - 2} height={bas + 36} rx={8} /> : null))}
        <line className={o.axe} x1={0} x2={l} y1={zero} y2={zero} />
        {flux.map((f, i) => {
          const gx = x(i) - large / 2;
          const arrive = (f.arrive?.entrees ?? 0) * k;
          const attendu = (f.attendu?.entrees ?? 0) * k;
          let dessous = zero + 1;
          const piece = (v: number, classe: string | undefined) => {
            if (v <= 0) return null;
            const h = Math.max(2, v * k - 1);
            const forme = <rect className={classe} x={gx} y={dessous} width={large} height={h} rx={Math.min(3, h / 2)} />;
            dessous += h + 1;
            return forme;
          };
          const verse = f.arrive?.versement ?? 0;
          const total = entree(f);
          return (
            <g key={f.mois}>
              {arrive > 0 && <rect className={o.entre} x={gx} y={zero - 1 - arrive} width={large} height={arrive} rx={Math.min(4, arrive / 2)} />}
              {attendu > 0 && <rect className={o.attendu} x={gx + 0.8} y={zero - 1 - arrive - attendu} width={large - 1.6} height={Math.max(2, attendu)} rx={4} />}
              {piece(verse, o.pale)}
              {piece((f.arrive?.sorties ?? 0) - verse, o.charges)}
              {piece(f.attendu?.sorties ?? 0, o.sortieAttendue)}
              {f.mois === choisi && <rect className={o.choisi} x={x(i) - pas / 2 + 1.5} y={2} width={pas - 3} height={bas + 38} rx={9} />}
              {!cumule && total > 0 && (
                <text className={`${o.valeur} ${o.halo} ${o.valeurMuette}`} x={x(i)} y={y(total) - 6} textAnchor="middle" data-montant="">{enK(total, etroit)}</text>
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
      </svg>
      <div className={o.colonnes} style={{ left: 0, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {flux.map((f) => (
          <button key={f.mois} type="button" aria-pressed={f.mois === choisi} onClick={() => onMois(f.mois)}>
            <span className={st.horsEcran}>Le détail {deMois(nom(f.mois))}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
