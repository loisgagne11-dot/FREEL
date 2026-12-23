import { type Euros, euros } from '../types';
import { passDe } from '../bareme/pass';

/**
 * Ce qu'on peut encore verser sur un PER en le déduisant (CGI 163 quatervicies).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TROIS ANS, OU CINQ : SELON L'ANNÉE OÙ LE PLAFOND EST NÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un plafond non utilisé se reporte trois ans ; cinq, pour ceux nés à partir
 * de 2026 (loi de finances pour 2026). Appliquer cinq ans à tous promettait
 * jusqu'en 2028 un reste de 2023 qui se perd le 31 décembre 2026.
 *
 * Un versement s'impute d'abord sur le plafond de l'année, puis sur le reste
 * le plus ancien. C'est ce qui rend « verse 1 900 € pour sauver 1 900 € » faux :
 * il faut d'abord avoir rempli le plafond de l'année.
 */
export interface ResteDUneAnnee { readonly annee: number; readonly montant: Euros }

/** La dernière année où le plafond né en `annee` peut servir. */
export const derniereAnneeDUsage = (annee: number): number => annee + (annee >= 2026 ? 5 : 3);

/** Les années dont un reste peut encore figurer sur l'avis qui sert en `annee`, la plus ancienne d'abord. */
export function anneesReportables(annee: number): readonly number[] {
  return [5, 4, 3, 2, 1].map((n) => annee - n).filter((a) => derniereAnneeDUsage(a) >= annee);
}

export interface EtatDuPer {
  readonly total: Euros;
  readonly verse: Euros;
  readonly encore: Euros;
  /** Versé au-delà du plafond : cette part ne se déduit pas. */
  readonly depasse: Euros;
  /** Ce qui se perd au 31 décembre si rien de plus n'est versé, et ce qu'il faut verser pour s'en servir en entier. */
  readonly perdu: (ResteDUneAnnee & { readonly aVerser: Euros }) | null;
  /** Ce qui passe à l'année suivante si rien de plus n'est versé. */
  readonly reporte: readonly ResteDUneAnnee[];
}

const centimes = (n: number): Euros => euros(Math.round(n * 100) / 100);

export function etatDuPer(
  annee: number, deLAnnee: Euros, nonUtilises: readonly ResteDUneAnnee[], verse: Euros
): EtatDuPer {
  const files = [{ annee, montant: deLAnnee }, ...[...nonUtilises].sort((a, b) => a.annee - b.annee)];
  let aImputer: number = verse;
  let avant = 0;
  let perdu: EtatDuPer['perdu'] = null;
  const reporte: ResteDUneAnnee[] = [];
  for (const f of files) {
    const pris = Math.min(f.montant, aImputer);
    aImputer -= pris;
    avant += f.montant;
    const reste = centimes(f.montant - pris);
    if (reste <= 0) continue;
    if (derniereAnneeDUsage(f.annee) > annee) reporte.push({ annee: f.annee, montant: reste });
    else perdu = { annee: f.annee, montant: reste, aVerser: centimes(avant - verse) };
  }
  const total = centimes(files.reduce((t, f) => t + f.montant, 0));
  return {
    total, verse, encore: centimes(Math.max(0, total - verse)), depasse: centimes(Math.max(0, verse - total)), perdu,
    reporte: reporte.sort((a, b) => a.annee - b.annee)
  };
}

/**
 * Le plafond qui naîtra de tes revenus de `annee`, pour les versements de
 * l'année suivante : 10 % du revenu d'activité, entre 10 % du PASS et 10 % de
 * huit PASS. `null` sans PASS publié pour cette année.
 */
export function plafondNeDe(annee: number, revenu: Euros): Euros | null {
  const pass = passDe(annee);
  return pass === null ? null : euros(Math.round(0.1 * Math.min(8 * pass, Math.max(pass, revenu))));
}
