import { useId } from 'react';
import { CLES_PARTS, type ClePart, type MoisDuCompte } from '../../state/selecteurs.moisParMois';

/** Les barres du compte, mois par mois : la trésorerie nette en bas, les provisions au-dessus. */
/** Les provisions d'un mois. */
export const provisionsDe = (m: MoisDuCompte): number => CLES_PARTS.reduce((s, c) => s + m.provisions[c], 0);
export const estPrevu = (m: MoisDuCompte): boolean => m.nature === 'prevu';

const TONS = ['green', 'green-lite', 'bar-soft', 'amber', 'red', 'c-impot', 'c-urssaf', 'c-tva', 'c-cfe'] as const;
type Ton = (typeof TONS)[number];

/** Le prévu est hachuré et cerné : dessiné plein, il se lisait comme de l'argent déjà gagné. */
export function Motifs({ id }: { readonly id: string }) {
  return (
    <defs>
      {TONS.map((c) => (
        <pattern key={c} id={`${id}-${c}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill={`var(--${c})`} opacity="0.18" /><rect width="2.2" height="6" fill={`var(--${c})`} />
        </pattern>
      ))}
    </defs>
  );
}

export function Bloc({ id, prevu, x, y, w, h, ton, r }: {
  readonly id: string; readonly prevu: boolean; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ton: Ton; readonly r: number;
}) {
  if (h < 0.5) return null;
  if (!prevu || h < 3) return <rect x={x} y={y} width={w} height={h} rx={Math.min(r, h / 2)} fill={`var(--${ton})`} />;
  const cadre = { x: x + 0.7, y: y + 0.7, width: w - 1.4, height: h - 1.4, rx: Math.min(r, h / 2) };
  return <><rect {...cadre} fill="var(--card-a)" /><rect {...cadre} fill={`url(#${id}-${ton})`} stroke={`var(--${ton})`} strokeWidth="1.4" data-prevu="" /></>;
}

/** Une barre et ses hauteurs. Trésorerie nette négative : rien en bas, les provisions entament le compte. */
export const hauteursDe = (m: MoisDuCompte, echelle: number) => {
  const toi = Math.max(0, m.aToi) * echelle;
  return { toi, provisions: Math.max(0, m.solde - Math.max(0, m.aToi)) * echelle, nonSigne: Math.min(m.nonSigne * echelle, toi) };
};

/**
 * Les provisions du mois choisi, une par une, aux couleurs de l'anneau : la barre
 * et l'anneau disent la même chose, l'une sur l'année, l'autre à l'instant.
 * `jusque` : le haut de la part, depuis le haut de la trésorerie nette.
 */
export function partsEmpilees(m: MoisDuCompte, echelle: number): readonly { readonly cle: ClePart; readonly h: number; readonly jusque: number }[] {
  let jusque = 0;
  return CLES_PARTS.filter((cle) => m.provisions[cle] * echelle >= 0.5).map((cle) => {
    const pleine = m.provisions[cle] * echelle;
    jusque += pleine;
    return { cle, jusque, h: Math.max(1.5, pleine - 1.5) };
  });
}

export const useMotif = (): string => `tr${useId().replace(/[^\w-]/gu, '')}`;
