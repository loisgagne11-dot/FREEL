import { type KeyboardEvent, type PointerEvent, type ReactNode, useId, useMemo, useRef, useState } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits, Mission } from '../../state/schema';
import {
  type BaseDeLaSuite, type MoisDuCompte, type PointLePlusBas, type Relais, type Scenario, SANS_SCENARIO,
  CLES_PARTS, NOM_PART, apresUnPas, baseDeLaSuite, dernierMoisTravaille, faitsDuScenario, jourApresJour, moisConnus, moisPrevus, pointLePlusBas,
  premiereAnnee, relais
} from '../../state/selecteurs.moisParMois';
import { arrondis } from '../../state/selecteurs.mouvementsDuMois';
import { finDuMoisISO } from '../../state/selecteurs.pipeline';
import { decalerMois } from '../../domain/calculs/periode';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { useTelephone } from '../useTelephone';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { enK } from './Activite.analyse.pieces';
import { Phrase, Titre, deMois, leJour } from './Pilote.pieces';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import { Bloc, Motifs, estPrevu, hauteursDe, partsEmpilees, provisionsDe, useMotif } from './Tresorerie.barres';
import { DetailDuMois, type Sujet } from './Tresorerie.mois.detail';
import { ChoixAnnee, Euro, TEINTE } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

/** Vert, orange sous la sécurité, rouge sous zéro — un mois à venir seulement : le passé ne se rattrape pas. */
const tonDe = (m: MoisDuCompte, securite: number): 'green' | 'amber' | 'red' =>
  (!estPrevu(m) ? 'green' : m.aToi < 0 ? 'red' : m.aToi < securite ? 'amber' : 'green');

/**
 * « Mois par mois » : ce qu'il y a sur ton compte à la fin de chaque mois d'une
 * année, la trésorerie nette en bas, les provisions au-dessus. Le mois choisi se
 * détaille à côté, et une rangée dit ce que la suite implique : le jour le plus
 * bas, le temps pour retrouver une mission, et les deux réglages qui les bougent.
 */
export function CarteMois({ faits, base: baseReelle, courants, minimum, securite, aujourdhui }: {
  /** Les faits sans les deux réglages : les changer ne refait pas le passé. */
  readonly faits: Faits; readonly base: BaseDeLaSuite; readonly courants: readonly (MoisDuCompte | null)[];
  readonly minimum: number; readonly securite: number; readonly aujourdhui: DateISO;
}) {
  const telephone = useTelephone();
  const anneeCourante = Number(aujourdhui.slice(0, 4));
  const [an, setAn] = useState(anneeCourante);
  /* Le « et si » est un état d'écran : quitter la page le remet à zéro. */
  const [scenario, setScenario] = useState<Scenario>(SANS_SCENARIO);
  const base = useMemo(() => (scenario === SANS_SCENARIO ? baseReelle : baseDeLaSuite(faits, scenario)), [faits, scenario, baseReelle]);
  const prevus = useMemo(() => moisPrevus(base, minimum), [base, minimum]);
  const jours = useMemo(() => jourApresJour(base, minimum), [base, minimum]);
  const connus = useMemo(() => (an === anneeCourante ? courants : moisConnus(faits, an)), [faits, an, anneeCourante, courants]);
  const suite = relais(base, prevus, minimum);
  const fin = `${an}-12-31` as DateISO;
  const bas = an < anneeCourante ? null
    : pointLePlusBas(jours, an === anneeCourante ? aujourdhui : `${an}-01-01` as DateISO, fin);
  const mois = Array.from({ length: 12 }, (_, i): MoisDuCompte | null => {
    const m = `${an}-${String(i + 1).padStart(2, '0')}`;
    return connus.find((x) => x?.mois === m) ?? prevus.find((x) => x.mois === m) ?? null;
  });

  const depart = an === anneeCourante ? Number(aujourdhui.slice(5, 7)) - 1 : an < anneeCourante ? 11 : 0;
  const [choix, setChoix] = useState<{ readonly an: number; readonly i: number } | null>(null);
  /* Tout est plié : la cascade se lit d'un regard, et la barre touchée s'ouvre. */
  const [ouvert, setOuvert] = useState<Sujet | null>(null);
  const i = choix !== null && choix.an === an ? choix.i : depart;
  const choisi = mois[i] ?? null;
  const choisir = (rang: number, s: Sujet | null): void => { setChoix({ an, i: rang }); if (s !== null) setOuvert(s); };
  const reperes = (
    <Reperes bas={bas} suite={suite} minimum={minimum} securite={securite} aujourdhui={aujourdhui}
      onBas={() => { if (bas !== null) choisir(rangDuMois(bas.le), 'toi'); }}
      faits={faits} base={baseReelle} scenario={scenario} onScenario={setScenario} />
  );

  return (
    <>
      <section className={t.carte} aria-labelledby="mois-par-mois">
        <div className={t.titreEtAnnee}>
          <Titre id="mois-par-mois" info={<InfoDesMois faits={base.faits} prevu={base.p.depensesMensuelles} taux={base.p.tauxDeCharges} passageTva={base.p.passageTvaPrevu} />}>Mois par mois</Titre>
          <ChoixAnnee an={an} de={premiereAnnee(faits)} a={anneeCourante + 1} onAn={setAn} />
        </div>
        <div className={t.grapheEtDetail}>
          <div>
            <Legende mois={mois} an={an} securite={securite} bas={!telephone && bas !== null} nonSigne={scenario.prospects.length > 0} />
            <Graphe mois={mois} an={an} i={i} ouvert={ouvert} securite={securite} bas={bas} suite={suite} onChoisir={choisir} />
            {choisi !== null && <ProvisionsDuMois m={choisi} />}
          </div>
          {choisi === null
            ? <div className={t.detail}><p className={t.rien}>Rien n’est connu de ce mois&nbsp;: ton suivi commence plus tard.</p></div>
            : <DetailDuMois m={choisi} ouvert={ouvert} onOuvrir={setOuvert} faits={faits} base={base} jours={jours} minimum={minimum} securite={securite} aujourdhui={aujourdhui} />}
        </div>
        {!telephone && reperes}
      </section>
      {telephone && <section className={t.carte} aria-label="Ce que la suite en dit">{reperes}</section>}
    </>
  );
}

function InfoDesMois({ faits, prevu, taux, passageTva }: {
  readonly faits: Faits; readonly prevu: number | null; readonly taux: number | null; readonly passageTva: Mois | null;
}) {
  return (
    <>
      <Phrase><b>Le graphe</b>&nbsp;: ce qu’il y a sur ton compte à la fin de chaque mois. En bas, ta trésorerie nette&nbsp;: ton bénéfice après impôt qui s’accumule, une fois tes versements retirés. Au-dessus, les provisions pour l’URSSAF, l’impôt, la TVA et la CFE&nbsp;: elles montent quand un client te paie, et baissent quand tu règles une échéance. Plein&nbsp;: réel. Hachuré&nbsp;: prévu.</Phrase>
      <Phrase><b>Le mois en cours</b> est ton compte d’aujourd’hui. Ce qui doit encore en sortir ou y entrer compte dans le mois suivant.</Phrase>
      <Phrase><b>Le prévu</b>&nbsp;: tes factures envoyées, à leur échéance, puis tes missions comme tu les as renseignées dans Activité.
        {prevu !== null && prevu > 0 ? <> Tes dépenses, à la moyenne de tes derniers mois&nbsp;: <Montant>{eur(prevu)}</Montant>.</> : ' Tes dépenses à venir n’y sont pas : il n’y en a pas assez de notées.'}
        {taux === null && ' ◇ Le taux de cotisations de ces mois n’est pas connu : le prévu est trop haut d’autant.'}
        {passageTva !== null && ` ◇ Si tout se réalise, la TVA commence en ${moisEtAnnee(passageTva)} : elle est comptée.`}
        {faits.echeances.some((e) => e.nature === 'cfe') && ' La CFE de l’an prochain n’est pas encore comptée : son avis arrive en novembre.'}
      </Phrase>
      <Phrase><b>Les mouvements du mois</b>&nbsp;: tout ce qui est entré et sorti du compte, puis la balance. Ce que tu mets en provisions s’en retire, ce que tu prends dessus s’y ajoute&nbsp;: il reste ce que ta trésorerie nette a gagné ou perdu.</Phrase>
      <Phrase><b>Écarts de provisions</b>&nbsp;: ce que les provisions ont pris ou rendu sans nouvel encaissement. Une cotisation payée un peu plus ou un peu moins que prévu, un taux d’impôt qui bouge quand l’année se précise.</Phrase>
      <Phrase><b>Jour le plus bas</b> (le rond)&nbsp;: le jour où ta trésorerie nette est au plus bas dans ce qui reste de l’année choisie. Il tombe souvent juste avant le paiement d’un client, ce que la fin de mois ne montre pas.</Phrase>
      <Phrase><b>Pour retrouver une mission</b>&nbsp;: les mois entre la fin de tes missions et le moment où il faut avoir recommencé pour être payé à temps, au délai de paiement de ton dernier client. Il compte ta trésorerie de sécurité comme de l’argent à dépenser.</Phrase>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Le graphe
   ───────────────────────────────────────────────────────────────────────── */

function Legende({ mois, an, securite, bas, nonSigne }: {
  readonly mois: readonly (MoisDuCompte | null)[]; readonly an: number; readonly securite: number; readonly bas: boolean; readonly nonSigne: boolean;
}) {
  const connus = mois.filter((m): m is MoisDuCompte => m !== null);
  const a = connus[0];
  const z = connus[connus.length - 1];
  if (a === undefined || z === undefined) return <p className={t.legende}>Aucun mois connu en {an}.</p>;
  const evolution = (teinte: string, nom: string, x: number, y: number): ReactNode => (
    <span><i style={{ background: teinte }} aria-hidden="true" />{nom} <b><Montant>{enK(x)}</Montant> <span aria-hidden="true">→</span> <Montant>{enK(y)}</Montant></b></span>
  );
  return (
    <p className={t.legende}>
      {evolution('var(--green)', 'trésorerie nette', a.aToi, z.aToi)}
      {evolution('var(--bar-soft)', 'provisions', provisionsDe(a), provisionsDe(z))}
      {connus.some(estPrevu) && <span><i className={t.hachures} aria-hidden="true" />prévu</span>}
      {securite > 0 && <span><i className={t.pointilles} aria-hidden="true" />sécurité</span>}
      {bas && <span><i className={t.rond} aria-hidden="true" />jour le plus bas</span>}
      {nonSigne && <span><i style={{ background: 'var(--green-lite)' }} aria-hidden="true" />pas encore signé</span>}
      <em>k€</em>
    </p>
  );
}

function Graphe({ mois, an, i: choisi, ouvert, securite, bas, suite, onChoisir }: {
  readonly mois: readonly (MoisDuCompte | null)[]; readonly an: number; readonly i: number; readonly ouvert: Sujet | null; readonly securite: number;
  readonly bas: PointLePlusBas | null; readonly suite: Relais; readonly onChoisir: (i: number, s: Sujet | null) => void;
}) {
  const telephone = useTelephone();
  const [confidentiel] = useConfidentialite();
  const id = useMotif();
  const svg = useRef<SVGSVGElement>(null);
  /* Dessiné à la largeur mesurée : réduit d'un dessin plus large, le texte
     tombait à 9 px sur une tablette. */
  const cadre = useRef<HTMLDivElement>(null);
  const L = useLargeur(cadre) ?? (telephone ? 322 : 690);
  const H = telephone ? 246 : 370;
  const gauche = telephone ? 0 : 42;
  const pas = (L - gauche) / 12;
  const large = Math.min(42, pas * (telephone ? 0.62 : 0.5));
  const zero = H - 46;
  const echelle = (zero - 42) / Math.max(1, securite, ...mois.map((m) => Math.max(0, m?.solde ?? 0, m?.aToi ?? 0)));
  /* La barre choisie s'élargit dans sa colonne, sans pousser les autres : ses provisions y portent leur montant. */
  const largeChoisie = Math.min(large * 1.6, pas - (telephone ? 3 : 8));
  const xDe = (i: number): number => gauche + pas * (i + 0.5);
  const court = (v: number): string => (telephone ? String(Math.round(v / 1000)).replace('-', '−').replace(/^−0$/u, '0') : enK(v));
  const haut = (m: MoisDuCompte): number => { const h = hauteursDe(m, echelle); return zero - h.toi - h.provisions - 2; };
  const dernier = suite.cas === 'compte' && !suite.approche && suite.jusque.startsWith(String(an)) ? rangDuMois(suite.jusque) : -1;
  const moisDuBas = bas !== null && bas.le.startsWith(String(an)) ? rangDuMois(bas.le) : -1;
  const ySecurite = zero - securite * echelle;

  /* Une seule cible pour tout le graphe : la souris survole, le doigt touche ou
     glisse, et le point visé donne le mois et la partie. */
  const viser = (e: PointerEvent<SVGSVGElement>): void => {
    const r = svg.current?.getBoundingClientRect();
    if (r === undefined || r.width <= 0) return;
    const x = ((e.clientX - r.left) / r.width) * L;
    const y = ((e.clientY - r.top) / r.height) * (H + 6);
    const rang = Math.max(0, Math.min(11, Math.floor((x - gauche) / pas)));
    const m = mois[rang];
    if (x < gauche || m === null || m === undefined) return;
    /* Hors de la barre, le mois seul : traverser le blanc au-dessus ouvrait et
       refermait un groupe à chaque mois. */
    const h = hauteursDe(m, echelle);
    const p: Sujet | null = y > zero || y < haut(m) ? null : y < zero - h.toi ? 'provisions' : 'toi';
    if (rang !== choisi || (p !== null && p !== ouvert)) onChoisir(rang, p);
  };
  const auClavier = (e: KeyboardEvent<SVGSVGElement>): void => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d !== 0) {
      e.preventDefault();
      const suivant = choisi + d;
      if (suivant >= 0 && suivant < 12 && mois[suivant] !== null) onChoisir(suivant, null);
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onChoisir(choisi, e.key === 'ArrowUp' ? 'provisions' : 'toi'); }
  };

  const vise = mois[choisi] ?? null;
  const nom = `Ce qu’il y a sur ton compte à la fin de chaque mois de ${an}, ta trésorerie nette et les provisions, en milliers d’euros. `
    + (vise === null ? '' : `${moisSeul(vise.mois)} choisi${confidentiel ? '' : `, trésorerie nette ${eur(vise.aToi)}, provisions ${eur(provisionsDe(vise))}`}. `)
    + 'Flèches gauche et droite : le mois. Haut et bas : la partie.';
  return (
    <div className={t.graphe} ref={cadre}>
      <svg ref={svg} viewBox={`0 0 ${L} ${H + 6}`} role="img" aria-label={nom} tabIndex={0} onPointerMove={viser} onPointerDown={viser} onKeyDown={auClavier}>
        <Motifs id={id} />
        <rect className={t.colonneChoisie} x={xDe(choisi) - pas / 2 + (telephone ? 0.5 : 3)} y={2} width={pas - (telephone ? 1 : 6)} height={H + 2} rx={10} />
        {mois.map((m, i) => {
          const x = xDe(i);
          const lettre = (telephone ? MOIS_LETTRES : MOIS_COURTS)[i];
          if (m === null) return <g key={i}><text x={x} y={H - 22} textAnchor="middle">{lettre}</text><text x={x} y={H - 3} textAnchor="middle">–</text></g>;
          const b = hauteursDe(m, echelle);
          const w = i === choisi ? largeChoisie : large;
          const commun = { id, prevu: estPrevu(m), x: x - w / 2, w, r: 5 };
          const parts = i === choisi && m.aToi >= 0 ? partsEmpilees(m, echelle) : null;
          const ton = tonDe(m, securite);
          return (
            <g key={m.mois} data-mois={m.mois} data-nature={m.nature} data-ton={ton}>
              <Bloc {...commun} y={zero - b.toi} h={b.toi} ton={ton} />
              <Bloc {...commun} y={zero - b.toi} h={b.nonSigne} ton="green-lite" />
              {parts !== null
                ? parts.map((p) => <Bloc key={p.cle} {...commun} r={3} y={zero - b.toi - 2 - p.jusque} h={p.h} ton={`c-${p.cle}`} />)
                : <Bloc {...commun} y={zero - b.toi - b.provisions - 2} h={b.provisions} ton="bar-soft" />}
              {parts?.filter((p) => p.h >= 15).map((p) => (
                <text key={p.cle} className={estPrevu(m) ? t.fort : t.surLaPart} data-part={p.cle} x={x} y={zero - b.toi - 2 - p.jusque + p.h / 2 + 4.2} textAnchor="middle" data-montant="">{court(m.provisions[p.cle])}</text>
              ))}
              <text className={i === choisi ? t.fort : undefined} x={x} y={H - 22} textAnchor="middle">{lettre}</text>
              <text className={t.fort} x={x} y={H - 3} textAnchor="middle" style={{ fill: `var(--${ton})` }} data-montant="">{court(m.aToi)}</text>
            </g>
          );
        })}
        {dernier >= 0 && mois[dernier] !== null && mois[dernier] !== undefined && (
          <g data-dernier="">
            <rect className={t.dernier} x={xDe(dernier) - pas / 2 + 1} y={haut(mois[dernier]) - 24} width={pas - 2} height={H + 28 - haut(mois[dernier])} rx={9} />
            {!telephone && <><text x={xDe(dernier)} y={haut(mois[dernier]) - 46} textAnchor="middle">plus rien</text><text x={xDe(dernier)} y={haut(mois[dernier]) - 31} textAnchor="middle">après</text></>}
          </g>
        )}
        {securite > 0 && (
          <g>
            <line className={t.securite} x1={gauche} x2={L} y1={ySecurite} y2={ySecurite} />
            {!telephone && <text x={0} y={ySecurite + 4} data-montant="">{enK(securite).replace(',0', '')} k€</text>}
          </g>
        )}
        {/* Après le trait : le total d'un petit mois tombait dessous et devenait illisible. */}
        {mois.map((m, i) => m !== null && <text key={m.mois} className={i === choisi ? t.fort : undefined} x={xDe(i)} y={haut(m) - 7} textAnchor="middle" data-montant="">{court(m.solde)}</text>)}
        {moisDuBas >= 0 && bas !== null && (
          <circle data-bas="" cx={xDe(moisDuBas)} cy={zero - Math.max(0, bas.aToi) * echelle} r={telephone ? 4 : 5.5} fill="var(--card-a)"
            stroke={`var(--${bas.aToi < 0 ? 'red' : bas.aToi < securite ? 'amber' : 'text'})`} strokeWidth="2" />
        )}
        {!telephone && <text className={t.fort} x={0} y={H - 3} style={{ fill: 'var(--green)' }}>nette</text>}
        <line className={t.axe} x1={gauche} x2={L} y1={zero} y2={zero} />
      </svg>
      <Tableau mois={mois} an={an} />
    </div>
  );
}

/**
 * Les provisions du mois choisi, nommées et à l'euro sous leurs couleurs. La barre
 * porte ses chiffres en k€, sauf la part trop fine pour le sien : 214 € de CFE font
 * deux pixels.
 */
function ProvisionsDuMois({ m }: { readonly m: MoisDuCompte }) {
  const montants = arrondis(CLES_PARTS.map((c) => m.provisions[c]));
  const parts = CLES_PARTS.map((c, i) => ({ c, montant: montants[i] ?? 0 })).filter((x) => x.montant !== 0).sort((a, b) => b.montant - a.montant);
  return (
    <div className={t.provisionsDuMois} role="group" aria-label="Provisions du mois">
      <p>{estPrevu(m) ? `Provisions prévues fin ${moisSeul(m.mois)}` : `Provisions ${deMois(moisSeul(m.mois))}`} <b><Euro m={montants.reduce((s, x) => s + x, 0)} /></b></p>
      <ul>{parts.map(({ c, montant }) => <li key={c}><i style={{ background: TEINTE[c] }} aria-hidden="true" />{NOM_PART[c]} <b><Euro m={montant} /></b></li>)}</ul>
    </div>
  );
}

/** Les mêmes nombres pour qui n'a pas l'image. Dans un `div` : un `<table>` ne se laisse pas
    réduire à 1 px, et avec une police plus large il poussait la page à 408 px sur 390. */
function Tableau({ mois, an }: { readonly mois: readonly (MoisDuCompte | null)[]; readonly an: number }) {
  return (
    <div className={t.horsEcran}>
      <table>
        <caption>Ton compte à la fin de chaque mois de {an}</caption>
        <thead><tr><th scope="col">Mois</th><th scope="col">Solde</th><th scope="col">Trésorerie nette</th><th scope="col">Provisions</th></tr></thead>
        <tbody>
          {mois.map((m) => m !== null && (
            <tr key={m.mois}>
              <th scope="row">{moisSeul(m.mois)}{estPrevu(m) ? ', prévu' : ''}</th>
              <td><Euro m={m.solde} /></td><td><Euro m={m.aToi} /></td><td><Euro m={provisionsDe(m)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Les repères, les réglages, « Et si ? »
   ───────────────────────────────────────────────────────────────────────── */

function Reperes({ bas, suite, minimum, securite, aujourdhui, onBas, faits, base, scenario, onScenario }: {
  readonly bas: PointLePlusBas | null; readonly suite: Relais; readonly minimum: number; readonly securite: number; readonly aujourdhui: DateISO;
  readonly onBas: () => void; readonly faits: Faits; readonly base: BaseDeLaSuite; readonly scenario: Scenario; readonly onScenario: (s: Scenario) => void;
}) {
  const definirBesoinMensuel = useFaits((e) => e.definirBesoinMensuel);
  const definirReserve = useFaits((e) => e.definirReserve);
  const [si, setSi] = useState(false);
  const idSi = useId();
  const missions = useMissions(faits, base, aujourdhui, scenario);
  const fins = missions.filter((x) => x.comptee).map((x) => x.jusque).sort();
  const derniere = fins.at(-1);
  const etat = bas === null ? null : bas.aToi < 0 ? 'retard' : bas.aToi < securite ? 'attention' : null;
  const environ = suite.cas === 'compte' && suite.approche ? '≈ ' : '';
  return (
    <>
      <div className={t.reperes}>
        {bas !== null && (
          <button type="button" className={t.repere} onClick={onBas}>
            <small>Jour le plus bas</small>{' '}
            <b className={etat === null ? undefined : t[etat]}>{etat !== null && <span aria-hidden="true">{etat === 'retard' ? '▲ ' : '◇ '}</span>}<Euro m={bas.aToi} /></b>{' '}
            <small className={t.suite}>trésorerie nette, le {leJour(bas.le, aujourdhui)}{bas.avantUnPaiement && <>,<br />avant un paiement client</>}</small>
          </button>
        )}
        <div className={t.repere}>
          <small>Pour retrouver une mission</small>{' '}
          {suite.cas === 'compte' ? <b>{suite.mois < 1 ? 'tout de suite' : `${environ}${suite.mois} mois`}</b>
            : suite.cas === 'depasse' ? <b className={`${t.phrase} ${t.retard}`}><span aria-hidden="true">▲ </span>Ce montant dépasse ce que tes missions rapportent.</b>
              : <b className={t.phrase}>{suite.cas === 'couvert' ? 'rien à chercher d’ici là' : 'ton argent ne s’épuise pas'}</b>}{' '}
          <small className={t.suite}>
            {suite.cas === 'compte' && <>argent jusqu’en {environ}{moisEtAnnee(suite.jusque)}<br /></>}
            {missions.length === 0 ? 'aucune mission au planning'
              : derniere === undefined ? 'tes factures envoyées seulement'
                : `${fins.length > 1 ? 'missions' : 'mission'} ${suite.cas === 'couvert' ? 'au moins ' : ''}jusqu’en ${moisEtAnnee(derniere)}`}
            {missions.length > 0 && <>{' · '}<button type="button" className={t.etSi} aria-expanded={si} aria-controls={idSi} onClick={() => setSi(!si)}>Et si&nbsp;?</button></>}
          </small>
        </div>
        {/* Les mêmes que Réglages › Trésorerie, jamais une copie. */}
        <div className={t.repere}>
          <small>Minimum souhaité, par mois</small>
          <Pas valeur={minimum} nom="Minimum souhaité" onPas={(d) => definirBesoinMensuel(apresUnPas(minimum, d))} />
        </div>
        <div className={t.repere}>
          <small>Trésorerie de sécurité</small>
          <Pas valeur={securite} nom="Trésorerie de sécurité" onPas={(d) => definirReserve(apresUnPas(securite, d))} />
        </div>
      </div>
      <div id={idSi} hidden={!si}>{si && <EtSi missions={missions} scenario={scenario} onScenario={onScenario} aujourdhui={aujourdhui} />}</div>
    </>
  );
}

function Pas({ valeur, nom, onPas }: { readonly valeur: number; readonly nom: string; readonly onPas: (d: 1 | -1) => void }) {
  return (
    <div className={t.pas} role="group" aria-label={nom}>
      <button type="button" aria-label={`${nom} : 500 euros de moins`} disabled={valeur <= 0} onClick={() => onPas(-1)}>−</button>
      <output><Montant>{eur(valeur)}</Montant></output>
      <button type="button" aria-label={`${nom} : 500 euros de plus`} onClick={() => onPas(1)}>+</button>
    </div>
  );
}

interface MissionDuPlanning { readonly mission: Mission; readonly fin: Mois; readonly comptee: boolean; readonly jusque: Mois }

/** Les missions du planning, comptées ou non par le « et si ». */
function useMissions(faits: Faits, base: BaseDeLaSuite, aujourdhui: DateISO, scenario: Scenario): readonly MissionDuPlanning[] {
  /** Le dernier mois au planning, sans « et si » : la borne du « + ». */
  const missions = useMemo(() => {
    const avecProspects = faitsDuScenario(faits, { prospects: faits.missions.filter((m) => m.statut === 'prospect').map((m) => m.id), arrets: {} });
    return faits.missions.filter((m) => m.statut === 'active' || m.statut === 'prospect')
      .map((mission) => ({ mission, fin: dernierMoisTravaille(avecProspects, base.horizon, mission.id) }))
      .filter((x): x is { mission: Mission; fin: Mois } => x.fin !== null)
      .sort((a, b) => (a.fin < b.fin ? 1 : a.fin > b.fin ? -1 : 0));
  }, [faits, base.horizon]);
  return missions.map(({ mission, fin }) => {
    const comptee = mission.statut === 'prospect' ? scenario.prospects.includes(mission.id) : scenario.arrets[mission.id] !== aujourdhui;
    return { mission, fin, comptee, jusque: (comptee ? scenario.arrets[mission.id]?.slice(0, 7) as Mois | undefined : undefined) ?? fin };
  });
}


function EtSi({ missions, scenario, onScenario, aujourdhui }: {
  readonly missions: readonly MissionDuPlanning[]; readonly scenario: Scenario; readonly onScenario: (s: Scenario) => void; readonly aujourdhui: DateISO;
}) {
  const m0 = aujourdhui.slice(0, 7) as Mois;
  const sans = (id: string): Scenario['arrets'] => Object.fromEntries(Object.entries(scenario.arrets).filter(([k]) => k !== id));
  const arreter = (id: string, le: DateISO | null): void => {
    const arrets = le === null ? sans(id) : { ...scenario.arrets, [id]: le };
    // Revenu à zéro : la même constante, pour ne pas refaire une projection déjà faite.
    onScenario(scenario.prospects.length === 0 && Object.keys(arrets).length === 0 ? SANS_SCENARIO : { ...scenario, arrets });
  };
  const compter = (id: string, oui: boolean): void => {
    const prospects = oui ? [...scenario.prospects, id] : scenario.prospects.filter((x) => x !== id);
    onScenario(prospects.length === 0 && Object.keys(scenario.arrets).length === 0 ? SANS_SCENARIO : { ...scenario, prospects });
  };
  return (
    <div className={t.si}>
      {missions.map(({ mission, fin, comptee: oui, jusque }) => {
        const prospect = mission.statut === 'prospect';
        return (
          <div key={mission.id} className={t.mission}>
            <label>
              <input type="checkbox" checked={oui}
                onChange={(e) => (prospect ? compter(mission.id, e.target.checked) : arreter(mission.id, e.target.checked ? null : aujourdhui))} />
              <span>{mission.clientNom}
                <small>{prospect && <><span className={t.attention}>◇ pas encore signée</span> · </>}<Montant>{eur(mission.tjm)}</Montant> par jour</small></span>
            </label>
            {oui && (
              <div className={t.pas} role="group" aria-label={`Fin de la mission ${mission.clientNom}`}>
                <button type="button" aria-label="Finir un mois plus tôt" disabled={jusque <= m0}
                  onClick={() => arreter(mission.id, finDuMoisISO(decalerMois(jusque, -1)))}>−</button>
                <output className={t.fin}>jusqu’en {moisEtAnnee(jusque)}</output>
                <button type="button" aria-label="Finir un mois plus tard" disabled={jusque >= fin}
                  onClick={() => { const m = decalerMois(jusque, 1); arreter(mission.id, m >= fin ? null : finDuMoisISO(m)); }}>+</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
