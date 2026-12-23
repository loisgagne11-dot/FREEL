import { estRattachee } from '../../domain/calculs/banque.regroupements';
import type { LigneDepense } from '../../state/selecteurs.achats';
import { useFaits } from '../../state/store';
import type { EtatRapprochement, ProvenanceFournisseur } from '../../domain/calculs/depenses';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { Montant } from '../components/Montant';
import { dateCourte, eurExact } from '../format';
import styles from './Achats.module.css';

/** Ce que la ligne et le détail d'un achat ont en commun : un geste, écrit une fois. */

export function libelleProvenance(p: ProvenanceFournisseur): string {
  switch (p) {
    case 'france': return 'France';
    case 'ue': return 'Union européenne';
    case 'hors_ue': return 'Hors Union européenne';
  }
}

function etiquetteRapprochement(etat: EtatRapprochement): string {
  switch (etat) {
    case 'rapproche': return 'Rapprochée';
    case 'en_attente': return 'À rapprocher';
    case 'sans_banque': return 'Hors banque';
  }
}

/** Les trois états stockés du rapprochement, à corriger à la main. */
export function EtatAuReleve({ etat, onRapprocher }: {
  readonly etat: EtatRapprochement;
  readonly onRapprocher: (etat: EtatRapprochement) => void;
}) {
  return (
    <div className={styles.actions}>
      {(['rapproche', 'en_attente', 'sans_banque'] as const).map((e) => (
        <button
          key={e}
          type="button"
          className={`${styles.action} ${etat === e ? styles.actionActive : ''}`}
          aria-pressed={etat === e}
          onClick={() => onRapprocher(e)}
        >
          {etiquetteRapprochement(e)}
        </button>
      ))}
    </div>
  );
}

/**
 * Supprimer, confirmé : au détail comme sous la ligne. Un seul texte pour les
 * deux — la seconde copie aurait un jour oublié de dire que la pièce reste.
 */
export function SupprimerDepense({ ligne, libelle, classe, onSupprimer }: {
  readonly ligne: LigneDepense;
  readonly libelle: string;
  readonly classe: string | undefined;
  readonly onSupprimer: () => void;
}) {
  const { depense, tva } = ligne;
  const rapprocheeAuReleve = useFaits(
    (e) => estRattachee(e.faits, depense.id)
  );
  return (
    <ConfirmationSurPlace
      libelle={libelle}
      classeDeclencheur={classe}
      consequence={(
        <>
          La dépense de <Montant>{eurExact(depense.montantTtc)}</Montant>
          {depense.fournisseur !== '' && <> chez {depense.fournisseur}</>}
          {depense.payeeLe !== null && <> du {dateCourte(depense.payeeLe)}</>}
          {' '}quitte le registre{tva.recuperable > 0 && <>, et sa TVA déductible avec elle</>}
          {rapprocheeAuReleve && <>&nbsp;; l’opération du relevé qui lui était rapprochée revient à traiter</>}.
          {depense.justificatifId !== null && <> Sa pièce n’est pas effacée&nbsp;: l’archive des justificatifs la garde, parmi les pièces sans fait.</>}
        </>
      )}
      libelleConfirmer="Supprimer la dépense"
      onConfirmer={onSupprimer}
    />
  );
}
