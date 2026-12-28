import { useConfidentialite } from '../useConfidentialite';
import { eur } from '../format';
import s from './AnneauEclate.module.css';

/**
 * Un anneau aux parts écartées : à qui revient une somme (planche
 * `analyse-retours-28-decembre.html`).
 *
 * « Ton premier client, 97 % » ne disait rien des autres (propriétaire,
 * 28/12). Le total s'écrit au centre ; les noms et les montants vivent dans la
 * liste à côté, jamais dans le dessin : à 3 %, une part n'a pas la place d'un mot.
 */
export interface PartDAnneau { readonly cle: string; readonly nom: string; readonly montant: number; readonly fond: string }

/** Cinq couleurs de la charte, puis le gris : une sixième teinte ne se distinguerait plus des autres. */
const FONDS = ['var(--green)', 'var(--c-urssaf)', 'var(--c-tva)', 'var(--c-cfe)', 'var(--c-impot)'] as const;
export const fondDeLaPart = (rang: number): string => FONDS[rang] ?? 'var(--muted-2)';

const C = 110;
const DEHORS = 84;
const DEDANS = 58;
const ECART = 8;

function arc(de: number, a: number): string {
  const m = (de + a) / 2;
  const [cx, cy] = [C + ECART * Math.cos(m), C + ECART * Math.sin(m)];
  const p = (r: number, g: number): string => `${(cx + r * Math.cos(g)).toFixed(2)} ${(cy + r * Math.sin(g)).toFixed(2)}`;
  const grand = a - de > Math.PI ? 1 : 0;
  return `M${p(DEHORS, de)}A${DEHORS} ${DEHORS} 0 ${grand} 1 ${p(DEHORS, a)}L${p(DEDANS, a)}A${DEDANS} ${DEDANS} 0 ${grand} 0 ${p(DEDANS, de)}Z`;
}

export function AnneauEclate({ parts, taille, libelle, unite = 'HT' }: {
  readonly parts: readonly PartDAnneau[]; readonly taille: number;
  /** Ce que l'anneau répartit, pour qui ne le voit pas : « Encaissé par client final ». */
  readonly libelle: string; readonly unite?: string;
}) {
  const [confidentiel] = useConfidentialite();
  const total = parts.reduce((t, p) => t + p.montant, 0);
  // Un avoir seul fait une part négative : elle reste dans la liste, un arc ne sait pas la dire.
  const visibles = parts.filter((p) => p.montant > 0);
  const plein = visibles.reduce((t, p) => t + p.montant, 0);
  /* Le dessin rétrécit avec sa taille, ses mots non : à 120 px, le total tombait
     à 10 px et l'unité à 8, sous le plancher de 12 px des graphes. */
  const lisible = (12.1 * 220) / taille;
  let angle = -Math.PI / 2;
  return (
    <svg className={s.anneau} viewBox="0 0 220 220" width={taille} height={taille} role="img"
      aria-label={`${libelle}, ${unite}${confidentiel ? '' : ` : ${parts.map((p) => `${p.nom} ${eur(p.montant)}`).join(', ')}`}`}>
      {visibles.length === 1
        // Un arc de 360° revient à son point de départ, et ne se dessine pas.
        ? <circle cx={C} cy={C} r={(DEHORS + DEDANS) / 2} fill="none" style={{ stroke: visibles[0]?.fond }} strokeWidth={DEHORS - DEDANS} />
        : visibles.map((p) => {
          const de = angle;
          angle += (p.montant / plein) * 2 * Math.PI;
          return <path key={p.cle} d={arc(de, angle)} style={{ fill: p.fond, stroke: p.fond }} />;
        })}
      <text className={s.total} x={C} y={C + 2} textAnchor="middle" style={{ fontSize: Math.max(19, lisible) }} data-montant="">{eur(total)}</text>
      <text className={s.unite} x={C} y={C + Math.max(21, lisible + 4)} textAnchor="middle" style={{ fontSize: Math.max(16, lisible) }}>{unite}</text>
    </svg>
  );
}
