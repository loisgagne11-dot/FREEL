/**
 * Trancher un jour posé en congé ET travaillé (décision 35, 12/12).
 *
 * Le propriétaire : « Faut une alerte et ne pas pouvoir laisser la situation
 * ainsi et donc trancher. » Deux gestes, purs, qui rendent des `Changements`
 * au format du pinceau : « Annuler » (`annulerChangements`) les défait sans
 * code nouveau.
 *
 * Le travail d'un jour posé en congé ne vient QUE des corrections : le rythme
 * s'arrête sur le congé posé (`planifier`). D'où « Garder le congé » = retirer
 * les corrections du jour, sur chaque client — et rien d'autre.
 */
import type { DateISO } from '../domain/types';
import { congeEnConflit, congePris } from '../domain/calculs/activite';
import type { Changements, Retouche, RetoucheDeConge } from './pinceau';
import type { Faits } from './schema';
import { congesTravailles } from './selecteurs.activite';

export interface Tranche {
  readonly faits: Faits;
  readonly changements: Changements;
}

const rien = (faits: Faits): Tranche => ({ faits, changements: { ajustements: [], conges: [] } });

/**
 * Le congé posé est ramené à ce que le travail laisse libre : 0 sous une
 * journée travaillée, 0,5 sous une demi-journée. Le travail ne bouge pas.
 */
export function garderLeTravail(faits: Faits, date: DateISO): Tranche {
  const conflit = congesTravailles(faits).find((c) => c.date === date);
  if (conflit === undefined) return rien(faits);
  const apres = congePris(conflit.pose, conflit.travail);
  const retouche: RetoucheDeConge = { date, avant: conflit.pose, apres };
  const conges = apres === 0
    ? faits.conges.filter((c) => c.date !== date)
    : faits.conges.map((c) => (c.date === date ? { date, quotite: apres } : c));
  return { faits: { ...faits, conges }, changements: { ajustements: [], conges: [retouche] } };
}

/** Les corrections du jour sont retirées, chez chaque client : le congé reste entier. */
export function garderLeConge(faits: Faits, date: DateISO): Tranche {
  if (!congesTravailles(faits).some((c) => c.date === date)) return rien(faits);
  const retouches: Retouche[] = [];
  const missions = faits.missions.map((m) => {
    let touchee = false;
    const entites = m.entites.map((e) => {
      const avant = e.ajustements[date];
      if (avant === undefined) return e;
      touchee = true;
      retouches.push({ missionId: m.id, entiteId: e.id, date, avant, apres: null });
      const { [date]: _retire, ...reste } = e.ajustements;
      return { ...e, ajustements: reste };
    });
    return touchee ? { ...m, entites } : m;
  });
  return { faits: { ...faits, missions }, changements: { ajustements: retouches, conges: [] } };
}

/**
 * Parmi des jours où l'on s'apprête à poser un congé, ceux que le travail
 * SAISI contredirait (panneau 4 de la planche) : le geste pose la question au
 * lieu de créer le conflit en silence. Le rythme ne compte pas — il s'arrête
 * de lui-même sur un congé posé ; seules les corrections du jour restent.
 */
export function joursContredits(faits: Faits, dates: readonly DateISO[], quotite: number): DateISO[] {
  return dates.filter((date) => {
    const travail = faits.missions
      .flatMap((m) => m.entites)
      .reduce((s, e) => s + (e.ajustements[date]?.quotite ?? 0), 0);
    return congeEnConflit(quotite, travail);
  });
}
