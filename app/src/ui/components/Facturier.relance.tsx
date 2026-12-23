import { useId, useState } from 'react';
import { type FactureSuivie, montantsDeLaFacture } from '../../domain/calculs/facturier';
import { detteDeRetard, redigerRelance } from '../../domain/calculs/relance';
import { dateISO } from '../../domain/types';
import type { Recette } from '../../state/schema';
import { dateDuJour } from '../../state/selecteurs';
import { dateCourte, eur } from '../format';
import { Info } from './Info';
import { Montant } from './Montant';
import styles from './Facturier.module.css';

/**
 * Le panneau de relance.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'APPLICATION RÉDIGE, ELLE N'ENVOIE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle n'a aucun service d'expédition, et un envoi qu'elle ne saurait ni tracer
 * ni prouver ne vaudrait rien le jour où il faudrait démontrer qu'on a relancé.
 * Le texte se copie, part de la messagerie de l'utilisateur, et c'est LUI qui
 * consigne l'avoir envoyé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE TAUX SE SAISIT, IL NE SE DEVINE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le taux de pénalité est celui des conditions de vente. À défaut, le code
 * retient le taux BCE majoré de dix points, avec un plancher à trois fois
 * l'intérêt légal — deux valeurs semestrielles qu'aucune source automatisable
 * ne fournit. Sans lui, la relance RÉSERVE les pénalités au lieu de les
 * chiffrer : réclamer un montant calculé sur un taux supposé fragiliserait
 * précisément le document qu'on cherche à rendre solide.
 *
 * L'indemnité forfaitaire de 40 €, elle, est certaine, datée et sourcée : elle
 * s'affiche toujours.
 */
export function PanneauRelance(
  { facture, onConsigner }: {
    readonly facture: FactureSuivie<Recette>;
    readonly onConsigner: () => void;
  }
) {
  const [tauxSaisi, setTauxSaisi] = useState('');
  const [copie, setCopie] = useState(false);
  const id = useId();

  const taux = tauxSaisi.trim() === '' ? null : Number(tauxSaisi.replace(',', '.'));
  const tauxValide = taux !== null && Number.isFinite(taux) && taux >= 0 ? taux / 100 : null;

  const relancesFaites = facture.recette.relancesLe?.length ?? 0;
  const echeance = facture.echeanceLe;

  // Sans échéance, il n'y a pas de retard à calculer — et le bouton « Relancer »
  // n'apparaît que sur une facture en retard, qui en a donc une.
  if (echeance === null) return <p>Cette facture n’a pas d’échéance.</p>;

  // Le TTC, pas le hors-taxes : c'est ce que le client doit. La lettre
  // réclamait 7 200 € sur une facture de 8 640 €, et les pénalités portaient
  // sur 7 200 €. TVA inconnue : le HT, dit comme tel, plutôt qu'un TTC inventé.
  const { ht, ttc, sansTva } = montantsDeLaFacture(facture.recette);
  const du = ttc ?? ht;
  const dette = detteDeRetard(
    du, echeance, dateISO(dateDuJour()), tauxValide
  );
  const brouillon = redigerRelance({
    numero: facture.recette.numero,
    montant: du,
    base: ttc === null ? 'HT' : sansTva ? null : 'TTC',
    echeanceLe: echeance,
    dette,
    relancesFaites
  });

  return (
    <div className={styles.relance}>
      <p className={styles.relanceEtat}>
        {relancesFaites === 0
          ? 'Jamais relancée.'
          : `${relancesFaites} relance${relancesFaites > 1 ? 's' : ''} — la dernière le `
            + `${dateCourte(facture.recette.relancesLe?.[relancesFaites - 1] ?? null)}.`}
        {' '}{dette.joursDeRetard} jour{dette.joursDeRetard > 1 ? 's' : ''} de retard.
      </p>

      <dl className={styles.relanceDus}>
        <div className={styles.ligne}>
          <dt>
            Indemnité forfaitaire
            <Info libelle="Ce qu’est l’indemnité forfaitaire">
              Due de plein droit entre professionnels, par facture en retard, quels
              que soient la durée du retard et le montant (article L441-10 du code
              de commerce). Elle n’a pas à être réclamée en justice, mais elle
              n’est exigible que si la facture l’annonce&nbsp;— ce que fait le
              document émis ici.
            </Info>
          </dt>
          <dd><Montant>{eur(dette.indemniteForfaitaire)}</Montant></dd>
        </div>
        <div className={styles.ligne}>
          <dt>Pénalités de retard</dt>
          <dd>
            {dette.penalites === null
              ? <span className={styles.relanceInconnu}>taux non renseigné</span>
              : <Montant>{eur(dette.penalites)}</Montant>}
          </dd>
        </div>
      </dl>

      <label className={styles.champ} htmlFor={`${id}-taux`}>
        <span className={styles.libelle}>Taux de pénalité de tes conditions de vente (%)</span>
        <input
          id={`${id}-taux`}
          type="text"
          inputMode="decimal"
          className={styles.saisie}
          value={tauxSaisi}
          onChange={(e) => setTauxSaisi(e.target.value)}
          placeholder="Laisser vide si tu ne le connais pas"
        />
      </label>

      <p className={styles.libelle}>Objet</p>
      <p className={styles.relanceObjet}>{brouillon.objet}</p>

      <p className={styles.libelle}>Message</p>
      <textarea className={styles.relanceCorps} readOnly value={brouillon.corps} rows={12} />

      <div className={styles.relanceActions}>
        <button
          type="button"
          className={styles.actionSecondaire}
          onClick={() => {
            // `clipboard` peut être absent ou refusé : la sélection manuelle
            // reste toujours possible, le texte est à l'écran.
            void navigator.clipboard?.writeText(brouillon.corps)
              .then(() => setCopie(true))
              .catch(() => setCopie(false));
          }}
        >
          {copie ? 'Copié' : 'Copier le message'}
        </button>
        {/* Consigner est un geste SÉPARÉ de la copie : on copie souvent pour
            relire, on ne relance qu'une fois. Les confondre ferait passer au
            ton suivant sans qu'un message soit parti. */}
        <button type="button" className={styles.actionLigne} onClick={onConsigner}>
          J’ai envoyé cette relance
        </button>
      </div>
    </div>
  );
}

