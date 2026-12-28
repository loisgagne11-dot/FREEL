import { type ReactNode, useMemo } from 'react';
import type { Faits } from '../../state/schema';
import { dateDuJour, detailDuSolde } from '../../state/selecteurs';
import { type PaiementAbsent, paiementsAbsents } from '../../state/selecteurs.absentes';
import { verificationDuSolde } from '../../state/selecteurs.reglages';
import { VerifierLeSolde } from '../components/VerifierLeSolde';
import { beneficeNetDeLAnnee } from '../../state/selecteurs.analyse';
import { type MoisDuCompte, CLES_PARTS, NOM_PART } from '../../state/selecteurs.moisParMois';
import { etatPilote } from '../../state/selecteurs.pilote';
import { facturesRecuesDuMois } from '../../state/selecteurs.factureRecue';
import { VerserSurMonCompte } from '../components/VerserSurMonCompte';
import { type LigneDePart, compositionAToi, compositionDeLaProvision } from '../partsDuCompte';
import { useFaits } from '../../state/store';
import { deMois, leJour } from './Pilote.pieces';
import type { VoletDuCompte } from './Tresorerie.compte';
import { Declarer, Payer } from './Tresorerie.gestes';
import { moisSeul } from './Tresorerie.lecture';
import { type Cle, Euro, TITRE_PART, Volet } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';
import p from './Pilote.pieces.module.css';

/**
 * Ce qui s'ouvre au clic dans la Trésorerie : le solde et chacune de ses parts.
 */

const SUR = 'Sur ton compte';

export function VoletsDuCompte({ volet, connus, onFermer }: {
  readonly volet: VoletDuCompte; readonly connus: readonly (MoisDuCompte | null)[]; readonly onFermer: () => void;
}) {
  const faits = useFaits((e) => e.faits);
  switch (volet) {
    case 'solde': return <Volet titre="À qui est cet argent" surtitre={SUR} onFermer={onFermer}><Solde faits={faits} /></Volet>;
    case 'verifier': return <Volet titre="Compare avec ta banque" surtitre={SUR} onFermer={onFermer}><VerifierLeSolde onPlusTard={onFermer} onImporter={() => { onFermer(); window.location.hash = '#/tresorerie/releve'; }} /></Volet>;
    case 'toi': return <Volet titre={TITRE_PART.toi} surtitre={SUR} onFermer={onFermer}><AToi faits={faits} connus={connus} /></Volet>;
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
        <L total nom="Trésorerie nette" montant={aToi} />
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
        {e.tresorerie.sansReponse >= 0.5 && <L nom="Reçu, à confirmer" note="des rentrées sans réponse sur ton relevé" montant={-e.tresorerie.sansReponse} />}
      </ul>
      <Versable aToi={e.tresorerie.dispo} reserve={faits.reserve} versable={e.tresorerie.versable}>
        {/* Plus grande que le versable, la facture n'est pas « dedans » : la ligne se tait. */}
        {reste !== null && reste >= 1 && reste <= e.tresorerie.versable && (
          <L nom={`dont ${f.factures.length > 1 ? 'les factures' : 'la facture'} ${deMois(moisSeul(f.mois))}`} montant={reste} />
        )}
      </Versable>
      <DOuVientLeSolde faits={faits} />
    </>
  );
}

const GENRES: Readonly<Record<PaiementAbsent['genre'], readonly [string, string]>> = {
  depense: ['dépense notée payée', 'dépenses notées payées'], echeance: ['échéance notée payée', 'échéances notées payées'],
  recette: ['facture notée encaissée', 'factures notées encaissées'], compte: ['mouvement noté', 'mouvements notés']
};

/** Du solde de départ au solde du jour : la somme des lignes est le montant du haut, au centime. */
function DOuVientLeSolde({ faits }: { readonly faits: Faits }) {
  const aujourdhui = dateDuJour();
  const { montant, parts: x } = useMemo(() => detailDuSolde(faits), [faits]);
  const v = useMemo(() => verificationDuSolde(faits), [faits]);
  const absents = useMemo(() => paiementsAbsents(faits), [faits]);
  const note = x.recettes - x.depenses - x.echeances + x.compte;
  const n = x.nombres;
  return (
    <section aria-labelledby="dou-vient-le-solde">
      <h3 id="dou-vient-le-solde" className={t.bloc}>D’où vient ce solde</h3>
      <ul className={t.compte}>
        <L nom="Solde de départ" note={faits.soldeInitialAu === null ? 'sans date' : leJour(faits.soldeInitialAu, aujourdhui)} montant={x.depart} />
        {n.mouvements > 0 && <><L nom="Entrées du relevé" montant={x.entrees} /><L nom="Sorties du relevé" montant={-x.sorties} /></>}
        <L nom={n.mouvements > 0 ? 'Noté par toi, pas encore au relevé' : 'Noté par toi'} montant={note}
          {...(n.recettes + n.depenses + n.echeances + n.compte === 0 ? { note: 'rien pour l’instant' } : { note: [
            n.recettes > 0 && `${n.recettes} encaissement${n.recettes > 1 ? 's' : ''}`, n.depenses > 0 && `${n.depenses} dépense${n.depenses > 1 ? 's' : ''}`,
            n.echeances > 0 && `${n.echeances} échéance${n.echeances > 1 ? 's' : ''}`, n.compte > 0 && `${n.compte} mouvement${n.compte > 1 ? 's' : ''}`
          ].filter((m) => m !== false).join(', ') })} />
        <L total nom="Ton solde" montant={montant} />
      </ul>
      {v !== null && Math.abs(v.horsSolde) >= 0.5 && <p className={p.texte}>Ta banque compte aussi <Euro m={v.horsSolde} plus /> que tu as sortis de ton activité ou virés sur ton autre compte.</p>}
      {absents.length > 0 && (
        <>
          <p className={t.bloc}>Absent du relevé, pas compté dans le solde</p>
          <ul className={t.compte}>
            {(Object.keys(GENRES) as PaiementAbsent['genre'][]).map((g) => {
              const siens = absents.filter((a) => a.genre === g);
              const total = siens.reduce((s, a) => s + a.montant, 0);
              return siens.length > 0 && <L key={g} nom={`${siens.length} ${GENRES[g][siens.length > 1 ? 1 : 0]}`} montant={total}
                note={siens.slice(0, 3).map((a) => `${a.nom}, ${leJour(a.le, aujourdhui)}`).join(' · ') + (siens.length > 3 ? ` et ${siens.length - 3} de plus` : '')} />;
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function AToi({ faits, connus }: { readonly faits: Faits; readonly connus: readonly (MoisDuCompte | null)[] }) {
  const { tresorerie } = useMemo(() => etatPilote(faits), [faits]);
  const annee = Number(dateDuJour().slice(0, 4));
  const benefice = useMemo(() => { const b = beneficeNetDeLAnnee(faits, annee); return b.statut === 'refuse' ? null : b.valeur.composition.benefice; }, [faits, annee]);
  return (
    <>
      <Nombre><Euro m={tresorerie.dispo} /></Nombre>
      <ul className={t.compte}>{compositionAToi(connus, annee, benefice).map((l) => <L key={l.nom} nom={l.nom} montant={l.montant} {...noteDe(l)} />)}</ul>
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
