import { type ReactNode, Suspense, useId, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import {
  type BeneficeNet, type BeneficeProjete, beneficeNetDeLaPeriode, beneficeNetProjete, resultatParMoisEntier,
  tauxDePrelevement
} from '../../state/selecteurs.analyse';
import {
  type Pas, type Periode, bornesDeLaPeriode, decalerPeriode, periodeCourante, periodeDuMois, periodeLisible
} from '../../state/selecteurs.periode';
import { cfeDeLAnnee } from '../../state/selecteurs.analyse.detail';
import { tauxAbattement } from '../../domain/bareme/abattement';
import type { Mois, Resolution } from '../../domain/types';
import { BarreRepartition, type TeintePart } from '../components/BarreRepartition';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { eur } from '../format';
import { useTelephone } from '../useTelephone';
import { centaine, deMoisAMois, entier, jourEtMoisLong, libellePeriode, pourcent } from './Activite.analyse.lecture';
import st from './Activite.analyse.module.css';

/**
 * Activité › Analyse — « Ce que tu gagnes vraiment » (lot 50), d'après la
 * maquette `direction/analyse.html`, version 2, validée le 29/11.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN CHIFFRE, PUIS CE QUI L'EXPLIQUE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le bénéfice de l'année, avant impôt puis après (décision 38), et sa
 * répartition : de quoi se compose l'encaissé, part par part, chaque part
 * ouvrant ce qui la compose (décision 27). Puis le réalisé et l'encaissé mois par mois, le plafond, une
 * journée facturée, ce qu'il te faut, ce qu'on te doit, l'an passé, les
 * clients et les missions. Aucun chiffre n'est calculé ici : tout vient des
 * sélecteurs (`selecteurs.analyse*`, `plafondDeLAnnee`).
 *
 * Une seule commande : la période (lot 52 quater), en tête de l'écran. Elle
 * gouverne le résultat, sa répartition et leurs détails, le CA, la
 * rémunération, la comparaison N−1, les clients et les missions ; le seuil, les
 * créances et le prévisionnel gardent leur portée et la disent. Aucun bouton
 * vert : tout s'y lit.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI L'ÉCRAN EST EN QUATRE MORCEAUX
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran Activité pesait 36,45 Ko sur un budget de 40 au moment de recevoir
 * l'Analyse ; l'Analyse seule en pèse plus. Le budget ne se relève pas
 * (invariant n° 7) : elle arrive avec son onglet (`Activite.tsx`), ses cartes
 * et son graphe juste derrière, le détail d'une part au clic seulement.
 */

/** Les cartes du bas, le graphe : téléchargés avec l'onglet, rendus dès qu'ils arrivent. */
const CarteMois = composantALaDemande(() => import('./Activite.analyse.mois').then((m) => m.CarteMois), true);
const CartePlafond = composantALaDemande(() => import('./Activite.analyse.cartes').then((m) => m.CartePlafond), true);
const Cartes = composantALaDemande(() => import('./Activite.analyse.cartes').then((m) => m.CartesDeLAnalyse), true);
/** La rémunération, venue de la vue Année de la Trésorerie (lot 52 quater) : ses graphes voyagent avec elle. */
const Remuneration = composantALaDemande(() => import('./Activite.analyse.remuneration').then((m) => m.Remuneration), true);
/** Le détail d'une part : au clic, jamais avant — on n'en ouvre qu'un, parfois aucun. */
const BoutonRapport = composantALaDemande(() => import('./Activite.analyse.rapport').then((m) => m.BoutonRapport), true);
const DetailDeLaPart = composantALaDemande(() => import('./Activite.analyse.detail').then((m) => m.DetailDeLaPart));

/** Les parts de l'encaissé, et le détail d'une journée facturée : ce qui s'ouvre dans le volet. */
export type PartOuverte = 'benefice' | 'cotisations' | 'formation' | 'impot' | 'cfe' | 'depenses' | 'journee';

/*
 * Les noms du glossaire (`docs/GLOSSAIRE.md`, décision 38) : « CFP » et non
 * « Formation professionnelle », qu'on lisait comme une dépense de formation ;
 * « Impôt sur le revenu », le seul impôt sur le bénéfice d'une
 * micro-entreprise. La part qui reste est le bénéfice APRÈS impôt : celle de
 * la barre, en vert. Sans impôt calculable, elle se nomme à part
 * (`nomDuReste`).
 */
const NOMS: Readonly<Record<PartOuverte, string>> = {
  benefice: 'Bénéfice après impôt',
  cotisations: 'Cotisations sociales',
  formation: 'CFP',
  impot: 'Impôt sur le revenu',
  cfe: 'CFE',
  depenses: 'Dépenses',
  journee: 'Une journée facturée'
};

/** Le volet de la part « bénéfice » montre les deux, l'avant-impôt puis l'après : un nom qui ne tranche pas. */
const TITRE_DU_VOLET: Readonly<Record<PartOuverte, string>> = { ...NOMS, benefice: 'Ton bénéfice, avant et après impôt' };

const nomDuReste = (impotCalcule: boolean): string => (impotCalcule ? NOMS.benefice : 'Bénéfice avant impôt');

/**
 * Les cartes de l'onglet. `mois` est celui de l'application : seule la
 * prévision du mois le lit. La période (lot 52 quater) gouverne tout l'écran,
 * sauf trois cartes qui gardent leur portée et la disent : le seuil de CA
 * (l'exercice, par la loi), les créances (la situation du jour), le CA cible
 * et le TJM (le prévisionnel des douze mois).
 */
export function OngletAnalyse({ mois }: { readonly mois: Mois }) {
  const [periode, setPeriode] = useState<Periode>(() => periodeCourante('exercice'));
  const [ouverte, setOuverte] = useState<PartOuverte | null>(null);
  const telephone = useTelephone();
  const sousTitre = ouverte === 'journee' ? 'au taux légal des mois qui viennent' : `${libellePeriode(periode)} · une part de ton encaissé`;
  const titre = ouverte === null ? '' : TITRE_DU_VOLET[ouverte];

  return (
    <div className={st.onglet}>
      <CommandeDePeriode periode={periode} onPeriode={setPeriode} telephone={telephone}>
        <Suspense fallback={null}><BoutonRapport periode={periode} telephone={telephone} /></Suspense>
      </CommandeDePeriode>

      <CarteBenefice periode={periode} ouverte={ouverte} onOuvrir={setOuverte} telephone={telephone} />

      <div className={st.rangee}>
        <Suspense fallback={null}><CarteMois telephone={telephone} periode={periode} /></Suspense>
        <Suspense fallback={null}><CartePlafond telephone={telephone} periode={periode} /></Suspense>
      </div>

      <Suspense fallback={null}><Remuneration periode={periode} /></Suspense>

      <Suspense fallback={null}>
        <Cartes telephone={telephone} mois={mois} periode={periode} onDetailJournee={() => setOuverte('journee')} />
      </Suspense>

      <Sheet
        ouvert={ouverte !== null}
        titre={titre}
        sousTitre={sousTitre}
        variante={telephone ? 'volet' : 'panneau'}
        onFermer={() => setOuverte(null)}
      >
        {ouverte !== null && (
          <Suspense fallback={<p role="status" className={st.indication}>Chargement…</p>}>
            <DetailDeLaPart
              part={ouverte} periode={periode}
              titre={telephone ? { nom: titre, lab: sousTitre } : null}
            />
          </Suspense>
        )}
      </Sheet>
    </div>
  );
}

const PAS: readonly { readonly pas: Pas; readonly nom: string; readonly court: string }[] = [
  { pas: 'exercice', nom: 'Exercice', court: 'Exercice' },
  { pas: 'trimestre', nom: 'Trimestre', court: 'Trim.' },
  { pas: 'mois', nom: 'Mois', court: 'Mois' },
  { pas: 'creation', nom: 'Depuis la création', court: 'Création' }
];

/**
 * La commande de période, en tête de l'écran (planche `analyse-periodes.html`).
 * Changer de pas garde le mois qu'on regardait : de l'exercice 2025 au pas
 * « mois », on tombe sur décembre 2025, pas sur le mois courant d'une autre
 * année. Les flèches se taisent vers une période sans mois lisible.
 */
function CommandeDePeriode(
  { periode, onPeriode, telephone, children }: {
    readonly periode: Periode; readonly onPeriode: (p: Periode) => void; readonly telephone: boolean;
    /** Le bouton « Rapport PDF » (lot 66), au bout de la commande. */
    readonly children?: ReactNode;
  }
) {
  const faits = useFaits((e) => e.faits);
  const avant = decalerPeriode(periode, -1);
  const apres = decalerPeriode(periode, 1);
  const repere = bornesDeLaPeriode(faits, periode)?.au ?? moisCourant();
  return (
    <div className={st.commande}>
      <div className={st.segment} role="group" aria-label="Période de l’analyse">
        {PAS.map((x) => (
          <button
            key={x.pas} type="button" className={st.option} aria-pressed={x.pas === periode.pas}
            onClick={() => onPeriode(periodeDuMois(x.pas, repere))}
          >
            {telephone ? x.court : x.nom}
          </button>
        ))}
      </div>
      {periode.pas !== 'creation' && (
        <div className={st.pas}>
          <button
            type="button" className={st.fleche} aria-label="Période précédente"
            disabled={!periodeLisible(faits, avant)} onClick={() => onPeriode(avant)}
          >‹</button>
          <b aria-live="polite">{libellePeriode(periode)}</b>
          <button
            type="button" className={st.fleche} aria-label="Période suivante"
            disabled={!periodeLisible(faits, apres)} onClick={() => onPeriode(apres)}
          >›</button>
        </div>
      )}
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Le bénéfice, avant et après impôt, et sa répartition
   ───────────────────────────────────────────────────────────────────────── */

interface Part {
  readonly cle: Exclude<PartOuverte, 'journee'>;
  readonly montant: number | null;
  readonly teinte: TeintePart;
  /** Ce qui s'écrit à la place du pourcentage quand il n'y en a pas : « pas d'avis », « non calculé ». */
  readonly sans: string | null;
}

/**
 * Le chiffre qui décide : le bénéfice avant impôt — l'encaissé hors taxes
 * moins les charges de l'entreprise —, puis ce qu'il laisse une fois l'impôt
 * sur le revenu payé (décision 38). Le projeté au 31 décembre à côté, par la
 * même règle — l'année en cours seulement : une année close n'a plus rien à
 * projeter.
 */
function CarteBenefice(
  { periode, ouverte, onOuvrir, telephone }: {
    readonly periode: Periode;
    readonly ouverte: PartOuverte | null;
    readonly onOuvrir: (p: PartOuverte) => void;
    readonly telephone: boolean;
  }
) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const aujourdhui = dateDuJour();
  const anneeCourante = Number(aujourdhui.slice(0, 4));
  const b = useMemo(() => beneficeNetDeLaPeriode(faits, periode), [faits, periode]);
  const annee = b.statut === 'refuse' ? Number(periode.debut.slice(0, 4)) : Number(b.valeur.au.slice(0, 4));
  // Le projeté au 31 décembre n'a de sens que sur l'exercice en cours.
  const projete = useMemo(
    () => (periode.pas === 'exercice' && annee === anneeCourante ? beneficeNetProjete(faits) : null),
    [faits, periode.pas, annee, anneeCourante]
  );
  const cfe = useMemo(() => cfeDeLAnnee(faits, annee), [faits, annee]);
  const abattement = tauxAbattement(`${annee}-01` as Mois, faits.entreprise.typeActivite);
  const avantImpot = b.statut !== 'refuse' && b.valeur.composition.impot === null;
  const enCours = b.statut !== 'refuse' && b.valeur.au === aujourdhui.slice(0, 7);
  const repartie = (periode.pas === 'trimestre' || periode.pas === 'mois') && b.statut === 'hypothese';

  const quand = b.statut === 'refuse' ? libellePeriode(periode)
    : periode.pas === 'creation' ? `${deMoisAMois(b.valeur.du, b.valeur.au)}${enCours ? `, au ${jourEtMoisLong(aujourdhui, aujourdhui)}` : ''}`
      : enCours ? `${libellePeriode(periode)}, au ${jourEtMoisLong(aujourdhui, aujourdhui)}`
        : periode.pas === 'exercice' ? `${annee}, ${deMoisAMois(b.valeur.du, b.valeur.au)}` : libellePeriode(periode);

  /* « Par mois » se dit de ce qui reste après impôt — ce qu'on compare à son
     besoin. Sans impôt calculable, il se dit de l'avant-impôt, et le dit.
     Sur des mois ENTIERS, comme la Synthèse (lot 78) : le 15 décembre, le
     jeu d'essai divisait 44 324 € par douze (3 694 €), décembre entamé compté
     entier, quand la Synthèse disait 4 049 € sur onze mois — et décembre n'a
     encore porté que la CFE. Le total des mois entiers ne s'écrit pas ici :
     44 538 € sous 44 324 € faisait une partie plus grande que son tout, le
     défaut que le lot 72 a retiré de la Synthèse. */
  const entiers = useMemo(
    () => (b.statut === 'refuse' || !enCours ? null : resultatParMoisEntier(faits, b.valeur.du, new Date())),
    [faits, b, enCours]
  );
  const parMois = b.statut === 'refuse' ? null
    : enCours
      ? (entiers === null || entiers.statut === 'refuse' ? null : (
        <>
          soit <b><Montant>{eur(entiers.valeur.parMois)}</Montant></b> par mois sur{' '}
          {entiers.valeur.benefice.mois === 1 ? 'le mois entier' : `les ${entiers.valeur.benefice.mois} mois entiers`}
          {' '}({deMoisAMois(entiers.valeur.benefice.du, entiers.valeur.benefice.au)})
        </>
      ))
      : b.valeur.mois <= 1 ? null : (
        <>
          soit <b><Montant>{eur(b.valeur.composition.benefice / b.valeur.mois)}</Montant></b> par mois,{' '}
          {deMoisAMois(b.valeur.du, b.valeur.au)}
        </>
      );

  return (
    <section className={`${st.carte} ${st.heros}`} aria-labelledby={`${id}-titre`}>
      <div className={st.enteteHeros}>
        <p className={st.titreHeros}>
          {/* Décision 39 (21/12, le propriétaire : « Après impôt en tête ») :
              le chiffre de tête est ce qui te reste, celui de la maquette ; l'avant-
              impôt le suit. Le titre nomme le nombre affiché : sans impôt
              calculable, c'est l'avant-impôt, et il le dit — un seul nom pour
              deux mesures se lisait comme une (décision 38). */}
          <span className={st.lab} id={`${id}-titre`}>{avantImpot ? 'Bénéfice avant impôt' : 'Bénéfice après impôt'}</span>
          <span className={st.indication}>{quand}</span>
        </p>
      </div>

      {b.statut === 'refuse'
        ? <p className={st.indication}>{b.motif}</p>
        : (
          <>
            <div className={st.herosCorps}>
              <div className={st.herosGauche}>
                <div>
                  {/* Le vert est celui de la part « à toi » de la barre : l'après-impôt.
                      L'avant-impôt, dont l'impôt reste à payer, ne le porte pas.
                      Le « par mois » suit le nombre dont il est tiré, l'après-impôt :
                      « avant impôt : 54 589 €, soit 4 049 € par mois » prêtait un
                      rythme après impôt à un total avant impôt. */}
                  {avantImpot
                    ? (
                      <>
                        <p className={`${st.grand} ${st.grandAvant}`}>
                          <Montant>{entier(b.valeur.composition.beneficeAvantImpot)}<small>€</small></Montant>
                        </p>
                        {parMois !== null && <p className={st.soit}>{parMois}, avant impôt</p>}
                      </>
                    )
                    : (
                      <>
                        <p className={st.grand}>
                          <Montant>{entier(b.valeur.composition.benefice)}<small>€</small></Montant>
                        </p>
                        {parMois !== null && <p className={st.soit}>{parMois}</p>}
                        <p className={st.soit}>
                          Avant impôt sur le revenu&nbsp;: <b><Montant>{eur(b.valeur.composition.beneficeAvantImpot)}</Montant></b>
                        </p>
                      </>
                    )}
                </div>
                <p className={`${st.indication} ${st.definition}`}>
                  {telephone
                    ? <>Encaissé hors taxes, moins tes charges{avantImpot ? '' : ' et ton impôt'}. Pas ton revenu imposable
                      {abattement.statut === 'refuse' ? '' : <>, qui retire un abattement de {pourcentEntier(abattement.valeur)}</>}.</>
                    /* Le chiffre de tête est l'après-impôt (décision 39) : la définition
                       nomme l'impôt, sinon elle décrivait le nombre d'en dessous. */
                    : <>Ton encaissé hors taxes, moins tes cotisations, ta CFP, ta CFE{avantImpot ? ' et' : ','} tes dépenses à leur coût
                      réel{avantImpot ? '' : ' et ton impôt sur le revenu'}. Pas ton
                      revenu imposable&nbsp;: celui-là retire un abattement forfaitaire
                      {abattement.statut === 'refuse' ? '' : <> de {pourcentEntier(abattement.valeur)}</>} au lieu de
                      tes vraies charges.</>}
                  {avantImpot && b.valeur.avantImpot !== null && (
                    <> <strong>◇ Impôt sur le revenu non calculé&nbsp;:</strong> {b.valeur.avantImpot}</>
                  )}
                  {/* L'autre face de « Réparti » (maquette `analyse-periodes`) :
                      sur un mois ou un trimestre au versement libératoire, rien
                      n'est réparti — le net est exact, et l'écran le dit. Il ne
                      le disait pas (contrôle du lot 30). */}
                  {(periode.pas === 'trimestre' || periode.pas === 'mois') && b.statut === 'publie' && !avantImpot && (
                    <> <strong>● Calcul exact</strong> au versement libératoire.</>
                  )}
                  {/* Lot 70 (J5) : hors répartition, une hypothèse se lisait comme un
                      chiffre exact — le barème de l'année repris du précédent, sans
                      un signe à côté du grand nombre. */}
                  {b.valeur.tauxEstime && !repartie && (
                    <> <strong>◇ Estimé&nbsp;:</strong> un taux de {annee} n’est pas encore publié&nbsp;; le calcul
                      reprend le dernier connu.</>
                  )}
                  {repartie && (
                    <> <strong>◇ Réparti&nbsp;:</strong> l’impôt au barème et la CFE sont annuels&nbsp;; sur un
                      {periode.pas === 'mois' ? ' mois' : ' trimestre'}, ils sont répartis au prorata de l’encaissé.</>
                  )}
                </p>
              </div>
              {!telephone && projete !== null && (
                <Encadre p={projete} annee={annee} cfeDue={cfe.due} />
              )}
            </div>

            <Repartition
              b={b.valeur} r={b} annee={annee} cfeDue={cfe.due} ouverte={ouverte} onOuvrir={onOuvrir}
              telephone={telephone}
            />

            {telephone && projete !== null && <Duo p={projete} />}
          </>
        )}
    </section>
  );
}

/** « 34 % » : l'abattement du barème, sans décimale inutile. */
const pourcentEntier = (r: number): string => `${Math.round(r * 100)} %`;

/**
 * Le projeté au 31 décembre, au bureau : l'encadré vert de la maquette
 * (`e-aside`). Les deux nombres du héros, dans le même ordre (décision 39) :
 * l'après-impôt en grand, son « par mois », puis l'avant-impôt.
 */
function Encadre(
  { p, annee, cfeDue }: { readonly p: Resolution<BeneficeProjete>; readonly annee: number; readonly cfeDue: boolean }
) {
  return (
    <aside className={st.encadre} aria-label="Projeté au 31 décembre">
      <div>
        <p className={st.lab}>Projeté au 31 décembre</p>
        {p.statut === 'refuse'
          ? <p className={st.indication} style={{ marginTop: 6 }}>{p.motif}</p>
          : (
            <>
              <p className={st.encadreValeur}><Montant>≈&nbsp;{eur(centaine(p.valeur.composition.benefice))}</Montant></p>
              <p className={st.indication} style={{ marginTop: 6 }}>
                {p.valeur.composition.impot === null
                  ? <>avant impôt, soit <Montant>{eur(p.valeur.composition.benefice / p.valeur.mois)}</Montant> par mois.</>
                  : <>après impôt, soit <Montant>{eur(p.valeur.composition.benefice / p.valeur.mois)}</Montant> par mois&nbsp;;
                    {' '}avant impôt sur le revenu ≈&nbsp;<Montant>{eur(centaine(p.valeur.composition.beneficeAvantImpot))}</Montant>.</>}
                {' '}La même règle, sur les <Montant>{eur(p.valeur.composition.encaisse)}</Montant> encaissés d’ici
                là&nbsp;: tes factures envoyées et ton planning signé en plus
                {p.valeur.depensesAVenir === null && ', sans les dépenses à venir faute d’historique'}.
              </p>
            </>
          )}
      </div>
      {p.statut !== 'refuse' && p.valeur.cfeSansAvis && cfeDue && (
        <p className={`${st.indication} ${st.encadrePied}`}>
          <b>◇ Sans la CFE {annee}</b>&nbsp;: son avis arrive en novembre.
        </p>
      )}
    </aside>
  );
}

/**
 * Le même projeté au téléphone, en deux valeurs côte à côte (`an-duo`) :
 * l'après-impôt, puis son par mois (décision 39). L'avant-impôt passe dans la
 * note de la première : sans elle, il disparaissait du téléphone.
 */
function Duo({ p }: { readonly p: Resolution<BeneficeProjete> }) {
  if (p.statut === 'refuse') return null;
  const v = p.valeur;
  return (
    <div className={st.duo}>
      <div>
        <p className={st.lab}>Projeté, 31 déc.</p>
        <p className={st.duoValeur}><Montant>≈&nbsp;{eur(centaine(v.composition.benefice))}</Montant></p>
        <p className={st.duoNote}>
          {v.composition.impot === null
            ? 'avant impôt'
            : <>après impôt · avant impôt ≈&nbsp;<Montant>{eur(centaine(v.composition.beneficeAvantImpot))}</Montant></>}
          {v.cfeSansAvis ? ', sans la CFE' : ''}
        </p>
      </div>
      <div>
        <p className={st.lab}>{v.composition.impot === null ? 'Par mois, avant impôt' : 'Par mois, après impôt'}</p>
        <p className={st.duoValeur}><Montant>{eur(v.composition.benefice / v.mois)}</Montant></p>
        <p className={st.duoNote}>tes factures et ton planning signé</p>
      </div>
    </div>
  );
}

/**
 * La répartition de l'encaissé : la barre, puis chaque part en € et en %. Au
 * bureau, la légende se range en ligne sous la barre ; au téléphone, en liste
 * de lignes de 44 px, l'encaissé à la fin. Chaque segment, chaque ligne ouvre
 * sa part.
 */
function Repartition(
  { b, r, annee, cfeDue, ouverte, onOuvrir, telephone }: {
    readonly b: BeneficeNet;
    readonly r: Resolution<BeneficeNet>;
    readonly annee: number;
    readonly cfeDue: boolean;
    readonly ouverte: PartOuverte | null;
    readonly onOuvrir: (p: PartOuverte) => void;
    readonly telephone: boolean;
  }
) {
  const c = b.composition;
  const prelevement = tauxDePrelevement(r);
  if (c.encaisse <= 0) {
    return <p className={`${st.indication} ${st.repart}`}>Rien d’encaissé en {annee}&nbsp;: aucune part à répartir.</p>;
  }
  /* L'impôt sur le revenu juste après ce qui reste (décision 38) : les deux
     premiers segments, côte à côte, font le bénéfice avant impôt ; les
     suivants sont les charges de l'entreprise. Rangé entre la CFP et la CFE,
     l'impôt se lisait comme une charge parmi les autres. */
  const parts: readonly Part[] = [
    { cle: 'benefice', montant: c.benefice, teinte: 'vert', sans: null },
    { cle: 'impot', montant: c.impot, teinte: 'impot', sans: c.impot === null ? 'non calculé' : null },
    { cle: 'cotisations', montant: c.cotisations, teinte: 'urssaf', sans: null },
    { cle: 'formation', montant: c.formation, teinte: 'urssaf', sans: null },
    { cle: 'cfe', montant: c.cfe, teinte: 'cfe', sans: c.cfe > 0 ? null : cfeDue ? 'pas d’avis' : 'exonérée' },
    { cle: 'depenses', montant: c.depenses, teinte: 'retrait', sans: null }
  ];
  const nom = (cle: Part['cle']): string => (cle === 'benefice' ? nomDuReste(c.impot !== null) : NOMS[cle]);
  // Sans minuscules : « cfp » se serait épelé de travers au lecteur d'écran.
  const resume = `Répartition des ${eur(c.encaisse)} encaissés : `
    + parts.map((p) => `${nom(p.cle)} ${p.montant === null ? 'non calculé' : eur(p.montant)}`).join(', ');

  return (
    <div className={st.repart}>
      <div className={st.repartTete}>
        <p className={st.indication}>
          Tes <b><Montant>{eur(c.encaisse)}</Montant></b> encaissés hors taxes
          {prelevement.statut !== 'refuse' && (
            <>&nbsp;: {pourcent(prelevement.valeur)} prélevés, {pourcent(c.depenses / c.encaisse)} dépensés,{' '}
              {pourcent(c.benefice / c.encaisse)} à toi</>
          )}
        </p>
        {!telephone && <p className={st.indication}>Touche une part pour voir ce qui la compose</p>}
      </div>
      <BarreRepartition
        parts={parts.map((p) => ({
          cle: p.cle, montant: p.montant ?? 0, teinte: p.teinte,
          libelle: `${nom(p.cle)}, ${eur(p.montant ?? 0)}`
        }))}
        libelle={resume}
        ouverte={ouverte}
        onOuvrir={(cle) => onOuvrir(cle as PartOuverte)}
      />
      <ul className={st.parts}>
        {parts.map((p) => (
          <li key={p.cle}>
            <button
              type="button"
              className={st.part}
              aria-expanded={ouverte === p.cle}
              aria-haspopup="dialog"
              onClick={() => onOuvrir(p.cle)}
            >
              <span className={st.partLibelle}>
                <i className={`${st.point} ${st[p.teinte]}`} aria-hidden="true" />{nom(p.cle)}
              </span>
              <span className={st.partMontant}>
                {telephone && <em>{p.sans ?? pourcent((p.montant ?? 0) / c.encaisse)}</em>}
                <b className={p.cle === 'benefice' ? st.reste : p.montant === null || (p.montant === 0 && p.sans !== null) ? st.vide : undefined}>
                  {p.montant === null ? '—' : <Montant>{eur(p.montant)}</Montant>}
                </b>
                {!telephone && <em>{p.sans ?? pourcent((p.montant ?? 0) / c.encaisse)}</em>}
                <span className={st.chevron} aria-hidden="true">›</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {telephone && (
        <div className={st.ligneTotal}>
          <span className={st.partLibelle}><i className={`${st.point} ${st.pointVide}`} aria-hidden="true" />Encaissé hors taxes</span>
          <b><Montant>{eur(c.encaisse)}</Montant></b>
        </div>
      )}
    </div>
  );
}
