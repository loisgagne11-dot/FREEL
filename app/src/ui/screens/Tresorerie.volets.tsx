import { type ReactNode, Suspense, useMemo, useState } from 'react';
import type { PeriodeUrssaf } from '../../domain/calculs/declarations';
import type { Echeance } from '../../domain/calculs/provisions';
import type { SortieDeCharge } from '../../domain/calculs/sortiesDeCharges';
import { decalerMois } from '../../domain/calculs/periode';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { enregistrerPaiement } from '../../state/ecritures.echeances';
import { dateDuJour, echeancesDuComptePro } from '../../state/selecteurs';
import {
  type JourDuCompte, type MoisDuCompte, CLES_PARTS, NOM_PART, attendusDuMois, compteDuMois, jourApresJour, premiereAnnee
} from '../../state/selecteurs.moisParMois';
import { etatPilote } from '../../state/selecteurs.pilote';
import { facturesRecuesDuMois } from '../../state/selecteurs.factureRecue';
import { finDuMoisISO } from '../../state/selecteurs.pipeline';
import { ecrituresRapprochables } from '../../state/selecteurs.rapprochement';
import { LIBELLE_NATURE_MOUVEMENT } from '../../domain/calculs/mouvementsCompte';
import { DeclarationUrssaf } from '../components/DeclarationUrssaf';
import { FormulairePaiement } from '../components/FormulairePaiement';
import { VerserSurMonCompte } from '../components/VerserSurMonCompte';
import { useToast } from '../components/Toasts';
import { composantALaDemande } from '../composantALaDemande';
import { type LigneDePart, compositionAToi, compositionDeLaProvision } from '../partsDuCompte';
import { useFaits } from '../../state/store';
import { deMois, leJour } from './Pilote.pieces';
import { LigneRapprochee, Questions, type VoletDuCompte } from './Tresorerie.compte';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import type { MoisOuvert } from './Tresorerie.barres';
import { ChoixAnnee, type Cle, Euro, TITRE_PART, Volet } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';
import p from './Pilote.pieces.module.css';

/**
 * Ce qui s'ouvre au clic dans la Trésorerie : le solde et chacune de ses parts,
 * les questions du relevé, tous les mouvements, un mois à venir.
 */
const MouvementsDuCompte = composantALaDemande(() => import('../components/MouvementsDuCompte').then((m) => m.MouvementsDuCompte), false);
const Encaissements = composantALaDemande(() => import('../components/Encaissements').then((m) => m.Encaissements), false);

const SUR = 'Sur ton compte';

export function VoletsDuCompte({ volet, connus, onFermer }: {
  readonly volet: VoletDuCompte; readonly connus: readonly (MoisDuCompte | null)[]; readonly onFermer: () => void;
}) {
  const faits = useFaits((e) => e.faits);
  switch (volet) {
    case 'solde': return <Volet titre="À qui est cet argent" surtitre={SUR} onFermer={onFermer}><Solde faits={faits} /></Volet>;
    case 'toi': return <Volet titre={TITRE_PART.toi} surtitre={SUR} onFermer={onFermer}><AToi faits={faits} connus={connus} /></Volet>;
    case 'questions': return <Volet titre="Ton relevé" onFermer={onFermer}><Questions max={30} lignes={6} /></Volet>;
    case 'mouvements': return <TousLesMouvements faits={faits} onFermer={onFermer} />;
    default: return <Volet titre={TITRE_PART[volet]} surtitre={SUR} onFermer={onFermer}><Provision faits={faits} cle={volet} /></Volet>;
  }
}

/* ── Les pièces ─────────────────────────────────────────────────────────── */

const Nombre = ({ children }: { readonly children: ReactNode }) => <p className={p.nombre}>{children}</p>;

function L({ nom, note, montant, total = false, children }: {
  readonly nom: ReactNode; readonly note?: ReactNode; readonly montant: number; readonly total?: boolean; readonly children?: ReactNode;
}) {
  return (
    <li className={total ? t.total : undefined}>
      <span>{nom}{note !== undefined && <small>{note}</small>}</span>{' '}
      <span className={t.v}><Euro m={montant} /></span>
      {children}
    </li>
  );
}

const noteDe = (l: LigneDePart): { note?: ReactNode } =>
  (l.retard === true ? { note: <><b className={t.retard}><span aria-hidden="true">▲ </span>en retard</b> · {l.note}</> }
    : l.aVerifier === true ? { note: <><b className={t.attention}><span aria-hidden="true">◇ </span>à vérifier</b> · {l.note}</> } : l.note === undefined ? {} : { note: l.note });

/** « Tu peux te verser », et le bouton — seulement quand il y a de quoi. */
function Versable({ aToi, reserve, versable, children }: {
  readonly aToi: number; readonly reserve: number; readonly versable: Parameters<typeof VerserSurMonCompte>[0]['versable']; readonly children?: ReactNode;
}) {
  return (
    <>
      <ul className={t.compte}>
        <L total nom="À toi" montant={aToi} />
        <L nom="Trésorerie de sécurité" montant={-reserve} />
        <L total nom="Tu peux te verser" montant={versable} />
        {children}
      </ul>
      {versable >= 1 && (
        <VerserSurMonCompte versable={versable}
          bouton={(ouvrir) => <button type="button" className={`${t.bouton} ${t.vert} ${t.pleineLargeur}`} onClick={ouvrir}>Me verser</button>} />
      )}
    </>
  );
}

/* ── Le solde et ses parts ──────────────────────────────────────────────── */

function Solde({ faits }: { readonly faits: Faits }) {
  const e = useMemo(() => etatPilote(faits), [faits]);
  const f = useMemo(() => facturesRecuesDuMois(faits), [faits]);
  const v = e.provisionsParNature;
  const parts = CLES_PARTS.map((cle) => ({ cle, montant: cle === 'urssaf' ? v.urssaf + v.cfp : v[cle] }))
    .filter((x) => x.montant >= 0.5 || (x.cle === 'impot' && e.foyerIncomplet !== null)).sort((a, b) => b.montant - a.montant);
  const reste = f.reste?.reste ?? null;
  return (
    <>
      <Nombre><Euro m={e.tresorerie.solde} /></Nombre>
      <ul className={t.compte}>
        {parts.map((x) => (x.cle === 'impot' && e.foyerIncomplet !== null
          ? <li key={x.cle}><span>{NOM_PART[x.cle]}</span> <span className={t.attention}>◇ à compléter</span></li>
          : <L key={x.cle} nom={NOM_PART[x.cle]} montant={-x.montant} />))}
      </ul>
      <Versable aToi={e.tresorerie.dispo} reserve={faits.reserve} versable={e.tresorerie.versable}>
        {/* Plus grande que le versable, la facture n'est pas « dedans » : la ligne se tait. */}
        {reste !== null && reste >= 1 && reste <= e.tresorerie.versable && (
          <L nom={`dont ${f.factures.length > 1 ? 'les factures' : 'la facture'} ${deMois(moisSeul(f.mois))}`} montant={reste} />
        )}
      </Versable>
    </>
  );
}

function AToi({ faits, connus }: { readonly faits: Faits; readonly connus: readonly (MoisDuCompte | null)[] }) {
  const { tresorerie } = useMemo(() => etatPilote(faits), [faits]);
  const annee = Number(dateDuJour().slice(0, 4));
  return (
    <>
      <Nombre><Euro m={tresorerie.dispo} /></Nombre>
      <ul className={t.compte}>{compositionAToi(connus, annee).map((l) => <L key={l.nom} nom={l.nom} montant={l.montant} {...noteDe(l)} />)}</ul>
      <Versable aToi={tresorerie.dispo} reserve={faits.reserve} versable={tresorerie.versable} />
    </>
  );
}

function Provision({ faits, cle }: { readonly faits: Faits; readonly cle: Exclude<Cle, 'toi'> }) {
  const c = useMemo(() => compositionDeLaProvision(faits, cle), [faits, cle]);
  const { foyerIncomplet } = useMemo(() => etatPilote(faits), [faits]);
  const annee = dateDuJour().slice(0, 4);
  const incomplet = cle === 'impot' && foyerIncomplet !== null;
  const enPlus = c.paye.retire;
  const payes = c.paye.lignes.length > 0 && (
    <>
      <p className={t.bloc}>{enPlus ? 'Déjà payé, retiré' : `Déjà payé en ${annee}, sorti du compte`}</p>
      <ul className={t.compte}>
        {c.paye.lignes.map((l, i) => <L key={`${l.nom}-${i}`} nom={l.nom} montant={enPlus ? -l.montant : l.montant} note={<><span className={t.sur}>✓</span> {l.note}</>} />)}
      </ul>
    </>
  );
  const premier = c.aPayer[0];
  return (
    <>
      <Nombre>{incomplet ? '—' : <Euro m={c.total} />}</Nombre>
      {incomplet && <p className={p.texte}><span className={t.attention}>◇ À compléter</span>&nbsp;: ton impôt dépend de ton foyer. <a href="#/reglages/impot">Compléter mon foyer</a></p>}
      <ul className={t.compte}>{c.calcul.map((l, i) => <L key={`${l.nom}-${i}`} nom={l.nom} montant={l.montant} {...noteDe(l)} />)}</ul>
      {enPlus && payes}
      {!incomplet && <ul className={t.compte}><L total nom="Reste provisionné" montant={c.total} {...(c.paye.lignes.length === 0 ? { note: 'rien n’est encore payé' } : {})} /></ul>}
      {!enPlus && payes}
      {c.aDeclarer !== null
        ? <Declarer periode={c.aDeclarer} libelle={`Déclarer : ${c.aDeclarer.libelle}`} grand />
        : premier !== undefined && <Payer key={premier.id} e={premier} libelle={cle === 'cfe' ? 'Marquer payée' : 'Marquer payé'} grand />}
      {c.calcul.some((l) => l.aVerifier === true) && <a className={`${t.bouton} ${t.vert} ${t.pleineLargeur}`} href="#/factures">Voir les factures</a>}
      <a className={`${t.bouton} ${t.pleineLargeur}`} href="#/obligations">Voir dans Obligations</a>
    </>
  );
}

/* ── Les gestes, les mêmes qu'à l'échéancier ────────────────────────────── */

const classeDe = (grand: boolean): string => (grand ? `${t.bouton} ${t.vert} ${t.pleineLargeur}` : t.geste ?? '');

const Declarer = ({ periode, libelle, grand = false }: { readonly periode: PeriodeUrssaf; readonly libelle: string; readonly grand?: boolean }) =>
  <DeclarationUrssaf periode={periode} libelle={libelle} classeDeclencheur={classeDe(grand)} classeConteneur={t.forme} />;

function Payer({ e, libelle, grand = false }: { readonly e: Echeance; readonly libelle: string; readonly grand?: boolean }) {
  const signaler = useToast();
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert) return <button type="button" className={classeDe(grand)} onClick={() => setOuvert(true)}>{libelle}</button>;
  return (
    <div className={t.forme}>
      <FormulairePaiement focaliser montantAppele={e.montant} libelleValider="Confirmer le paiement" onAnnuler={() => setOuvert(false)}
        onValider={(le, montant) => { enregistrerPaiement(e.id, le, montant); signaler('Paiement enregistré, retiré de ce qui est provisionné.'); }} />
    </div>
  );
}

/* ── Tous les mouvements ────────────────────────────────────────────────── */

function TousLesMouvements({ faits, onFermer }: { readonly faits: Faits; readonly onFermer: () => void }) {
  const aujourdhui = dateDuJour();
  const courante = Number(aujourdhui.slice(0, 4));
  const [an, setAn] = useState(courante);
  const [ajout, setAjout] = useState(false);
  const ecritures = useMemo(() => new Map(ecrituresRapprochables(faits).map((e) => [e.id, e])), [faits]);
  const lignes = [
    ...faits.mouvementsBancaires.map((m) => ({
      date: m.date, cle: m.id,
      rendu: <LigneRapprochee key={m.id} m={m} faits={faits} ecriture={m.rapprocheAvec === null ? null : ecritures.get(m.rapprocheAvec) ?? null} />
    })),
    ...faits.mouvementsDuCompte.map((m) => ({
      date: m.date, cle: m.id,
      rendu: (
        <li key={m.id} className={t.mouvement}>
          <span className={t.jour}>{`${m.date.slice(8, 10)}/${m.date.slice(5, 7)}`}</span>{' '}
          <span className={t.quoi}>{m.libelle || LIBELLE_NATURE_MOUVEMENT[m.nature]}<small>noté par toi</small></span>{' '}
          <span className={t.valeur}><Euro m={m.montant} /></span>
        </li>
      )
    }))
  ].filter((x) => x.date.startsWith(String(an))).sort((a, b) => b.date.localeCompare(a.date));
  const mois = [...new Set(lignes.map((l) => l.date.slice(0, 7) as Mois))];
  const plusAncien = faits.mouvementsBancaires.reduce((m, x) => Math.min(m, Number(x.date.slice(0, 4))), premiereAnnee(faits));
  return (
    <Volet titre="Tous les mouvements" onFermer={onFermer}>
      <div className={t.titreEtAnnee}>
        <p className={t.legende}>{lignes.length === 0 ? 'Aucun mouvement' : `${lignes.length} mouvement${lignes.length > 1 ? 's' : ''}`}</p>
        <ChoixAnnee an={an} de={plusAncien} a={courante} onAn={setAn} />
      </div>
      {mois.map((m) => (
        <section key={m} aria-label={moisEtAnnee(m)}>
          <h3 className={t.moisTitre}>{majuscule(moisSeul(m))}</h3>
          <ul className={t.lignes}>{lignes.filter((l) => l.date.startsWith(m)).map((l) => l.rendu)}</ul>
        </section>
      ))}
      {lignes.length === 0 && <p className={t.rien}>Rien de noté en {an}. Importe un relevé, ou note toi-même un mouvement.</p>}
      <a className={`${t.bouton} ${t.pleineLargeur}`} href="#/tresorerie/releve" onClick={onFermer}>
        {faits.mouvementsBancaires.length === 0 ? 'Importer un relevé' : 'Ouvrir le relevé, corriger une ligne'}
      </a>
      <button type="button" className={`${t.bouton} ${t.pleineLargeur}`} onClick={() => setAjout(true)}>Noter un mouvement à la main</button>
      {ajout && <Suspense fallback={null}><MouvementsDuCompte ouvert onFermer={() => setAjout(false)} /></Suspense>}
    </Volet>
  );
}
const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/* ── Un mois, ligne à ligne ─────────────────────────────────────────────── */

const NOM_SORTIE: Readonly<Record<SortieDeCharge['nature'], string>> = { urssaf: 'URSSAF', cfp: 'Formation professionnelle', impot: 'Impôt', tva: 'TVA', cfe: 'CFE' };

/** Le geste d'une sortie : payer l'appel, ou déclarer la période close ; rien pour une période en cours. */
function GesteDeSortie({ s, faits }: { readonly s: SortieDeCharge; readonly faits: Faits }) {
  const e = echeancesDuComptePro(faits).find((x) => x.payeeLe === null && x.nature === s.nature && x.echeanceLe === s.le);
  if (e !== undefined) return <Payer e={e} libelle="Payer" />;
  if (s.nature !== 'urssaf') return null;
  const periode = compositionDeLaProvision(faits, 'urssaf').aDeclarer;
  return periode === null || periode.limite !== s.le ? null : <Declarer periode={periode} libelle="Déclarer" />;
}

/**
 * Un mois à venir. Le premier porte aussi ce qui reste du mois en cours : la
 * barre d'aujourd'hui est ton compte de ce soir, pas celui du 30 au soir. Sans
 * cette ligne, la balance ne retombait pas sur la différence des deux soldes.
 */
export function VoletDuMois({ ouvert, onFermer }: { readonly ouvert: MoisOuvert; readonly onFermer: () => void }) {
  const { mois, base, minimum } = ouvert;
  const faits = useFaits((e) => e.faits);
  const [pointage, setPointage] = useState<string | null>(null);
  const c = useMemo(() => compteDuMois(base, minimum, mois), [base, minimum, mois]);
  const jours = useMemo(() => jourApresJour(base, minimum), [base, minimum]);
  if (c === null) return null;
  const courant = mois === base.horizon[0];
  const { aujourdhui } = base;
  const attendus = [...attendusDuMois(base, mois)].sort((a, b) => a.le.localeCompare(b.le));
  const sorties = [...c.sorties].sort((a, b) => a.le.localeCompare(b.le));
  const provisionne = c.solde - c.aToi;
  if (pointage !== null) {
    return <Suspense fallback={null}><Encaissements cible={pointage} onFermer={() => { setPointage(null); onFermer(); }} /></Suspense>;
  }
  return (
    <Volet titre={courant ? `Ce qui reste à venir en ${moisSeul(mois)}` : majuscule(moisEtAnnee(mois))} surtitre="Prévu" onFermer={onFermer}>
      <Nombre><span className={c.balance >= 0 ? t.sur : t.negatif}><Euro m={c.balance} plus /></span></Nombre>
      {attendus.length > 0 && <p className={t.bloc}>Entrées</p>}
      <ul className={t.compte}>
        {attendus.map((a, i) => (
          <L key={`${a.recetteId ?? a.missionId}-${i}`} nom={a.clientNom || 'Client'} montant={a.montant + a.tva}
            note={a.source === 'planning' ? `mission au planning, le ${leJour(a.le, aujourdhui)}`
              : a.le <= aujourdhui ? <><b className={t.retard}><span aria-hidden="true">▲ </span>en retard</b> · facture envoyée</>
                : `facture envoyée, le ${leJour(a.le, aujourdhui)}`}>
            {a.recetteId !== null && <button type="button" className={t.geste} onClick={() => setPointage(a.recetteId)}>Pointer</button>}
          </L>
        ))}
      </ul>
      <p className={t.bloc}>Sorties</p>
      <ul className={t.compte}>
        {sorties.map((s, i) => (
          <L key={`${s.nature}-${s.le}-${i}`} nom={NOM_SORTIE[s.nature]} montant={-s.montant}
            note={s.le < aujourdhui ? <><b className={t.retard}><span aria-hidden="true">▲ </span>en retard</b> · limite {leJour(s.le, aujourdhui)}</>
              : s.jourInconnu === true ? `courant ${moisSeul(mois)}` : `le ${leJour(s.le, aujourdhui)}`}>
            <GesteDeSortie s={s} faits={faits} />
          </L>
        ))}
        {c.depenses >= 0.5 && <L nom="Dépenses prévues" note="la moyenne de tes mois" montant={-c.depenses} />}
        {c.verse >= 0.5 && <L nom="Versé à toi" note={courant ? 'ce qui manque à ton minimum souhaité' : 'ton minimum souhaité'} montant={-c.verse} />}
        {Math.abs(c.reporte) >= 0.5 && <L nom={`Reste ${deMois(moisSeul(decalerMois(mois, -1)))}`} note="ce qui doit encore entrer et sortir d’ici là" montant={c.reporte} />}
        <L total nom="Balance du mois" montant={c.balance} />
      </ul>
      <ul className={t.compte}>
        <L nom="Solde en fin de mois" montant={c.solde} />
        <L nom="Provisions" montant={-provisionne} />
        <L total nom="À toi" montant={c.aToi} />
      </ul>
      <Courbe jours={jours} mois={mois} securite={faits.reserve} aujourdhui={aujourdhui} />
      <a className={`${t.bouton} ${t.pleineLargeur}`} href="#/obligations">Voir l’échéancier</a>
    </Volet>
  );
}

/** « À toi », jour après jour : le creux qu'une fin de mois ne montre pas. */
function Courbe({ jours, mois, securite, aujourdhui }: {
  readonly jours: readonly JourDuCompte[]; readonly mois: Mois; readonly securite: number; readonly aujourdhui: DateISO;
}) {
  const fin = finDuMoisISO(mois);
  const du = (mois === aujourdhui.slice(0, 7) ? aujourdhui : `${mois}-01`) as DateISO;
  const veille = jours.filter((j) => j.le < du).at(-1);
  const dedans = jours.filter((j) => j.le >= du && j.le <= fin);
  const depart = veille ?? dedans[0];
  if (depart === undefined || du === fin) return null;
  const nb = Number(fin.slice(8));
  const d0 = Number(du.slice(8));
  const x = (d: string): number => 4 + ((Number(d.slice(8)) - d0) / (nb - d0)) * 352;
  const valeurs = [depart.aToi, ...dedans.map((j) => j.aToi)];
  const haut = Math.max(securite, 0, ...valeurs);
  const bas = Math.min(0, ...valeurs);
  const y = (v: number): number => 10 + ((haut - v) / Math.max(1, haut - bas)) * 80;
  /* En marches : entre deux dates, rien ne bouge. Une oblique dirait que
     l'argent s'écoule un peu chaque jour. */
  const trace = dedans.reduce((s, j) => `${s}H${x(j.le).toFixed(1)}V${y(j.aToi).toFixed(1)}`, `M4 ${y(depart.aToi).toFixed(1)}`) + 'H356';
  const creux = [{ le: du, aToi: depart.aToi }, ...dedans].reduce((m, j) => (j.aToi < m.aToi - 0.004 ? j : m));
  return (
    <div className={t.courbe}>
      <div><span>À toi, jour après jour</span> <b><Euro m={creux.aToi} /></b></div>
      <p>au plus bas le {leJour(creux.le, aujourdhui)}{securite > 0 && <>, sécurité <Euro m={securite} /></>}</p>
      <svg viewBox="0 0 360 112" role="img" aria-label={`Ce qui est à toi, jour après jour en ${moisEtAnnee(mois)}, au plus bas le ${leJour(creux.le, aujourdhui)}`}>
        {securite > 0 && <line className={t.securite} x1="4" x2="356" y1={y(securite)} y2={y(securite)} />}
        <line className={t.axe} x1="4" x2="356" y1={y(0)} y2={y(0)} />
        <path d={trace} fill="none" stroke="var(--green)" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx={x(creux.le)} cy={y(creux.aToi)} r="5" fill="var(--card-a)" strokeWidth="2.4"
          stroke={`var(--${creux.aToi < 0 ? 'red' : creux.aToi < securite ? 'amber' : 'text'})`} />
        <text x="4" y="108">{leJour(du, aujourdhui)}</text><text x="356" y="108" textAnchor="end">{leJour(fin, aujourdhui)}</text>
      </svg>
    </div>
  );
}
