import type { DetailImpotFoyer } from '../../domain/calculs/impotDuFoyer.detail';
import { eur } from '../format';
import { Euro, Ligne, pourcent } from './Outils.pieces';
import s from './Outils.module.css';

/** Le dessin tient dans une boîte fixe, une par format : le texte y garde sa taille. */
const BOITES = {
  bureau: { l: 612, h: 306, etroite: 96, place: 250 },
  telephone: { l: 326, h: 226, etroite: 76, place: 205 }
} as const;
const BAS = 46;
const HAUT = 26;

const boite = (telephone: boolean) => BOITES[telephone ? 'telephone' : 'bureau'];

/** Y a-t-il du vide au-dessus des marches basses pour y poser une phrase ? */
export function placeAuDessus(d: DetailImpotFoyer, telephone: boolean): boolean {
  const { l, place } = boite(telephone);
  const sommet = Math.max(d.marches.at(-1)?.taux ?? 0, 0.11);
  let x = 0;
  return d.marches.every((m) => {
    const libre = (x / Math.max(1, d.imposable)) * l > place || m.taux / sommet < 0.45;
    x += m.revenu;
    return libre;
  });
}

/**
 * Le revenu en largeur, le taux en hauteur : la surface de chaque marche EST
 * son impôt. Largeurs exactes — un minimum par marche dessinait 35 958 €
 * presque comme 24 431 € —, si bien qu'une marche trop étroite pour ses
 * nombres les écrit en ligne dessous.
 */
export function Escalier({ d, telephone }: { readonly d: DetailImpotFoyer; readonly telephone: boolean }) {
  const { l, h, etroite } = boite(telephone);
  const max = Math.max(d.imposable, 1);
  const sommet = Math.max(d.marches.at(-1)?.taux ?? 0, 0.11);
  const y = (t: number): number => h - BAS - (t / sommet) * (h - BAS - HAUT);
  const sol = y(0);
  let x = 0;
  const marches = d.marches.map((m) => {
    const largeur = (m.revenu / max) * l;
    const debut = x;
    x += largeur;
    return { ...m, largeur, debut, centre: debut + largeur / 2, haut: y(m.taux) };
  });
  const enLigne = marches.filter((m) => m.largeur < etroite && m.impot >= 0.5).sort((a, b) => b.impot - a.impot);
  const activite = (Math.min(d.revenuActivite, d.imposable) / max) * l;
  const autres = l - activite;
  const contour = marches.map((m) => `L${m.debut} ${m.haut}L${m.debut + m.largeur} ${m.haut}`).join('');
  return (
    <>
      <svg className={s.escalier} viewBox={`0 0 ${l} ${h}`} role="img"
        aria-label={marches.length === 0 ? 'Aucun revenu imposable'
          : marches.map((m) => `${pourcent(m.taux, 0)} sur ${eur(m.revenu)} : ${eur(m.impot)}`).join(' ; ')}>
        {marches.map((m) => {
          const hauteur = sol - m.haut;
          const large = m.largeur >= etroite;
          return (
            <g key={m.taux}>
              {m.taux > 0 && <rect x={m.debut} y={m.haut} width={m.largeur} height={hauteur} fill="var(--c-impot)" opacity={0.1 + m.taux * 0.55} />}
              {(large || m.largeur > 34) && (
                <text className={s.taux} x={m.centre} y={m.haut - (m.taux === 0 && large ? 28 : 9)} textAnchor="middle">{pourcent(m.taux, 0)}</text>
              )}
              {large && m.taux > 0 && (
                <text className={s.impot} x={m.centre} y={m.haut + hauteur / 2 + (hauteur > 46 ? -2 : 6)} textAnchor="middle" data-montant="">{eur(m.impot)}</text>
              )}
              {large && (m.taux === 0 || hauteur > 46) && (
                <text x={m.centre} y={m.taux === 0 ? sol - 10 : m.haut + hauteur / 2 + 17} textAnchor="middle" data-montant="">
                  {telephone ? '' : 'sur '}{eur(m.revenu)}
                </text>
              )}
            </g>
          );
        })}
        {autres > 0 && <rect x={0} y={sol + 5} width={Math.max(0, autres - (activite > 0 ? 1 : 0))} height={13} rx={4} fill="var(--bar-soft)" />}
        {activite > 0 && <rect x={autres + (autres > 0 ? 1 : 0)} y={sol + 5} width={Math.max(0, activite - 1)} height={13} rx={4} fill="var(--green)" />}
        {autres > 90 && <text className={s.pied} x={0} y={h - 6}>autres revenus</text>}
        {activite > 80 && <text className={s.pied} x={l} y={h - 6} textAnchor="end">ton activité</text>}
        <path d={`M0 ${sol}${contour}L${l} ${sol}`} fill="none" stroke="var(--c-impot)" strokeWidth={3} strokeLinejoin="round" />
      </svg>
      {enLigne.map((m) => (
        <Ligne key={m.taux} nom={pourcent(m.taux, 0)} precision={<>sur <Euro m={m.revenu} /></>}><Euro m={m.impot} /></Ligne>
      ))}
    </>
  );
}
