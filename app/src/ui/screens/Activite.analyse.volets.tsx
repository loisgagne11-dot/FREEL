import { type ReactNode, Suspense, useMemo } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { beneficeNetProjete } from '../../state/selecteurs.analyse';
import { cfeDeLAnnee } from '../../state/selecteurs.analyse.detail';
import { previsionDuMoisParMission } from '../../state/selecteurs.activite';
import type { Periode } from '../../state/selecteurs.periode';
import type { Mois } from '../../domain/types';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { eur } from '../format';
import { centaine, moisSeul } from './Activite.analyse.lecture';
import { type CleVolet, type Ouvrir, type VoletOuvert } from './Activite.analyse.pieces';
import { CartePrevision } from './Activite.prevision';
import { colonnesVersables } from './Activite.analyse.versements';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/** Le détail d'un mois : deux écritures et un formulaire, téléchargés au premier mois ouvert. */
const DetailDuMois = composantALaDemande(() => import('./Activite.analyse.remuneration.mois').then((m) => m.DetailDuMois));
const DisponibleDeLAnnee = composantALaDemande(() => import('./Activite.analyse.remuneration').then((m) => m.DisponibleDeLAnnee));

/* Les cartes et les parts, chacune dans son morceau : réunies ici, elles
   faisaient un écran de 52 Ko pour un seul volet ouvert à la fois. */
const cartes = () => import('./Activite.analyse.cartes');
const CarteAnPasse = composantALaDemande(() => cartes().then((m) => m.CarteAnPasse));
const CarteBesoin = composantALaDemande(() => cartes().then((m) => m.CarteBesoin));
const CarteDoit = composantALaDemande(() => import('./Activite.analyse.dues').then((m) => m.CarteDoit));
const CarteComposition = composantALaDemande(() => import('./Activite.analyse.composition').then((m) => m.CarteComposition));
const CarteJournee = composantALaDemande(() => cartes().then((m) => m.CarteJournee));
const CartePlafond = composantALaDemande(() => cartes().then((m) => m.CartePlafond));
const SectionClients = composantALaDemande(() => cartes().then((m) => m.SectionClients));
const DetailDeLaPart = composantALaDemande(() => import('./Activite.analyse.detail').then((m) => m.DetailDeLaPart));

/**
 * Ce que les lignes de l'Analyse ouvrent : à droite au bureau, du bas de
 * l'écran au téléphone. Un volet par ligne, et dans chacun la carte qu'elle
 * remplace, entière — la planche l'a promis (« Chaque volet garde tout le
 * contenu de la carte qu'il remplace »).
 */

const TITRES: Readonly<Record<Exclude<CleVolet, 'versements'>, string>> = {
  benefice: 'Ton bénéfice, avant et après impôt',
  impot: 'Impôt sur le revenu',
  urssaf: 'Cotisations et CFP',
  depenses: 'Dépenses',
  cfe: 'CFE',
  journee: 'Une journée facturée',
  projete: 'Projeté au 31 décembre',
  n1: 'Comparaison N−1',
  dispo: 'Trésorerie nette, mois par mois',
  encaisser: 'À encaisser, HT',
  seuil: 'Seuil de CA du régime micro, HT',
  prevu: 'CA du mois, prévu',
  tjm: 'TJM : du brut au net',
  besoin: 'Jours à travailler par mois',
  clients: 'Clients et missions',
  composition: 'D’où vient le prévu'
};

interface Props {
  readonly volet: VoletOuvert; readonly periode: Periode; readonly mois: Mois; readonly telephone: boolean;
  readonly onOuvrir: Ouvrir; readonly onFermer: () => void;
}

export function Volet(p: Props) {
  const { volet, periode, telephone, onFermer } = p;
  if (volet.cle === 'versements') return <VoletDesVersements m={volet.mois ?? periode.debut} onFermer={onFermer} />;
  const titre = TITRES[volet.cle];
  return (
    <Sheet ouvert titre={titre} variante={telephone ? 'volet' : 'panneau'} onFermer={onFermer}>
      {/* Au téléphone, le volet cache son en-tête (la poignée le ferme) : le
          titre s'écrit dans le contenu, muet pour qui l'a déjà entendu. */}
      {telephone && <div className={o.teteVolet} aria-hidden="true"><p>{titre}</p></div>}
      <div className={o.nu}>
        <Suspense fallback={<p role="status" className={st.indication}>Chargement…</p>}><Contenu {...p} cle={volet.cle} /></Suspense>
      </div>
    </Sheet>
  );
}

function Contenu({ cle, periode, mois, telephone, onOuvrir }: Props & { readonly cle: Exclude<CleVolet, 'versements'> }): ReactNode {
  const part = { periode, titre: null };
  switch (cle) {
    case 'benefice': return <DetailDeLaPart part="benefice" {...part} />;
    case 'impot': return <DetailDeLaPart part="impot" {...part} />;
    case 'urssaf': return (<>
      <div><h3 className={o.groupe}>Cotisations sociales</h3><DetailDeLaPart part="cotisations" {...part} /></div>
      <div><h3 className={o.groupe}>CFP</h3><DetailDeLaPart part="formation" {...part} /></div>
    </>);
    case 'depenses': return <DetailDeLaPart part="depenses" {...part} />;
    case 'cfe': return <DetailDeLaPart part="cfe" {...part} />;
    case 'journee': return <DetailDeLaPart part="journee" {...part} />;
    case 'projete': return <Projete />;
    case 'n1': return <CarteAnPasse telephone={telephone} periode={periode} />;
    case 'dispo': return <DisponibleDeLAnnee annee={periode.pas === 'creation' ? new Date().getFullYear() : Number(periode.debut.slice(0, 4))} />;
    case 'encaisser': return <CarteDoit />;
    case 'seuil': return <CartePlafond telephone={telephone} periode={periode} />;
    case 'prevu': return <PrevisionDuMois mois={mois} />;
    case 'tjm': return <CarteJournee telephone={telephone} onDetail={() => onOuvrir('journee')} />;
    case 'besoin': return <CarteBesoin telephone={telephone} />;
    case 'clients': return <SectionClients periode={periode} telephone={telephone} />;
    case 'composition': return <CarteComposition periode={periode} />;
  }
}

function PrevisionDuMois({ mois }: { readonly mois: Mois }) {
  const faits = useFaits((e) => e.faits);
  const previsions = useMemo(() => previsionDuMoisParMission(faits, mois), [faits, mois]);
  if (previsions.length === 0) return <p className={st.indication}>Aucune mission au planning en {moisSeul(mois)}.</p>;
  return <CartePrevision previsions={previsions} mois={mois} />;
}

function VoletDesVersements({ m, onFermer }: { readonly m: Mois; readonly onFermer: () => void }) {
  const faits = useFaits((e) => e.faits);
  const c = useMemo(() => colonnesVersables(faits, { pas: 'mois', debut: m }, new Date())[0]?.c ?? null, [faits, m]);
  return <Suspense fallback={null}><DetailDuMois m={m} capacite={c} onFermer={onFermer} /></Suspense>;
}

/** Le bénéfice projeté au 31 décembre : la même règle, sur ce qui s'encaissera d'ici là (décision 39, après impôt en tête). */
function Projete() {
  const faits = useFaits((e) => e.faits);
  const p = useMemo(() => beneficeNetProjete(faits), [faits]);
  if (p.statut === 'refuse') return <p className={st.indication}>{p.motif}</p>;
  const v = p.valeur;
  const c = v.composition;
  const cfeDue = cfeDeLAnnee(faits, v.annee).due;
  const lignes: readonly (readonly [string, number])[] = [
    ['Encaissé à ce jour, hors taxes', v.encaisse],
    ['+ Factures envoyées', v.attenduFactures],
    ['+ Planning signé', v.attenduPlanning],
    ['= Chiffre d’affaires HT, projeté au 31 décembre', c.encaisse]
  ];
  return (
    <div className={st.detail}>
      <p className={st.num}><Montant>≈&nbsp;{eur(centaine(c.benefice))}</Montant></p>
      <p className={st.indication}>
        {c.impot === null ? 'Avant' : 'Après'} impôt, soit <b><Montant>{eur(c.benefice / v.mois)}</Montant></b> par mois
        {c.impot !== null && <>&nbsp;; avant impôt sur le revenu ≈&nbsp;<Montant>{eur(centaine(c.beneficeAvantImpot))}</Montant></>}.
      </p>
      <dl className={st.equation}>
        {lignes.map(([nom, montant], i) => (
          <div key={nom} className={i === lignes.length - 1 ? st.sousTotal : undefined}><dt>{nom}</dt><dd><Montant>{eur(montant)}</Montant></dd></div>
        ))}
      </dl>
      <p className={st.indication}>
        La même règle que ton bénéfice de l’année, sur ce qui s’encaissera d’ici là.
        {v.depensesAVenir === null && ' Sans les dépenses à venir, faute d’historique.'}
      </p>
      {v.cfeSansAvis && cfeDue && <p className={st.indication}><b>◇ Sans la CFE {v.annee}</b>&nbsp;: son avis arrive en novembre.</p>}
    </div>
  );
}
