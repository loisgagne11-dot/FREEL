import { useState } from 'react';
import { type FactureSuivie, type RecetteSuivie, montantsDeLaFacture } from '../../domain/calculs/facturier';
import type { ModeReglement } from '../../domain/calculs/livreRecettes';
import { type Euros, dateISO } from '../../domain/types';
import { encaisserRecette } from '../../state/ecritures.recettes';
import type { Recette } from '../../state/schema';
import { dernierModeDeReglement } from '../../state/selecteurs.encaissement';
import { useFaits } from '../../state/store';
import { eur } from '../format';
import { FormulaireEncaissement } from './FormulaireEncaissement';
import { Montant } from './Montant';
import styles from './Facturier.module.css';

export function PanneauEncaissement(
  { facture, onFini }: {
    readonly facture: FactureSuivie<Recette>;
    /** La facture est au livre : le message dit ce que l'écran ne montre pas. */
    readonly onFini: (message: string) => void;
  }
) {
  const faits = useFaits((e) => e.faits);
  const [refus, setRefus] = useState<string | null>(null);

  function encaisser(date: string, mode: ModeReglement): void {
    const motif = encaisserRecette(facture.recette.id, dateISO(date), mode);
    if (motif !== null) { setRefus(motif); return; }
    // L'effet est invisible : la facture quitte l'attente pour rejoindre le
    // livre, dans un écran qu'on ne regarde pas.
    onFini('Règlement enregistré au livre des recettes.');
  }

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
        modeParDefaut={dernierModeDeReglement(faits, facture.recette.clientNom)}
        refus={refus}
        libelleValider="Porter au livre des recettes"
        onValider={encaisser}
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
