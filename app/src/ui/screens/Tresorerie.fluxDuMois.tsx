import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import type { CleComposition } from '../../domain/calculs/composition';
import type { Mois } from '../../domain/types';
import { etatPilote, fluxDuMois, moisCourant, remunerationDuMois, versementsConnus } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { FluxCard } from '../components/FluxCard';
import { moisLong } from '../format';

/*
 * Ces trois panneaux ne s'ouvrent qu'au geste : ils emportent les formulaires
 * de règlement, et la Trésorerie n'a pas à les télécharger pour qui regarde
 * seulement ses courbes.
 */
const Composition = lazy(() => import('../components/Composition').then((m) => ({ default: m.Composition })));
const Encaissements = lazy(() => import('../components/Encaissements').then((m) => ({ default: m.Encaissements })));
const Sorties = lazy(() => import('../components/Sorties').then((m) => ({ default: m.Sorties })));
const FluxAutreMois = lazy(() => import('../components/FluxAutreMois.carte')
  .then((m) => ({ default: m.FluxAutreMoisCarte })));
const NavigateurMois = lazy(() => import('../components/NavigateurMois').then((m) => ({ default: m.NavigateurMois })));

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
export function FluxDuMoisCarte({ mois: moisChoisi, onMois }: {
  readonly mois?: Mois;
  readonly onMois?: (m: Mois) => void;
}) {
  const faits = useFaits((e) => e.faits);
  const [compose, setCompose] = useState<CleComposition | null>(null);
  const [pointage, setPointage] = useState<string | null>(null);
  // Stable : le dialogue rejoue son effet d'ouverture (focus au premier
  // bouton) à chaque nouvelle fonction de fermeture, et chaque pointage change
  // les faits, donc rend la carte.
  const fermerPointage = useCallback(() => setPointage(null), []);
  const [paiement, setPaiement] = useState<string | null>(null);
  const fermerPaiement = useCallback(() => setPaiement(null), []);

  const courant = moisCourant();
  const moisVu = moisChoisi ?? courant;
  const etat = useMemo(() => etatPilote(faits), [faits]);
  const flux = useMemo(() => fluxDuMois(faits, courant, etat), [faits, courant, etat]);
  const verseCeMois = useMemo(() => remunerationDuMois(faits, courant), [faits, courant]);
  const navigation = onMois === undefined ? undefined : (
    <Suspense fallback={null}>
      <NavigateurMois mois={moisVu} courant={courant} onMois={onMois} />
    </Suspense>
  );

  return (
    <>
      {moisVu === courant
        ? (
          <FluxCard
            flux={flux}
            periode={moisLong(courant).toLowerCase()}
            {...(navigation === undefined ? {} : { navigation })}
            onVersable={() => setCompose('versable')}
            onPointer={setPointage}
            onPayer={setPaiement}
            dejaVerse={versementsConnus(faits) ? verseCeMois : null}
            besoinMensuel={faits.besoinMensuel}
          />
        )
        : (
          <Suspense fallback={null}>
            <FluxAutreMois
              mois={moisVu}
              courant={courant}
              onRevenir={() => onMois?.(courant)}
              {...(navigation === undefined ? {} : { navigation })}
            />
          </Suspense>
        )}
      {compose !== null && (
        <Suspense fallback={null}>
          <Composition cle={compose} onFermer={() => setCompose(null)} />
        </Suspense>
      )}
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
