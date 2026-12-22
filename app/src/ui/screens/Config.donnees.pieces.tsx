import { pieceDesignee, supprimerJustificatif, type MetaJustificatif, type StockageJustificatifs } from '../../infra/justificatifs';
import { lirePiecesArchivees } from '../../infra/archive.derniere';
import type { Faits } from '../../state/schema';
import { ANNEES_CONSERVATION } from '../../domain/bareme/recettes';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { useToast } from '../components/Toasts';
import { dateCourte } from '../format';
import { Info } from '../components/Info';
import styles from './Config.module.css';

/**
 * Les pièces que plus rien ne désigne, et leur suppression encadrée.
 *
 * Une pièce encore désignée par un fait n'apparaît pas ici : elle se détache
 * d'abord depuis la dépense. Une pièce sans fait ne se supprime qu'une fois
 * qu'une archive complète faite ici la contient (`motifRefusSuppression`) : sans
 * fait, sa date est inconnue, donc le délai de conservation aussi — on n'en
 * invente pas, on s'assure que sa dernière copie ne disparaît pas.
 *
 * Le refus dit quoi faire (« Archive d'abord »), il ne grise pas un bouton.
 */
export function RangeePiecesSansFait(
  { faits, stockage, metas, onChange }: {
    readonly faits: Faits;
    readonly stockage: StockageJustificatifs;
    readonly metas: readonly MetaJustificatif[] | null;
    readonly onChange: () => void;
  }
) {
  const signaler = useToast();
  if (metas === null) return null;
  const sansFait = metas.filter((m) => !pieceDesignee(m, faits));
  if (sansFait.length === 0) return null;
  const archivees = lirePiecesArchivees();

  return (
    <li className={styles.rangee}>
      <div className={styles.rangeeTexte}>
        <span className={styles.rangeeTitre}>
          Pièces que plus rien ne désigne
          <Info libelle="Pourquoi archiver avant de supprimer">
            Ces fichiers ne sont joints à aucune dépense ni recette. Ils se conservent
            {' '}{ANNEES_CONSERVATION.valeur}&nbsp;ans au moins&nbsp;: une pièce ne se supprime
            qu’une fois une archive complète faite ici la contenant — la dernière copie ne
            disparaît jamais.
          </Info>
        </span>
        <span className={styles.rangeeAide}>Les supprimer est <strong>définitif</strong>.</span>
        <ul className={styles.pieces}>
          {sansFait.map((m) => {
            const archivee = archivees.get(m.id) === m.empreinte;
            return (
              <li key={m.id} className={styles.piece}>
                <span className={styles.nomPiece}>{m.nomFichier}</span>
                <span className={styles.rangeeAide}>
                  déposée le {dateCourte(m.deposeLe.slice(0, 10))}
                  {archivee ? ' · archivée' : ' · pas encore archivée'}
                </span>
                {archivee
                  ? (
                    <ConfirmationSurPlace
                      libelle="Supprimer"
                      precision={`la pièce ${m.nomFichier}`}
                      classeDeclencheur={styles.action}
                      consequence={<>« {m.nomFichier} » sera supprimée de cet appareil. Elle reste dans l’archive que tu as faite.</>}
                      libelleConfirmer="Supprimer la pièce"
                      onConfirmer={() => {
                        void supprimerJustificatif(stockage, m.id, faits, archivees).then((motif) => {
                          signaler(motif ?? 'Pièce supprimée.');
                          onChange();
                        });
                      }}
                    />
                  )
                  : <span className={styles.rangeeAide} role="note">Archive d’abord : crée l’archive complète.</span>}
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}
