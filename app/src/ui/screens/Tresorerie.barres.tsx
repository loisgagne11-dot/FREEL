import { useId } from 'react';
import type { Mois } from '../../domain/types';
import { type BaseDeLaSuite, CLES_PARTS, type MoisDuCompte } from '../../state/selecteurs.moisParMois';

/**
 * Les barres du compte, pour le grand graphe et le petit du téléphone. À part :
 * le grand arrive à la demande, et le téléphone n'en a besoin qu'au clic.
 */
/** Ce que le volet d'un mois relit : la même projection, le même minimum, sans rien refaire. */
export interface MoisOuvert { readonly mois: Mois; readonly base: BaseDeLaSuite; readonly minimum: number }

/** Ce qui n'est pas à toi dans un mois. */
export const provisionsDe = (m: MoisDuCompte): number => CLES_PARTS.reduce((s, c) => s + m.provisions[c], 0);
export const estPrevu = (m: MoisDuCompte): boolean => m.nature === 'prevu';

const TONS = ['green', 'green-lite', 'bar-soft', 'amber', 'red'] as const;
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

/** Une barre et ses hauteurs. « À toi » négatif : rien en bas, les provisions entament le compte. */
export const hauteursDe = (m: MoisDuCompte, echelle: number) => {
  const toi = Math.max(0, m.aToi) * echelle;
  return { toi, provisions: Math.max(0, m.solde - Math.max(0, m.aToi)) * echelle, nonSigne: Math.min(m.nonSigne * echelle, toi) };
};

export const useMotif = (): string => `tr${useId().replace(/[^\w-]/gu, '')}`;

/** Le graphe en petit, au téléphone : la forme, sans chiffres. */
export function PetitGraphe({ mois }: { readonly mois: readonly (MoisDuCompte | null)[] }) {
  const id = useMotif();
  const echelle = 62 / Math.max(1, ...mois.map((m) => Math.max(0, m?.solde ?? 0)));
  return (
    <svg viewBox="0 0 306 64" aria-hidden="true">
      <Motifs id={id} />
      {mois.map((m, i) => {
        if (m === null) return null;
        const b = hauteursDe(m, echelle);
        const commun = { id, prevu: estPrevu(m), x: i * 25.8, w: 20, r: 3 };
        return (
          <g key={m.mois}>
            <Bloc {...commun} y={64 - b.toi} h={b.toi} ton="green" />
            <Bloc {...commun} y={62.5 - b.toi - b.provisions} h={b.provisions} ton="bar-soft" />
          </g>
        );
      })}
    </svg>
  );
}
