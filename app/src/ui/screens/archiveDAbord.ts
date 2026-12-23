import { useState } from 'react';
import type { Faits } from '../../state/schema';
import type { StockageJustificatifs } from '../../infra/justificatifs';
import { creerArchiveComplete, motifEchecArchive } from './Config.donnees.archive';

/**
 * « L'archive d'abord », proposée DANS le geste qui efface — l'appareil ou le
 * compte : c'est le dernier moment où elle peut encore contenir quelque chose.
 */
export function useArchiveDAbord(faits: Faits, stockage: StockageJustificatifs) {
  const [archive, setArchive] = useState<{ readonly enCours: boolean; readonly texte: string | null; readonly echec: boolean }>(
    { enCours: false, texte: null, echec: false }
  );
  async function creer(): Promise<void> {
    setArchive({ enCours: true, texte: null, echec: false });
    try {
      const bilan = await creerArchiveComplete(faits, stockage);
      setArchive({ enCours: false, echec: false, texte: `Archive créée (${bilan.pieces} pièce${bilan.pieces > 1 ? 's' : ''}) : vérifie qu’elle est bien téléchargée avant d’effacer.` });
    } catch (e) {
      setArchive({ enCours: false, echec: true, texte: motifEchecArchive(e) });
    }
  }
  return { archive, archiver: () => { void creer(); } };
}
