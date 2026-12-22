import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import {
  type LigneDesAnnees, type Synthese as ModeleSynthese, porteLeLosange, synthese
} from '../../state/selecteurs.synthese';
import type { Mois, Resolution } from '../../domain/types';
import { AvecInfo } from '../components/Intitule';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Onglets } from '../components/Onglets';
import { dateLongue, eur, formaterJours, moisTexte } from '../format';
import { useTelephone } from '../useTelephone';
import { centaine } from './Activite.analyse.lecture';
import { imprimerEnCalme } from './Synthese.impression';
import { initiale, jourEtMois, majuscule, milliers, moisEtAnnee, nomDuMois, pct } from './Synthese.mots';
import { Ligne, Partie } from './Synthese.part';
import st from './Synthese.module.css';

/**
 * « Ton activité » : le chiffre d'affaires ou le bénéfice mois par mois, les
 * années en regard, puis quatre sujets repliables et la prochaine déclaration.
 *
 * Aucun nombre n'est calculé ici : tout vient de `selecteurs.synthese`. Une
 * hypothèse porte ◇, un projeté ≈, un refus se dit avec son motif — jamais un
 * zéro à sa place.
 */
export function SyntheseActivite() {
  const faits = useFaits((e) => e.faits);
  const s = useMemo(() => synthese(faits), [faits]);
  const telephone = useTelephone();
  useEffect(() => imprimerEnCalme(), []);
  return (
    <div className={st.deux}>
      <div className={st.colonne1}>
        <CarteGraphe s={s} telephone={telephone} />
        {!telephone && <section className={st.carte}><TableauDesAnnees s={s} /></section>}
      </div>
      <section className={`${st.carte} ${st.parties}`} aria-label="Le détail de ton activité">
        <PartieCarnet s={s} ouverte={!telephone} />
        <PartieTresorerie s={s} ouverte={!telephone} />
        <PartieClients s={s} ouverte={!telephone} />
        <PartiePlafond s={s} ouverte={!telephone} />
        <PartieDeclaration s={s} ouverte={!telephone} />
        {telephone && <PartieAnnees s={s} />}
      </section>
    </div>
  );
}

function Estime() {
  return <span className={st.estime}>◇ Estimé</span>;
}

function Motif({ children }: { readonly children: ReactNode }) {
  return <p className={st.motif}>{children}</p>;
}

/* ---------- le graphe ---------- */

type Lecture = 'ca' | 'benefice' | 'cumul';

/**
 * Au bureau, deux bascules : ce qu'on lit, puis par mois ou cumulé. Au
 * téléphone, une seule à trois positions : deux rangées de boutons auraient
 * repoussé le graphe sous le pli.
 */
function CarteGraphe({ s, telephone }: { readonly s: ModeleSynthese; readonly telephone: boolean }) {
  const [lecture, setLecture] = useState<Lecture>('ca');
  const id = useId();
  const benefice = lecture === 'benefice';
  return (
    <section className={st.carte}>
      <div className={st.enTeteGraphe}>
        {benefice ? <TeteBenefice s={s} /> : <TeteCa s={s} />}
        <div className={st.bascules}>
          {telephone ? (
            <Onglets
              idGroupe={id} libelle="Ce que montre le graphe" segmente actif={lecture} onChange={setLecture}
              onglets={[{ id: 'ca', libelle: 'CA' }, { id: 'benefice', libelle: 'Bénéfice' }, { id: 'cumul', libelle: 'Cumul' }]}
            />
          ) : (
            <>
              <Onglets
                idGroupe={id} libelle="Ce que montre le graphe" segmente actif={benefice ? 'benefice' : 'ca'} onChange={setLecture}
                onglets={[{ id: 'ca', libelle: 'Chiffre d’affaires' }, { id: 'benefice', libelle: 'Bénéfice' }]}
              />
              {!benefice && (
                <div className={st.segment} role="group" aria-label="Par mois ou cumulé">
                  <button type="button" aria-pressed={lecture === 'ca'} onClick={() => setLecture('ca')}>Par mois</button>
                  <button type="button" aria-pressed={lecture === 'cumul'} onClick={() => setLecture('cumul')}>Cumulé</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {(() => {
        const onglet = telephone || lecture !== 'cumul' ? lecture : 'ca';
        return (
          <div role="tabpanel" id={`${id}-panneau-${onglet}`} aria-labelledby={`${id}-${onglet}`}>
            {lecture === 'cumul' ? <Cumul s={s} /> : <BarresParMois key={lecture} s={s} benefice={benefice} telephone={telephone} />}
          </div>
        );
      })()}
    </section>
  );
}

function TeteCa({ s }: { readonly s: ModeleSynthese }) {
  const p = s.projete;
  return (
    <div>
      <h2 className={st.lab}>Chiffre d’affaires encaissé en {s.annee}, hors taxes</h2>
      <p className={st.gros}><Montant>{eur(s.caADate)}</Montant></p>
      {p.statut === 'refuse' ? <Motif>{p.motif}</Motif>
        : <p className={st.suite}><b>≈&nbsp;<Montant>{eur(p.valeur.composition.encaisse)}</Montant></b> au 31 décembre</p>}
    </div>
  );
}

/* « Après impôt » en tête, l'avant-impôt dessous (décision 39). Sans impôt
   calculable, le titre dit « avant impôt » : il nomme le nombre affiché. */
function TeteBenefice({ s }: { readonly s: ModeleSynthese }) {
  const r = s.resteADate;
  if (r.statut === 'refuse') return <div><h2 className={st.lab}>Bénéfice après impôt</h2><Motif>{r.motif}</Motif></div>;
  const c = r.valeur.composition;
  const apres = r.valeur.avantImpot === null;
  return (
    <div>
      <h2 className={st.lab}>Bénéfice {apres ? 'après' : 'avant'} impôt, au {jourEtMois(s.aujourdhui)}</h2>
      <p className={st.gros}><Montant>{eur(c.benefice)}</Montant></p>
      <p className={st.suite}>
        {apres && <><b><Montant>{eur(c.beneficeAvantImpot)}</Montant></b> avant impôt</>}
        {s.projete.statut !== 'refuse' && (
          <>{apres && ' · '}<b>≈&nbsp;<Montant>{eur(centaine(s.projete.valeur.composition.benefice))}</Montant></b> au 31 décembre</>
        )}
        {r.statut === 'hypothese' && apres && <> <Estime /> <Info libelle="Ce qui est estimé">{r.source}</Info></>}
      </p>
      {r.valeur.avantImpot !== null && <Motif>{r.valeur.avantImpot}</Motif>}
    </div>
  );
}

interface Barre { readonly mois: Mois; readonly valeur: number; readonly attendu: number; readonly avant: number | null }

function BarresParMois({ s, benefice, telephone }: { readonly s: ModeleSynthese; readonly benefice: boolean; readonly telephone: boolean }) {
  const [choisi, setChoisi] = useState<Mois | null>(null);
  const barres: readonly Barre[] = benefice
    ? s.moisReels.flatMap((m) => (m.resultat.statut === 'refuse' ? [] : [{
      mois: m.mois, valeur: m.resultat.valeur.composition.benefice, attendu: 0,
      avant: m.resultat.valeur.composition.impot === null ? null : m.resultat.valeur.composition.beneficeAvantImpot
    }]))
    : s.caParMois.map((m) => ({ mois: m.mois, valeur: m.encaisse, attendu: m.attendu, avant: null }));
  if (barres.length === 0) return <Motif>Pas encore un mois entier d’activité.</Motif>;
  const plus = Math.max(1, ...barres.map((b) => b.valeur + b.attendu));
  const moyenne = benefice && s.moyenneReelle.statut !== 'refuse' ? s.moyenneReelle.valeur.parMois : null;
  const annees = [...new Set(barres.map((b) => b.mois.slice(0, 4)))];
  const lu = barres.find((b) => b.mois === choisi);
  const bas = barres.reduce((a, b) => (b.valeur < a.valeur ? b : a));
  const attendu = barres.reduce((t, b) => t + b.attendu, 0);
  return (
    <div className={telephone ? st.serre : undefined}>
      <div className={`${st.barres} ${choisi === null ? '' : st.choix}`} role="group" aria-label={benefice ? 'Bénéfice de chaque mois entier' : 'Chiffre d’affaires de chaque mois : encaissé, puis attendu'}>
        {barres.map((b, i) => (
          <button
            key={b.mois} type="button" aria-pressed={b.mois === choisi}
            className={`${st.barre} ${i > 0 && b.mois.endsWith('-01') ? st.nouvelleAnnee : ''} ${b.mois.startsWith(String(s.annee)) ? '' : st.passee}`}
            aria-label={`${moisEtAnnee(b.mois)}, ${eur(b.valeur + b.attendu)}`}
            onClick={() => setChoisi(b.mois === choisi ? null : b.mois)}
          >
            <em aria-hidden="true"><Montant>{milliers(b.valeur + b.attendu)}</Montant></em>
            {b.attendu > 0 && <i className={st.attendu} style={{ height: `${(b.attendu / plus) * 80}%` }} />}
            {b.valeur > 0 && <i className={b.attendu > 0 ? st.dessous : undefined} style={{ height: `${(b.valeur / plus) * 80}%` }} />}
          </button>
        ))}
        {moyenne !== null && moyenne > 0 && <span className={st.moyenne} style={{ bottom: `${(moyenne / plus) * 80}%` }} aria-hidden="true" />}
      </div>
      <div className={st.axe} data-axe="" aria-hidden="true">
        {barres.map((b, i) => <span key={b.mois} className={i > 0 && b.mois.endsWith('-01') ? st.nouvelleAnnee : undefined}>{initiale(b.mois)}</span>)}
      </div>
      <div className={st.annees} data-axe="" aria-hidden="true">
        {annees.map((a) => <span key={a} style={{ flexGrow: barres.filter((b) => b.mois.startsWith(a)).length }}>{a}</span>)}
      </div>
      <p className={st.dit} aria-live="polite">
        {lu !== undefined ? <DitDuMois barre={lu} benefice={benefice} />
          : benefice ? (
            <>
              En k€. {moyenne !== null && <>Tirets&nbsp;: la moyenne, <b><Montant>{eur(moyenne)}</Montant></b> par mois. </>}
              Le plus bas&nbsp;: {moisEtAnnee(bas.mois)}, <Montant>{eur(bas.valeur)}</Montant>.
            </>
          ) : <>En k€.{attendu > 0 && <> Hachuré&nbsp;: <b><Montant>{eur(attendu)}</Montant></b> attendus, factures envoyées et planning signé.</>}</>}
      </p>
    </div>
  );
}

function DitDuMois({ barre: b, benefice }: { readonly barre: Barre; readonly benefice: boolean }) {
  return (
    <>
      <b>{majuscule(moisEtAnnee(b.mois))}</b>&nbsp;:{' '}
      {benefice
        ? <><b><Montant>{eur(b.valeur)}</Montant></b> {b.avant === null ? 'avant impôt' : <>après impôt, <Montant>{eur(b.avant)}</Montant> avant</>}</>
        : <><b><Montant>{eur(b.valeur)}</Montant></b> encaissés{b.attendu > 0 && <>, <b><Montant>{eur(b.attendu)}</Montant></b> attendus</>}</>}
    </>
  );
}

/** Les points d'une courbe cumulée, sur un cadre de 300 × 120. */
function points(valeurs: readonly number[], plus: number, debut = 0, dejaLa = 0): string {
  let cumul = dejaLa;
  return valeurs.map((v, i) => {
    cumul += v;
    return `${((i + debut) * 300) / 11},${118 - (cumul / plus) * 110}`;
  }).join(' ');
}

function Cumul({ s }: { readonly s: ModeleSynthese }) {
  const cette = s.caParMois.filter((m) => m.mois.startsWith(String(s.annee)));
  const debut = Number(cette[0]?.mois.slice(5, 7) ?? '1') - 1;
  const faits = cette.filter((m) => m.mois <= s.moisCourant);
  const total = (l: readonly number[]): number => l.reduce((t, v) => t + v, 0);
  const encaisse = total(faits.map((m) => m.encaisse));
  const attendus = cette.filter((m) => m.mois >= s.moisCourant);
  const plus = Math.max(1, encaisse + total(attendus.map((m) => m.attendu)), total(s.anPasseParMois));
  const c = s.comparaison;
  const dernier = debut + faits.length - 1;
  return (
    <>
      <svg className={st.courbe} viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true">
        {s.anPasseParMois.length > 0 && <polyline className={st.courbePassee} points={points(s.anPasseParMois, plus)} />}
        <polyline className={st.courbeCourante} points={points(faits.map((m) => m.encaisse), plus, debut)} />
        {total(attendus.map((m) => m.attendu)) > 0 && (
          <polyline className={st.courbeAttendue} points={points([0, ...attendus.slice(attendus[0]?.attendu === 0 ? 1 : 0).map((m) => m.attendu)], plus, attendus[0]?.attendu === 0 ? dernier : dernier - 1, encaisse)} />
        )}
      </svg>
      <p className={st.legende}>
        <span><i className={st.traitPlein} />{s.annee}</span>
        {s.anPasseParMois.length > 0 && <span><i className={st.traitPasse} />{s.annee - 1}</span>}
        <span><i className={st.traitAttendu} />attendu</span>
      </p>
      {c.statut === 'refuse' ? <Motif>{c.motif}</Motif> : (
        <p className={st.dit}>
          Au {jourEtMois(s.aujourdhui)}&nbsp;: <b><Montant>{eur(c.valeur.cetteAnnee.encaisse)}</Montant></b>, contre{' '}
          <b><Montant>{eur(c.valeur.anPasse.encaisse)}</Montant></b> à la même date en {s.annee - 1}
          {s.progression !== null && <>, soit {s.progression >= 0 ? '+' : '−'}&nbsp;{pct(Math.abs(s.progression))}</>}
          {c.valeur.anPasse.debutActivite !== null && <>, commencée le {jourEtMois(c.valeur.anPasse.debutActivite)}</>}.
        </p>
      )}
    </>
  );
}

/* ---------- année par année ---------- */

function libelleDeLaLigne(l: LigneDesAnnees, s: ModeleSynthese): readonly [string, string] {
  switch (l.nature) {
    case 'projete': return [String(l.annee), 'estimée au 31 décembre'];
    case 'en_cours': return [String(l.annee), `au ${jourEtMois(s.aujourdhui)}`];
    case 'close': return [String(l.annee), l.creation && l.resultat.statut !== 'refuse' ? `création, ${l.resultat.valeur.mois} mois` : ''];
    case 'vision': return l.creation ? ['Depuis la création', s.debutActivite === null ? '' : `le ${dateLongue(s.debutActivite)}`] : [`Depuis ${l.annee}`, ''];
    default: { const jamais: never = l.nature; return jamais; }
  }
}

/** Les cinq valeurs d'une année, `null` quand elle ne se calcule pas. */
function valeursDe(l: LigneDesAnnees): readonly (number | null)[] {
  if (l.resultat.statut === 'refuse') return [];
  const c = l.resultat.valeur.composition;
  /* Un bénéfice projeté s'arrondit à la centaine, comme au Pilote et dans
     l'Analyse (lot 78) : « ≈ 48 538 € » ici, « ≈ 48 500 € » là, pour le même
     calcul, laissaient croire à deux projections. */
  const net = (v: number): number => (l.nature === 'projete' ? centaine(v) : v);
  const lire = <T,>(r: Resolution<T>, f: (v: T) => number): number | null => (r.statut === 'refuse' ? null : f(r.valeur));
  return [
    c.encaisse, net(c.beneficeAvantImpot), c.impot === null ? null : net(c.benefice),
    // Sans impôt calculable, l'après-impôt et son « par mois » se taisent ensemble.
    c.impot === null ? null : lire(l.parMois, (v) => net(v.parMois)), lire(l.imposable, (v) => v)
  ];
}

const COLONNES = ['CA encaissé HT', 'Bénéfice avant impôt', 'Bénéfice après impôt', 'Après impôt, par mois', 'Revenu imposable'];

const aideDesAnnees = (s: ModeleSynthese): ReactNode => (
  <>
    Par mois&nbsp;: après impôt, sur les seuls mois entiers
    {s.parMoisAnnee.statut !== 'refuse' && <> ({nomDuMois(s.parMoisAnnee.valeur.benefice.du)} à {nomDuMois(s.parMoisAnnee.valeur.benefice.au)} pour {s.annee})</>}.
    Revenu imposable&nbsp;: le chiffre d’affaires après l’abattement du régime micro, ce que porte ton avis d’imposition.
    {s.annees.some((l) => porteLeLosange(l.parMois)) && <> L’impôt est estimé au barème de chaque année.</>}
  </>
);

function Valeur({ v, l }: { readonly v: number | null; readonly l: LigneDesAnnees }) {
  // Espace fine insécable : le « ≈ » colle à son montant.
  return v === null ? <>—</> : <>{l.nature === 'projete' && '≈\u202f'}<Montant>{eur(v)}</Montant></>;
}

function TableauDesAnnees({ s }: { readonly s: ModeleSynthese }) {
  return (
    <>
      <AvecInfo libelle="Comment lire ce tableau" info={aideDesAnnees(s)}><h2 className={st.titreCarte}>Année par année</h2></AvecInfo>
      <table className={st.table}>
        <thead><tr><th scope="col">Période</th>{COLONNES.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>
          {s.annees.map((l) => {
            const [annee, precision] = libelleDeLaLigne(l, s);
            const vs = valeursDe(l);
            return (
              <tr key={`${l.nature}-${l.annee}`} className={l.nature === 'projete' ? st.projete : undefined}>
                <th scope="row">{annee}{precision !== '' && <>{' '}<small>{precision}</small></>}</th>
                {l.resultat.statut === 'refuse' ? <td colSpan={5} className={st.motifCellule}>{l.resultat.motif}</td>
                  : vs.map((v, i) => <td key={COLONNES[i]}><Valeur v={v} l={l} /></td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

function PartieAnnees({ s }: { readonly s: ModeleSynthese }) {
  const id = useId();
  const cle = (l: LigneDesAnnees): string => `${l.nature}-${l.annee}`;
  const [choisie, setChoisie] = useState(`en_cours-${s.annee}`);
  const l = s.annees.find((x) => cle(x) === choisie) ?? s.annees[0];
  const total = s.annees.find((x) => x.nature === 'vision') ?? s.annees.find((x) => x.nature === 'en_cours');
  if (l === undefined || total === undefined) return null;
  const vs = valeursDe(l);
  const [annee, precision] = libelleDeLaLigne(l, s);
  const court = (x: LigneDesAnnees): string => (x.nature === 'projete' ? '≈ 31 déc.' : x.nature === 'vision' ? 'Total' : String(x.annee));
  return (
    <Partie
      titre="Année par année" ouverte={false}
      montant={<Montant>{eur(valeursDe(total)[0] ?? 0)}</Montant>}
      sous={total.nature === 'vision' && total.creation ? 'CA encaissé depuis la création' : `CA encaissé depuis ${total.annee}`}
    >
      <Onglets idGroupe={id} libelle="Période lue" segmente actif={cle(l)} onChange={setChoisie} onglets={s.annees.map((x) => ({ id: cle(x), libelle: court(x) }))} />
      <div role="tabpanel" id={`${id}-panneau-${cle(l)}`} aria-labelledby={`${id}-${cle(l)}`}>
        <p className={st.p}><b>{annee}</b> {precision} <Info libelle="Comment lire ces montants">{aideDesAnnees(s)}</Info></p>
        {l.resultat.statut === 'refuse' ? <Motif>{l.resultat.motif}</Motif>
          : COLONNES.map((c, i) => <Ligne key={c} libelle={c}><Valeur v={vs[i] ?? null} l={l} /></Ligne>)}
      </div>
    </Partie>
  );
}

/* ---------- les parties ---------- */

function PartieCarnet({ s, ouverte }: { readonly s: ModeleSynthese; readonly ouverte: boolean }) {
  const p = s.planning;
  const v = s.visibilite;
  return (
    <Partie
      titre="Carnet de commandes" ouverte={ouverte} montant={<Montant>{eur(p.montant)}</Montant>}
      sous={p.jusquA === null ? 'Aucun jour au planning' : `${formaterJours(p.jours)} jours au planning, jusqu’en ${moisEtAnnee(p.jusquA)}`}
    >
      {s.missions.length === 0 && <Motif>Aucune mission en cours.</Motif>}
      {s.missions.map((m) => (
        <div key={`${m.client}-${m.depuis ?? ''}`} className={st.bloc}>
          <Ligne libelle={m.client}>{m.fin === null ? 'sans date de fin' : `jusqu’au ${dateLongue(m.fin)}`}</Ligne>
          {m.depuis !== null && <Ligne libelle="Depuis le">{dateLongue(m.depuis)}</Ligne>}
          <Ligne libelle="Par jour"><Montant>{eur(m.tjm)}</Montant> HT</Ligne>
          {m.prochainTarif !== null && <Ligne libelle={`Dès le ${dateLongue(m.prochainTarif.depuis)}`}><Montant>{eur(m.prochainTarif.tjm)}</Montant> HT</Ligne>}
        </div>
      ))}
      {s.missions.length > 1 && v.type === 'date' && <Ligne libelle="Couvert jusqu’au">{dateLongue(v.date)}</Ligne>}
      {s.carnet.sansTarif.length > 0 && <p className={st.p}>Sans tarif, leurs jours comptent mais pas leurs euros&nbsp;: {s.carnet.sansTarif.join(', ')}.</p>}
    </Partie>
  );
}

function PartieTresorerie({ s, ouverte }: { readonly s: ModeleSynthese; readonly ouverte: boolean }) {
  return (
    <Partie
      titre="Trésorerie disponible" ouverte={ouverte} montant={<Montant>{eur(s.disponible)}</Montant>}
      sous={s.autonomie === null ? 'Ce qui est dû en est retiré' : `Tu peux te verser ${moisTexte(s.autonomie)} de ton besoin`}
    >
      <Ligne libelle="Sur ton compte pro"><Montant>{eur(s.solde)}</Montant></Ligne>
      <Ligne libelle="Charges dues : URSSAF, TVA, impôt, CFE"><Montant>{eur(-s.dues)}</Montant></Ligne>
      <Ligne libelle="Tenable chaque mois">{s.tenable.statut === 'refuse' ? '—' : <Montant>{eur(s.tenable.valeur)}</Montant>}</Ligne>
      {s.tenable.statut === 'refuse' && <Motif>{s.tenable.motif}</Motif>}
    </Partie>
  );
}

/** Les clients nommés dans la partie ; au-delà, ils se regroupent sans disparaître du total. */
const CLIENTS_NOMMES = 3;

function PartieClients({ s, ouverte }: { readonly s: ModeleSynthese; readonly ouverte: boolean }) {
  const aEncaisser = s.creances.reduce((t, c) => t + c.montant, 0);
  const enRetard = s.creances.filter((c) => c.anciennete !== 'non_echue').reduce((t, c) => t + c.montant, 0);
  const nommes = s.clients.slice(0, CLIENTS_NOMMES);
  const autres = s.clients.slice(CLIENTS_NOMMES);
  return (
    <Partie
      titre="Clients" ouverte={ouverte} montant={<Montant>{eur(aEncaisser)}</Montant>}
      sous={enRetard > 0 ? <>à encaisser, dont <Montant>{eur(enRetard)}</Montant> en retard</> : 'à encaisser, aucun retard'}
    >
      {s.clients.length === 0 ? <Motif>Aucun encaissement cette année.</Motif> : (
        <>
          <div className={st.parts} aria-hidden="true">{s.clients.map((c) => <i key={c.nom} style={{ flexGrow: Math.max(0, c.part) }} />)}</div>
          {nommes.map((c) => <Ligne key={c.nom} libelle={`${c.nom}, ${pct(c.part)}`}><Montant>{eur(c.montant)}</Montant></Ligne>)}
          {autres.length > 0 && (
            <Ligne libelle={`${autres.length} autre${autres.length > 1 ? 's' : ''}, ${pct(autres.reduce((t, c) => t + c.part, 0))}`}>
              <Montant>{eur(autres.reduce((t, c) => t + c.montant, 0))}</Montant>
            </Ligne>
          )}
        </>
      )}
      <Ligne libelle="Ils te paient en">{s.delaiMedian === null ? 'pas encore mesuré' : `${s.delaiMedian} jours`}</Ligne>
      {(s.clients[0]?.part ?? 0) > 0.5 && s.clients.length > 1 && (
        <p className={st.p}>Un client pèse plus de la moitié <Info libelle="Pourquoi le dire">Au-delà de la moitié du chiffre d’affaires avec un seul client, une banque pose la question.</Info></p>
      )}
    </Partie>
  );
}

/**
 * La TVA une fois la franchise dépassée : depuis quand elle est due, ou à
 * compter de quand. `null` sous la franchise — la jauge dit alors la marge.
 */
function phraseDeTva(tva: ModeleSynthese['tva']): string | null {
  if (tva.statut === 'refuse' || tva.valeur.cas === 'sous_franchise') return null;
  return `${tva.valeur.cas === 'perte_franchise' ? 'due à compter du' : 'due depuis le'} ${dateLongue(tva.valeur.depuisLe)}`;
}

function Jauge({ part, projetee }: { readonly part: number; readonly projetee: number }) {
  const large = (v: number): string => `${Math.min(100, Math.max(0, v * 100))}%`;
  return <div className={st.jauge} aria-hidden="true"><i className={st.jaugeProjetee} style={{ width: large(projetee) }} /><i style={{ width: large(part) }} /></div>;
}

function PartiePlafond({ s, ouverte }: { readonly s: ModeleSynthese; readonly ouverte: boolean }) {
  const plafond = s.seuils.find((l) => l.nom === 'plafond');
  const franchise = s.seuils.find((l) => l.nom === 'franchise');
  const tvaDue = phraseDeTva(s.tva);
  if (plafond === undefined) return null;
  const projete = s.projeteSeuils / plafond.seuil;
  return (
    <Partie
      titre="Plafond micro" ouverte={ouverte} montant={pct(plafond.encaisse / plafond.seuil)}
      sous={`≈ ${pct(projete)} au 31 décembre, ${projete > 1 ? 'dépassement prévu' : 'sans dépassement'}`}
    >
      <Jauge part={plafond.encaisse / plafond.seuil} projetee={projete} />
      <Ligne libelle={<>Encaissé, sur <Montant>{eur(plafond.seuil)}</Montant></>}><Montant>{eur(plafond.encaisse)}</Montant></Ligne>
      {/* Passé la franchise, une jauge pleine à « 193 % » ne mesure plus rien
          (audit du 19/12) : la date à laquelle la TVA est due la remplace. */}
      {tvaDue !== null ? <Ligne libelle="TVA">{tvaDue}</Ligne> : franchise !== undefined && (
        <>
          <Ligne libelle={<>Franchise de TVA, sur <Montant>{eur(franchise.seuil)}</Montant></>}>{pct(franchise.encaisse / franchise.seuil)}</Ligne>
          <Jauge part={franchise.encaisse / franchise.seuil} projetee={s.projeteSeuils / franchise.seuil} />
        </>
      )}
    </Partie>
  );
}

/*
 * La prochaine déclaration, absente de la planche et remise par le contrôle des
 * pertes demandé avec la validation (22/12). Une date passée se dit « en
 * retard » : la carte d'avant affichait « avant le 31 octobre » en décembre,
 * comme si l'échéance était devant.
 */
function PartieDeclaration({ s, ouverte }: { readonly s: ModeleSynthese; readonly ouverte: boolean }) {
  const o = s.prochaineDeclaration;
  const m = o?.montant ?? null;
  const limite = o?.declaration?.limite;
  const retard = o?.declaration?.etat === 'en_retard';
  const date = limite !== undefined && limite.statut !== 'refuse' ? jourEtMois(limite.valeur) : null;
  const etat = s.declarations === null ? null
    : s.declarations.statut === 'a_jour' ? 'à jour' : `${s.declarations.nombre} en retard`;
  return (
    <Partie
      titre="Prochaine déclaration" ouverte={ouverte}
      montant={m === null || m.statut === 'refuse' ? '—' : <>{m.statut === 'hypothese' && '≈\u202f'}<Montant>{eur(m.valeur)}</Montant></>}
      sous={o === null ? `Rien à déclarer d’ici fin ${s.annee + 1}`
        : date === null ? 'date à préciser'
          : retard ? <span className={st.retard}>en retard depuis le {date}</span> : `avant le ${date}`}
    >
      {o !== null && <Ligne libelle={o.libelle}>{o.assiette !== undefined && <>sur <Montant>{eur(o.assiette)}</Montant></>}</Ligne>}
      {m !== null && m.statut === 'refuse' && <Motif>{m.motif}</Motif>}
      {limite !== undefined && limite.statut === 'refuse' && <Motif>{limite.motif}</Motif>}
      <SansDate liste={s.declarationsSansDate} />
      {/* « À jour » se tait quand un dossier s'abstient : aucune ligne. */}
      {etat !== null && <Ligne libelle="Déclarations">{etat}</Ligne>}
      <a className={st.lien} href="#/obligations">Ouvrir Obligations</a>
    </Partie>
  );
}

/** Les déclarations dont le jour manque : elles ne sont pas « la prochaine », mais les taire laisserait croire qu'il n'y a rien d'autre. */
function SansDate({ liste }: { readonly liste: ModeleSynthese['declarationsSansDate'] }) {
  const [premiere] = liste;
  if (premiere === undefined) return null;
  const m = premiere.montant;
  const autres = liste.length - 1;
  return (
    <p className={st.p}>
      Date à préciser&nbsp;: {premiere.libelle}
      {m !== null && m.statut !== 'refuse' && <> ({m.statut === 'hypothese' && '≈\u202f'}<Montant>{eur(m.valeur)}</Montant>)</>}
      {autres > 0 && <>, et {autres} autre{autres > 1 ? 's' : ''}</>}
    </p>
  );
}
