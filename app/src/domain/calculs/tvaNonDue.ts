/**
 * « La TVA n'était pas due » (lot 107) : ce que l'utilisateur dit d'une
 * facture que l'alerte « payée sans TVA » désigne.
 *
 * L'alerte affirmait une dette sans offrir de réponse. Une facture émise le
 * 30 septembre pour un travail fini le 4, quand le passage tombe le 12, ne
 * doit pas la TVA (BOI-TVA-DECLA-40-10-20, § 160) ; faute de mois saisi, elle
 * passait pour une prestation de septembre, et seul « Payer la TVA moi-même »
 * s'offrait.
 *
 * On stocke le FAIT — le mois du travail, son jour de fin, le texte qui
 * exonère —, jamais « l'alerte est levée » : la date du passage se recalcule
 * à chaque encaissement corrigé, et une réponse qui ne tiendrait plus doit
 * laisser l'alerte revenir. Un client établi hors de France n'est pas ici :
 * son pays est un fait de sa fiche.
 */
import type { DateISO, Mois } from '../types';

export type TvaNonDue =
  /** Une mission facturée au mois : c'est le mois entier qui compte (CGI 269, 1-a bis). */
  | { readonly raison: 'mois'; readonly mois: Mois; readonly le: DateISO }
  /** Un travail ponctuel : le jour où il a été terminé. */
  | { readonly raison: 'acheve'; readonly acheveLe: DateISO; readonly le: DateISO }
  /** Une activité que la loi exonère, et le texte qui le dit. */
  | { readonly raison: 'exoneree'; readonly texte: string; readonly le: DateISO };

const MOIS = /^\d{4}-(0[1-9]|1[0-2])$/u;

/** Un jour qui existe : « 2026-02-31 » a la forme d'une date et n'en est pas une. */
export function estUnJour(v: unknown): v is DateISO {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Vrai si la réponse a une des trois formes, et rien d'illisible dedans. */
export function estTvaNonDue(v: unknown): v is TvaNonDue {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  if (!estUnJour(o['le'])) return false;
  if (o['raison'] === 'mois') return typeof o['mois'] === 'string' && MOIS.test(o['mois']);
  if (o['raison'] === 'acheve') return estUnJour(o['acheveLe']);
  return o['raison'] === 'exoneree' && typeof o['texte'] === 'string' && o['texte'].trim() !== '';
}
