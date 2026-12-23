import { useId, useState } from 'react';
import { dateISO } from '../../domain/types';
import {
  LIBELLE_NATURE_MOUVEMENT, NATURES_MOUVEMENT_COMPTE, type NatureMouvementCompte
} from '../../domain/calculs/mouvementsCompte';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { ajouterMouvementDuCompte, supprimerMouvementDuCompte } from '../../state/ecritures.compte';
import { dateCourte, eur } from '../format';
import { Montant } from './Montant';
import { Sheet } from './Sheet';
import styles from './MouvementsDuCompte.module.css';

/**
 * Le volet « Mouvements du compte » : ce que ta banque a bougé sans qu'aucune
 * facture, dépense ou échéance ne le porte — frais, intérêts, versement perso.
 *
 * Le solde affiché ne bougeait pour rien de ce que le propriétaire enregistrait
 * à côté : ces mouvements sont les faits qui manquaient. Chacun est daté, nommé
 * et signé par sa nature (`montantSigne`) ; il ne touche que le solde, jamais
 * l'encaissé, le chiffre d'affaires déclarable ni les cotisations.
 *
 * LA LIMITE EST DITE ICI, pas seulement dans la doc : un frais ou un paiement
 * que tu ne saisis pas, et ton solde dérive de ta banque. Et avec un relevé
 * importé, ce qu'il contient est déjà compté — le ressaisir le compterait deux
 * fois.
 */
export function MouvementsDuCompte({ ouvert, onFermer }: { readonly ouvert: boolean; readonly onFermer: () => void }) {
  const mouvements = useFaits((e) => e.faits.mouvementsDuCompte);
  const ancre = useFaits((e) => e.faits.soldeInitialAu);
  const aUnReleve = useFaits((e) => e.faits.mouvementsBancaires.length > 0);
  const id = useId();
  const [date, setDate] = useState<string>(() => dateDuJour());
  const [nature, setNature] = useState<NatureMouvementCompte>('frais');
  const [montant, setMontant] = useState('');
  const [libelle, setLibelle] = useState('');

  const valide = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number(montant) !== 0 && Number.isFinite(Number(montant));
  const trie = [...mouvements].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return (
    <Sheet ouvert={ouvert} titre="Mouvements du compte" sousTitre="frais, intérêts, versements perso" onFermer={onFermer}>
      <div className={styles.plan}>
        {ancre === null && (
          <p className={styles.alerte} role="status">
            Pose d’abord la date de ton solde (Réglages › Trésorerie) : sans elle, ces mouvements sont
            gardés mais pas comptés dans ton solde.
          </p>
        )}

        <form
          className={styles.formulaire}
          onSubmit={(e) => {
            e.preventDefault();
            if (!valide) return;
            ajouterMouvementDuCompte({
              date: dateISO(date), montant: Number(montant), nature, libelle
            });
            setMontant(''); setLibelle('');
          }}
        >
          <p className={styles.champ}>
            <label htmlFor={`${id}-date`}>Date</label>
            <input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </p>
          <p className={styles.champ}>
            <label htmlFor={`${id}-nature`}>Nature</label>
            <select id={`${id}-nature`} value={nature}
              onChange={(e) => setNature(e.target.value as NatureMouvementCompte)}>
              {NATURES_MOUVEMENT_COMPTE.map((n) => (
                <option key={n} value={n}>{LIBELLE_NATURE_MOUVEMENT[n]}</option>
              ))}
            </select>
          </p>
          <p className={styles.champ}>
            <label htmlFor={`${id}-montant`}>
              {nature === 'autre' ? 'Montant (négatif si c’est une sortie)' : 'Montant'}
            </label>
            <input id={`${id}-montant`} type="number" inputMode="decimal" step="0.01"
              min={nature === 'autre' ? undefined : 0}
              value={montant} onChange={(e) => setMontant(e.target.value)} />
          </p>
          <p className={styles.champ}>
            <label htmlFor={`${id}-libelle`}>Libellé</label>
            <input id={`${id}-libelle`} type="text" maxLength={120} value={libelle}
              onChange={(e) => setLibelle(e.target.value)} />
          </p>
          <button type="submit" className={styles.bouton} disabled={!valide}>Ajouter ce mouvement</button>
        </form>

        {trie.length === 0 ? (
          <p className={styles.note}>Aucun mouvement saisi.</p>
        ) : (
          <ul className={styles.liste} aria-label="Mouvements saisis">
            {trie.map((m) => (
              <li key={m.id} className={styles.ligne}>
                <span>
                  {m.libelle === '' ? LIBELLE_NATURE_MOUVEMENT[m.nature] : m.libelle}
                  <small>{LIBELLE_NATURE_MOUVEMENT[m.nature]} · {dateCourte(m.date)}</small>
                </span>
                <b><Montant>{eur(m.montant)}</Montant></b>
                <button type="button" className={styles.retirer}
                  aria-label={`Retirer le mouvement du ${dateCourte(m.date)}`}
                  onClick={() => supprimerMouvementDuCompte(m.id)}>
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className={styles.note}>
          Un frais ou un paiement que tu ne saisis pas, et ton solde s’écarte de celui de ta banque.
          {aUnReleve && ' Ton relevé est importé : ce qu’il contient est déjà compté, ne le saisis pas ici.'}
          {' '}Ces mouvements ne changent que le solde : ni ton chiffre d’affaires, ni tes cotisations.
        </p>
      </div>
    </Sheet>
  );
}
