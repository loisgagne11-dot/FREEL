import { useMemo, useState } from 'react';
import type { Depense } from '../../state/schema';
import { ecarterDoublons, retablirDepenses, supprimerDoublons } from '../../state/ecritures.doublons';
import { doublonsDeDepenses } from '../../state/selecteurs.doublons';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { dateLongue, eurExact } from '../format';
import st from './Achats.doublons.module.css';

/**
 * « 12 dépenses identiques le même jour » (planche `per-foyer-doublons.html`, 4) :
 * seulement s'il y en a, une série à la fois, la plus lourde d'abord.
 *
 * Chargé à part : l'écran Achats est au bord de son budget.
 */
export default function Doublons() {
  const faits = useFaits((e) => e.faits);
  const series = useMemo(() => doublonsDeDepenses(faits), [faits]);
  const [retirees, setRetirees] = useState<readonly Depense[]>([]);
  const s = series[0];
  const n = s?.supprimables.length ?? 0;
  const total = n + (s?.prouvees ?? 0);
  if (s === undefined && retirees.length === 0) return null;
  return (
    <section className={st.bloc} aria-label="Dépenses en double">
      {retirees.length > 0 && (
        <p className={st.fait} role="status">
          <span>{retirees.length > 1 ? `${retirees.length} dépenses supprimées.` : 'Dépense supprimée.'}</span>
          <button type="button" onClick={() => { retablirDepenses(retirees); setRetirees([]); }}>Annuler</button>
        </p>
      )}
      {s !== undefined && (
        <>
          <div className={st.alerte}>
            <h2>{total} dépenses identiques le même jour</h2>
            <p>
              «&nbsp;{s.nom}&nbsp;», <Montant>{eurExact(s.montant)}</Montant> le {dateLongue(s.date)},{' '}
              {s.prouvees === 0 ? 'absentes de ton relevé et sans facture.'
                : `dont ${s.prouvees} avec une preuve, au relevé ou en facture : ${s.prouvees > 1 ? 'elles restent' : 'elle reste'}.`}
              {series.length > 1 && <> Encore {series.length - 1} série{series.length > 2 ? 's' : ''} après celle-ci.</>}
            </p>
          </div>
          <div className={st.gestes}>
            <button type="button" className={st.plein} onClick={() => setRetirees(supprimerDoublons(s.cle, true))}>
              {s.prouvees > 0 ? `Supprimer ${n > 1 ? `les ${n} sans preuve` : 'celle sans preuve'}` : `Garder une, supprimer ${n - 1}`}
            </button>
            {s.prouvees === 0 && (
              <button type="button" onClick={() => setRetirees(supprimerDoublons(s.cle, false))}>Supprimer les {n}</button>
            )}
            <button type="button" className={st.nu} onClick={() => { ecarterDoublons(s.cle); setRetirees([]); }}>Ce ne sont pas des doublons</button>
          </div>
        </>
      )}
    </section>
  );
}
