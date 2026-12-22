import { lazy, Suspense, useEffect, useId, useMemo, useState } from 'react';
import { anneesOuvertesAuReel } from '../../domain/calculs/comparateurReel';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { anneesDisponibles } from '../../state/selecteurs.argent';
import { revenuDeLAnnee, type SaisiesImpot } from '../../state/selecteurs.simulateurs';
import { Greet } from '../components/Greet';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { PasAnnee } from '../components/PasAnnee';
import { useCommuneCfe } from '../useCommuneCfe';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import { estimerCfe, type SaisiesCfe, SimulateurCfe } from './Outils.cfe';
import { SimulateurImpot } from './Outils.impot';
import type { SaisiesReel } from './Outils.reel';
import s from './Outils.module.css';

/* Deux des quatre arrivent à l'ouverture de leur bouton : chargés avec l'écran,
   leurs barèmes portaient le lot à 39,4 Ko pour un budget de 40. */
const SimulateurReel = lazy(() => import('./Outils.reel').then((m) => ({ default: m.SimulateurReel })));
const SimulateurVl = lazy(() => import('./Outils.vl').then((m) => ({ default: m.SimulateurVl })));

/**
 * Écran Simulateurs — un simulateur à la fois (lot 93, planche
 * `simulateurs-un-a-la-fois.html`, validée le 22/12).
 *
 * Les quatre cartes s'empilaient, chacune avec ses champs : on ne savait ni
 * laquelle lire, ni pourquoi deux d'entre elles ne partaient pas du même
 * chiffre d'affaires. Désormais un bouton par simulateur, une seule réponse
 * affichée, et UN jeu de saisies pour les quatre.
 *
 * Le fichier garde son nom d'avant le lot 51, comme ses modules voisins.
 */
export interface ProprietesOutils {
  /** L'année du mois partagé par les écrans, tenu par `App` ; absente, celle de l'horloge. */
  readonly annee?: number;
  readonly onAnnee?: (annee: number) => void;
}

type Vue = 'impot' | 'liberatoire' | 'frais-reels' | 'cfe';
const VUES: readonly { readonly id: Vue; readonly nom: string; readonly court: string }[] = [
  { id: 'impot', nom: 'Impôt sur le revenu', court: 'Impôt' },
  { id: 'liberatoire', nom: 'Versement libératoire', court: 'Libératoire' },
  { id: 'frais-reels', nom: 'Frais réels', court: 'Frais réels' },
  { id: 'cfe', nom: 'CFE', court: 'CFE' }
];

export function Outils({ annee: anneeDemandee, onAnnee }: ProprietesOutils = {}) {
  const faits = useFaits((e) => e.faits);
  const { ecran, sousRoute } = useRoute();
  const telephone = useTelephone();
  const idGroupe = useId();
  // Une seule horloge pour l'écran : deux lectures à cheval sur minuit le 31
  // décembre répondraient pour deux années.
  const [maintenant] = useState(() => new Date());
  const courante = maintenant.getFullYear();
  const vue = VUES.find((v) => ecran.id === 'simulateurs' && v.id === sousRoute)?.id ?? 'impot';
  /* `replace` : passer d'un bouton à l'autre n'est pas une page de plus à
     remonter — « retour » ramène à l'écran d'où l'on venait. */
  const allerA = (v: Vue): void => window.location.replace(`#/simulateurs${v === 'impot' ? '' : `/${v}`}`);

  const annees = useMemo(() => anneesDisponibles(faits, maintenant), [faits, maintenant]);
  const annee = anneeDemandee ?? courante;
  // Le mois partagé peut venir d'un écran allé plus loin que le dossier.
  useEffect(() => { if (!annees.includes(annee)) onAnnee?.(courante); }, [annees, annee, courante, onAnnee]);

  /* Par année : ce qu'on essaie pour 2025 ne vaut pas pour 2026. */
  const [impot, setImpot] = useState<Readonly<Record<number, SaisiesImpot>>>({});
  const [reel, setReel] = useState<Readonly<Record<number, SaisiesReel>>>({});
  const [cfe, setCfe] = useState<SaisiesCfe>({});
  const revenu = (a: number) => revenuDeLAnnee(faits, a, impot[a], maintenant);

  // Ce qui périme se met devant : de janvier à mai, l'année passée d'abord.
  const ouvertes = anneesOuvertesAuReel(dateDuJour(maintenant));
  const [reelChoisi, setReelChoisi] = useState(ouvertes[0] ?? courante);

  const commune = useCommuneCfe(faits.entreprise.codePostal, faits.entreprise.ville);
  const versRevenus = (a: number): void => { onAnnee?.(a); allerA('impot'); };

  const choix = vue === 'impot' && onAnnee !== undefined ? <PasAnnee annees={annees} valeur={annee} onChange={onAnnee} />
    : vue === 'frais-reels' ? <PasAnnee annees={ouvertes} valeur={reelChoisi} onChange={setReelChoisi} /> : undefined;
  const attente = <p role="status">Chargement…</p>;
  return (
    <>
      <div className={s.entete}><Greet titre="Simulateurs" {...(choix === undefined ? {} : { actions: choix })} /></div>
      <div className={s.vues}>
        <Onglets<Vue> segmente idGroupe={idGroupe} libelle="Simulateur" actif={vue} onChange={allerA}
          onglets={VUES.map((v) => ({ id: v.id, libelle: telephone ? v.court : v.nom }))} />
      </div>
      <PanneauOnglet idGroupe={idGroupe} id="impot" actif={vue === 'impot'}>
        <SimulateurImpot faits={faits} annee={annee} saisies={impot[annee] ?? {}} maintenant={maintenant} telephone={telephone}
          onSaisies={(x) => setImpot({ ...impot, [annee]: x })} />
      </PanneauOnglet>
      <PanneauOnglet idGroupe={idGroupe} id="liberatoire" actif={vue === 'liberatoire'}>
        <Suspense fallback={attente}><SimulateurVl faits={faits} revenu={revenu} maintenant={maintenant} aujourdhui={dateDuJour(maintenant)} onRevenus={versRevenus} /></Suspense>
      </PanneauOnglet>
      <PanneauOnglet idGroupe={idGroupe} id="frais-reels" actif={vue === 'frais-reels'}>
        <Suspense fallback={attente}><SimulateurReel faits={faits} revenu={revenu(reelChoisi)} maintenant={maintenant}
          cfeEstimee={estimerCfe(faits, reelChoisi, commune, cfe).montant?.total ?? null}
          saisies={reel[reelChoisi] ?? {}} onSaisies={(x) => setReel({ ...reel, [reelChoisi]: x })}
          onRevenus={() => versRevenus(reelChoisi)} onCfe={() => allerA('cfe')} /></Suspense>
      </PanneauOnglet>
      <PanneauOnglet idGroupe={idGroupe} id="cfe" actif={vue === 'cfe'}>
        <SimulateurCfe faits={faits} annee={courante} recherche={commune} saisies={cfe} onSaisies={setCfe} />
      </PanneauOnglet>
    </>
  );
}
