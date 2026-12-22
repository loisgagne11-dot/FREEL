import { useMemo } from 'react';
import type { DateISO } from '../../domain/types';
import { type FacturesRecues, type PartDeFacture, facturesRecuesDuMois } from '../../state/selecteurs.factureRecue';
import { useFaits } from '../../state/store';
import { FoyerAIncompleter } from '../components/FoyerAIncompleter';
import { Montant } from '../components/Montant';
import { VerserSurMonCompte } from '../components/VerserSurMonCompte';
import { eur } from '../format';
import { useTelephone } from '../useTelephone';
import { moisSeul } from './Tresorerie.lecture';
import { BarreDesParts, Equation, Etat, Eur, Ligne, type Ouvrir, type Part, Phrase, Titre, leJour } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/**
 * « À toi sur la facture reçue » : le seul grand chiffre du Pilote (décision 43).
 *
 * Trois montants à te verser cohabitaient — le tenable, le plafond du mois, la
 * part de la facture — et aucun ne disait lequel suivre. Celui-ci répond à la
 * question du propriétaire : de ce qui vient d'arriver, combien est à moi, et
 * combien puis-je encore en prendre. Les deux autres sont dans Trésorerie.
 */
export function CarteFactureRecue({ aujourdhui, onOuvrir }: { readonly aujourdhui: DateISO; readonly onOuvrir: Ouvrir }) {
  const faits = useFaits((e) => e.faits);
  const f = useMemo(() => facturesRecuesDuMois(faits), [faits]);
  const telephone = useTelephone();
  const attendue = f.factures.length === 0 ? f.prochaine : null;
  const titre = attendue !== null ? 'À toi sur la prochaine facture'
    : f.factures.length > 1 ? 'À toi sur les factures reçues' : 'À toi sur la facture reçue';
  return (
    <section className={`${p.carte} ${st.heros}`} aria-labelledby="facture-recue">
      <Titre id="facture-recue" mono info={<ExplicationDeLaFacture />}>{titre}</Titre>
      {f.foyerIncomplet !== null ? (
        <p className={st.sur}>
          Ta part d’impôt n’est pas encore calculable&nbsp;: rien ne s’affiche plutôt qu’un montant qui la
          compterait pour zéro. <FoyerAIncompleter manquants={f.foyerIncomplet} />
        </p>
      ) : f.factures.length > 0 && f.aToi !== null ? (
        <>
          <button type="button" className={st.ouvre} aria-haspopup="dialog" onClick={() => onOuvrir('facture')}>
            <span className={st.grand}><Montant><Chiffre texte={eur(f.aToi)} /></Montant></span>{' '}
            <span className={st.sur}><Provenance f={f} aujourdhui={aujourdhui} court={telephone} /> <i aria-hidden="true">›</i></span>
          </button>
          <Parts factures={f.factures} />
          {f.reste !== null && <Reste f={f} telephone={telephone} />}
        </>
      ) : attendue !== null && attendue.aToi !== null ? (
        <>
          <p className={`${st.grand} ${st.prevu}`}><em>≈</em><Montant><Chiffre texte={eur(attendue.aToi)} /></Montant></p>
          <p className={st.sur}>
            sur <Montant>{eur(attendue.recu)}</Montant> attendus le {leJour(attendue.attendueLe, aujourdhui)} · {attendue.clientNom}
          </p>
          <Parts factures={[attendue]} />
          <p className={st.pastille}><Etat ton="neutre">rien reçu en {moisSeul(f.mois)}</Etat></p>
        </>
      ) : f.factures.length > 0 || attendue !== null ? (
        <p className={st.sur}>Ta part d’impôt n’est pas encore calculable&nbsp;: aucun montant ne s’affiche sans elle.</p>
      ) : (
        <>
          <p className={st.sur}>Dès qu’un client te règle, ta part s’affiche ici.</p>
          <p className={st.pastille}><Etat ton="neutre">rien reçu en {moisSeul(f.mois)}</Etat></p>
        </>
      )}
    </section>
  );
}

const ExplicationDeLaFacture = () => (
  <>
    <Phrase>Ce qui est à toi sur la facture arrivée ce mois-ci&nbsp;: le montant reçu, moins la TVA, l’URSSAF et ta part d’impôt.</Phrase>
    <Phrase><b>L’impôt</b> vient de ton simulateur&nbsp;: l’impôt prévu pour l’année, réparti sur ce que tu encaisses.</Phrase>
    <Phrase><b>Encore versable</b> retire l’avoir, les dépenses du mois et ce que tu t’es déjà versé.</Phrase>
  </>
);

/** Le nombre en grand, la devise en petit : l'espace de `eur()` est insécable, parfois fine. */
export function Chiffre({ texte }: { readonly texte: string }) {
  const coupure = texte.search(/[\s\u00a0\u202f](?=\S*$)/u);
  if (coupure < 0) return <>{texte}</>;
  return <>{texte.slice(0, coupure)}<small className={st.devise}>{'\u00a0'}{texte.slice(coupure + 1)}</small></>;
}

function Provenance({ f, aujourdhui, court }: { readonly f: FacturesRecues; readonly aujourdhui: DateISO; readonly court: boolean }) {
  const seule = f.factures.length === 1 ? f.factures[0] : undefined;
  const recu = <Montant>{eur(f.recu)}</Montant>;
  if (seule === undefined) return <>sur {recu} reçus en {moisSeul(f.mois)} · {f.factures.length} factures</>;
  return <>sur {recu} reçus le {leJour(seule.recueLe, aujourdhui)}{court ? '' : ` · ${seule.clientNom}`}</>;
}

function Parts({ factures }: { readonly factures: readonly PartDeFacture[] }) {
  const total = (lire: (f: PartDeFacture) => number): number => factures.reduce((t, f) => t + lire(f), 0);
  const parts: readonly Part[] = [
    { nom: 'à toi', teinte: 'toi', montant: total((f) => f.aToi ?? 0) },
    { nom: 'impôt', teinte: 'impot', montant: total((f) => f.impot ?? 0) },
    { nom: 'URSSAF', teinte: 'urssaf', montant: total((f) => f.urssaf) },
    { nom: 'TVA', teinte: 'tva', montant: total((f) => f.tva) }
  ];
  return <BarreDesParts tout="Ce que tu as reçu" parts={parts} />;
}

/**
 * De « à toi » à « encore versable ». Au téléphone, le seul résultat et le geste :
 * la soustraction est dans le détail, sous le chiffre.
 */
function Reste({ f, telephone }: { readonly f: FacturesRecues; readonly telephone: boolean }) {
  const r = f.reste;
  if (r === null) return null;
  const verser = r.encoreVersable > 0 && (
    <VerserSurMonCompte versable={r.encoreVersable} bouton={(ouvrir) => (
      <button type="button" className={st.verser} onClick={ouvrir}>
        Me verser{telephone ? '' : <> <Montant>{eur(r.encoreVersable)}</Montant></>}
      </button>
    )} />
  );
  const aLaisser = r.aLaisser > 0 && (
    <p className={st.aLaisser}>
      <Etat ton="attention"><span className={st.horsEcran}>à savoir</span></Etat>{' '}
      {telephone ? <><Montant>{eur(r.aLaisser)}</Montant> restent sur ton compte&nbsp;: ils servent</> : <>Ces <Montant>{eur(r.aLaisser)}</Montant> servent</>}{' '}
      à payer ce que tu dois et à garder ta trésorerie de sécurité.
    </p>
  );
  if (telephone) {
    return (
      <>
        <div className={st.reste}>
          <span>Encore versable<b><Eur m={r.encoreVersable} /></b></span>
          {verser}
        </div>
        {aLaisser}
      </>
    );
  }
  return (
    <>
      <div className={st.soustraction}>
        <Equation>
          {r.avoirs !== 0 && <Ligne nom="Avoir remboursé"><Eur m={-r.avoirs} /></Ligne>}
          {r.depenses !== 0 && <Ligne nom="Dépenses du mois"><Eur m={-r.depenses} /></Ligne>}
          {r.verse !== 0 && <Ligne nom="Déjà versé pour toi"><Eur m={-r.verse} /></Ligne>}
          {r.aLaisser > 0 && <Ligne nom="À laisser sur ton compte"><Eur m={-r.aLaisser} /></Ligne>}
          <Ligne nom="Encore versable" total><Eur m={r.encoreVersable} /></Ligne>
        </Equation>
      </div>
      {aLaisser}
      {verser}
    </>
  );
}
