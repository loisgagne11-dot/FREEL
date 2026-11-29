import { Suspense, useId, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import {
  type BeneficeNet, type BeneficeProjete, anneesDuBenefice, beneficeNetDeLAnnee, beneficeNetProjete, tauxDePrelevement
} from '../../state/selecteurs.analyse';
import { cfeDeLAnnee } from '../../state/selecteurs.analyse.detail';
import { tauxAbattement } from '../../domain/bareme/abattement';
import type { Mois, Resolution } from '../../domain/types';
import { BarreRepartition, type TeintePart } from '../components/BarreRepartition';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { eur } from '../format';
import { useTelephone } from '../useTelephone';
import { centaine, deMoisAMois, entier, jourEtMoisLong, pourcent } from './Activite.analyse.lecture';
import st from './Activite.analyse.module.css';

/**
 * Activité › Analyse — « Ce que tu gagnes vraiment » (lot 50), d'après la
 * maquette `direction/analyse.html`, version 2, validée le 29/11.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN CHIFFRE, PUIS CE QUI L'EXPLIQUE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le bénéfice net après impôt de l'année, et sa répartition : de quoi se
 * compose l'encaissé, part par part, chaque part ouvrant ce qui la compose
 * (décision 27). Puis le réalisé et l'encaissé mois par mois, le plafond, une
 * journée facturée, ce qu'il te faut, ce qu'on te doit, l'an passé, les
 * clients et les missions. Aucun chiffre n'est calculé ici : tout vient des
 * sélecteurs (`selecteurs.analyse*`, `plafondDeLAnnee`).
 *
 * Une seule commande : l'année, en tête du bénéfice. Elle gouverne le chiffre,
 * sa répartition et leurs détails ; le reste lit l'année en cours ou
 * aujourd'hui. Aucun bouton vert : tout s'y lit.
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
/** Le détail d'une part : au clic, jamais avant — on n'en ouvre qu'un, parfois aucun. */
const DetailDeLaPart = composantALaDemande(() => import('./Activite.analyse.detail').then((m) => m.DetailDeLaPart));

/** Les parts de l'encaissé, et le détail d'une journée facturée : ce qui s'ouvre dans le volet. */
export type PartOuverte = 'benefice' | 'cotisations' | 'formation' | 'impot' | 'cfe' | 'depenses' | 'journee';

const NOMS: Readonly<Record<PartOuverte, string>> = {
  benefice: 'Bénéfice net',
  cotisations: 'Cotisations sociales',
  formation: 'Formation professionnelle',
  impot: 'Impôt',
  cfe: 'CFE',
  depenses: 'Dépenses',
  journee: 'Une journée facturée'
};

/** Les cartes de l'onglet. `mois` est celui de l'application : seule la prévision du mois le lit. */
export function OngletAnalyse({ mois }: { readonly mois: Mois }) {
  const anneeCourante = Number(moisCourant().slice(0, 4));
  const [annee, setAnnee] = useState(anneeCourante);
  const [ouverte, setOuverte] = useState<PartOuverte | null>(null);
  const telephone = useTelephone();

  return (
    <div className={st.onglet}>
      <CarteBenefice
        annee={annee} onAnnee={setAnnee} ouverte={ouverte} onOuvrir={setOuverte} telephone={telephone}
      />

      <div className={st.rangee}>
        <Suspense fallback={null}><CarteMois telephone={telephone} /></Suspense>
        <Suspense fallback={null}><CartePlafond telephone={telephone} /></Suspense>
      </div>

      <Suspense fallback={null}>
        <Cartes telephone={telephone} mois={mois} onDetailJournee={() => setOuverte('journee')} />
      </Suspense>

      <Sheet
        ouvert={ouverte !== null}
        titre={ouverte === null ? '' : NOMS[ouverte]}
        sousTitre={ouverte === 'journee' ? 'au taux légal des mois qui viennent' : `${annee} · une part de ton encaissé`}
        variante={telephone ? 'volet' : 'panneau'}
        onFermer={() => setOuverte(null)}
      >
        {ouverte !== null && (
          <Suspense fallback={<p role="status" className={st.indication}>Chargement…</p>}>
            <DetailDeLaPart
              part={ouverte} annee={annee}
              titre={telephone ? { nom: NOMS[ouverte], lab: ouverte === 'journee' ? 'au taux légal des mois qui viennent' : `${annee} · une part de ton encaissé` } : null}
            />
          </Suspense>
        )}
      </Sheet>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Le bénéfice net après impôt, et sa répartition
   ───────────────────────────────────────────────────────────────────────── */

interface Part {
  readonly cle: Exclude<PartOuverte, 'journee'>;
  readonly montant: number | null;
  readonly teinte: TeintePart;
  /** Ce qui s'écrit à la place du pourcentage quand il n'y en a pas : « pas d'avis », « avant impôt ». */
  readonly sans: string | null;
}

/**
 * Le chiffre qui décide, et ce qu'il laisse : « Ce qui te reste de ce que tu
 * as encaissé hors taxes, une fois tout payé ». Le projeté au 31 décembre à
 * côté, par la même règle — l'année en cours seulement : une année close n'a
 * plus rien à projeter.
 */
function CarteBenefice(
  { annee, onAnnee, ouverte, onOuvrir, telephone }: {
    readonly annee: number;
    readonly onAnnee: (a: number) => void;
    readonly ouverte: PartOuverte | null;
    readonly onOuvrir: (p: PartOuverte) => void;
    readonly telephone: boolean;
  }
) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const aujourdhui = dateDuJour();
  const anneeCourante = Number(aujourdhui.slice(0, 4));
  const b = useMemo(() => beneficeNetDeLAnnee(faits, annee), [faits, annee]);
  const projete = useMemo(
    () => (annee === anneeCourante ? beneficeNetProjete(faits) : null), [faits, annee, anneeCourante]
  );
  const annees = useMemo(() => anneesDuBenefice(faits), [faits]);
  const cfe = useMemo(() => cfeDeLAnnee(faits, annee), [faits, annee]);
  const abattement = tauxAbattement(`${annee}-01` as Mois, faits.entreprise.typeActivite);
  const avantImpot = b.statut !== 'refuse' && b.valeur.composition.impot === null;

  const periode = annee === anneeCourante
    ? `${annee}, au ${jourEtMoisLong(aujourdhui, aujourdhui)}`
    : b.statut === 'refuse' ? String(annee) : `${annee}, ${deMoisAMois(b.valeur.du, b.valeur.au)}`;

  return (
    <section className={`${st.carte} ${st.heros}`} aria-labelledby={`${id}-titre`}>
      <div className={st.enteteHeros}>
        <p className={st.titreHeros}>
          <span className={st.lab} id={`${id}-titre`}>
            {avantImpot ? 'Bénéfice net avant impôt' : 'Bénéfice net après impôt'}
          </span>
          {/* Au téléphone, l'année au-dessus du chiffre suffit (maquette) : la
              date du jour poussait la commande d'année sur une seconde ligne. */}
          {(!telephone || annee !== anneeCourante) && <span className={st.indication}>{periode}</span>}
        </p>
        {annees.length > 1 && (
          <div className={st.segment} role="group" aria-label="Année du bénéfice et de sa répartition">
            {annees.map((a) => (
              <button key={a} type="button" className={st.option} aria-pressed={a === annee} onClick={() => onAnnee(a)}>
                {a}
              </button>
            ))}
          </div>
        )}
      </div>

      {b.statut === 'refuse'
        ? <p className={st.indication}>{b.motif}</p>
        : (
          <>
            <div className={st.herosCorps}>
              <div className={st.herosGauche}>
                <div>
                  <p className={`${st.grand} ${avantImpot ? st.grandAvant : ''}`}>
                    <Montant>{entier(b.valeur.composition.benefice)}<small>€</small></Montant>
                  </p>
                  <p className={st.soit}>
                    soit <b><Montant>{eur(b.valeur.composition.benefice / b.valeur.mois)}</Montant></b> par mois,{' '}
                    {deMoisAMois(b.valeur.du, b.valeur.au)}
                  </p>
                </div>
                <p className={`${st.indication} ${st.definition}`}>
                  {telephone
                    ? <>Ce qui te reste de ce que tu as encaissé hors taxes, tout payé. Pas le bénéfice de ta
                      déclaration{abattement.statut === 'refuse' ? '' : <>, qui retire un abattement de {pourcentEntier(abattement.valeur)}</>}.</>
                    : <>Ce qui te reste de ce que tu as encaissé hors taxes, une fois payés tes cotisations, ta
                      formation, ton impôt, ta CFE et tes dépenses. Pas le bénéfice de ta déclaration de
                      revenus&nbsp;: celui-là retire un abattement forfaitaire
                      {abattement.statut === 'refuse' ? '' : <> de {pourcentEntier(abattement.valeur)}</>}, pas tes
                      vraies charges.</>}
                  {avantImpot && b.valeur.avantImpot !== null && (
                    <> <strong>◇ Avant impôt&nbsp;:</strong> {b.valeur.avantImpot}</>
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

/** Le projeté au 31 décembre, au bureau : l'encadré vert de la maquette (`e-aside`). */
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
                soit <Montant>{eur(p.valeur.composition.benefice / p.valeur.mois)}</Montant> par mois. La même
                règle, sur les <Montant>{eur(p.valeur.composition.encaisse)}</Montant> encaissés d’ici là&nbsp;:
                tes factures envoyées et ton planning signé en plus
                {p.valeur.avantImpot !== null && ', avant impôt'}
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

/** Le même projeté au téléphone, en deux valeurs côte à côte (`an-duo`). */
function Duo({ p }: { readonly p: Resolution<BeneficeProjete> }) {
  if (p.statut === 'refuse') return null;
  const v = p.valeur;
  return (
    <div className={st.duo}>
      <div>
        <p className={st.lab}>Projeté, 31 déc.</p>
        <p className={st.duoValeur}><Montant>≈&nbsp;{eur(centaine(v.composition.benefice))}</Montant></p>
        <p className={st.duoNote}>même règle{v.cfeSansAvis ? ', sans la CFE' : ''}</p>
      </div>
      <div>
        <p className={st.lab}>Par mois</p>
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
  const parts: readonly Part[] = [
    { cle: 'benefice', montant: c.benefice, teinte: 'vert', sans: null },
    { cle: 'cotisations', montant: c.cotisations, teinte: 'urssaf', sans: null },
    { cle: 'formation', montant: c.formation, teinte: 'urssaf', sans: null },
    { cle: 'impot', montant: c.impot, teinte: 'impot', sans: c.impot === null ? 'avant impôt' : null },
    { cle: 'cfe', montant: c.cfe, teinte: 'cfe', sans: c.cfe > 0 ? null : cfeDue ? 'pas d’avis' : 'exonérée' },
    { cle: 'depenses', montant: c.depenses, teinte: 'retrait', sans: null }
  ];
  const resume = `Répartition des ${eur(c.encaisse)} encaissés : `
    + parts.map((p) => `${NOMS[p.cle].toLowerCase()} ${p.montant === null ? 'non calculé' : eur(p.montant)}`).join(', ');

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
          libelle: `${NOMS[p.cle]}, ${eur(p.montant ?? 0)}`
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
                <i className={`${st.point} ${st[p.teinte]}`} aria-hidden="true" />{NOMS[p.cle]}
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
