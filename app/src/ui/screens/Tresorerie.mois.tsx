import { type KeyboardEvent, type PointerEvent, type ReactNode, useId, useMemo, useRef, useState } from 'react';
import { partsDuVirement } from '../../domain/calculs/banque.virement';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits, Mission } from '../../state/schema';
import {
  type BaseDeLaSuite, type MoisDuCompte, type PointLePlusBas, type Relais, type Scenario, CLES_PARTS, NOM_PART, SANS_SCENARIO,
  apresUnPas, baseDeLaSuite, dernierMoisTravaille, faitsDuScenario, jourApresJour, moisConnus, moisPrevus, pointLePlusBas,
  premiereAnnee, relais
} from '../../state/selecteurs.moisParMois';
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
import { Phrase, Titre, leJour, pourcentages } from './Pilote.pieces';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import { ChoixAnnee, Euro, TEINTE } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

/** Ce que le volet d'un mois relit : la même projection, le même minimum, sans rien refaire. */
export interface MoisOuvert { readonly mois: Mois; readonly base: BaseDeLaSuite; readonly minimum: number }

type Partie = 'toi' | 'provisions';
const provisionsDe = (m: MoisDuCompte): number => CLES_PARTS.reduce((s, c) => s + m.provisions[c], 0);
const estPrevu = (m: MoisDuCompte): boolean => m.nature === 'prevu';

/** Vert, orange sous la sécurité, rouge sous zéro — un mois à venir seulement : le passé ne se rattrape pas. */
const tonDe = (m: MoisDuCompte, securite: number): 'green' | 'amber' | 'red' =>
  (!estPrevu(m) ? 'green' : m.aToi < 0 ? 'red' : m.aToi < securite ? 'amber' : 'green');

/**
 * « Mois par mois » : ce qu'il y a sur ton compte à la fin de chaque mois d'une
 * année, ce qui est à toi en bas, les provisions au-dessus. Et ce que la suite
 * en dit : le jour le plus bas, le temps pour retrouver une mission.
 */
export function CarteMois({ faits, base: baseReelle, courants, minimum, securite, aujourdhui, onMois, nue = false }: {
  /** Les faits sans les deux réglages : les changer ne refait pas le passé. */
  readonly faits: Faits; readonly base: BaseDeLaSuite; readonly courants: readonly (MoisDuCompte | null)[];
  readonly minimum: number; readonly securite: number; readonly aujourdhui: DateISO;
  readonly onMois: (m: MoisOuvert) => void; readonly nue?: boolean;
}) {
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
  const [partie, setPartie] = useState<Partie>('toi');
  const i = choix !== null && choix.an === an ? choix.i : depart;
  const choisi = mois[i] ?? null;
  const choisir = (rang: number, p: Partie): void => { setChoix({ an, i: rang }); setPartie(p); };

  return (
    <section className={nue ? undefined : t.carte} aria-labelledby="mois-par-mois">
      <div className={t.titreEtAnnee}>
        <Titre id="mois-par-mois" info={<InfoDesMois faits={base.faits} prevu={base.p.depensesMensuelles} taux={base.p.tauxDeCharges} passageTva={base.p.passageTvaPrevu} />}>Mois par mois</Titre>
        <ChoixAnnee an={an} de={premiereAnnee(faits)} a={anneeCourante + 1} onAn={setAn} />
      </div>
      <Legende mois={mois} an={an} nonSigne={scenario.prospects.length > 0} />
      <Graphe mois={mois} an={an} i={i} partie={partie} securite={securite} bas={bas} suite={suite} aujourdhui={aujourdhui} onChoisir={choisir} />
      {choisi === null
        ? <div className={t.detail}><p className={t.rien}>Rien n’est connu de ce mois&nbsp;: ton suivi commence plus tard.</p></div>
        : <Detail m={choisi} partie={partie} faits={faits} aujourdhui={aujourdhui}
          {...(choisi.nature === 'reel' ? {} : { onMois: () => onMois({ mois: choisi.mois, base, minimum }) })} />}
      {bas !== null && (
        <LePlusBas bas={bas} securite={securite} aujourdhui={aujourdhui} onOuvrir={() => {
          const m = bas.le.slice(0, 7) as Mois;
          choisir(rangDuMois(m), 'toi');
          onMois({ mois: m, base, minimum });
        }} />
      )}
      <PourRetrouver suite={suite} />
      <Reglages minimum={minimum} securite={securite} />
      <EtSi faits={faits} base={baseReelle} scenario={scenario} onScenario={setScenario} aujourdhui={aujourdhui} />
    </section>
  );
}

function InfoDesMois({ faits, prevu, taux, passageTva }: {
  readonly faits: Faits; readonly prevu: number | null; readonly taux: number | null; readonly passageTva: Mois | null;
}) {
  return (
    <>
      <Phrase><b>Le graphe</b>&nbsp;: ce qu’il y a sur ton compte à la fin de chaque mois. En bas, ce qui est à toi&nbsp;: ton bénéfice net qui s’accumule, une fois tes versements retirés. Au-dessus, les provisions pour l’URSSAF, l’impôt, la TVA et la CFE&nbsp;: elles montent quand un client te paie, et baissent quand tu règles une échéance. Plein&nbsp;: réel. Hachuré&nbsp;: prévu.</Phrase>
      <Phrase><b>Le mois en cours</b> est ton compte d’aujourd’hui. Ce qui doit encore en sortir ou y entrer compte dans le mois suivant.</Phrase>
      <Phrase><b>Le prévu</b>&nbsp;: tes factures envoyées, à leur échéance, puis tes missions comme tu les as renseignées dans Activité.
        {prevu !== null && prevu > 0 ? <> Tes dépenses, à la moyenne de tes derniers mois&nbsp;: <Montant>{eur(prevu)}</Montant>.</> : ' Tes dépenses à venir n’y sont pas : il n’y en a pas assez de notées.'}
        {taux === null && ' ◇ Le taux de cotisations de ces mois n’est pas connu : le prévu est trop haut d’autant.'}
        {passageTva !== null && ` ◇ Si tout se réalise, la TVA commence en ${moisEtAnnee(passageTva)} : elle est comptée.`}
        {faits.echeances.some((e) => e.nature === 'cfe') && ' La CFE de l’an prochain n’est pas encore comptée : son avis arrive en novembre.'}
      </Phrase>
      <Phrase><b>Écarts de provisions</b>&nbsp;: ce que les provisions ont pris ou rendu sans nouvel encaissement. Une cotisation payée un peu plus ou un peu moins que prévu, un taux d’impôt qui bouge quand l’année se précise.</Phrase>
      <Phrase><b>Point le plus bas</b> (le rond)&nbsp;: le jour où «&nbsp;à toi&nbsp;» est au plus bas dans ce qui reste de l’année choisie. Il tombe souvent juste avant le paiement d’un client, ce que la fin de mois ne montre pas.</Phrase>
      <Phrase><b>Pour retrouver une mission</b>&nbsp;: les mois entre la fin de tes missions et le moment où il faut avoir recommencé pour être payé à temps, au délai de paiement de ton dernier client. Il compte ta trésorerie de sécurité comme de l’argent à dépenser.</Phrase>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Le graphe
   ───────────────────────────────────────────────────────────────────────── */

function Legende({ mois, an, nonSigne }: { readonly mois: readonly (MoisDuCompte | null)[]; readonly an: number; readonly nonSigne: boolean }) {
  const connus = mois.filter((m): m is MoisDuCompte => m !== null);
  const a = connus[0];
  const z = connus[connus.length - 1];
  if (a === undefined || z === undefined) return <p className={t.legende}>Aucun mois connu en {an}.</p>;
  const evolution = (teinte: string, nom: string, x: number, y: number): ReactNode => (
    <span><i style={{ background: teinte }} aria-hidden="true" /><span className={t.n}>{nom}</span> <b><Montant>{enK(x)}</Montant></b><span aria-hidden="true">→</span><b><Montant>{enK(y)} k€</Montant></b></span>
  );
  return (
    <p className={t.legende}>
      <span className={t.debut}><span className={t.n}>Sur ton compte</span> {MOIS_COURTS[rangDuMois(a.mois)]} → {MOIS_COURTS[rangDuMois(z.mois)]} {an}</span>
      {evolution('var(--green)', 'à toi', a.aToi, z.aToi)}
      {evolution('var(--bar-soft)', 'provisions', provisionsDe(a), provisionsDe(z))}
      {nonSigne && <span><i style={{ background: 'var(--green-lite)' }} aria-hidden="true" />pas encore signé</span>}
    </p>
  );
}

const TONS = ['green', 'green-lite', 'bar-soft', 'amber', 'red'] as const;
type Ton = (typeof TONS)[number];

/** Le prévu est hachuré et cerné : dessiné plein, il se lisait comme de l'argent déjà gagné. */
function Motifs({ id }: { readonly id: string }) {
  return (
    <defs>
      {TONS.map((c) => (
        <pattern key={c} id={`${id}-${c}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill={`var(--${c})`} opacity="0.18" /><rect width="2.2" height="6" fill={`var(--${c})`} />
        </pattern>
      ))}
    </defs>
  );
}

function Bloc({ id, prevu, x, y, w, h, ton, r }: {
  readonly id: string; readonly prevu: boolean; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ton: Ton; readonly r: number;
}) {
  if (h < 0.5) return null;
  if (!prevu || h < 3) return <rect x={x} y={y} width={w} height={h} rx={Math.min(r, h / 2)} fill={`var(--${ton})`} />;
  const cadre = { x: x + 0.7, y: y + 0.7, width: w - 1.4, height: h - 1.4, rx: Math.min(r, h / 2) };
  return <><rect {...cadre} fill="var(--card-a)" /><rect {...cadre} fill={`url(#${id}-${ton})`} stroke={`var(--${ton})`} strokeWidth="1.4" data-prevu="" /></>;
}

/** Une barre et ses hauteurs. « À toi » négatif : rien en bas, les provisions entament le compte. */
const hauteursDe = (m: MoisDuCompte, echelle: number) => {
  const toi = Math.max(0, m.aToi) * echelle;
  return { toi, provisions: Math.max(0, m.solde - Math.max(0, m.aToi)) * echelle, nonSigne: Math.min(m.nonSigne * echelle, toi) };
};

const useMotif = (): string => `tr${useId().replace(/[^\w-]/gu, '')}`;

function Graphe({ mois, an, i: choisi, partie, securite, bas, suite, aujourdhui, onChoisir }: {
  readonly mois: readonly (MoisDuCompte | null)[]; readonly an: number; readonly i: number; readonly partie: Partie; readonly securite: number;
  readonly bas: PointLePlusBas | null; readonly suite: Relais; readonly aujourdhui: DateISO; readonly onChoisir: (i: number, p: Partie) => void;
}) {
  const telephone = useTelephone();
  const [confidentiel] = useConfidentialite();
  const id = useMotif();
  const svg = useRef<SVGSVGElement>(null);
  /* Dessiné à la largeur mesurée : réduit d'un dessin plus large, le texte
     tombait à 9 px sur une tablette. */
  const cadre = useRef<HTMLDivElement>(null);
  const L = useLargeur(cadre) ?? (telephone ? 322 : 1084);
  const H = telephone ? 260 : 310;
  const gauche = telephone ? 0 : 52;
  const pas = (L - gauche) / 12;
  const large = Math.min(42, pas * 0.62);
  const zero = H - 46;
  const echelle = (zero - 42) / Math.max(1, securite, ...mois.map((m) => Math.max(0, m?.solde ?? 0, m?.aToi ?? 0)));
  const xDe = (i: number): number => gauche + pas * (i + 0.5);
  const court = (v: number): string => (telephone ? String(Math.round(v / 1000)).replace('-', '−').replace(/^−0$/u, '0') : enK(v));
  const courant = Number(aujourdhui.slice(0, 4)) === an ? rangDuMois(aujourdhui) : -1;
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
    const p: Partie = y < zero - hauteursDe(m, echelle).toi ? 'provisions' : 'toi';
    if (rang !== choisi || p !== partie) onChoisir(rang, p);
  };
  const auClavier = (e: KeyboardEvent<SVGSVGElement>): void => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d !== 0) {
      e.preventDefault();
      const suivant = choisi + d;
      if (suivant >= 0 && suivant < 12 && mois[suivant] !== null) onChoisir(suivant, partie);
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onChoisir(choisi, e.key === 'ArrowUp' ? 'provisions' : 'toi'); }
  };

  const vise = mois[choisi] ?? null;
  const h = vise === null ? null : hauteursDe(vise, echelle);
  const cadreChoisi = vise === null || h === null ? null
    : partie === 'toi' ? { y: zero - h.toi, h: h.toi } : { y: zero - h.toi - h.provisions - 2, h: h.provisions };
  const nom = `Ce qu’il y a sur ton compte à la fin de chaque mois de ${an}, ce qui est à toi et les provisions, en milliers d’euros. `
    + (vise === null ? '' : `${moisSeul(vise.mois)} choisi${confidentiel ? '' : `, ${partie === 'toi' ? `à toi ${eur(vise.aToi)}` : `provisions ${eur(provisionsDe(vise))}`}`}. `)
    + 'Flèches gauche et droite : le mois. Haut et bas : la partie.';
  return (
    <div className={t.graphe} ref={cadre}>
      <svg ref={svg} viewBox={`0 0 ${L} ${H + 6}`} role="img" aria-label={nom} tabIndex={0} onPointerMove={viser} onPointerDown={viser} onKeyDown={auClavier}>
        <Motifs id={id} />
        {mois.map((m, i) => {
          const x = xDe(i);
          const lettre = (telephone ? MOIS_LETTRES : MOIS_COURTS)[i];
          if (m === null) return <g key={i}><text x={x} y={H - 22} textAnchor="middle">–</text><text x={x} y={H - 4} textAnchor="middle">{lettre}</text></g>;
          const b = hauteursDe(m, echelle);
          const commun = { id, prevu: estPrevu(m), x: x - large / 2, w: large, r: 5 };
          const ton = tonDe(m, securite);
          return (
            <g key={m.mois} data-mois={m.mois} data-nature={m.nature} data-ton={ton}>
              <Bloc {...commun} y={zero - b.toi} h={b.toi} ton={ton} />
              <Bloc {...commun} y={zero - b.toi} h={b.nonSigne} ton="green-lite" />
              <Bloc {...commun} y={zero - b.toi - b.provisions - 2} h={b.provisions} ton="bar-soft" />
              <text className={t.fort} x={x} y={H - 22} textAnchor="middle" fill={`var(--${ton})`} style={{ fill: `var(--${ton})` }} data-montant="">{court(m.aToi)}</text>
              <text x={x} y={H - 4} textAnchor="middle">{lettre}</text>
            </g>
          );
        })}
        {dernier >= 0 && mois[dernier] !== null && mois[dernier] !== undefined && (
          <g data-dernier="">
            <rect className={t.choisie} x={xDe(dernier) - pas / 2 + 1} y={haut(mois[dernier]) - 24} width={pas - 2} height={H + 28 - haut(mois[dernier])} rx={9} />
            {!telephone && <><text x={xDe(dernier)} y={haut(mois[dernier]) - 46} textAnchor="middle">plus rien</text><text x={xDe(dernier)} y={haut(mois[dernier]) - 31} textAnchor="middle">après</text></>}
          </g>
        )}
        {courant >= 0 && courant < 11 && (
          <g>
            <line className={t.separation} x1={gauche + pas * (courant + 1)} x2={gauche + pas * (courant + 1)} y1={4} y2={H - 34} />
            <text x={telephone && courant > 9 ? L - 46 : gauche + pas * (courant + 1) - 7} y={12} textAnchor="end">réel</text>
            <text x={telephone && courant > 9 ? L : gauche + pas * (courant + 1) + 7} y={12} textAnchor={telephone && courant > 9 ? 'end' : 'start'}>prévu</text>
          </g>
        )}
        {securite > 0 && (
          <g>
            <line className={t.securite} x1={gauche} x2={L} y1={ySecurite} y2={ySecurite} />
            {!telephone && <text x={0} y={ySecurite + 4} data-montant="">{enK(securite).replace(',0', '')} k€</text>}
          </g>
        )}
        {/* Après le trait : le total d'un petit mois tombait dessous et devenait illisible. */}
        {mois.map((m, i) => m !== null && <text key={m.mois} x={xDe(i)} y={haut(m) - 7} textAnchor="middle" data-montant="">{court(m.solde)}</text>)}
        {moisDuBas >= 0 && bas !== null && (
          <circle data-bas="" cx={xDe(moisDuBas)} cy={zero - Math.max(0, bas.aToi) * echelle} r={telephone ? 4 : 5.5} fill="var(--card-a)"
            stroke={`var(--${bas.aToi < 0 ? 'red' : bas.aToi < securite ? 'amber' : 'text'})`} strokeWidth="2" />
        )}
        {!telephone && <text x={0} y={H - 22}>à toi</text>}
        <line className={t.axe} x1={gauche} x2={L} y1={zero} y2={zero} />
        {cadreChoisi !== null && <rect className={t.choisie} x={xDe(choisi) - large / 2 - 3} y={cadreChoisi.y - 3} width={large + 6} height={Math.max(4, cadreChoisi.h) + 6} rx={7} />}
      </svg>
      <Tableau mois={mois} an={an} />
    </div>
  );
}

/** Les mêmes nombres pour qui n'a pas l'image. */
function Tableau({ mois, an }: { readonly mois: readonly (MoisDuCompte | null)[]; readonly an: number }) {
  return (
    <table className={t.horsEcran}>
      <caption>Ton compte à la fin de chaque mois de {an}</caption>
      <thead><tr><th scope="col">Mois</th><th scope="col">Solde</th><th scope="col">À toi</th><th scope="col">Provisions</th></tr></thead>
      <tbody>
        {mois.map((m) => m !== null && (
          <tr key={m.mois}>
            <th scope="row">{moisSeul(m.mois)}{estPrevu(m) ? ', prévu' : ''}</th>
            <td><Euro m={m.solde} /></td><td><Euro m={m.aToi} /></td><td><Euro m={provisionsDe(m)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Le graphe en petit, au téléphone : la forme, sans chiffres. */
export function PetitGraphe({ mois }: { readonly mois: readonly (MoisDuCompte | null)[] }) {
  const id = useMotif();
  const echelle = 62 / Math.max(1, ...mois.map((m) => Math.max(0, m?.solde ?? 0)));
  return (
    <svg viewBox="0 0 306 64" aria-hidden="true">
      <Motifs id={id} />
      {mois.map((m, i) => {
        if (m === null) return null;
        const b = hauteursDe(m, echelle);
        const commun = { id, prevu: estPrevu(m), x: i * 25.8, w: 20, r: 3 };
        return (
          <g key={m.mois}>
            <Bloc {...commun} y={64 - b.toi} h={b.toi} ton="green" />
            <Bloc {...commun} y={62.5 - b.toi - b.provisions} h={b.provisions} ton="bar-soft" />
          </g>
        );
      })}
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Le détail de la partie choisie
   ───────────────────────────────────────────────────────────────────────── */

interface LigneDuDetail { readonly cle: string; readonly nom: string; readonly note?: ReactNode; readonly montant: number; readonly teinte: string; readonly signe?: boolean; readonly pc?: number }
const grand = (l: readonly LigneDuDetail[]): readonly LigneDuDetail[] => [...l].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));

function Detail({ m, partie, faits, aujourdhui, onMois }: {
  readonly m: MoisDuCompte; readonly partie: Partie; readonly faits: Faits; readonly aujourdhui: DateISO; readonly onMois?: () => void;
}) {
  const toi = partie === 'toi';
  const total = toi ? m.aToi : provisionsDe(m);
  const lignes = toi ? lignesAToi(m, faits) : lignesDesProvisions(m);
  const moment = m.nature === 'aujourdhui' ? `aujourd’hui, ${leJour(aujourdhui, aujourdhui)}` : `fin ${moisEtAnnee(m.mois)}${estPrevu(m) ? ' · prévu' : ''}`;
  return (
    <div className={t.detail} aria-live="polite">
      <div className={t.detailTete}>
        <span>{toi ? 'À toi' : 'Provisions'}<small>{moment}</small></span>{' '}
        <b className={total < 0 ? t.negatif : undefined}><Euro m={total} /></b>
      </div>
      <Bande lignes={lignes} total={total} />
      <ul>
        {lignes.map((l) => (
          <li key={l.cle}>
            <i style={{ background: l.teinte }} aria-hidden="true" />
            <span className={t.nom}>{l.nom}{l.note !== undefined && <> <small>{l.note}</small></>}</span>{' '}
            {l.pc !== undefined && <><span className={t.pourcent}>{l.pc} %</span>{' '}</>}
            <span className={t.montant}><Euro m={l.montant} plus={l.signe === true} /></span>
          </li>
        ))}
      </ul>
      {onMois !== undefined && (
        <button type="button" className={t.lienVert} aria-haspopup="dialog" onClick={onMois}>
          {m.nature === 'aujourdhui' ? 'Ce qui reste à venir' : 'Tout le mois'}&nbsp;›
        </button>
      )}
    </div>
  );
}

/** Le bout pâle est ce qui est reparti : ce qui reste de plein est le montant du titre. */
function Bande({ lignes, total }: { readonly lignes: readonly LigneDuDetail[]; readonly total: number }) {
  const pleins = lignes.filter((l) => l.montant > 0);
  const tout = pleins.reduce((s, l) => s + l.montant, 0);
  if (tout <= 0) return null;
  const parti = Math.max(0, Math.min(1, (tout - Math.max(0, total)) / tout));
  return (
    <div className={t.bande} aria-hidden="true">
      {pleins.map((l) => <i key={l.cle} style={{ flex: `${l.montant} 1 0`, background: l.teinte }} />)}
      {parti > 0.004 && <u style={{ width: `${parti * 100}%` }} />}
    </div>
  );
}

function lignesAToi(m: MoisDuCompte, faits: Faits): readonly LigneDuDetail[] {
  const impot = faits.mouvementsBancaires.filter((x) => x.date.startsWith(m.mois)).reduce((s, x) => s + partsDuVirement(x).impot, 0);
  const note = estPrevu(m)
    ? m.verseReporte > 0.5 ? <>dont <Euro m={m.verseReporte} /> restant de {moisSeul(decalerMois(m.mois, -1))}</> : undefined
    : impot > 0 ? <>hors <Euro m={impot} /> d’impôt</> : undefined;
  return grand([
    { cle: 'avant', nom: 'Déjà là le mois d’avant', montant: m.avant, teinte: 'var(--green)' },
    { cle: 'gagne', nom: m.sansRecette ? 'Dépenses du mois' : 'Bénéfice net du mois', montant: m.gagne, teinte: 'var(--green-lite)', signe: true },
    { cle: 'verse', nom: 'Versé à toi', montant: -m.verse, teinte: 'var(--muted-2)', ...(note === undefined ? {} : { note }) },
    ...(Math.abs(m.ecart) > 30 ? [{ cle: 'ecart', nom: 'Écarts de provisions', montant: m.ecart, teinte: 'var(--bar-soft)', signe: true }] : [])
  ]);
}

function lignesDesProvisions(m: MoisDuCompte): readonly LigneDuDetail[] {
  const parts = CLES_PARTS.filter((c) => m.provisions[c] >= 0.5 || m.regle[c] >= 0.5);
  const pc = pourcentages(parts.map((c) => Math.max(0, m.provisions[c])));
  return grand(parts.map((c, i) => ({
    cle: c, nom: NOM_PART[c], montant: m.provisions[c], teinte: TEINTE[c], pc: pc[i] ?? 0,
    ...(m.regle[c] < 0.5 ? {} : { note: <>{estPrevu(m) ? 'à payer' : 'payé'} ce mois-ci&nbsp;: <Euro m={m.regle[c]} /></> })
  })));
}

/* ─────────────────────────────────────────────────────────────────────────
   Les réponses, les réglages, « Et si ? »
   ───────────────────────────────────────────────────────────────────────── */

function LePlusBas({ bas, securite, aujourdhui, onOuvrir }: {
  readonly bas: PointLePlusBas; readonly securite: number; readonly aujourdhui: DateISO; readonly onOuvrir: () => void;
}) {
  const etat = bas.aToi < 0 ? 'retard' : bas.aToi < securite ? 'attention' : null;
  const rond = etat === 'retard' ? `${t.rond} ${t.rondRetard}` : etat === 'attention' ? `${t.rond} ${t.rondAttention}` : t.rond;
  return (
    <button type="button" className={t.reponse} aria-haspopup="dialog" onClick={onOuvrir}>
      <span><span className={rond} aria-hidden="true" />Point le plus bas
        <small>le {leJour(bas.le, aujourdhui)}{bas.avantUnPaiement ? ', avant un paiement client' : ''}</small></span>{' '}
      <b className={etat === null ? undefined : t[etat]}>{etat !== null && <span aria-hidden="true">{etat === 'retard' ? '▲ ' : '◇ '}</span>}<Euro m={bas.aToi} /> <span aria-hidden="true">›</span></b>
    </button>
  );
}

function PourRetrouver({ suite }: { readonly suite: Relais }) {
  if (suite.cas === 'sansFin') return null;
  if (suite.cas === 'depasse') return <p className={t.reponse}><b className={`${t.phrase} ${t.retard}`}><span aria-hidden="true">▲ </span>Ce montant dépasse ce que tes missions rapportent.</b></p>;
  if (suite.cas === 'couvert') {
    return <p className={t.reponse}><span>Pour retrouver une mission<small>tes missions vont au moins jusqu’en {moisEtAnnee(suite.jusque)}</small></span> <b className={t.phrase}>rien à chercher d’ici là</b></p>;
  }
  const environ = suite.approche ? '≈ ' : '';
  return (
    <p className={t.reponse}>
      <span>Pour retrouver une mission<small>argent jusqu’en {environ}{moisEtAnnee(suite.jusque)}</small></span>{' '}
      <b>{suite.mois < 1 ? 'tout de suite' : `${environ}${suite.mois} mois`}</b>
    </p>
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

/** Les deux réglages qui déplacent le graphe : les mêmes que Réglages › Réserve, jamais une copie. */
function Reglages({ minimum, securite }: { readonly minimum: number; readonly securite: number }) {
  const definirBesoinMensuel = useFaits((e) => e.definirBesoinMensuel);
  const definirReserve = useFaits((e) => e.definirReserve);
  return (
    <>
      <div className={t.reglage}>
        <span>Minimum souhaité<small>versé à toi chaque mois</small></span>
        <Pas valeur={minimum} nom="Minimum souhaité" onPas={(d) => definirBesoinMensuel(apresUnPas(minimum, d))} />
      </div>
      <div className={t.reglage}>
        <span>Trésorerie de sécurité<small>le trait pointillé du graphe</small></span>
        <Pas valeur={securite} nom="Trésorerie de sécurité" onPas={(d) => definirReserve(apresUnPas(securite, d))} />
      </div>
    </>
  );
}

function EtSi({ faits, base, scenario, onScenario, aujourdhui }: {
  readonly faits: Faits; readonly base: BaseDeLaSuite; readonly scenario: Scenario; readonly onScenario: (s: Scenario) => void; readonly aujourdhui: DateISO;
}) {
  /** Le dernier mois au planning, sans « et si » : la borne du « + ». */
  const missions = useMemo(() => {
    const avecProspects = faitsDuScenario(faits, { prospects: faits.missions.filter((m) => m.statut === 'prospect').map((m) => m.id), arrets: {} });
    return faits.missions.filter((m) => m.statut === 'active' || m.statut === 'prospect')
      .map((mission) => ({ mission, fin: dernierMoisTravaille(avecProspects, base.horizon, mission.id) }))
      .filter((x): x is { mission: Mission; fin: Mois } => x.fin !== null)
      .sort((a, b) => (a.fin < b.fin ? 1 : a.fin > b.fin ? -1 : 0));
  }, [faits, base.horizon]);
  const m0 = aujourdhui.slice(0, 7) as Mois;
  const arretDe = (id: string): Mois | null => (scenario.arrets[id]?.slice(0, 7) as Mois | undefined) ?? null;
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
  if (missions.length === 0) return <p className={t.rien}>Aucune mission au planning&nbsp;: le prévu ne compte que tes factures envoyées.</p>;

  const comptee = (m: Mission): boolean => (m.statut === 'prospect' ? scenario.prospects.includes(m.id) : scenario.arrets[m.id] !== aujourdhui);
  const comptees = missions.filter((x) => comptee(x.mission));
  return (
    <details className={t.si}>
      <summary>
        <span>
          {comptees.length === 0 ? <b>Tes factures envoyées seulement</b> : comptees.map(({ mission, fin }, i) => (
            <span key={mission.id}>{i > 0 && ', '}<b>{mission.clientNom}</b> → {moisEtAnnee(arretDe(mission.id) ?? fin)}
              {mission.statut === 'prospect' && <span className={t.attention}> ◇ pas encore signée</span>}</span>
          ))}
        </span>
        <span>Et si&nbsp;?&nbsp;<span aria-hidden="true">›</span></span>
      </summary>
      {missions.map(({ mission, fin }) => {
        const prospect = mission.statut === 'prospect';
        const oui = comptee(mission);
        const jusque = (oui ? arretDe(mission.id) : null) ?? fin;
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
    </details>
  );
}
