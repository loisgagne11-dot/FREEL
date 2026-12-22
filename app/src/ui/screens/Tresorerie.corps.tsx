import { Suspense, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { SANS_SCENARIO, baseDeLaSuite, moisConnus } from '../../state/selecteurs.moisParMois';
import { etatPilote } from '../../state/selecteurs.pilote';
import { dateDuJour } from '../../state/selecteurs';
import type { Faits } from '../../state/schema';
import { useFaits } from '../../state/store';
import { composantALaDemande } from '../composantALaDemande';
import { CarteCompte, type Entree, type VoletDuCompte } from './Tresorerie.compte';
import t from './Tresorerie.page.module.css';

/** Le grand graphe, son détail et ses réglages. */
const CarteMois = composantALaDemande(() => import('./Tresorerie.mois').then((m) => m.CarteMois), true);
/** Ce qui ne s'ouvre qu'au clic, avec les formulaires de déclaration et de paiement. */
const VoletsDuCompte = composantALaDemande(() => import('./Tresorerie.volets').then((m) => m.VoletsDuCompte), true);

/**
 * Le contenu de la Trésorerie : le compte à l'instant, puis le compte mois par
 * mois. Les deux cartes partagent le passé et la projection, calculés une fois.
 * Au téléphone, une seule des deux : `vue` vient du choix posé près du titre.
 */
export function CorpsDeLaTresorerie({ vue, onReleve }: { readonly vue: 'toutes' | 'jour' | 'mois'; readonly onReleve: (e: Entree) => void }) {
  const faits = useFaits((e) => e.faits);
  /* Le minimum et la sécurité ne changent ni le passé ni la projection. Les
     garder dans la clé refaisait onze mois de passé, un dixième de seconde, à
     chaque pression sur « + ». */
  const stables = useFaits(useShallow((e) => {
    const { besoinMensuel: _b, reserve: _r, ...reste } = e.faits;
    return reste;
  }));
  // Les réglages d'alors restent dans l'objet : aucun calcul d'ici ne les lit.
  const faitsStables = useMemo((): Faits => ({ ...useFaits.getState().faits, ...stables }), [stables]);
  const aujourdhui = dateDuJour();
  const etat = useMemo(() => etatPilote(faits), [faits]);
  const base = useMemo(() => baseDeLaSuite(faitsStables, SANS_SCENARIO), [faitsStables]);
  const courants = useMemo(() => moisConnus(faitsStables, Number(aujourdhui.slice(0, 4))), [faitsStables, aujourdhui]);
  const [volet, setVolet] = useState<VoletDuCompte | null>(null);
  return (
    <div className={t.colonne}>
      {vue !== 'mois' && <CarteCompte faits={faits} etat={etat} base={base} aujourdhui={aujourdhui} onOuvrir={setVolet} onReleve={onReleve} />}
      {vue !== 'jour' && (
        <Suspense fallback={<div className={t.attenteMois} role="status" aria-label="Chargement des mois" />}>
          <CarteMois faits={faitsStables} base={base} courants={courants} minimum={faits.besoinMensuel} securite={faits.reserve} aujourdhui={aujourdhui} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        {volet !== null && <VoletsDuCompte volet={volet} connus={courants} onFermer={() => setVolet(null)} />}
      </Suspense>
    </div>
  );
}
