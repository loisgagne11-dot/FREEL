import { useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { fixerTvaACharge, renseignerTvaPortee } from '../../state/ecritures.tvaACharge';
import { TAUX_TVA_NORMAL } from '../../domain/bareme/tva';
import { partsDe } from '../../domain/calculs/tvaEnDedans';
import type { Recette } from '../../state/schema';
import { Montant } from './Montant';
import { dateCourte, eurExact, moisLong } from '../format';
import { Info } from './Info';
import styles from './Facturier.module.css';

/**
 * Le panneau du geste « TVA à ta charge » (lot 69 bis), d'après la planche
 * `docs/design/direction/tva-a-ta-charge.html`, validée le 11/12 : le calcul en
 * trois lignes, ce que le geste change, et le bandeau URSSAF quand le mois
 * d'encaissement est déjà déclaré.
 *
 * Chargé à la demande : il emporte l'écriture du geste, que la liste des
 * factures n'a pas à charger pour s'afficher.
 */
export function PanneauTvaACharge(
  { recette: r, onFini }: { readonly recette: Recette; readonly onFini: (message: string | null) => void }
) {
  const faits = useFaits((e) => e.faits);
  const [refus, setRefus] = useState<string | null>(null);
  const taux = TAUX_TVA_NORMAL.taux;
  // La même dérivation que le dossier et la provision : ce que le panneau
  // annonce est ce que le geste produira, au centime.
  const p = partsDe({ montant: r.montant, tvaEnDedans: { taux, le: dateDuJour() } });
  const mois = (r.encaisseeLe ?? '').slice(0, 7);
  // Le chiffre d'affaires d'un mois déjà déclaré baisse sous la déclaration :
  // le dire, sans corriger à la place de l'utilisateur. En trimestriel, la
  // période est le trimestre du mois.
  const periode = faits.entreprise.urssafPeriodicite === 'trimestriel'
    ? `${mois.slice(0, 4)}-T${Math.ceil(Number(mois.slice(5, 7)) / 3)}`
    : mois;
  const declare = faits.periodesDeclarees.some((d) => d.nature === 'urssaf' && d.periode === periode);

  function fixer(): void {
    const motif = fixerTvaACharge(r.id);
    if (motif !== null) { setRefus(motif); return; }
    onFini(`TVA à ta charge fixée sur la facture ${r.numero || 'sans numéro'}.`);
  }

  /* TVA inconnue, et non à zéro : la facture en portait peut-être une. */
  const inconnue = r.tvaCollectee == null;
  const enPlus = Math.round(r.montant * taux * 100) / 100;
  function renseigner(): void {
    const motif = renseignerTvaPortee(r.id);
    if (motif !== null) { setRefus(motif); return; }
    onFini(`TVA notée sur la facture ${r.numero || 'sans numéro'}.`);
  }

  return (
    <div className={styles.panneau}>
      <p className={styles.aide}>
        Facture {r.numero || 'sans numéro'} · {r.clientNom || 'client non renseigné'} · encaissée le {dateCourte(r.encaisseeLe)}
      </p>
      {inconnue && (
        <div className={styles.bandeauTva}>
          <p>FREEL ne sait pas si cette facture portait la TVA. Regarde ce que le client t’a viré.</p>
          <p className={styles.actionsTva}>
            <button type="button" className={styles.actionSecondaire} onClick={renseigner}>
              Il a payé <Montant>{eurExact(r.montant + enPlus)}</Montant> TTC
            </button>
          </p>
          <p>S’il a payé <Montant>{eurExact(r.montant)}</Montant>, la TVA est à ta charge&nbsp;:</p>
        </div>
      )}
      <dl className={styles.calculTva} aria-label="La TVA prise en dedans du prix reçu">
        <div><dt>Reçu du client</dt><dd><Montant>{eurExact(r.montant)}</Montant></dd></div>
        <div><dt>dont hors taxes <span className={styles.aide}>reçu × 100/120</span></dt><dd><Montant>{eurExact(p.ht)}</Montant></dd></div>
        <div className={styles.calculTvaEgal}>
          <dt>dont TVA à ta charge <span className={styles.aide}>{Math.round(taux * 100)} %</span></dt>
          <dd><Montant>{eurExact(p.tva ?? 0)}</Montant></dd>
        </div>
      </dl>
      <dl className={styles.calculTva} aria-label="Ce que ça change">
        <div><dt>Dossier de TVA {mois.slice(0, 4)}</dt><dd>+ <Montant>{eurExact(p.tva ?? 0)}</Montant></dd></div>
        <div><dt>Chiffre d’affaires de {moisLong(mois)}</dt><dd><Montant>{eurExact(r.montant)}</Montant> → <Montant>{eurExact(p.ht)}</Montant></dd></div>
        <div><dt>Le document envoyé</dt><dd>inchangé</dd></div>
      </dl>
      <p className={styles.aide}>
        Le geste se défait depuis la facture.
        <Info libelle="Pourquoi, et ce que ça change">
          La franchise cesse au jour du dépassement (CGI 293 B, III ; rescrit BOI-RES-TVA-000198 du
          28/05/2025). Sans facture rectificative, le prix reçu s’entend TVA comprise. La facture sort des
          pièces en attente du dossier de TVA, et l’URSSAF compte le chiffre d’affaires hors taxes. FREEL ne
          réécrit pas la facture : le client a payé ce qu’elle dit.
        </Info>
      </p>
      {declare && (
        <p className={styles.bandeauTva} role="note">
          {moisLong(mois)} est déjà déclaré à l’URSSAF avec <Montant>{eurExact(r.montant)}</Montant> pour cette facture.
          Une déclaration dont l’échéance est passée se corrige par la messagerie de ton espace, avec la période et le
          montant corrigé.
        </p>
      )}
      {refus !== null && <p className={styles.refus} role="alert">{refus}</p>}
      <p className={styles.actionsTva}>
        <button type="button" className={styles.actionPrincipaleLigne} onClick={fixer}>
          Fixer <Montant>{eurExact(p.tva ?? 0)}</Montant> de TVA
        </button>
        <button type="button" className={styles.actionSecondaire} onClick={() => onFini(null)}>Pas maintenant</button>
      </p>
    </div>
  );
}
