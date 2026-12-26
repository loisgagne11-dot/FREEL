import { type ReactNode, Suspense, useMemo } from 'react';
import { partsDuVirement } from '../../domain/calculs/banque.virement';
import { decalerMois } from '../../domain/calculs/periode';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits } from '../../state/schema';
import {
  type BaseDeLaSuite, type JourDuCompte, type MoisDuCompte, type ParPart, CLES_PARTS, NOM_PART, fluxDuMois, partDe, pointLePlusBas
} from '../../state/selecteurs.moisParMois';
import { finDuMoisISO } from '../../state/selecteurs.pipeline';
import { composantALaDemande } from '../composantALaDemande';
import { pourcentages } from './Pilote.pieces';
import { estPrevu, provisionsDe } from './Tresorerie.barres';
import { moisSeul } from './Tresorerie.lecture';
import { Euro, Groupe, TEINTE } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

/**
 * Le mois choisi sur le graphe, à sa droite ou dessous : son solde, puis ses
 * parts et ses mouvements en groupes pliables. Un mois à venir s'ouvrait dans un
 * volet, par-dessus le graphe qu'il expliquait.
 */
const CeQuiEntre = composantALaDemande(() => import('./Tresorerie.mois.avenir').then((m) => m.CeQuiEntre), true);
const CeQuiSort = composantALaDemande(() => import('./Tresorerie.mois.avenir').then((m) => m.CeQuiSort), true);
const Courbe = composantALaDemande(() => import('./Tresorerie.mois.avenir').then((m) => m.Courbe), true);

/** Les deux premiers sont aussi les deux parties d'une barre : les toucher les ouvre. */
export type Sujet = 'toi' | 'provisions' | 'entre' | 'sort';

interface LigneDuDetail { readonly cle: string; readonly nom: string; readonly note?: ReactNode; readonly montant: number; readonly teinte: string; readonly signe?: boolean; readonly pc?: number; readonly detail?: ReactNode }
const grand = (l: readonly LigneDuDetail[]): readonly LigneDuDetail[] => [...l].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));

const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
const AUCUN: ParPart = { impot: 0, urssaf: 0, tva: 0, cfe: 0 };

export function DetailDuMois({ m, ouvert, onOuvrir, faits, base, jours, minimum, securite, aujourdhui }: {
  readonly m: MoisDuCompte; readonly ouvert: Sujet | null; readonly onOuvrir: (s: Sujet | null) => void; readonly faits: Faits;
  readonly base: BaseDeLaSuite; readonly jours: readonly JourDuCompte[]; readonly minimum: number; readonly securite: number; readonly aujourdhui: DateISO;
}) {
  const prevu = estPrevu(m);
  const ici = m.nature === 'aujourdhui';
  const courant = aujourdhui.slice(0, 7) as Mois;
  const flux = useMemo(() => (m.nature === 'reel' ? null : fluxDuMois(base, minimum, m.mois)), [base, minimum, m]);
  const fin = finDuMoisISO(m.mois);
  const bas = prevu ? pointLePlusBas(jours, `${m.mois}-01` as DateISO, fin) : null;
  const provisions = provisionsDe(m);
  const enRetard = useMemo(() => (!ici || flux === null ? AUCUN : flux.sorties.filter((s) => s.le < aujourdhui)
    .reduce<ParPart>((r, s) => ({ ...r, [partDe(s.nature)]: r[partDe(s.nature)] + s.montant }), AUCUN)), [ici, flux, aujourdhui]);
  const parts = lignesDesProvisions(m, enRetard);
  const pleines = parts.filter((l) => l.montant >= 0.5);
  const groupe = (s: Sujet) => ({ ouvert: ouvert === s, onBasculer: () => onOuvrir(ouvert === s ? null : s) });
  const balance = flux === null ? 0 : flux.totalEntre - flux.totalSort;
  const n = flux === null ? 0 : flux.sorties.length + (flux.depenses >= 0.5 ? 1 : 0) + (flux.verse >= 0.5 ? 1 : 0);
  const dici = ici ? `d’ici la fin ${/^[aeiouyàâéèêëîïôùûü]/u.test(moisSeul(m.mois)) ? 'd’' : 'de '}${moisSeul(m.mois)}` : null;
  return (
    <div className={t.detail} aria-live="polite">
      <div className={t.detailTete}>
        <span>{majuscule(moisSeul(m.mois))}{m.mois.slice(0, 4) !== aujourdhui.slice(0, 4) && ` ${m.mois.slice(0, 4)}`}
          <small>{ici ? 'aujourd’hui, réel' : prevu ? <>prévu au {Number(fin.slice(8))} · <Euro m={balance} plus /> dans le mois</> : 'fin de mois, réel'}</small></span>{' '}
        <b className={m.solde < 0 ? t.negatif : undefined}><Euro m={m.solde} /></b>
      </div>
      <Groupe titre="Trésorerie nette" ton={m.aToi < 0 ? 'negatif' : prevu && m.aToi < securite ? 'attention' : 'sur'} valeur={<Euro m={m.aToi} />} {...groupe('toi')}
        note={bas !== null ? <>au plus bas <Euro m={bas.aToi} />, le {Number(bas.le.slice(8))}</>
          : m.solde > 0 && m.aToi > 0 ? `${Math.min(100, Math.round((m.aToi / m.solde) * 100))} % du compte` : 'tout le compte est provisionné'}>
        <Liste lignes={lignesAToi(m, faits)} />
        {prevu && <Suspense fallback={null}><Courbe jours={jours} mois={m.mois} securite={securite} aujourdhui={aujourdhui} /></Suspense>}
      </Groupe>
      {m.sansReponse >= 0.5 && <p className={t.sansReponse}><span className={t.attention}><span aria-hidden="true">◇ </span>À confirmer</span> <span><Euro m={m.sansReponse} /> reçus, sans réponse sur ton relevé</span></p>}
      <Groupe titre="Provisions" valeur={<Euro m={provisions} />} {...groupe('provisions')}
        note={pleines.length === 0 ? 'rien de côté' : pleines.map((l) => (l.cle === 'impot' ? 'impôt' : l.nom)).join(', ')}
        barre={pleines.length > 0 && <div className={t.bande} aria-hidden="true">{pleines.map((l) => <i key={l.cle} style={{ flex: `${l.montant} 1 0`, background: l.teinte }} />)}</div>}>
        <Liste lignes={parts} />
      </Groupe>
      {flux !== null && flux.entrees.length > 0 && (
        <Groupe titre="Ce qui entre" valeur={<Euro m={flux.totalEntre} plus />} {...groupe('entre')}
          note={<>{flux.entrees.length} paiement{flux.entrees.length > 1 ? 's' : ''}{dici !== null && ` ${dici}`}</>}>
          <Suspense fallback={null}><CeQuiEntre flux={flux} aujourdhui={aujourdhui} /></Suspense>
        </Groupe>
      )}
      {flux !== null && n > 0 && (
        <Groupe titre="Ce qui sort" valeur={<Euro m={-flux.totalSort} />} {...groupe('sort')}
          note={ici ? dici : `${n} dépense${n > 1 ? 's' : ''} et versement${n > 1 ? 's' : ''}`}>
          <Suspense fallback={null}><CeQuiSort flux={flux} mois={m.mois} courant={courant} aujourdhui={aujourdhui} /></Suspense>
        </Groupe>
      )}
    </div>
  );
}

function Liste({ lignes }: { readonly lignes: readonly LigneDuDetail[] }) {
  return (
    <ul className={t.lignesDuMois}>
      {lignes.map((l) => (
        l.detail !== undefined ? <li key={l.cle} className={t.pliable}>{l.detail}</li> : <li key={l.cle}>
          {l.pc !== undefined && <i style={{ background: l.teinte }} aria-hidden="true" />}
          <span className={t.nom}>{l.nom}{l.note !== undefined && <> <small>{l.note}</small></>}</span>{' '}
          {l.pc !== undefined && <><span className={t.pourcent}>{l.pc} %</span>{' '}</>}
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
    ...CLES_PARTS.map((c) => ({ cle: c as string, nom: NOM_PART[c], montant: m.ecarts[c], teinte: TEINTE[c], signe: true, note: RAISON(m.ecarts[c]) })),
    { cle: 'autre', nom: 'Hors provisions', montant: m.ecarts.autre, teinte: 'var(--bar-soft)', signe: true, note: 'frais, intérêts, lignes sans réponse' }
  ]).filter((l) => Math.abs(l.montant) >= 0.5);
  return (
    <details>
      <summary><span className={t.nom}>Écarts de provisions <small>de quoi ils sont faits</small></span>{' '}<span className={t.montant}><Euro m={m.ecart} plus /></span></summary>
      <Liste lignes={lignes} />
      <p>{m.ecart < 0 ? 'En moins : cet argent a quitté ta trésorerie nette, surtout pour les provisions.' : 'En plus : cet argent est revenu à ta trésorerie nette.'}</p>
    </details>
  );
}

function lignesAToi(m: MoisDuCompte, faits: Faits): readonly LigneDuDetail[] {
  const impot = faits.mouvementsBancaires.filter((x) => x.date.startsWith(m.mois)).reduce((s, x) => s + partsDuVirement(x).impot, 0);
  const note = estPrevu(m)
    ? m.verseReporte > 0.5 ? <>dont <Euro m={m.verseReporte} /> restant de {moisSeul(decalerMois(m.mois, -1))}</> : undefined
    : impot > 0 ? <>hors <Euro m={impot} /> d’impôt</> : undefined;
  return grand([
    { cle: 'avant', nom: `Déjà là fin ${moisSeul(decalerMois(m.mois, -1))}`, montant: m.avant, teinte: 'var(--green)' },
    { cle: 'gagne', nom: m.sansRecette ? 'Dépenses du mois' : 'Bénéfice après impôt du mois', montant: m.gagne, teinte: 'var(--green-lite)', signe: true },
    { cle: 'verse', nom: 'Versé sur ton compte perso', montant: -m.verse, teinte: 'var(--muted-2)', ...(note === undefined ? {} : { note }) },
    ...(Math.abs(m.ecart) > 30 ? [{ cle: 'ecart', nom: 'Écarts de provisions', montant: m.ecart, teinte: 'var(--bar-soft)', signe: true, detail: <EcartsDuMois m={m} /> }] : [])
  ]);
}

function lignesDesProvisions(m: MoisDuCompte, enRetard: ParPart): readonly LigneDuDetail[] {
  const parts = CLES_PARTS.filter((c) => m.provisions[c] >= 0.5 || m.regle[c] >= 0.5);
  const pc = pourcentages(parts.map((c) => Math.max(0, m.provisions[c])));
  return grand(parts.map((c, i) => ({
    cle: c, nom: NOM_PART[c], montant: m.provisions[c], teinte: TEINTE[c], pc: pc[i] ?? 0,
    ...(enRetard[c] >= 0.5 ? { note: <span className={t.retard}><span aria-hidden="true">▲ </span>dont <Euro m={enRetard[c]} /> en retard</span> }
      : m.regle[c] < 0.5 ? {} : { note: <>{estPrevu(m) ? 'à payer' : 'payé'} ce mois-ci&nbsp;: <Euro m={m.regle[c]} /></> })
  })));
}
