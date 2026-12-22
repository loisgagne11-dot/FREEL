import { useState } from 'react';
import { useToast } from '../components/Toasts';
import type { Faits } from '../../state/schema';
import type { MetaJustificatif, StockageJustificatifs } from '../../infra/justificatifs';
import { anneesDesFaits, compteDeLAnnee } from '../../infra/justificatifs.annee';
import { telecharger } from '../../infra/telechargement';
import { motifEchecArchive } from './Config.donnees.archive';
import { Info } from '../components/Info';
import styles from './Config.module.css';

/**
 * L'archive d'UNE année, pour le comptable.
 *
 * Les faits et les pièces de l'année choisie, rangés comme l'archive complète.
 * Elle se LIT, elle ne se restaure pas : le fichier le dit (manifeste, LISEZMOI)
 * et le bouton de restauration la refuse. Elle ne compte donc pas comme une
 * sauvegarde — elle ne note ni date d'archive, ni pièces archivées : seule
 * l'archive complète garantit qu'une pièce a une copie.
 *
 * Le module d'archive est chargé au clic, comme pour l'archive complète.
 */
export function RangeeArchiveAnnee(
  { faits, stockage, metas }: {
    readonly faits: Faits;
    readonly stockage: StockageJustificatifs;
    readonly metas: readonly MetaJustificatif[] | null;
  }
) {
  const signaler = useToast();
  const annees = anneesDesFaits(faits);
  const [choisie, setChoisie] = useState<number | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);
  if (annees.length === 0) return null;
  // Une année qui n'existe plus (faits remplacés) retombe sur la plus récente.
  const annee = choisie !== null && annees.includes(choisie) ? choisie : annees[0]!;
  const compte = compteDeLAnnee(faits, metas ?? [], annee);
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

  async function archiver(): Promise<void> {
    setEnCours(true);
    setEchec(null);
    try {
      const module = await import('../../infra/justificatifs.archive');
      const { archive, bilan } = await module.construireArchive(faits, stockage, new Date(), annee);
      telecharger(module.nomDeLArchiveAnnee(faits.entreprise.nom, annee), archive, 'application/zip');
      signaler(`Archive ${annee} créée : ${pluriel(bilan.pieces, 'justificatif')}.`);
    } catch (e) {
      setEchec(motifEchecArchive(e));
    } finally {
      setEnCours(false);
    }
  }

  return (
    /* Mise en page de `comptes-pieces.html` (4) : un sélecteur segmenté, trois
       comptes alignés à droite, l'avertissement dans un encadré. Les trois
       comptes en une phrase (« 24 recettes · 31 dépenses · 29 pièces ») se
       lisaient comme une aide et non comme ce que l'archive va contenir. */
    <li className={`${styles.rangee} ${styles.rangeeEmpilee}`}>
      <div className={styles.rangeeTexte}>
        <span className={styles.rangeeTitre}>
          Archive d’une année
          <Info libelle="À quoi sert l’archive d’une année">
            Pour ton comptable&nbsp;: les faits et les pièces d’<strong>une seule année</strong>,
            rangés et nommés lisiblement. FREEL la refusera si tu essaies de la restaurer&nbsp;:
            pour une sauvegarde complète, utilise l’archive complète.
          </Info>
        </span>
      </div>
      <div role="group" aria-label="Année de l’archive" className={styles.segmentsAnnee}>
        {/* De la plus ancienne à la plus récente, comme une frise (planche) ;
            la plus récente reste choisie d'office. */}
        {[...annees].reverse().map((a) => (
          <button
            key={a}
            type="button"
            className={styles.segmentAnnee}
            aria-pressed={a === annee}
            onClick={() => setChoisie(a)}
          >
            {a}
          </button>
        ))}
      </div>
      <dl className={styles.compteArchive} aria-label={`Contenu de l’archive ${annee}`}>
        <div><dt>Recettes</dt><dd>{compte.recettes}</dd></div>
        <div><dt>Dépenses</dt><dd>{compte.depenses}</dd></div>
        <div><dt>Pièces</dt><dd>{compte.pieces}</dd></div>
      </dl>
      <p className={styles.encadreAmbre} role="note">
        <strong>Non restaurable.</strong> Elle ne remplace pas ta sauvegarde.
      </p>
      {echec !== null && <span className={styles.echec} role="alert">{echec}</span>}
      <div>
        <button
          type="button"
          className={styles.boutonPlein}
          aria-label={`Créer l’archive ${annee}`}
          disabled={enCours}
          onClick={() => { void archiver(); }}
        >
          {enCours ? 'Archive en cours…' : `Créer l’archive ${annee}`}
        </button>
      </div>
    </li>
  );
}
