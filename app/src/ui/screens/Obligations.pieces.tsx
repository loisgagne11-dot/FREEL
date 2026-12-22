import { useMemo, useState } from 'react';
import type { DateISO } from '../../domain/types';
import { type EtatDePiece, NOM_DE_PIECE, type PieceAFournir } from '../../domain/calculs/pieces';
import { etatDesPieces } from '../../state/selecteurs.obligations';
import type { Faits } from '../../state/schema';
import { EditeurPiece } from './Obligations.piece';
import { jourSitue } from './Obligations.lecture';
import styles from './Obligations.module.css';

/**
 * « Pièces à fournir à tes clients » : ce qu'un client ou un intermédiaire
 * demande avant de signer, et où chacune en est.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE LA LISTE NE PRÉTEND PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La maquette disait l'avis SIRENE « ● À jour » : aucune durée de validité
 * officielle n'existe — c'est une photographie du répertoire. Il dit donc
 * « téléchargé le … », et le « i » dit pourquoi (décision 25). L'attestation
 * de vigilance ne porte aucune date de fin : le client la veut de moins de
 * six mois ; elle dit « obtenue le … », jamais « valable jusqu'au ». La
 * plateforme agréée n'est pas ici : c'est une démarche, elle a sa ligne dans
 * « À faire » — la même apparaissait deux fois sur l'écran.
 */
export function PiecesAFournir({ faits, aujourdhui }: { readonly faits: Faits; readonly aujourdhui: DateISO }) {
  const etats = useMemo(() => etatDesPieces(faits, aujourdhui), [faits, aujourdhui]);
  const [enCours, setEnCours] = useState<PieceAFournir['sorte'] | null>(null);
  const derniere = (sorte: PieceAFournir['sorte']) => etats
    .filter((x) => x.piece.sorte === sorte)
    .sort((a, b) => (a.piece.obtenueLe ?? '').localeCompare(b.piece.obtenueLe ?? ''))
    .at(-1) ?? null;
  /* Les pièces « autres » : ce qu'un client demande en plus des trois qu'on
     connaît. Chacune porte son nom ; « nouvelle » ouvre l'éditeur vide. */
  const [autreEnCours, setAutreEnCours] = useState<string | null>(null);
  const autres = etats.filter((x) => x.piece.sorte === 'autre');

  return (
    <>
      <ul className={styles.pieces}>
        {(['vigilance', 'rc_pro', 'sirene'] as const).map((sorte) => {
          const x = derniere(sorte);
          const lecture = lirePiece(sorte, x?.piece ?? null, x?.etat ?? null, aujourdhui);
          return (
            <li key={sorte} className={styles.piece}>
              {enCours === sorte
                ? (
                  <>
                    <span className={styles.pieceNom}>{NOM_DE_PIECE[sorte]}</span>
                    <EditeurPiece id={x?.piece.id} sorte={sorte} aujourdhui={aujourdhui} onFini={() => setEnCours(null)} />
                  </>
                )
                : (
                  <button
                    type="button"
                    className={styles.pieceBouton}
                    aria-label={`${NOM_DE_PIECE[sorte]}, ${phrase(lecture)}`}
                    onClick={() => setEnCours(sorte)}
                  >
                    <span className={styles.pieceNom}>
                      {NOM_DE_PIECE[sorte]}
                      {lecture.etat !== null && <small><b className={styles[`ton_${lecture.ton}`]}>{lecture.etat}</b>{lecture.suite !== null && `, ${lecture.suite}`}</small>}
                    </span>
                    <span className={styles.pieceDate}>{lecture.date}</span>
                    <span className={styles.fleche} aria-hidden="true">›</span>
                  </button>
                )}
            </li>
          );
        })}
        {autres.map((x) => {
          const lecture = lirePiece('autre', x.piece, x.etat, aujourdhui);
          return (
            <li key={x.piece.id} className={styles.piece}>
              {autreEnCours === x.piece.id
                ? (
                  <>
                    <span className={styles.pieceNom}>{x.piece.libelle}</span>
                    <EditeurPiece id={x.piece.id} sorte="autre" aujourdhui={aujourdhui} onFini={() => setAutreEnCours(null)} />
                  </>
                )
                : (
                  <button
                    type="button"
                    className={styles.pieceBouton}
                    aria-label={`${x.piece.libelle}, ${phrase(lecture)}`}
                    onClick={() => setAutreEnCours(x.piece.id)}
                  >
                    <span className={styles.pieceNom}>
                      {x.piece.libelle}
                      {lecture.etat !== null && <small><b className={styles[`ton_${lecture.ton}`]}>{lecture.etat}</b>{lecture.suite !== null && `, ${lecture.suite}`}</small>}
                    </span>
                    <span className={styles.pieceDate}>{lecture.date}</span>
                    <span className={styles.fleche} aria-hidden="true">›</span>
                  </button>
                )}
            </li>
          );
        })}
        <li className={styles.piece}>
          {autreEnCours === 'nouvelle'
            ? (
              <>
                <span className={styles.pieceNom}>Nouvelle pièce</span>
                    <EditeurPiece sorte="autre" aujourdhui={aujourdhui} onFini={() => setAutreEnCours(null)} />
              </>
            )
            : (
              <button type="button" className={styles.lienVert} onClick={() => setAutreEnCours('nouvelle')}>
                + Une autre pièce
              </button>
            )}
        </li>
      </ul>
    </>
  );
}

/** Ce qu'une ligne dit d'une pièce : son état en mots sous le nom, sa date à droite. */
export interface LectureDePiece {
  readonly etat: string | null;
  readonly ton: 'retard' | 'attente' | 'fait' | 'neutre';
  readonly suite: string | null;
  /** La date qui compte, ou le geste quand la pièce manque. */
  readonly date: string;
}

const phrase = (l: LectureDePiece): string =>
  `${l.date}${l.etat === null ? '' : `, ${l.etat}`}${l.suite === null ? '' : `, ${l.suite}`}`;

/**
 * Une pièce qu'on n'a pas n'est pas « en retard » : rien n'oblige à l'avoir
 * avant qu'un client la demande.
 */
export function lirePiece(
  sorte: PieceAFournir['sorte'], piece: PieceAFournir | null, etat: EtatDePiece | null, aujourdhui: DateISO
): LectureDePiece {
  if (piece === null || etat === null || piece.obtenueLe === null) {
    return { etat: null, ton: 'neutre', suite: null, date: sorte === 'sirene' ? 'Télécharger' : 'Ajouter' };
  }
  if (sorte === 'sirene') return { etat: null, ton: 'neutre', suite: null, date: `téléchargé le ${jourSitue(piece.obtenueLe, aujourdhui)}` };
  const suite = sorte === 'vigilance'
    ? (piece.provisoire ? 'provisoire jusqu’à ta première échéance' : 'à refaire tous les six mois')
    : etat.finValidite === null ? null : `obtenue le ${jourSitue(piece.obtenueLe, aujourdhui)}`;
  // La vigilance ne porte aucune date de fin : on dit quand elle a été obtenue.
  const date = etat.finValidite === null || sorte === 'vigilance'
    ? `obtenue le ${jourSitue(piece.obtenueLe, aujourdhui)}` : `valable jusqu’au ${jourSitue(etat.finValidite, aujourdhui)}`;
  switch (etat.etat) {
    case 'a_jour': return { etat: 'À jour', ton: 'fait', suite, date };
    case 'a_renouveler': return { etat: 'À renouveler', ton: 'attente', suite, date };
    case 'expiree': return { etat: 'Expirée', ton: 'retard', suite, date };
    default: return { etat: 'Sans date de fin', ton: 'neutre', suite, date };
  }
}
