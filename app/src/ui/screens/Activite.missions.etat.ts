import { joursEntre } from '../../domain/dates';
import type { DateISO } from '../../domain/types';
import type { LigneDuCarnet } from '../../state/selecteurs.carnet';
import { formaterJours } from '../format';
import { dansNJours, jourEtMoisLong } from './Activite.missions.lecture';

/**
 * L'état d'une mission, en mots, et le geste qu'il appelle.
 *
 * Une phrase et sa teinte, sans signe devant : l'ancienne pastille disait
 * « ● En cours » d'une mission dont le planning s'arrêtait six mois plus tard,
 * et la barre pleine jusqu'au bout le confirmait à tort.
 */
export type TonDEtat = 'souci' | 'attente' | 'bien' | 'neutre';
export type GesteUtile = 'prolonger' | 'facturer' | 'clore';

export interface EtatEnMots {
  readonly ton: TonDEtat;
  /** Avant le montant, ou toute la phrase quand il n'y en a pas. */
  readonly avant: string;
  readonly montant?: number;
  readonly apres?: string;
  /** Ce que la fiche ajoute, et que la liste n'a pas la place de dire. */
  readonly suite?: string;
  readonly geste?: GesteUtile;
}

/** « dans 51 jours », puis « dans 6 mois » : passé dix semaines, des jours ne se comptent plus de tête. */
export function dansCombien(aujourdhui: DateISO, d: DateISO): string {
  const n = joursEntre(aujourdhui, d);
  return n > 70 ? `dans ${Math.round(n / 30.4)} mois` : dansNJours(n);
}

export const enJours = (n: number): string => `${formaterJours(n)} jour${n >= 2 ? 's' : ''}`;

/** Un planning qui va plus loin que l'année à venir n'a pas de trou à signaler aujourd'hui. */
const HORIZON_JOURS = 365;
/** Un mois plein sans jour : en deçà, c'est le rythme de la semaine, pas un trou. */
const TROU_JOURS = 31;

/** Le jour après lequel une mission en cours n'a plus rien au planning ; `'rien'` si elle n'a plus aucun jour. */
export function planningVideApres(l: LigneDuCarnet, aujourdhui: DateISO): DateISO | 'rien' | null {
  if (l.etat.type !== 'en_cours') return null;
  // Tout le volume commandé est posé : ce qui suit n'est pas un trou, c'est la fin du bon.
  const aVenir = l.parClient.reduce((s, c) => s + c.jours, 0);
  if (l.joursCommandes !== null && l.reste?.statut === 'publie' && aVenir >= l.reste.valeur) return null;
  if (l.dernierJour === null || l.dernierJour < aujourdhui) {
    return l.mission.debut !== null && l.mission.debut > aujourdhui && l.dernierJour === null && l.echeance !== null ? null : 'rien';
  }
  if (joursEntre(aujourdhui, l.dernierJour) > HORIZON_JOURS) return null;
  return l.echeance === null || joursEntre(l.dernierJour, l.echeance) > TROU_JOURS ? l.dernierJour : null;
}

export function etatEnMots(l: LigneDuCarnet, aujourdhui: DateISO): EtatEnMots {
  const date = (d: DateISO): string => jourEtMoisLong(d, aujourdhui);
  const e = l.etat;
  switch (e.type) {
    case 'a_facturer': return { ton: 'souci', avant: '', montant: e.montant, apres: 'HT à facturer', geste: 'facturer' };
    case 'fin_annoncee': return e.reconduitLe !== null
      ? {
        ton: 'attente', avant: `Se reconduit le ${date(e.reconduitLe)}`,
        suite: `, ${dansNJours(joursEntre(aujourdhui, e.reconduitLe))}, sauf si tu préviens le client avant.`
      }
      : {
        ton: 'attente', avant: `Se termine le ${date(l.finAnnoncee?.echeance ?? aujourdhui)}`,
        suite: `, ${dansNJours(e.jours)}. C’est le moment d’en parler au client.`
      };
    case 'fin_passee': return { ton: 'attente', avant: `Finie le ${date(e.le)}, à clore`, geste: 'clore' };
    case 'prospect': return { ton: 'neutre', avant: e.probabilite === null ? 'Prospect' : `${e.probabilite} % de chances` };
    case 'terminee': return e.aEncaisser > 0
      ? { ton: 'attente', avant: 'Terminée, ', montant: e.aEncaisser, apres: 'HT à encaisser' }
      : { ton: 'neutre', avant: e.soldee ? 'Terminée, tout est encaissé' : 'Terminée' };
    case 'perdue': return { ton: 'neutre', avant: 'Perdue' };
    case 'en_cours': break;
  }
  const vide = planningVideApres(l, aujourdhui);
  if (vide === null) {
    const debut = l.mission.debut;
    return debut !== null && debut > aujourdhui
      ? { ton: 'bien', avant: `Commence le ${date(debut)}` }
      : { ton: 'bien', avant: 'En cours' };
  }
  const suite = l.echeance === null ? ', la mission n’a pas de date de fin.' : `, la mission court jusqu’au ${date(l.echeance)}.`;
  return vide === 'rien'
    ? { ton: 'attente', avant: 'Aucun jour au planning', suite, geste: 'prolonger' }
    : { ton: 'attente', avant: `Rien au planning après le ${date(vide)}`, suite, geste: 'prolonger' };
}
