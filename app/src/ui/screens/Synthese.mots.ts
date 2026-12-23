import type { DateISO, Mois } from '../../domain/types';
import { formaterJours } from '../format';

/* Les mots des deux vues de la Synthèse et du dossier imprimé. À part, pour
   que la vue de tous les jours n'embarque pas le dossier. */

const MOIS_ANNEE = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const NOM_DU_MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
const JOUR_ET_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
/* Des parts entières : « 50,4 % » d'un client ou « 35,0 % » d'une règle
   prêteraient une précision que la lecture d'un banquier n'a pas. */
const POURCENT_ENTIER = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
const MILLIERS = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DECIMALES = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

const dateDuMois = (m: Mois): Date => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1);

export const pct = (part: number): string => POURCENT_ENTIER.format(part);
export const nombre = (v: number): string => DECIMALES.format(v);
export const nomDuMois = (m: Mois): string => NOM_DU_MOIS.format(dateDuMois(m));
export const moisEtAnnee = (m: Mois): string => MOIS_ANNEE.format(dateDuMois(m));
export const initiale = (m: Mois): string => nomDuMois(m).slice(0, 1).toUpperCase();
export const jourEtMois = (d: DateISO): string => JOUR_ET_MOIS.format(new Date(`${d}T12:00:00`)).replace(/^1 /u, '1ᵉʳ ');
export const majuscule = (t: string): string => t.slice(0, 1).toUpperCase() + t.slice(1);
/** « d'avril », « de mai » : l'élision que le français attend devant une voyelle. */
export const depuisMois = (texte: string): string => (/^[aeiouyéèê]/iu.test(texte) ? `d’${texte}` : `de ${texte}`);

/** « 96,1 jours, congés retirés, jusqu'en juin 2027 ». Un volume commandé pas encore posé a des jours, et aucun mois à dire. */
export function motsDuCarnet({ jours, jusquA }: { readonly jours: number; readonly jusquA: Mois | null }, suite = ''): string {
  if (jours <= 0) return 'aucun jour à produire';
  const n = `${formaterJours(jours)} jour${jours > 1 ? 's' : ''}${suite === '' ? '' : ` ${suite}`}`;
  return `${n}, congés retirés, ${jusquA === null ? 'pas encore au planning' : `jusqu’en ${moisEtAnnee(jusquA)}`}`;
}

/** Des milliers d'euros à une décimale, sans unité : l'écran la dit une fois, au graphe. */
export const milliers = (v: number): string => (Math.abs(v) < 50 ? '0' : MILLIERS.format(v / 1000));

/** « 2025 et 2026 », « 2024, 2025 et 2026 ». */
export function listeDAnnees(annees: readonly number[]): string {
  if (annees.length <= 1) return annees.join('');
  return `${annees.slice(0, -1).join(', ')} et ${annees[annees.length - 1] ?? ''}`;
}
