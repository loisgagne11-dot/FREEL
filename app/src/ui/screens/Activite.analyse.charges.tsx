import { type ReactNode, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, tvaSupposeeDesEncaissementsSansTva } from '../../state/selecteurs';
import {
  type Charge, type ChargesDeLAnnee, type CleCharge, type EtatDuPaiement, type PaiementDeCharge, type SuiteDeLAnnee, chargesDeLAnnee
} from '../../state/selecteurs.analyse.charges';
import type { DateISO } from '../../domain/types';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { Statut, type TonStatut } from '../components/Statut';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { centaine, jourEtMoisLong, signe } from './Activite.analyse.lecture';
import { MOIS_COURTS, rangDuMois } from './Activite.missions.titre';
import { type ClePart, type CleVolet, type Ouvrir, type Part, type Verse, Phrase, partEntiere } from './Activite.analyse.pieces';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';
import c from './Activite.analyse.charges.module.css';

/**
 * Où va chaque euro encaissé, et ce qui en est payé (planche
 * `analyse-propositions.html`, validée le 22/12). La liste de l'anneau et la
 * carte « Impôts et cotisations » (lot 91) n'en font plus qu'une.
 *
 * Chaque barre est à l'échelle de la plus grande : une CFE de 214 € dessinée
 * pleine largeur se lisait aussi lourde que 16 000 € de cotisations.
 */

/** « T3 2026 » → « 3ᵉ trimestre ». Un mois garde son nom. */
const nomDuPaiement = (nom: string): string =>
  nom.replace(/^T(\d) \d{4}/u, (_, n: string) => `${n}${n === '1' ? 'ᵉʳ' : 'ᵉ'} trimestre`);

export function OuVaLEncaisse({ parts, encaisse, annee, annuel, verse, volet, telephone, onOuvrir }: {
  readonly parts: readonly Part[]; readonly encaisse: number; readonly verse: Verse | null;
  /** `null` depuis la création : un payé de toujours sur un dû de toujours ne dit rien. */
  readonly annee: number | null;
  /** Faux sur un trimestre ou un mois : les parts sont les leurs, le payé celui de l'année. */
  readonly annuel: boolean;
  readonly volet: CleVolet | null; readonly telephone: boolean; readonly onOuvrir: Ouvrir;
}) {
  const faits = useFaits((e) => e.faits);
  const [ouvert, setOuvert] = useState<CleCharge | 'suite' | null>(null);
  const [confidentiel] = useConfidentialite();
  const aujourdhui = dateDuJour();
  const x = useMemo(() => (annee === null ? null : chargesDeLAnnee(faits, annee)), [faits, annee]);
  const chargeDe = (cle: string): Charge | undefined => (annuel ? x?.charges.find((l) => l.cle === cle) : undefined);
  const tva = chargeDe('tva');
  // « En plus de ton chiffre d'affaires » était faux de cette part-là : sur une
  // facture payée sans TVA, la taxe due est DANS le montant reçu.
  const dedans = useMemo(() => (annee === null ? 0 : tvaSupposeeDesEncaissementsSansTva(faits, annee)), [faits, annee]);
  // Une part nulle sans échéance n'a rien à dire ; un impôt pas calculé, si.
  const lignes = parts.filter((p) => p.montant === null || p.montant !== 0 || chargeDe(p.cle) !== undefined);
  const plusGrand = Math.max(1, ...lignes.map((p) => p.montant ?? 0), tva?.prevu ?? 0);
  const charge = ouvert === null ? undefined : chargeDe(ouvert);
  const points = x === null || x.charges.length === 0 ? null : (
    <Statut {...(x.points === 0 ? { ton: 'ok', libelle: 'Rien d’anormal' }
      : { ton: x.enRetard > 0 ? 'retard' : 'attente', libelle: `${x.points} point${x.points > 1 ? 's' : ''} à vérifier` })} />
  );
  if (encaisse <= 0 && (x === null || x.charges.length === 0)) {
    return <p className={o.marque}>Rien d’encaissé sur la période&nbsp;: aucune part à répartir.</p>;
  }
  const ouvrirLaPart = (p: Part): void => {
    if (p.cle !== 'benefice' && p.cle !== 'depenses' && chargeDe(p.cle) !== undefined) setOuvert(p.cle);
    else onOuvrir(p.cle);
  };
  return (<>
    <div className={c.tete}>
      <h3>Où vont tes <Montant>{eur(encaisse)}</Montant> HT encaissés</h3>
      {annuel && points}
      {annuel && x !== null && (
        <p className={o.legende} aria-hidden="true">
          <span><i className={`${c.cle} ${c.clePayee}`} />payé ou versé</span>
          {x.enRetard > 0 && <span><i className={`${c.cle} ${c.retard}`} />en retard</span>}
          <span><i className={`${c.cle} ${c.cleReste}`} />reste</span>
        </p>
      )}
    </div>
    <ul className={c.lignes}>
      {lignes.map((p) => {
        const l = chargeDe(p.cle);
        return (
          <Ligne
            key={p.cle} nom={p.nom} fond={p.fond}
            montant={p.montant} part={p.montant === null || encaisse <= 0 ? '' : partEntiere(p.montant, encaisse)} plusGrand={plusGrand}
            {...suiviDe(p, l, verse, x?.avecLiberatoire === true, annuel)}
            etat={etatDeLaPart(p, l, verse, x?.avecLiberatoire === true, annee !== null, aujourdhui, confidentiel)}
            ouvert={volet === p.cle || ouvert === p.cle} onOuvrir={() => ouvrirLaPart(p)}
          />
        );
      })}
    </ul>
    {tva !== undefined && (<>
      <p className={c.sep}>{dedans === 0 ? 'En plus de ton chiffre d’affaires, encaissée pour l’État' : 'La TVA, due à l’État'}</p>
      <ul className={c.lignes}>
        <Ligne
          nom="TVA" fond="var(--c-tva)" montant={tva.prevu} part="" plusGrand={plusGrand} {...suiviDeLaCharge(tva, tva.prevu)}
          etat={<Etat l={tva} aujourdhui={aujourdhui} confidentiel={confidentiel} />} ouvert={ouvert === 'tva'} onOuvrir={() => setOuvert('tva')}
        />
      </ul>
      {dedans > 0 && (
        <p className={o.marque}>
          <strong>◇ <Montant>{eur(dedans)}</Montant> de TVA encore dans tes <Montant>{eur(encaisse)}</Montant>&nbsp;:</strong>{' '}
          tu la dois sur des factures payées sans TVA. Fixe-la sur chacune, et ton chiffre d’affaires baisse
          d’autant. <a className={c.lien} href="#/factures">Ouvrir Factures</a>
        </p>
      )}
    </>)}
    {annuel && x?.nonCalculees.filter((n) => n.cle !== 'impot').map((n) => (
      <p key={n.cle} className={o.marque}><strong>◇ {nomDe(n.cle, false)}, non calculé&nbsp;:</strong> {n.motif}</p>
    ))}
    {x !== null && x.charges.length > 0 && (
      <div className={c.bas}>
        <p>
          {annuel ? 'Impôts' : `Sur l’année ${annee ?? ''}, impôts`}{x.charges.some((l) => l.cle === 'tva') ? ', cotisations et TVA' : ' et cotisations'}&nbsp;: <b><Montant>{eur(x.paye)}</Montant></b> payés
          sur <b><Montant>{eur(x.prevu)}</Montant></b>, reste{' '}
          <b><Montant>{eur(resteLu(x))}</Montant></b>
          <EcartDesPayes x={x} />
        </p>
        <Info libelle="Comprendre le payé et le reste"><Explication x={x} /></Info>
        <a className={c.lien} href="#/activite/ecarts">Voir les courbes</a>
        {!annuel && points}
        {x.suite !== null && (
          <button type="button" className={c.suite} aria-haspopup="dialog" onClick={() => setOuvert('suite')}>
            <Montant>≈&nbsp;+{eur(centaine(x.suite.total))}</Montant> d’ici le 31 déc. <span className={o.chevron} aria-hidden="true">›</span>
          </button>
        )}
      </div>
    )}
    {ouvert !== null && x !== null && (charge !== undefined || x.suite !== null) && (
      <Volet titre={charge === undefined ? 'D’ici le 31 décembre' : nomDe(charge.cle, x.avecLiberatoire)} telephone={telephone} onFermer={() => setOuvert(null)}>
        {charge === undefined ? x.suite !== null && <Suite s={x.suite} /> : (<>
          <Detail l={charge} aujourdhui={aujourdhui} />
          {(charge.cle === 'urssaf' || (charge.cle === 'impot' && x.annee < Number(aujourdhui.slice(0, 4)))) && (
            <a className={`${c.geste} ${c.calcul}`} href={`#/activite/ecarts-${charge.cle}-${x.annee}`}>Voir les courbes, prévu et payé</a>
          )}{' '}
          {charge.cle !== 'tva' && (
            <button type="button" className={`${c.geste} ${c.calcul}`} onClick={() => { setOuvert(null); onOuvrir(charge.cle as ClePart); }}>
              Voir comment c’est calculé
            </button>
          )}
        </>)}
      </Volet>
    )}
  </>);
}

/** Payé moins calculé, sur ce qui est déjà soldé ; zéro quand aucun paiement ne s'en écarte. */
const ecartLu = (x: ChargesDeLAnnee): number =>
  (x.charges.every((l) => l.ecart === 0) ? 0 : Math.round(x.paye) + Math.round(x.reste) - Math.round(x.prevu));

/* Sans écart, la différence des deux nombres LUS : 1 484 € sur 3 482 € laissaient « 1 999 € ». */
const resteLu = (x: ChargesDeLAnnee): number =>
  (ecartLu(x) === 0 ? Math.max(0, Math.round(x.prevu) - Math.round(x.paye)) : Math.round(x.reste));

/** L'écart n'est pas un reste à payer : il se dit à part, pour que les trois nombres fassent le prévu. */
function EcartDesPayes({ x }: { readonly x: ChargesDeLAnnee }) {
  const ecart = ecartLu(x);
  if (ecart === 0) return null;
  return <>, <Montant>{eur(Math.abs(ecart))}</Montant> payés en {ecart < 0 ? 'moins' : 'plus'} que le calcul</>;
}

const nomDe = (cle: CleCharge, avecLiberatoire: boolean): string => ({
  urssaf: avecLiberatoire ? 'Cotisations, CFP et impôt libératoire' : 'Cotisations et CFP',
  impot: 'Impôt sur le revenu', tva: 'TVA', cfe: 'CFE'
})[cle];

interface Suivi {
  /** Les fractions de la barre, sur 1 ; sans suivi, elle est pleine. */
  readonly paye: number; readonly retard: number;
  readonly dit: ReactNode;
}
const PLEIN: Suivi = { paye: 1, retard: 0, dit: null };

/** Payé plus que prévu : la barre s'arrête à son prévu, l'écart se lit au volet. */
function suiviDeLaCharge(l: Charge, montant: number): Suivi {
  if (l.prevu <= 0) return { ...PLEIN, paye: 0 };
  const paye = Math.min(l.paye, l.prevu);
  /* Un acompte au versement libératoire couvre cotisations ET impôt : le « sur »
     n'est écrit que là où il n'est pas le montant de la ligne. */
  const sur = Math.abs(l.prevu - montant) > 2;
  return {
    paye: paye / l.prevu, retard: Math.min(l.enRetard, l.prevu - paye) / l.prevu,
    dit: <><Montant>{eur(l.paye)}</Montant> payé{l.paye >= 2 ? 's' : ''}{sur && <> sur <Montant>{eur(l.prevu)}</Montant>, impôt compris</>}</>
  };
}

function suiviDe(p: Part, l: Charge | undefined, verse: Verse | null, liberatoire: boolean, annuel: boolean): Suivi {
  if (p.cle === 'benefice') {
    return verse === null || (p.montant ?? 0) <= 0 ? { ...PLEIN, paye: 0 } : { ...PLEIN, paye: Math.min(1, verse.montant / (p.montant ?? 1)) };
  }
  if (l !== undefined) return suiviDeLaCharge(l, p.montant ?? 0);
  // Une dépense est un paiement ; l'impôt libératoire part avec les cotisations.
  return p.cle === 'depenses' || !annuel || liberatoire ? PLEIN : { ...PLEIN, paye: 0 };
}

function etatDeLaPart(
  p: Part, l: Charge | undefined, verse: Verse | null, liberatoire: boolean, annuel: boolean, aujourdhui: DateISO, confidentiel: boolean
): ReactNode {
  if (p.cle === 'benefice') {
    if (verse === null || verse.montant <= 0) return null;
    return (
      <span className={o.bon}>
        <Montant>{eur(verse.montant)}</Montant> déjà versés{verse.surMois === null ? '' : `, sur ${verse.surMois} mois connu${verse.surMois > 1 ? 's' : ''}`}
      </span>
    );
  }
  if (p.montant === null) return 'non calculé';
  if (l !== undefined) return <Etat l={l} aujourdhui={aujourdhui} confidentiel={confidentiel} />;
  if (p.cle === 'depenses') return <span className={o.bon}>● tout est payé</span>;
  return p.cle === 'impot' && annuel && liberatoire ? 'payé avec tes cotisations' : null;
}

/** « 27 sept. », « 1er mai » : la colonne ne tient pas « septembre ». */
const jourCourt = (d: DateISO): string =>
  `${Number(d.slice(8, 10)) === 1 ? '1er' : Number(d.slice(8, 10))} ${MOIS_COURTS[rangDuMois(d)] ?? ''}`;

/** Ce qui cloche en pastille ; ce qui suit son cours, en une date. */
function Etat({ l, aujourdhui, confidentiel }: { readonly l: Charge; readonly aujourdhui: DateISO; readonly confidentiel: boolean }) {
  const e = etatDe(l, confidentiel);
  if (e.ton !== 'ok') return <Statut {...e} />;
  const suivant = premier(l, 'a_venir');
  if (suivant === undefined) return <span className={o.bon}>● tout est payé</span>;
  // L'automne est la date du solde d'IMPÔT : une TVA sans date connue n'en a pas.
  if (suivant.date === null) return <>{l.cle === 'impot' ? 'solde à l’automne' : 'sans date connue'}</>;
  const annee = suivant.date.slice(0, 4);
  return <>prochain le {jourCourt(suivant.date)}{annee === aujourdhui.slice(0, 4) ? '' : ` ${annee}`}</>;
}

function Ligne({ nom, fond, montant, part, plusGrand, paye, retard, dit, etat, ouvert, onOuvrir }: Suivi & {
  readonly nom: string; readonly fond: string; readonly montant: number | null; readonly part: string; readonly plusGrand: number;
  readonly etat: ReactNode; readonly ouvert: boolean; readonly onOuvrir: () => void;
}) {
  const reste = 1 - paye - retard;
  return (
    <li>
      <button type="button" className={c.ligne} aria-haspopup="dialog" aria-expanded={ouvert} onClick={onOuvrir}>
        <span className={c.nom}><i className={st.point} style={{ background: fond }} aria-hidden="true" /><b>{nom}</b></span>{' '}
        <span className={c.barre} aria-hidden="true">
          {montant !== null && montant > 0 && (
            <span style={{ width: `${Math.max(1.2, (100 * montant) / plusGrand)}%` }}>
              {paye > 0 && <i style={{ flexGrow: paye, background: fond }} />}
              {retard > 0 && <i className={c.retard} style={{ flexGrow: retard }} />}
              {reste > 0.005 && <i style={{ flexGrow: reste, background: `color-mix(in srgb, ${fond} 26%, var(--card-a))` }} />}
            </span>
          )}
        </span>
        <span className={c.montant}>{montant === null ? '—' : <Montant>{eur(montant)}</Montant>}</span>{' '}
        <span className={c.part}>{part}</span>{' '}
        <span className={c.suivi}><span className={c.paye}>{dit}</span>{' '}<span className={c.etat}>{etat}</span></span>
        <span className={o.chevron} aria-hidden="true">›</span>
      </button>
    </li>
  );
}

function Explication({ x }: { readonly x: ChargesDeLAnnee }) {
  return (<>
    <Phrase><b>À payer</b>&nbsp;: ce que tes encaissements de {x.annee} te font devoir, même si ça se paie en {x.annee + 1}. L’impôt vient de ton simulateur.</Phrase>
    <Phrase><b>Payé</b>&nbsp;: ce que tu as déclaré payé pour {x.annee}, prélèvements et virements vers l’impôt compris.</Phrase>
    {x.payePourAvant > 0 && (
      <Phrase>Les <Montant>{eur(x.payePourAvant)}</Montant> payés en {x.annee} pour l’année d’avant n’y sont pas&nbsp;: ils se lisent en {x.annee - 1}.</Phrase>
    )}
  </>);
}

const premier = (l: Charge, ...etats: readonly EtatDuPaiement[]): PaiementDeCharge | undefined =>
  l.paiements.find((p) => etats.includes(p.etat));

function etatDe(l: Charge, confidentiel: boolean): { readonly ton: TonStatut; readonly libelle: string } {
  if (l.enRetard > 0) return { ton: 'retard', libelle: confidentiel ? 'En retard' : `${eur(l.enRetard)} en retard` };
  if (l.incomplet !== null) return { ton: 'attente', libelle: 'À compléter' };
  if (premier(l, 'a_confirmer', 'a_pointer') !== undefined) return { ton: 'attente', libelle: 'À confirmer' };
  if (l.sansPeriode > 0) return { ton: 'attente', libelle: 'À rattacher' };
  if (l.ecart !== 0) return { ton: 'attente', libelle: 'Écart à vérifier' };
  return { ton: 'ok', libelle: premier(l, 'a_venir') === undefined ? 'Payé' : 'Normal' };
}

function Volet({ titre, telephone, onFermer, children }: {
  readonly titre: string; readonly telephone: boolean; readonly onFermer: () => void; readonly children: ReactNode;
}) {
  return (
    <Sheet ouvert titre={titre} variante={telephone ? 'volet' : 'panneau'} onFermer={onFermer}>
      {telephone && <div className={o.teteVolet} aria-hidden="true"><p>{titre}</p></div>}
      <div className={o.nu}>{children}</div>
    </Sheet>
  );
}

/** Un écart de l'arrondi à l'euro n'en est pas un : l'URSSAF appelle 2 335 € pour 2 334,60. */
const ecartDuPaiement = (p: PaiementDeCharge): number => {
  const e = p.prevu === null || p.paye === null ? 0 : p.paye - p.prevu;
  return Math.abs(e) > 1 ? e : 0;
};

function EtatDuPaiementLu({ p, aujourdhui }: { readonly p: PaiementDeCharge; readonly aujourdhui: DateISO }) {
  const quand = p.date === null ? '' : jourEtMoisLong(p.date, aujourdhui);
  const e = ecartDuPaiement(p);
  if (p.etat === 'paye') return e === 0 ? <>● {quand}</> : <span className={c.attention}>◇ <Montant>{signe(e)}</Montant></span>;
  if (p.etat === 'en_retard') return <span className={c.alerte}>▲ {quand}</span>;
  if (p.etat === 'a_confirmer' || p.etat === 'a_pointer') return <span className={c.attention}>◇ {quand}</span>;
  return <>○ {quand || 'à venir'}</>;
}

function Detail({ l, aujourdhui }: { readonly l: Charge; readonly aujourdhui: DateISO }) {
  const retard = premier(l, 'en_retard');
  const attente = premier(l, 'a_confirmer', 'a_pointer');
  const ecart = l.paiements.find((p) => ecartDuPaiement(p) !== 0);
  return (<>
    <p className={c.tetiere}><b><Montant>{eur(l.paye)}</Montant></b> payés sur <Montant>{eur(l.prevu)}</Montant></p>
    {l.paiements.length > 0 && (
      <table className={c.table}>
        <thead><tr><th scope="col">Paiement</th><th scope="col">Prévu</th><th scope="col">Payé</th><th scope="col">État</th></tr></thead>
        <tbody>
          {l.paiements.map((p) => (
            <tr key={p.cle}>
              <th scope="row">{nomDuPaiement(p.nom)}</th>
              <td>{p.prevu === null ? '—' : <Montant>{eur(p.prevu)}</Montant>}</td>
              <td>{p.paye === null ? '—' : <Montant>{eur(p.paye)}</Montant>}</td>
              <td><EtatDuPaiementLu p={p} aujourdhui={aujourdhui} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
    {retard !== undefined && (
      <Encart ton="retard" titre={<><Montant>{eur(l.enRetard)}</Montant> en retard</>} lien={lienObligation(retard)} geste="Ouvrir dans Obligations">
        {nomDuPaiement(retard.nom)}&nbsp;: aucun paiement noté{retard.date === null ? '' : `, la limite était le ${jourEtMoisLong(retard.date, aujourdhui)}`}. S’il est parti, note-le.
      </Encart>
    )}
    {attente !== undefined && (
      <Encart ton="attente" titre="Sans doute déjà payé" lien="#/tresorerie/releve" geste="Répondre au relevé">
        {attente.etat === 'a_confirmer' ? <>Ton relevé montre un débit de <Montant>{eur(attente.prevu ?? 0)}</Montant> qui lui ressemble. Il attend ta réponse.</>
          : 'La date de prélèvement est passée. Vérifie-la sur ton relevé, puis note le paiement.'}
      </Encart>
    )}
    {l.sansPeriode > 0 && (
      <Encart ton="attente" titre={<><Montant>{eur(l.sansPeriode)}</Montant> payés, sans période</>} lien="#/obligations" geste="Choisir la période">
        Ce paiement Urssaf ne dit pas quel trimestre ou quel mois il règle&nbsp;: il n’est pas compté ici. Corrige-le dans Obligations, « Période réglée ».
      </Encart>
    )}
    {l.ecart !== 0 && (
      <Encart ton="attente" titre={<><Montant>{eur(Math.abs(l.ecart))}</Montant> de {l.ecart < 0 ? 'moins' : 'plus'} que le calcul</>}
        lien={ecart === undefined ? null : lienObligation(ecart)} geste="Vérifier le montant">
        {l.ecartEstLaCfp ? 'C’est exactement ta CFP (0,2 %), absente des montants payés. Compare avec ton avis Urssaf.'
          : l.cle === 'impot' ? 'Ton avis d’impôt et ton simulateur ne disent pas le même montant. Vérifie ton foyer dans Réglages.'
            : 'Compare avec le montant de ta déclaration.'}
      </Encart>
    )}
    {l.incomplet !== null && <p className={o.marque}><strong>◇</strong> {l.incomplet} <a className={c.lien} href="#/obligations">Ouvrir Obligations</a></p>}
    {l.suppose !== null && <p className={o.marque}><strong>◇ Montant supposé.</strong> {l.suppose}</p>}
  </>);
}

const lienObligation = (p: PaiementDeCharge): string | null => (p.obligation === null ? null : `#/obligations/${encodeURIComponent(p.obligation)}`);

function Encart({ ton, titre, lien, geste, children }: {
  readonly ton: 'retard' | 'attente'; readonly titre: ReactNode; readonly lien: string | null; readonly geste: string; readonly children: ReactNode;
}) {
  return (
    <div className={ton === 'retard' ? `${c.encart} ${c.encartRetard}` : c.encart}>
      <h3>{ton === 'retard' ? '▲' : '◇'} {titre}</h3>
      <p>{children}</p>
      {lien !== null && <a className={c.geste} href={lien}>{geste}</a>}
    </div>
  );
}

function Suite({ s }: { readonly s: SuiteDeLAnnee }) {
  const parts = [
    { nom: 'Cotisations et CFP', montant: s.cotisations }, { nom: 'TVA, encaissée en plus', montant: s.tva },
    ...(s.impot === null ? [] : [{ nom: 'Impôt sur le revenu', montant: s.impot }])
  ].filter((p) => p.montant !== 0).sort((a, b) => b.montant - a.montant);
  return (<>
    <p className={c.tetiere}><b><Montant>≈&nbsp;+{eur(centaine(s.total))}</Montant></b> sur <Montant>{eur(s.attendu)}</Montant> attendus</p>
    <table className={c.table}>
      <tbody>
        {parts.map((p) => <tr key={p.nom}><th scope="row">{p.nom}</th><td><Montant>{eur(p.montant)}</Montant></td></tr>)}
        <tr><th scope="row"><b>En plus à provisionner</b></th><td><b><Montant>{eur(s.total)}</Montant></b></td></tr>
      </tbody>
    </table>
    {s.impot === null && <p className={o.marque}>◇ Sans l’impôt sur le revenu, qui ne se calcule pas encore.</p>}
  </>);
}
