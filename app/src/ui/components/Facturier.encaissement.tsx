import { type FactureSuivie, type RecetteSuivie, montantsDeLaFacture } from '../../domain/calculs/facturier';
import type { ModeReglement } from '../../domain/calculs/livreRecettes';
import type { Euros } from '../../domain/types';
import type { Recette } from '../../state/schema';
import { eur } from '../format';
import { FormulaireEncaissement } from './FormulaireEncaissement';
import { Montant } from './Montant';
import styles from './Facturier.module.css';

export function PanneauEncaissement(
  { facture, refus, modeParDefaut, onValider }: {
    readonly facture: FactureSuivie<Recette>;
    readonly refus: string | null;
    readonly modeParDefaut: ModeReglement;
    readonly onValider: (date: string, mode: ModeReglement) => void;
  }
) {
  return (
    <div className={styles.panneau}>
      <p className={styles.rappel}>
        {facture.recette.numero || 'Sans numéro'} — {facture.recette.clientNom || 'client non renseigné'}
        <strong className={styles.rappelMontant}>
          <MontantsEnClair recette={facture.recette} />
        </strong>
      </p>

      {/* Le même formulaire que le panneau « Encaissements » du Pilote : voir
          l'en-tête de `FormulaireEncaissement`. */}
      <FormulaireEncaissement
        avecAides
        modeParDefaut={modeParDefaut}
        refus={refus}
        libelleValider="Porter au livre des recettes"
        onValider={onValider}
      />
    </div>
  );
}

/**
 * Les trois montants en une phrase, pour un rappel de facture.
 *
 * Au moment d'encaisser, c'est le TTC qu'on lit sur le relevé et qu'on vient
 * comparer. Le HT l'accompagne parce que c'est lui qui entrera au livre des
 * recettes : voir les deux ensemble évite de se demander lequel a été
 * enregistré.
 */
function MontantsEnClair({ recette }: { readonly recette: RecetteSuivie }) {
  const m = montantsDeLaFacture(recette);
  if (m.ttc === null) {
    return <><Montant>{eur(m.ht)}</Montant> HT</>;
  }
  if (m.sansTva) {
    return <><Montant>{eur(m.ht)}</Montant> (sans TVA)</>;
  }
  return (
    <>
      <Montant>{eur(m.ttc)}</Montant> TTC
      <span className={styles.montantSecondaire}>
        dont <Montant>{eur(m.tva as Euros)}</Montant> de TVA
      </span>
    </>
  );
}
