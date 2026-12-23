import type { EtatDeMission } from '../../domain/calculs/carnetDeCommandes';
import type { DateISO, Mois } from '../../domain/types';
import type { Mission } from '../../state/schema';
import { MOIS_COURTS, MOIS_LONGS, annee, jour, rangDuMois } from './Activite.missions.titre';

export { MOIS_COURTS, MOIS_LETTRES, jourEtMoisLong } from './Activite.missions.titre';

/**
 * Ce que l'onglet Missions DIT — dates, titres, états, phrases —, sans React.
 *
 * Les règles sont dans `calculs/carnetDeCommandes` ; ici, seulement leur mise
 * en mots. Le titre de l'écran, lu avant que l'onglet ne soit chargé, vit à
 * part (`Activite.missions.titre`).
 */

export const jourEtMoisCourt = (d: DateISO, aujourdhui: DateISO): string =>
  `${jour(d)} ${MOIS_COURTS[rangDuMois(d)] ?? ''}${annee(d, aujourdhui)}`;

export const moisCourt = (m: Mois | DateISO): string => MOIS_COURTS[rangDuMois(m)] ?? '';
export const moisLongSeul = (m: Mois | DateISO): string => MOIS_LONGS[rangDuMois(m)] ?? '';

/** La pastille d'état : un signe et un mot, jamais la couleur seule. */
export interface PastilleDEtat {
  readonly texte: string;
  readonly ton: 'ok' | 'attention' | 'neutre';
  /** Le montant que la pastille porte, à masquer en mode confidentiel. */
  readonly montant?: number;
  /** Ce qui suit le montant (« à facturer »). */
  readonly suite?: string;
}

/** « dans 51 jours », « demain », « aujourd'hui ». */
export function dansNJours(n: number): string {
  if (n <= 0) return 'aujourd’hui';
  if (n === 1) return 'demain';
  return `dans ${n} jours`;
}

export function pastilleDeLEtat(e: EtatDeMission, aujourdhui: DateISO): PastilleDEtat {
  switch (e.type) {
    case 'en_cours': return { texte: '● En cours', ton: 'ok' };
    case 'fin_annoncee':
      return e.reconduitLe !== null
        ? { texte: `◇ Reconduite le ${jourEtMoisCourt(e.reconduitLe, aujourdhui)}`, ton: 'attention' }
        : { texte: `◇ Fin ${dansNJours(e.jours)}`, ton: 'attention' };
    case 'fin_passee': return { texte: `◇ Finie le ${jourEtMoisCourt(e.le, aujourdhui)}, à clore`, ton: 'attention' };
    case 'a_facturer': return { texte: '◇', ton: 'attention', montant: e.montant, suite: 'à facturer' };
    case 'prospect':
      return { texte: e.probabilite === null ? '○ Prospect' : `○ Prospect, ${e.probabilite} %`, ton: 'neutre' };
    case 'terminee':
      if (e.aEncaisser > 0) return { texte: '● Terminée,', ton: 'neutre', montant: e.aEncaisser, suite: 'à encaisser' };
      return { texte: e.soldee ? '● Terminée, soldée' : '● Terminée', ton: 'neutre' };
    case 'perdue': return { texte: '× Perdue', ton: 'neutre' };
  }
}

/** Les clients finaux nommés autrement que le payeur : ceux d'un intermédiaire. */
export function clientsFinaux(m: Mission): readonly string[] {
  const payeur = m.clientNom.trim().toLowerCase();
  return [...new Set(m.entites.map((e) => e.nom.trim()).filter((n) => n !== '' && n.toLowerCase() !== payeur))];
}

/** Les petits nombres en lettres, comme la maquette : « trois missions signées ». */
const EN_LETTRES = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
export const enLettres = (n: number): string => EN_LETTRES[n] ?? String(n);
