import { useMemo } from 'react';
import { useFaits } from '../../state/store';
import { tvaDueNonPortee } from '../../state/selecteurs';
import type { DossierTva } from '../../domain/calculs/dossierTva';
import { Montant } from './Montant';
import { eur } from '../format';
import g from '../screens/Obligations.gestes.module.css';

/**
 * Les pièces qu'un dossier de TVA ne sait pas chiffrer, chacune vers le geste
 * qui la règle (lot 69 bis, planche tva-a-ta-charge, C). Le motif seul disait
 * quoi, pas où le faire. Une liste, deux écrans : le dossier d'une obligation
 * et le panneau des cases — le prédicat commun en décide pour les deux.
 */
export function PiecesSansTva({ dossier }: { readonly dossier: DossierTva | null }) {
  const faits = useFaits((e) => e.faits);
  const pieces = useMemo(() => {
    if (dossier === null) return [];
    const due = tvaDueNonPortee(faits);
    const ids = new Set(dossier.encaissements.map((p) => p.id));
    return faits.recettes.filter((r) => ids.has(r.id) && due(r));
  }, [faits, dossier]);
  if (pieces.length === 0) return null;
  return (
    <ul className={g.piecesTva} aria-label="Factures encaissées sans TVA après ton passage">
      {pieces.map((r) => (
        <li key={r.id}>
          <span>{r.numero || 'sans numéro'} · {r.clientNom || 'client non renseigné'} · <Montant>{eur(r.montant)}</Montant></span>
          <a className={g.lienTva} href={`#/factures/tva-${encodeURIComponent(r.id)}`}>Payer la TVA moi-même →</a>
        </li>
      ))}
    </ul>
  );
}
