import { type ReactNode, Suspense, useId, useMemo } from 'react';
import { partsDuVirement } from '../../domain/calculs/banque.virement';
import { decalerMois } from '../../domain/calculs/periode';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits } from '../../state/schema';
import {
  type LigneDuMois, type SujetDuMois, arrondis, cascadeDuMois, mouvementsDuMois, mouvementsPrevus
} from '../../state/selecteurs.mouvementsDuMois';
import {
  type BaseDeLaSuite, type FluxDuMois, type JourDuCompte, type MoisDuCompte, type ParPart, CLES_PARTS, NOM_PART, fluxDuMois, partDe
} from '../../state/selecteurs.moisParMois';
import { finDuMoisISO } from '../../state/selecteurs.pipeline';
import { composantALaDemande } from '../composantALaDemande';
import { deMois, leJour } from './Pilote.pieces';
import { estPrevu } from './Tresorerie.barres';
import { moisSeul } from './Tresorerie.lecture';
import { Euro, TEINTE } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

/**
 * Le mois choisi sur le graphe, à sa droite ou dessous : son solde, puis une
 * seule cascade, de ce qui est rentré jusqu'à la trésorerie nette. Chaque barre
 * part d'où la précédente s'arrête, et s'ouvre sur ses lignes.
 *
 * Quatre groupes pliables disaient tout sans rien montrer : il fallait en ouvrir
 * deux et soustraire pour savoir si le mois avait gagné ou perdu de l'argent.
 */
const CeQuiEntre = composantALaDemande(() => import('./Tresorerie.mois.avenir').then((m) => m.CeQuiEntre), true);
const CeQuiSort = composantALaDemande(() => import('./Tresorerie.mois.avenir').then((m) => m.CeQuiSort), true);
const Courbe = composantALaDemande(() => import('./Tresorerie.mois.avenir').then((m) => m.Courbe), true);

/** Les deux premiers sont aussi les deux parties d'une barre du graphe : les toucher les ouvre. */
export type Sujet = 'toi' | 'provisions' | 'aConfirmer' | SujetDuMois;

const NOM_SUJET: Readonly<Record<SujetDuMois, string>> = {
  rentrees: 'Rentrées', perso: 'Versé sur ton compte perso', charges: 'Impôts et cotisations', depenses: 'Dépenses',
  verifier: 'À vérifier au relevé', autres: 'Autres mouvements', depart: 'Solde de départ'
};

interface LigneDuDetail { readonly cle: string; readonly nom: string; readonly note?: ReactNode; readonly montant: number; readonly teinte?: string; readonly signe?: boolean; readonly detail?: ReactNode }
const grand = (l: readonly LigneDuDetail[]): readonly LigneDuDetail[] => [...l].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));

const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
const AUCUN: ParPart = { impot: 0, urssaf: 0, tva: 0, cfe: 0 };

export function DetailDuMois({ m, ouvert, onOuvrir, faits, base, jours, minimum, securite, aujourdhui }: {
  readonly m: MoisDuCompte; readonly ouvert: Sujet | null; readonly onOuvrir: (s: Sujet | null) => void; readonly faits: Faits;
  readonly base: BaseDeLaSuite; readonly jours: readonly JourDuCompte[]; readonly minimum: number; readonly securite: number; readonly aujourdhui: DateISO;
}) {
  const prevu = estPrevu(m);
  const ici = m.nature === 'aujourdhui';
  const flux = useMemo(() => (m.nature === 'reel' ? null : fluxDuMois(base, minimum, m.mois)), [base, minimum, m]);
  const c = useMemo(() => cascadeDuMois(m, prevu && flux !== null ? mouvementsPrevus(flux) : mouvementsDuMois(faits, m)), [m, prevu, flux, faits]);
  const enRetard = useMemo(() => (flux === null ? AUCUN : flux.sorties.filter((s) => s.le < aujourdhui)
    .reduce<ParPart>((r, s) => ({ ...r, [partDe(s.nature)]: r[partDe(s.nature)] + s.montant }), AUCUN)), [flux, aujourdhui]);
  const retard = CLES_PARTS.reduce((s, k) => s + enRetard[k], 0);
  const fin = finDuMoisISO(m.mois);

  /* La cascade : `x` avance de ligne en ligne, et chaque barre va de l'ancien au nouveau. */
  const etapes: Etape[] = [];
  let x = 0;
  for (const l of c.mouvements) {
    etapes.push({
      sujet: l.sujet, nom: NOM_SUJET[l.sujet], montant: l.montant, de: x, a: x += l.montant,
      ton: l.sujet === 'verifier' ? 'doute' : l.montant > 0 ? 'entre' : 'sort',
      ...(prevu && l.sujet === 'charges' && retard >= 0.5 ? { note: <span className={t.retard}><span aria-hidden="true">▲ </span>dont <Euro m={retard} /> en retard</span> } : {}),
      detail: prevu && flux !== null ? <Prevu sujet={l.sujet} flux={flux} mois={m.mois} aujourdhui={aujourdhui} />
        : <LignesConnues sujet={l.sujet} lignes={l.lignes} aujourdhui={aujourdhui} />
    });
  }
  etapes.push({ sujet: null, nom: `Balance ${deMois(moisSeul(m.mois))}`, montant: c.balance, de: 0, a: c.balance, ton: 'balance' });
  if (c.aConfirmer !== 0) {
    etapes.push({
      sujet: 'aConfirmer', nom: 'À confirmer', note: 'reçu, sans réponse sur ton relevé', montant: -c.aConfirmer, de: x, a: x -= c.aConfirmer, ton: 'doute',
      detail: <p className={t.renvoi}>Cet argent n’est ni à toi ni provisionné tant que tu n’as pas dit d’où il vient. <Repondre /></p>
    });
  }
  if (c.provisions !== 0 || c.paye > 0) {
    etapes.push({
      sujet: 'provisions', nom: c.provisions > 0 ? 'Pris sur tes provisions' : 'Mis en provisions', montant: c.provisions, de: x, a: x + c.provisions, ton: 'provisions',
      note: <DeCoteEtPaye deCote={c.misDeCote} paye={c.paye} prevu={prevu} />, detail: <Liste lignes={lignesDesProvisions(m, c.provisions, ici ? enRetard : AUCUN, vireDuMois(faits, m))} />
    });
  }
  etapes.push({
    sujet: 'toi', nom: 'Trésorerie nette', note: <><Euro m={m.aToi} /> en tout</>, montant: c.nette, de: 0, a: c.nette,
    ton: m.aToi < 0 ? 'negatif' : prevu && m.aToi < securite ? 'attention' : 'nette',
    detail: (
      <>
        <Liste lignes={lignesAToi(m, faits)} />
        {prevu && <Suspense fallback={null}><Courbe jours={jours} mois={m.mois} securite={securite} aujourdhui={aujourdhui} /></Suspense>}
      </>
    )
  });

  return (
    <div className={t.detail} aria-live="polite">
      <div className={t.detailTete}>
        <span>{majuscule(moisSeul(m.mois))}{m.mois.slice(0, 4) !== aujourdhui.slice(0, 4) && ` ${m.mois.slice(0, 4)}`}
          <small>{ici ? 'aujourd’hui, réel' : prevu ? `prévu au ${Number(fin.slice(8))}` : 'fin de mois, réel'}</small></span>{' '}
        <b className={m.solde < 0 ? t.negatif : undefined}><Euro m={m.solde} /></b>
      </div>
      <h3 className={t.titreCascade}>Les mouvements du mois <small>TTC<span>, comme à ta banque</span></small></h3>
      <Cascade etapes={etapes} prevu={prevu} ouvert={ouvert} onOuvrir={onOuvrir} />
    </div>
  );
}

/* ── La cascade ─────────────────────────────────────────────────────────── */

interface Etape {
  /** `null` : la balance, un total qui n'a rien à ouvrir. */
  readonly sujet: Sujet | null; readonly nom: string; readonly note?: ReactNode; readonly montant: number;
  readonly de: number; readonly a: number; readonly ton: 'entre' | 'sort' | 'doute' | 'balance' | 'provisions' | 'nette' | 'attention' | 'negatif'; readonly detail?: ReactNode;
}

function Cascade({ etapes, prevu, ouvert, onOuvrir }: {
  readonly etapes: readonly Etape[]; readonly prevu: boolean; readonly ouvert: Sujet | null; readonly onOuvrir: (s: Sujet | null) => void;
}) {
  const id = useId();
  const bouts = [0, ...etapes.map((e) => e.a)];
  const bas = Math.min(...bouts);
  const large = Math.max(1, Math.max(...bouts) - bas);
  const pc = (v: number): string => `${(v / large) * 100}%`;
  return (
    <ul className={prevu ? `${t.cascade} ${t.cascadePrevue}` : t.cascade}>
      {etapes.map((e) => {
        const corps = (
          <>
            <span className={t.nom}>{e.nom}{e.note !== undefined && <>{' '}<small>{e.note}</small></>}</span>{' '}
            <span className={t.piste} aria-hidden="true">
              <u style={{ left: pc(-bas) }} />
              {e.montant !== 0 && <i data-ton={e.ton} style={{ left: pc(Math.min(e.de, e.a) - bas), width: pc(Math.abs(e.a - e.de)) }} />}
            </span>{' '}
            <b><Euro m={e.montant} plus /></b>
          </>
        );
        const { sujet } = e;
        if (sujet === null) return <li key="balance" data-etape="balance"><div className={t.etape}>{corps}</div></li>;
        const deplie = ouvert === sujet;
        return (
          <li key={sujet} data-etape={sujet} data-ton={e.ton}>
            <button type="button" className={t.etape} aria-expanded={deplie} aria-controls={`${id}-${sujet}`} onClick={() => onOuvrir(deplie ? null : sujet)}>
              {corps}
              <svg className={t.chevron} viewBox="0 0 12 12" aria-hidden="true"><path d={deplie ? 'M2 8l4-4 4 4' : 'M2 4l4 4 4-4'} /></svg>
            </button>
            <div id={`${id}-${sujet}`} hidden={!deplie}>{deplie && e.detail}</div>
          </li>
        );
      })}
    </ul>
  );
}

/** « 3 541 € de côté, 750 € payés » : la provision ne bouge que de leur différence. */
function DeCoteEtPaye({ deCote, paye, prevu }: { readonly deCote: number; readonly paye: number; readonly prevu: boolean }) {
  return (
    <>
      {deCote !== 0 && <><Euro m={Math.abs(deCote)} /> {deCote > 0 ? 'de côté' : 'en trop, rendus'}</>}
      {deCote !== 0 && paye > 0 && ', '}
      {paye > 0 && <><Euro m={paye} /> {prevu ? 'à payer' : 'payés'}</>}
    </>
  );
}

const Repondre = () => <a className={t.lienVert} href="#/tresorerie/questions">Répondre&nbsp;›</a>;

function LignesConnues({ sujet, lignes, aujourdhui }: { readonly sujet: SujetDuMois; readonly lignes: readonly LigneDuMois[]; readonly aujourdhui: DateISO }) {
  return (
    <>
      <Liste lignes={lignes.map((l) => ({ cle: l.cle, nom: l.nom, note: leJour(l.le, aujourdhui), montant: l.montant, signe: true }))} />
      {sujet === 'verifier' && <Repondre />}
    </>
  );
}

/** Un mois à venir : les mêmes sujets, avec le geste de chaque ligne — pointer, payer, déclarer. */
function Prevu({ sujet, flux, mois, aujourdhui }: { readonly sujet: SujetDuMois; readonly flux: FluxDuMois; readonly mois: Mois; readonly aujourdhui: DateISO }) {
  return (
    <Suspense fallback={null}>
      {sujet === 'rentrees' ? <CeQuiEntre flux={flux} aujourdhui={aujourdhui} />
        : (sujet === 'charges' || sujet === 'depenses' || sujet === 'perso') && <CeQuiSort sujet={sujet} flux={flux} mois={mois} courant={aujourdhui.slice(0, 7) as Mois} aujourdhui={aujourdhui} />}
    </Suspense>
  );
}

function Liste({ lignes }: { readonly lignes: readonly LigneDuDetail[] }) {
  return (
    <ul className={t.lignesDuMois}>
      {lignes.map((l) => (
        l.detail !== undefined ? <li key={l.cle} className={t.pliable}>{l.detail}</li> : <li key={l.cle}>
          {l.teinte !== undefined && <i style={{ background: l.teinte }} aria-hidden="true" />}
          <span className={t.nom}>{l.nom}{l.note !== undefined && <> <small>{l.note}</small></>}</span>{' '}
          <span className={l.cle === 'gagne' && l.montant > 0 ? `${t.montant} ${t.credit}` : t.montant}><Euro m={l.montant} plus={l.signe === true} /></span>
        </li>
      ))}
    </ul>
  );
}

const RAISON = (e: number): string => (e < 0 ? 'mis de côté ou payé en plus' : 'mis de côté ou payé en moins');

/** Ce qui se cache derrière « Écarts de provisions » : charge par charge, la plus grosse d'abord. */
function EcartsDuMois({ m }: { readonly m: MoisDuCompte }) {
  const lignes = grand([
    ...CLES_PARTS.map((c) => ({ cle: c as string, nom: NOM_PART[c], montant: m.ecarts[c], signe: true, note: RAISON(m.ecarts[c]) })),
    { cle: 'autre', nom: 'Hors provisions', montant: m.ecarts.autre, signe: true, note: 'frais, intérêts, lignes sans réponse' }
  ]).filter((l) => Math.abs(l.montant) >= 0.5);
  return (
    <details>
      <summary><span className={t.nom}>Écarts de provisions <small>de quoi ils sont faits</small></span>{' '}<span className={t.montant}><Euro m={m.ecart} plus /></span></summary>
      <Liste lignes={lignes} />
      <p>{m.ecart < 0 ? 'En moins : cet argent a quitté ta trésorerie nette, surtout pour les provisions.' : 'En plus : cet argent est revenu à ta trésorerie nette.'}</p>
    </details>
  );
}

/** Ce que les virements du mois ont mis de côté pour l'impôt. */
const vireDuMois = (faits: Faits, m: MoisDuCompte): number =>
  faits.mouvementsBancaires.filter((x) => x.date.startsWith(m.mois)).reduce((s, x) => s + partsDuVirement(x).impot, 0);

function lignesAToi(m: MoisDuCompte, faits: Faits): readonly LigneDuDetail[] {
  const impot = vireDuMois(faits, m);
  const note = estPrevu(m)
    ? m.verseReporte > 0.5 ? <>dont <Euro m={m.verseReporte} /> restant de {moisSeul(decalerMois(m.mois, -1))}</> : undefined
    : impot > 0 ? <>hors <Euro m={impot} /> d’impôt</> : undefined;
  return grand([
    { cle: 'avant', nom: `Déjà là fin ${moisSeul(decalerMois(m.mois, -1))}`, montant: m.avant },
    { cle: 'gagne', nom: m.sansRecette ? 'Dépenses du mois' : 'Bénéfice après impôt du mois', montant: m.gagne, signe: true },
    { cle: 'verse', nom: 'Versé sur ton compte perso', montant: -m.verse, ...(note === undefined ? {} : { note }) },
    ...(Math.abs(m.ecart) > 30 ? [{ cle: 'ecart', nom: 'Écarts de provisions', montant: m.ecart, signe: true, detail: <EcartsDuMois m={m} /> }] : [])
  ]);
}

/** Ce que chaque provision a pris (−) ou rendu (+) dans le mois : leur somme est la ligne. */
function lignesDesProvisions(m: MoisDuCompte, total: number, enRetard: ParPart, vire: number): readonly LigneDuDetail[] {
  const bouge = arrondis(CLES_PARTS.map((c) => (m.veille?.provisions[c] ?? 0) - m.provisions[c]), total);
  // 600 € virés pour l'impôt sont payés, comme l'acompte : la cascade les compte ensemble.
  const paye = (c: (typeof CLES_PARTS)[number]): number => m.regle[c] + (c === 'impot' ? vire : 0);
  return grand(CLES_PARTS.map((c, i) => ({
    cle: c, nom: NOM_PART[c], montant: bouge[i] ?? 0, teinte: TEINTE[c], signe: true,
    ...(enRetard[c] >= 0.5 ? { note: <span className={t.retard}><span aria-hidden="true">▲ </span>dont <Euro m={enRetard[c]} /> en retard</span> }
      : paye(c) < 0.5 ? {} : { note: <>{estPrevu(m) ? 'à payer' : 'payé'} ce mois-ci&nbsp;: <Euro m={paye(c)} /></> })
  })).filter((l) => l.montant !== 0 || l.note !== undefined));
}
