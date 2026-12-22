import { joursEntre } from '../dates';
import { type EcritureRapprochable, FENETRE_JOURS, type MouvementBancaire, candidatsPour } from './banque';
import { type RegleClassement, regleDe } from './banque.regles';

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
 * Trois refus, chacun sur un cas réel :
 *
 *  · une échéance réglée deux mois en retard n'a qu'un signe, le montant : elle
 *    reste un candidat (`candidatsPour` la propose sans limite), pas une certitude ;
 *  · deux lignes de 150 € à trois jours d'une même échéance, ou deux échéances
 *    de 150 € autour d'une même ligne : rien ne dit laquelle, on demande ;
 *  · une dépense déjà saisie, une facture pas encore encaissée : proposées. La
 *    première n'a pas d'échéance ; la seconde s'écrirait au livre des recettes,
 *    qui se tient en ajout seul — « Annuler » ne pourrait pas tenir sa promesse.
 */
export type ClassementSur =
  | { readonly type: 'ecriture'; readonly mouvementId: string; readonly ecriture: EcritureRapprochable }
  | { readonly type: 'regle'; readonly mouvementId: string; readonly regle: RegleClassement };

export function classementsSurs(
  aClasser: ReadonlySet<string>,
  mouvements: readonly MouvementBancaire[],
  ecritures: readonly EcritureRapprochable[],
  regles: readonly RegleClassement[]
): readonly ClassementSur[] {
  const datees = (m: MouvementBancaire): readonly EcritureRapprochable[] =>
    candidatsPour(m, ecritures).filter((e) => e.date !== null && Math.abs(joursEntre(e.date, m.date)) <= FENETRE_JOURS);
  // TOUTES les lignes en attente, pas seulement les nouvelles : l'ancienne
  // ligne de 150 € restée à traiter dispute la même échéance.
  const pretendants = new Map<string, number>();
  for (const m of mouvements) for (const e of datees(m)) pretendants.set(e.id, (pretendants.get(e.id) ?? 0) + 1);

  return mouvements.filter((m) => aClasser.has(m.id)).flatMap((m): readonly ClassementSur[] => {
    const proches = datees(m);
    const seule = proches.length === 1 ? proches[0] : undefined;
    if (seule !== undefined) {
      return (seule.nature === 'echeance' || seule.nature === 'recette') && pretendants.get(seule.id) === 1
        ? [{ type: 'ecriture', mouvementId: m.id, ecriture: seule }] : [];
    }
    // Une écriture de même montant, même lointaine, passe avant la règle : la
    // dépense créée par-dessus compterait deux fois.
    if (candidatsPour(m, ecritures).length > 0) return [];
    const regle = regleDe(m, regles);
    return regle === null ? [] : [{ type: 'regle', mouvementId: m.id, regle }];
  });
}
