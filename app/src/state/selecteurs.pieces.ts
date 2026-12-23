import type { DateISO } from '../domain/types';
import { type EtatDePiece, type PieceAFournir, etatDePiece } from '../domain/calculs/pieces';
import type { Faits } from './schema';
import { premiereEcheanceUrssaf, remplacee } from './selecteurs.obligations';

/**
 * Les pièces telles que la grille les montre : chacune avec son état du
 * jour — la même règle que les échéances qu'elles produisent, la première
 * limite URSSAF comprise pour une attestation provisoire. Une pièce
 * remplacée par une plus récente de la même sorte n'y est plus.
 */
export function etatDesPieces(
  faits: Faits, aujourdhui: DateISO
): readonly { readonly piece: PieceAFournir; readonly etat: EtatDePiece }[] {
  return faits.pieces
    .filter((piece) => !remplacee(piece, faits.pieces))
    .map((piece) => ({
      piece,
      etat: etatDePiece(
        piece, aujourdhui,
        piece.obtenueLe === null ? null : premiereEcheanceUrssaf(faits, piece.obtenueLe, aujourdhui)
      )
    }));
}
