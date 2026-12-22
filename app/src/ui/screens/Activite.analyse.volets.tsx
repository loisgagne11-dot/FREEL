import { type ReactNode, Suspense, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { moisCourant } from '../../state/selecteurs';
import { beneficeNetProjete } from '../../state/selecteurs.analyse';
import { cfeDeLAnnee } from '../../state/selecteurs.analyse.detail';
import { previsionDuMoisParMission } from '../../state/selecteurs.activite';
import { type FluxDuMois, type Natures, fluxParExercice, fluxParNature } from '../../state/selecteurs.natures';
import type { Periode } from '../../state/selecteurs.periode';
import type { Mois } from '../../domain/types';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { eur } from '../format';
import { GrapheDesNatures, LEGENDE_DES_NATURES, NATURES } from './Activite.analyse.flux';
import { centaine, libellePeriode, moisSeul } from './Activite.analyse.lecture';
import { type CleVolet, ChoixDuCumul, Legende, type Ouvrir, type VoletOuvert } from './Activite.analyse.pieces';
import { CartePrevision } from './Activite.prevision';
import { colonnesVersables, tresorerieDeLaPeriode } from './Activite.analyse.versements';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/** Le détail d'un mois : deux écritures et un formulaire, téléchargés au premier mois ouvert. */
const DetailDuMois = composantALaDemande(() => import('./Activite.analyse.remuneration.mois').then((m) => m.DetailDuMois));
const DisponibleDeLAnnee = composantALaDemande(() => import('./Activite.analyse.remuneration').then((m) => m.DisponibleDeLAnnee));
const CarteFluxDuMois = composantALaDemande(() => import('./Activite.analyse.remuneration').then((m) => m.CarteFluxDuMois));

/* Les cartes et les parts, chacune dans son morceau : réunies ici, elles
   faisaient un écran de 52 Ko pour un seul volet ouvert à la fois. */
const cartes = () => import('./Activite.analyse.cartes');
const CarteAnPasse = composantALaDemande(() => cartes().then((m) => m.CarteAnPasse));
const CarteBesoin = composantALaDemande(() => cartes().then((m) => m.CarteBesoin));
const CarteDoit = composantALaDemande(() => cartes().then((m) => m.CarteDoit));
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
  achats: 'Dépenses et CFE',
  journee: 'Une journée facturée',
  projete: 'Projeté au 31 décembre',
  n1: 'Comparaison N−1',
  flux: 'Ce qui entre et ce qui sort, par nature',
  dispo: 'Ton disponible, mois par mois',
  encaisser: 'À encaisser',
  seuil: 'Seuil de CA du régime micro',
  prevu: 'CA du mois, prévu',
  tjm: 'TJM : du brut au net',
  besoin: 'Jours à travailler par mois',
  clients: 'Clients et missions'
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

function Contenu({ cle, volet, periode, mois, telephone, onOuvrir }: Props & { readonly cle: Exclude<CleVolet, 'versements'> }): ReactNode {
  const part = { periode, titre: null };
  switch (cle) {
    case 'benefice': return <DetailDeLaPart part="benefice" {...part} />;
    case 'impot': return <DetailDeLaPart part="impot" {...part} />;
    case 'urssaf': return (<>
      <div><h3 className={o.groupe}>Cotisations sociales</h3><DetailDeLaPart part="cotisations" {...part} /></div>
      <div><h3 className={o.groupe}>CFP</h3><DetailDeLaPart part="formation" {...part} /></div>
    </>);
    case 'achats': return (<>
      <div><h3 className={o.groupe}>Dépenses</h3><DetailDeLaPart part="depenses" {...part} /></div>
      <div><h3 className={o.groupe}>CFE</h3><DetailDeLaPart part="cfe" {...part} /></div>
    </>);
    case 'journee': return <DetailDeLaPart part="journee" {...part} />;
    case 'projete': return <Projete />;
    case 'n1': return <CarteAnPasse telephone={telephone} periode={periode} />;
    case 'flux': return <VoletFlux periode={periode} telephone={telephone} initial={volet.mois ?? null} onOuvrir={onOuvrir} />;
    case 'dispo': return <DisponibleDeLAnnee annee={periode.pas === 'creation' ? new Date().getFullYear() : Number(periode.debut.slice(0, 4))} />;
    case 'encaisser': return <CarteDoit telephone={telephone} />;
    case 'seuil': return <CartePlafond telephone={telephone} periode={periode} />;
    case 'prevu': return <PrevisionDuMois mois={mois} />;
    case 'tjm': return <CarteJournee telephone={telephone} onDetail={() => onOuvrir('journee')} />;
    case 'besoin': return <CarteBesoin telephone={telephone} />;
    case 'clients': return <SectionClients periode={periode} telephone={telephone} />;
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
    ['= Chiffre d’affaires encaissé, projeté', c.encaisse]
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

/** Le graphe, puis le mois choisi, ligne par ligne : la somme des lignes est la balance. */
function VoletFlux({ periode, telephone, initial, onOuvrir }: {
  readonly periode: Periode; readonly telephone: boolean; readonly initial: Mois | null; readonly onOuvrir: Ouvrir;
}) {
  const faits = useFaits((e) => e.faits);
  const maintenant = useMemo(() => new Date(), []);
  const m0 = moisCourant(maintenant);
  const parAn = periode.pas === 'creation';
  const flux = useMemo(() => {
    const f = fluxParNature(tresorerieDeLaPeriode(faits, periode, maintenant));
    return parAn ? fluxParExercice(f) : f;
  }, [faits, periode, maintenant, parAn]);
  const [cumule, setCumule] = useState(false);
  const [rang, setRang] = useState(() => {
    const vise = flux.findIndex((f) => f.mois === initial);
    if (vise >= 0) return vise;
    const finis = flux.filter((f) => f.balance !== null && f.mois < m0).length;
    return Math.max(0, finis - 1);
  });
  const f = flux[rang];
  if (f === undefined) return <p className={st.indication}>Rien n’est encore arrivé sur cette période.</p>;
  const nom = parAn ? f.mois.slice(0, 4) : `${moisSeul(f.mois)} ${f.mois.slice(0, 4)}`;
  return (
    <div>
      <p className={st.indication} style={{ marginBottom: 10 }}>{libellePeriode(periode)} · montants TTC, TVA comprise, en k€ sur le graphe</p>
      <Legende series={LEGENDE_DES_NATURES} />
      {flux.length > 1 && <div className={o.options}><ChoixDuCumul cumule={cumule} onCumule={setCumule} libelle="Balance" /></div>}
      <GrapheDesNatures
        flux={flux} cumule={cumule} parAn={parAn} moisCourant={m0} telephone={telephone}
        onMois={(m) => setRang(flux.findIndex((x) => x.mois === m))}
      />
      <div className={o.pasDuMois}>
        <button type="button" className={st.fleche} aria-label="Mois d’avant" disabled={rang === 0} onClick={() => setRang(rang - 1)}>‹</button>
        <b aria-live="polite">{nom}{f.arrive === null ? ', attendu' : f.attendu !== null ? ', en cours' : ''}</b>
        <button type="button" className={st.fleche} aria-label="Mois d’après" disabled={rang === flux.length - 1} onClick={() => setRang(rang + 1)}>›</button>
      </div>
      {f.arrive !== null && <Lignes n={f.arrive} titre={f.attendu === null ? null : 'Arrivé à ce jour'} balance={f.balance} />}
      {f.attendu !== null && <Lignes n={f.attendu} titre={f.arrive === null ? null : 'Attendu'} balance={null} />}
      <LigneAClasser f={f} />
      {!parAn && f.mois <= m0 && (
        <button type="button" className={st.plus} aria-haspopup="dialog" onClick={() => onOuvrir('versements', f.mois)}>
          Le détail de {moisSeul(f.mois)}
        </button>
      )}
      {periode.pas === 'mois' && <CarteFluxDuMois m={periode.debut} />}
    </div>
  );
}

function Lignes({ n, titre, balance }: { readonly n: Natures; readonly titre: string | null; readonly balance: number | null }) {
  const lignes = NATURES.filter((s) => n[s.cle] > 0);
  return (
    <>
      {titre !== null && <h3 className={o.groupe} style={{ marginTop: 12 }}>{titre}</h3>}
      <dl className={st.equation}>
        <div><dt>Entrées</dt><dd><Montant>{eur(n.entrees)}</Montant></dd></div>
        {lignes.map((s) => (
          <div key={s.cle}>
            <dt><i className={st.point} style={{ background: s.fond, marginRight: 8 }} aria-hidden="true" />− {s.nom.charAt(0).toUpperCase() + s.nom.slice(1)}</dt>
            <dd><Montant>{eur(n[s.cle])}</Montant></dd>
          </div>
        ))}
        {balance !== null && (
          <div className={st.sousTotal}>
            <dt>= Balance</dt>
            <dd className={balance < 0 ? o.mauvais : o.bon}><Montant>{balance > 0 ? '+' : ''}{eur(balance)}</Montant></dd>
          </div>
        )}
      </dl>
    </>
  );
}

function LigneAClasser({ f }: { readonly f: FluxDuMois }) {
  if (f.aClasser.nombre === 0) return null;
  return (
    <p className={st.indication} style={{ marginTop: 8 }}>
      ◇ <b><Montant>{eur(f.aClasser.montant)}</Montant></b> à classer, hors balance&nbsp;: {f.aClasser.nombre > 1 ? `${f.aClasser.nombre} lignes` : 'une ligne'} de
      ton relevé qui peu{f.aClasser.nombre > 1 ? 'ven' : ''}t doubler une échéance déjà comptée.
    </p>
  );
}
