import { useState } from 'react';
import { useToast } from '../components/Toasts';
import type { Faits } from '../../state/schema';
import type { MetaJustificatif, StockageJustificatifs } from '../../infra/justificatifs';
import { anneesDesFaits, compteDeLAnnee } from '../../infra/justificatifs.annee';
import { telecharger } from '../../infra/telechargement';
import { motifEchecArchive } from './Config.donnees.archive';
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
    <li className={styles.rangee}>
      <div className={styles.rangeeTexte}>
        <span className={styles.rangeeTitre}>Archive d’une année</span>
        <span className={styles.rangeeAide}>
          Pour ton comptable&nbsp;: les faits et les pièces d’<strong>une seule année</strong>,
          rangés et nommés lisiblement.
        </span>
        <div role="group" aria-label="Année de l’archive">
          {annees.map((a) => (
            <button
              key={a}
              type="button"
              className={styles.action}
              aria-pressed={a === annee}
              onClick={() => setChoisie(a)}
            >
              {a}
            </button>
          ))}
        </div>
        <span className={styles.rangeeAide}>
          {pluriel(compte.recettes, 'recette')} · {pluriel(compte.depenses, 'dépense')} · {pluriel(compte.pieces, 'pièce')}
        </span>
        <span className={styles.rangeeAide} role="note">
          <strong>Non restaurable.</strong> Cette archive se lit, elle ne remplace pas ta
          sauvegarde&nbsp;: FREEL la refusera si tu essaies de la restaurer. Pour une
          sauvegarde complète, utilise l’archive complète.
        </span>
        {echec !== null && <span className={styles.echec} role="alert">{echec}</span>}
      </div>
      <div className={styles.rangeeAction}>
        <button
          type="button"
          className={styles.action}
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
