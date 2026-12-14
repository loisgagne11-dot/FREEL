import { fluxDuMois } from '../../state/selecteurs.flux';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { moisCourant } from '../../state/selecteurs';
import { etatPilote } from '../../state/selecteurs.pilote';
import { useFaits } from '../../state/store';
import { FluxCard } from '../components/FluxCard';
import { moisLong } from '../format';

/*
 * Ces panneaux ne s'ouvrent qu'au geste : ils emportent les formulaires
 * de règlement, et la Trésorerie n'a pas à les télécharger pour qui regarde
 * seulement ses courbes.
 */
const Encaissements = lazy(() => import('../components/Encaissements').then((m) => ({ default: m.Encaissements })));
const Sorties = lazy(() => import('../components/Sorties').then((m) => ({ default: m.Sorties })));

/**
 * Le flux du mois — ce qui entre, ce qui sort, ce qui reste pour soi — avec ses
 * gestes : pointer un encaissement, pointer un paiement, lire un autre mois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ARRIVÉ DU PILOTE, GESTES COMPRIS (lot 52)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le Pilote ne garde que ce qui décide (le versable, quatre réponses) : le flux
 * « descend dans Trésorerie, où il a la place de dire ses montants »
 * (`AUDIT-PRODUIT-ET-INTERFACE` §8.2). Le déménager sans ses pastilles aurait
 * été conforme à la maquette et faux : le pointage d'un virement reçu, depuis
 * la ligne de la facture, est le geste le plus fréquent de l'outil. Le mois
 * est celui que tiennent les écrans (`App`) : lire juillet ici, c'est le lire
 * partout.
 */
export function FluxDuMoisCarte() {
  const faits = useFaits((e) => e.faits);
  const [pointage, setPointage] = useState<string | null>(null);
  // Stable : le dialogue rejoue son effet d'ouverture (focus au premier
  // bouton) à chaque nouvelle fonction de fermeture, et chaque pointage change
  // les faits, donc rend la carte.
  const fermerPointage = useCallback(() => setPointage(null), []);
  const [paiement, setPaiement] = useState<string | null>(null);
  const fermerPaiement = useCallback(() => setPaiement(null), []);

  const courant = moisCourant();
  const etat = useMemo(() => etatPilote(faits), [faits]);
  const flux = useMemo(() => fluxDuMois(faits, courant, etat), [faits, courant, etat]);

  return (
    <>
      <FluxCard flux={flux} periode={moisLong(courant).toLowerCase()} onPointer={setPointage} onPayer={setPaiement} />
      {pointage !== null && (
        <Suspense fallback={null}>
          <Encaissements cible={pointage === '' ? null : pointage} onFermer={fermerPointage} />
        </Suspense>
      )}
      {paiement !== null && (
        <Suspense fallback={null}>
          <Sorties cible={paiement} onFermer={fermerPaiement} />
        </Suspense>
      )}
    </>
  );
}
