import { useId, useState } from 'react';
import type { FactureSuivie } from '../../domain/calculs/facturier';
import { dateISO } from '../../domain/types';
import { daterEmission } from '../../state/ecritures.emissionManquante';
import type { Recette } from '../../state/schema';
import { dateCourte } from '../format';
import styles from './Facturier.module.css';

/**
 * La date d'émission d'une facture payée qui n'en a pas.
 *
 * Rien n'est proposé : la date du paiement en ferait une facture réglée le jour
 * même, et le délai de ce client en serait raccourci. Elle est sur le document.
 */
export function PanneauEmission(
  { facture, onFini }: { readonly facture: FactureSuivie<Recette>; readonly onFini: (message: string) => void }
) {
  const r = facture.recette;
  const [date, setDate] = useState('');
  const [refus, setRefus] = useState<string | null>(null);
  const id = useId();

  function enregistrer(): void {
    const motif = /^\d{4}-\d{2}-\d{2}$/.test(date) ? daterEmission(r.id, dateISO(date)) : 'Indique la date d’émission de la facture.';
    if (motif !== null) { setRefus(motif); return; }
    onFini(`Facture ${r.numero || 'sans numéro'} émise le ${dateCourte(date)}.`);
  }

  return (
    <div className={`${styles.panneau} ${styles.saisieFacture}`}>
      <p className={styles.rappel}>
        {r.numero || 'Sans numéro'} — {r.clientNom || 'client non renseigné'}
        <span>payée le {dateCourte(r.encaisseeLe)}</span>
      </p>
      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-date`}>Date d’émission</label>
        <input id={`${id}-date`} type="date" className={styles.saisie} value={date} max={r.encaisseeLe ?? undefined}
          onChange={(e) => setDate(e.target.value)} aria-describedby={`${id}-aide`} />
        <span id={`${id}-aide`} className={styles.aide}>Celle qui est écrite sur la facture. L’encaissé ne change pas.</span>
      </p>
      {refus !== null && <p className={styles.refus} role="alert">{refus}</p>}
      <div className={styles.ligneActions}>
        <button type="button" className={styles.actionPrincipale} onClick={enregistrer}>Enregistrer la date</button>
      </div>
    </div>
  );
}
