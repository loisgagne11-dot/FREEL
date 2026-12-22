import { useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import {
  type Charge, type ChargesDeLAnnee, type CleCharge, type EtatDuPaiement, type PaiementDeCharge, type SuiteDeLAnnee, chargesDeLAnnee
} from '../../state/selecteurs.analyse.charges';
import type { DateISO } from '../../domain/types';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { Statut, type TonStatut } from '../components/Statut';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { centaine, jourEtMoisLong } from './Activite.analyse.lecture';
import { Phrase, Titre } from './Activite.analyse.pieces';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';
import c from './Activite.analyse.charges.module.css';

/**
 * « Impôts et cotisations » : prévu, payé, et ce qui cloche (planche
 * `analyse-prevu-paye.html`, validée le 22/12).
 *
 * Chaque barre est à l'échelle de la plus grande : une CFE de 214 € dessinée
 * pleine largeur se lisait aussi lourde que 16 000 € de cotisations.
 */

const COULEUR: Readonly<Record<CleCharge, string>> = {
  urssaf: 'var(--c-urssaf)', impot: 'var(--c-impot)', tva: 'var(--c-tva)', cfe: 'var(--c-cfe)'
};
type Ouvert = CleCharge | 'suite';

const nomDe = (cle: CleCharge, avecLiberatoire: boolean): string => ({
  urssaf: avecLiberatoire ? 'Cotisations, CFP et impôt libératoire' : 'Cotisations et CFP',
  impot: 'Impôt sur le revenu', tva: 'TVA', cfe: 'CFE'
})[cle];

/** « T3 2026 » → « 3ᵉ trimestre ». Un mois garde son nom. */
const nomDuPaiement = (nom: string): string =>
  nom.replace(/^T(\d) \d{4}/u, (_, n: string) => `${n}${n === '1' ? 'ᵉʳ' : 'ᵉ'} trimestre`);

export function CarteCharges({ annee, telephone }: { readonly annee: number; readonly telephone: boolean }) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const [ouvert, setOuvert] = useState<Ouvert | null>(null);
  const [confidentiel] = useConfidentialite();
  const aujourdhui = dateDuJour();
  const x = useMemo(() => chargesDeLAnnee(faits, annee), [faits, annee]);
  if (x.charges.length === 0 && x.nonCalculees.length === 0) return null;
  const plusGrand = Math.max(...x.charges.map((l) => l.prevu), 1);
  const charge = x.charges.find((l) => l.cle === ouvert);

  return (
    <section className={`${st.carte} ${c.carte}`} aria-labelledby={`${id}-titre`}>
      <div className={c.tete}>
        <Titre id={`${id}-titre`} libelleInfo="Comprendre les impôts et cotisations" info={<Explication x={x} />}>
          Impôts et cotisations de {annee}
        </Titre>
        <Statut {...(x.points === 0 ? { ton: 'ok', libelle: 'Rien d’anormal' }
          : { ton: x.enRetard > 0 ? 'retard' : 'attente', libelle: `${x.points} point${x.points > 1 ? 's' : ''} à vérifier` })} />
      </div>
      {x.charges.length > 0 && (<>
        <div className={c.total}>
          <p><b><Montant>{eur(x.paye)}</Montant></b> payés sur <strong><Montant>{eur(x.prevu)}</Montant></strong> prévus</p>
          {/* L'écart des deux nombres LUS : 1 484 € sur 3 482 € laissaient « 1 999 € ». */}
          <p>reste <strong><Montant>{eur(Math.max(0, Math.round(x.prevu) - Math.round(x.paye)))}</Montant></strong></p>
        </div>
        <p className={o.legende} aria-hidden="true">
          <span><i className={`${c.cle} ${c.clePayee}`} />payé</span>
          {x.enRetard > 0 && <span><i className={`${c.cle} ${c.retard}`} />en retard</span>}
          <span><i className={`${c.cle} ${c.cleReste}`} />reste à payer</span>
        </p>
      </>)}
      <ul className={c.lignes}>
        {x.charges.map((l) => (
          <li key={l.cle}>
            <button type="button" className={c.ligne} aria-haspopup="dialog" onClick={() => setOuvert(l.cle)}>
              <span className={c.nom}>
                <i className={st.point} style={{ background: COULEUR[l.cle] }} aria-hidden="true" />
                <span><b>{nomDe(l.cle, x.avecLiberatoire)}</b>{' '}<small>{noteDe(l, aujourdhui)}</small></span>
              </span>{' '}
              <Barre l={l} plusGrand={plusGrand} />
              <span className={c.montant}><b><Montant>{eur(l.paye)}</Montant></b>{' '}<small>sur <Montant>{eur(l.prevu)}</Montant></small></span>{' '}
              <span className={c.etat}><Statut {...etatDe(l, confidentiel)} /></span>
              <span className={o.chevron} aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
      {x.nonCalculees.map((n) => (
        <p key={n.cle} className={o.marque}><strong>◇ {nomDe(n.cle, false)}, non calculé&nbsp;:</strong> {n.motif}</p>
      ))}
      {x.suite !== null && (
        <button type="button" className={c.suite} aria-haspopup="dialog" onClick={() => setOuvert('suite')}>
          <span>D’ici le 31 décembre, si tes <Montant>{eur(x.suite.attendu)}</Montant> attendus arrivent</span>{' '}
          <b><Montant>≈&nbsp;+{eur(centaine(x.suite.total))}</Montant></b>
          <span className={o.chevron} aria-hidden="true">›</span>
        </button>
      )}
      {ouvert !== null && (charge !== undefined || x.suite !== null) && (
        <Volet titre={charge === undefined ? 'D’ici le 31 décembre' : nomDe(charge.cle, x.avecLiberatoire)} telephone={telephone} onFermer={() => setOuvert(null)}>
          {charge !== undefined ? <Detail l={charge} aujourdhui={aujourdhui} /> : x.suite !== null && <Suite s={x.suite} />}
        </Volet>
      )}
    </section>
  );
}

function Explication({ x }: { readonly x: ChargesDeLAnnee }) {
  return (<>
    <Phrase><b>Prévu</b>&nbsp;: ce que tes encaissements de {x.annee} te font devoir, même si ça se paie en {x.annee + 1}. L’impôt vient de ton simulateur.</Phrase>
    <Phrase><b>Payé</b>&nbsp;: ce que tu as déclaré payé pour {x.annee}, prélèvements et virements vers l’impôt compris.</Phrase>
    {x.payePourAvant > 0 && (
      <Phrase>Les <Montant>{eur(x.payePourAvant)}</Montant> payés en {x.annee} pour l’année d’avant n’y sont pas&nbsp;: ils se lisent en {x.annee - 1}.</Phrase>
    )}
  </>);
}

function Barre({ l, plusGrand }: { readonly l: Charge; readonly plusGrand: number }) {
  // Payé plus que prévu : la barre s'arrête à son prévu, l'écart se lit au volet.
  const paye = Math.min(l.paye, l.prevu);
  const retard = Math.min(l.enRetard, l.prevu - paye);
  const reste = l.prevu - paye - retard;
  return (
    <span className={c.barre} aria-hidden="true">
      <span style={{ width: `${Math.max(1.6, (100 * l.prevu) / plusGrand)}%` }}>
        {paye > 0 && <i style={{ flexGrow: paye, background: COULEUR[l.cle] }} />}
        {retard > 0 && <i className={c.retard} style={{ flexGrow: retard }} />}
        {reste > 0.5 && <i style={{ flexGrow: reste, background: `color-mix(in srgb, ${COULEUR[l.cle]} 24%, var(--card-a))` }} />}
      </span>
    </span>
  );
}

const premier = (l: Charge, ...etats: readonly EtatDuPaiement[]): PaiementDeCharge | undefined =>
  l.paiements.find((p) => etats.includes(p.etat));

/** Une ligne, une phrase : ce qui presse d'abord, sinon la prochaine date. */
function noteDe(l: Charge, aujourdhui: DateISO): string {
  if (l.incomplet !== null) return 'avis à saisir';
  const retard = premier(l, 'en_retard');
  if (retard !== undefined) {
    return `${nomDuPaiement(retard.nom)} pas payé${retard.date === null ? '' : `, limite ${jourEtMoisLong(retard.date, aujourdhui)}`}`;
  }
  if (premier(l, 'a_confirmer') !== undefined) return 'un débit t’attend au relevé';
  if (premier(l, 'a_pointer') !== undefined) return 'un prélèvement à pointer';
  const suivant = premier(l, 'a_venir');
  if (suivant === undefined) return 'tout est payé';
  // L'automne est la date du solde d'IMPÔT : une TVA sans date connue n'en a pas.
  if (suivant.date === null) return l.cle === 'impot' ? 'solde à payer à l’automne' : 'reste à payer, sans date connue';
  return `prochain paiement le ${jourEtMoisLong(suivant.date, aujourdhui)}`;
}

function etatDe(l: Charge, confidentiel: boolean): { readonly ton: TonStatut; readonly libelle: string } {
  if (l.enRetard > 0) return { ton: 'retard', libelle: confidentiel ? 'En retard' : `${eur(l.enRetard)} en retard` };
  if (l.incomplet !== null) return { ton: 'attente', libelle: 'À compléter' };
  if (premier(l, 'a_confirmer', 'a_pointer') !== undefined) return { ton: 'attente', libelle: 'À confirmer' };
  if (l.sansPeriode > 0) return { ton: 'attente', libelle: 'À rattacher' };
  if (l.ecart !== 0) return { ton: 'attente', libelle: 'Écart à vérifier' };
  return { ton: 'ok', libelle: premier(l, 'a_venir') === undefined ? 'Payé' : 'Normal' };
}

function Volet({ titre, telephone, onFermer, children }: {
  readonly titre: string; readonly telephone: boolean; readonly onFermer: () => void; readonly children: React.ReactNode;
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

const signe = (v: number): string => `${v > 0 ? '+' : '−'}${eur(Math.abs(v))}`;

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
  readonly ton: 'retard' | 'attente'; readonly titre: React.ReactNode; readonly lien: string | null; readonly geste: string; readonly children: React.ReactNode;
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
