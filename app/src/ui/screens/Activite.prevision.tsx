import { CartePliable } from '../components/CartePliable';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { ecartDePrevision, totaliserPrevisions } from '../../domain/calculs/prevision';
import type { PrevisionDeMission } from '../../state/selecteurs.activite';
import { type Mois, euros } from '../../domain/types';
import { eur, formaterJours } from '../format';
import styles from './Activite.module.css';

/**
 * Ce que les missions devaient rapporter ce mois-ci, et ce qu'elles rapportent.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * GARDÉE, HORS MAQUETTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La maquette de l'Analyse (version 2) ne la dessine pas, et ne la range ni
 * dans ce qui part ni dans ce qui reste. Elle était la seule carte de
 * l'onglet à lire le MOIS — prévu au rythme contre retenu, mission par
 * mission —, et aucune autre n'en dit autant : la retirer aurait perdu un
 * geste sans décision. Elle reste en pied de l'Analyse, dans son ancien
 * habillage, en attendant que le propriétaire tranche (liste de sortie).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX COLONNES, PARCE QUE L'ÉCART EST L'INFORMATION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le prévu vient du rythme, le retenu de ce qui a été ajusté journée par
 * journée. N'afficher que l'un des deux ferait disparaître la question qui
 * compte : « est-ce que je tiens ce que j'avais prévu ? ». Un mois travaillé
 * trois jours de moins que le rythme doit se voir, et il ne se voit qu'en
 * gardant les deux nombres côte à côte.
 *
 * Les missions sans aucune journée retenue restent affichées — contrairement au
 * CRA, qui ne liste que ce qui se facture. Une mission qui devait rapporter et
 * n'a rien rapporté est précisément ce qu'on cherche à voir.
 */
export function CartePrevision(
  { previsions, mois: m }: {
    readonly previsions: readonly PrevisionDeMission[];
    readonly mois: Mois;
  }
) {
  if (previsions.length === 0) return null;

  const total = totaliserPrevisions(previsions.map((p) => p.prevision), m);
  const ecart = ecartDePrevision(total);

  return (
    <CartePliable
      id="prevision"
      ecran="activite"
      titre="Ce que le mois devrait rapporter"
      aide={<Info libelle="D’où vient cette prévision">
        Du <strong>rythme</strong> de chaque mission et de son tarif
        journalier, congés et jours fériés déduits. Chaque journée est
        valorisée au tarif <em>en vigueur à sa date</em>&nbsp;: appliquer
        celui d’aujourd’hui réécrirait le passé à chaque renégociation.
        Le « retenu » est ce que tes ajustements journaliers ont retenu —
        c’est lui qui se facturera.
      </Info>}
      resume={(
        <>
          <Montant>{eur(total.montantPrevu)}</Montant> prévus
          {' · '}<Montant>{eur(total.montantRetenu)}</Montant> retenus
          {ecart !== 0 && (
            <>{' · écart '}<Montant>{eur(euros(ecart))}</Montant></>
          )}
        </>
      )}
    >
      <ul className={styles.liste}>
        {previsions.map((p) => (
          <li key={`${p.missionId}-${p.entiteId}`} className={styles.lignePrevision}>
            <span className={styles.lignePrevisionNom}>{p.libelle}</span>
            <span className={styles.lignePrevisionChiffres}>
              <span className={styles.lignePrevisionJours}>
                {formaterJours(p.prevision.joursRetenus)} / {formaterJours(p.prevision.joursPrevus)} j
              </span>
              <span className={styles.lignePrevisionMontant}>
                <Montant>{eur(p.prevision.montantRetenu)}</Montant>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </CartePliable>
  );
}
