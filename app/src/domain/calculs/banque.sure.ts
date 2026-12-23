import { joursEntre } from '../dates';
import { type EcritureRapprochable, FENETRE_JOURS, type MouvementBancaire, candidatsPour } from './banque';
import { estATraiter } from './banque.etat';
import { type RegleClassement, regleDe } from './banque.regles';
import type { Depense } from './depenses';
import { type DepenseRecurrente, type ReconnueAuReleve, recurrenteDuDebit } from './depenses.prevues';
import type { DateISO } from '../types';

/**
 * Ce qui se classe seul, et rien d'autre (décision 41).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « SÛRE » : DEUX SIGNES À LA FOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le montant au centime, ET la date de l'échéance ou une règle posée par
 * l'utilisateur. Un seul signe : l'écran demande. C'est ce qui sépare ce
 * classement de `reconcileTransactions`, qui appariait par ressemblance : ici
 * chaque ligne classée seule se voit, dit sur quels signes, et s'annule.
 *
 * Une dépense notée AVANT le relevé se range aussi (décision 63, qui revient sur
 * la 41) : « le rapprochement se fait lorsque j'ajouterai un relevé à jour ».
 * Elle a ses deux signes, le montant et la date de paiement que l'utilisateur a
 * saisie ; les refuser obligeait à répondre à une question dont il venait de
 * donner la réponse. Sans date, ou payée en espèces, elle reste proposée.
 *
 * Trois refus, chacun sur un cas réel :
 *
 *  · une échéance réglée deux mois en retard n'a qu'un signe, le montant : elle
 *    reste un candidat (`candidatsPour` la propose sans limite), pas une certitude ;
 *  · deux lignes de 150 € à trois jours d'une même échéance, ou deux échéances
 *    de 150 € autour d'une même ligne : rien ne dit laquelle, on demande ;
 *  · une facture pas encore encaissée : proposée. Elle s'écrirait au livre des
 *    recettes, qui se tient en ajout seul — « Annuler » ne pourrait pas tenir sa
 *    promesse.
 */
export type ClassementSur =
  | { readonly type: 'ecriture'; readonly mouvementId: string; readonly ecriture: EcritureRapprochable }
  | { readonly type: 'recurrente'; readonly mouvementId: string; readonly recurrente: DepenseRecurrente; readonly occurrenceLe: DateISO }
  | { readonly type: 'regle'; readonly mouvementId: string; readonly regle: RegleClassement };

export function classementsSurs(
  aClasser: ReadonlySet<string>,
  mouvements: readonly MouvementBancaire[],
  ecritures: readonly EcritureRapprochable[],
  regles: readonly RegleClassement[],
  recurrentes: readonly DepenseRecurrente[] = [],
  depenses: readonly Depense[] = []
): readonly ClassementSur[] {
  const datees = (m: MouvementBancaire): readonly EcritureRapprochable[] =>
    candidatsPour(m, ecritures).filter((e) => e.date !== null && Math.abs(joursEntre(e.date, m.date)) <= FENETRE_JOURS);
  // TOUTES les lignes en attente, pas seulement les nouvelles : l'ancienne
  // ligne de 150 € restée à traiter dispute la même échéance.
  const pretendants = new Map<string, number>();
  for (const m of mouvements) for (const e of datees(m)) pretendants.set(e.id, (pretendants.get(e.id) ?? 0) + 1);

  /* Deux débits de 42 € la même semaine disputent la même mensualité : l'un des
     deux est autre chose, et rien ne dit lequel. */
  const reconnues = new Map(recurrentes.length === 0 ? [] : mouvements.filter(estATraiter).flatMap((m) => {
    const r = recurrenteDuDebit(m, recurrentes, depenses);
    return r === null || !r.sure ? [] : [[m.id, r] as const];
  }));
  const disputees = new Map<string, number>();
  const fois = (r: ReconnueAuReleve): string => `${r.recurrente.id}|${r.occurrenceLe}`;
  for (const r of reconnues.values()) disputees.set(fois(r), (disputees.get(fois(r)) ?? 0) + 1);

  return mouvements.filter((m) => aClasser.has(m.id)).flatMap((m): readonly ClassementSur[] => {
    const proches = datees(m);
    const seule = proches.length === 1 ? proches[0] : undefined;
    if (seule !== undefined) {
      return seule.nature !== 'compte' && seule.horsBanque !== true && pretendants.get(seule.id) === 1
        ? [{ type: 'ecriture', mouvementId: m.id, ecriture: seule }] : [];
    }
    // Une écriture de même montant, même lointaine, passe avant la règle : la
    // dépense créée par-dessus compterait deux fois.
    if (candidatsPour(m, ecritures).length > 0) return [];
    const reconnue = reconnues.get(m.id);
    if (reconnue !== undefined) {
      return disputees.get(fois(reconnue)) === 1
        ? [{ type: 'recurrente', mouvementId: m.id, recurrente: reconnue.recurrente, occurrenceLe: reconnue.occurrenceLe }] : [];
    }
    const regle = regleDe(m, regles);
    return regle === null ? [] : [{ type: 'regle', mouvementId: m.id, regle }];
  });
}
