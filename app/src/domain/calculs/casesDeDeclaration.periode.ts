import type { DateISO, Mois } from '../types';
import type { SorteDeDeclaration } from './casesDeDeclaration';
import { declarationTvaDe } from './obligations.tva';

/* La période que montre le panneau des lignes. À part (lot 119) : seuls les
   écrans s'en servent, et elle pesait dans le lot des obligations que le Pilote
   charge aussi. */

/**
 * Une période de déclaration : l'année d'une CA12, le mois ou le trimestre
 * d'une CA3.
 *
 * Le panneau ouvrait toujours le trimestre écoulé, d'un pas de trois mois :
 * pour une déclaration annuelle, il montrait un quart de la CA12, et rien ne
 * le disait (planche du lot 68, légende B).
 */
export interface PeriodeTva {
  readonly sorte: SorteDeDeclaration;
  readonly debut: Mois;
  readonly pas: 1 | 3 | 12;
}

interface RegimeTva { readonly regimeTva: 'simplifie' | 'reel_normal'; readonly ca3Mensuelle: boolean }

const versMois = (annee: number, m: number): Mois => {
  const a = annee + Math.floor((m - 1) / 12);
  const mm = (((m - 1) % 12) + 12) % 12 + 1;
  return `${a}-${String(mm).padStart(2, '0')}` as Mois;
};

/** La période qui contient le mois `m`, selon la déclaration de son année. */
export function periodeTvaDuMois(m: Mois, r: RegimeTva): PeriodeTva {
  const annee = Number(m.slice(0, 4));
  const sorte = declarationTvaDe(annee, r.regimeTva, r.ca3Mensuelle);
  if (sorte === 'ca12') return { sorte: 'ca12', debut: versMois(annee, 1), pas: 12 };
  if (sorte === 'ca3_mensuelle') return { sorte: 'ca3', debut: m, pas: 1 };
  const t = Math.floor((Number(m.slice(5, 7)) - 1) / 3);
  return { sorte: 'ca3', debut: versMois(annee, t * 3 + 1), pas: 3 };
}

/**
 * La période qu'on déclare depuis les registres : la CA12 de l'année en
 * cours tant que le régime simplifié vaut, sinon la CA3 écoulée — celle du
 * mois ou du trimestre précédent, qui peut être la CA12 de l'année d'avant.
 */
export function periodeTvaParDefaut(aujourdhui: DateISO, r: RegimeTva): PeriodeTva {
  const m = aujourdhui.slice(0, 7) as Mois;
  const courante = periodeTvaDuMois(m, r);
  if (courante.sorte === 'ca12') return courante;
  return periodeTvaDuMois(versMois(Number(courante.debut.slice(0, 4)), Number(courante.debut.slice(5, 7)) - 1), r);
}

/** La période voisine, du même pas tant que la déclaration ne change pas de sorte. */
export function decalerPeriodeTva(p: PeriodeTva, sens: 1 | -1, r: RegimeTva): PeriodeTva {
  const annee = Number(p.debut.slice(0, 4));
  const m = Number(p.debut.slice(5, 7));
  return periodeTvaDuMois(sens === 1 ? versMois(annee, m + p.pas) : versMois(annee, m - 1), r);
}

export function bornesPeriodeTva(p: PeriodeTva): { readonly du: DateISO; readonly au: DateISO } {
  const fin = versMois(Number(p.debut.slice(0, 4)), Number(p.debut.slice(5, 7)) + p.pas - 1);
  const dernier = new Date(Date.UTC(Number(fin.slice(0, 4)), Number(fin.slice(5, 7)), 0)).getUTCDate();
  return { du: `${p.debut}-01` as DateISO, au: `${fin}-${String(dernier).padStart(2, '0')}` as DateISO };
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function libellePeriodeTva(p: PeriodeTva): string {
  const annee = p.debut.slice(0, 4);
  const m = Number(p.debut.slice(5, 7));
  if (p.pas === 12) return `CA12 ${annee}`;
  if (p.pas === 3) return `T${Math.floor((m - 1) / 3) + 1} ${annee}`;
  return `${MOIS[m - 1] ?? ''} ${annee}`;
}
