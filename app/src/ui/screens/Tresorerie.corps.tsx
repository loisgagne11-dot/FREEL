import { Suspense, useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { SANS_SCENARIO, baseDeLaSuite, moisConnus, moisPrevus } from '../../state/selecteurs.moisParMois';
import { etatPilote } from '../../state/selecteurs.pilote';
import { dateDuJour } from '../../state/selecteurs';
import type { Faits } from '../../state/schema';
import { useFaits } from '../../state/store';
import { composantALaDemande } from '../composantALaDemande';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import { CarteCompte, type VoletDuCompte } from './Tresorerie.compte';
import { type MoisOuvert, PetitGraphe } from './Tresorerie.barres';
import { Volet } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

/** Le grand graphe, son détail et ses réglages : au téléphone, il ne s'ouvre qu'au clic. */
const CarteMois = composantALaDemande(() => import('./Tresorerie.mois').then((m) => m.CarteMois), true);
/** Ce qui ne s'ouvre qu'au clic, avec les formulaires de déclaration et de paiement. */
const VoletsDuCompte = composantALaDemande(() => import('./Tresorerie.volets').then((m) => m.VoletsDuCompte), true);
const VoletDuMois = composantALaDemande(() => import('./Tresorerie.volets').then((m) => m.VoletDuMois), true);

/**
 * Le contenu de la Trésorerie : le compte à l'instant, puis le compte mois par
 * mois. Les deux cartes partagent le passé et la projection, calculés une fois.
 */
export function CorpsDeLaTresorerie({ onImporter }: { readonly onImporter: () => void }) {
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
  const telephone = useTelephone();
  const [volet, setVolet] = useState<VoletDuCompte | null>(null);
  const [mois, setMois] = useState<MoisOuvert | null>(null);
  const [vueEntiere, setVueEntiere] = useState(false);
  /* `#/tresorerie/questions`, le « Répondre » du Pilote : il ouvrait le relevé
     entier, où l'import passe avant les questions. Comme `releve`, c'est un
     geste : l'adresse redevient celle de l'écran, et recharger ne rouvre rien. */
  const { ecran, sousRoute } = useRoute();
  const demandees = ecran.id === 'tresorerie' && sousRoute === 'questions';
  useEffect(() => {
    if (!demandees) return;
    setVolet('questions');
    window.location.replace('#/tresorerie');
  }, [demandees]);

  const carte = (nue: boolean) => (
    <Suspense fallback={<div className={t.attenteMois} role="status" aria-label="Chargement des mois" />}><CarteMois faits={faitsStables} base={base} courants={courants} minimum={faits.besoinMensuel} securite={faits.reserve}
      aujourdhui={aujourdhui} onMois={setMois} nue={nue} /></Suspense>
  );
  return (
    <div className={t.colonne}>
      <CarteCompte faits={faits} etat={etat} base={base} aujourdhui={aujourdhui} onOuvrir={setVolet} onImporter={onImporter} />
      {telephone
        ? <EnPetit annee={aujourdhui.slice(0, 4)} mois={[...courants, ...moisPrevus(base, faits.besoinMensuel)].slice(0, 12)} onOuvrir={() => setVueEntiere(true)} />
        : carte(false)}
      {telephone && vueEntiere && <Volet titre="Mois par mois" teteMuette onFermer={() => setVueEntiere(false)}>{carte(true)}</Volet>}
      <Suspense fallback={null}>
        {volet !== null && <VoletsDuCompte volet={volet} connus={courants} onFermer={() => setVolet(null)} />}
        {mois !== null && <VoletDuMois ouvert={mois} onFermer={() => setMois(null)} />}
      </Suspense>
    </div>
  );
}

/** Au téléphone, la page tient en un écran : la forme de l'année, et tout le reste au clic. */
function EnPetit({ annee, mois, onOuvrir }: { readonly annee: string; readonly mois: Parameters<typeof PetitGraphe>[0]['mois']; readonly onOuvrir: () => void }) {
  return (
    <section className={t.carte} aria-label="Mois par mois">
      <button type="button" className={t.petit} aria-haspopup="dialog" onClick={onOuvrir}>
        <span>Mois par mois <small>{annee}&nbsp;<span aria-hidden="true">›</span></small></span>
        <PetitGraphe mois={mois} />
      </button>
    </section>
  );
}
