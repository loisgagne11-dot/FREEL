import { useMemo } from 'react';
import type { DateISO } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { facturesAEncaisser } from '../../state/selecteurs.aEncaisser';
import { type FacturesRecues, type PartDeFacture, type ResteDuMois, facturesRecuesDuMois } from '../../state/selecteurs.factureRecue';
import { recuDe } from '../../state/selecteurs.rapprochement';
import { useFaits } from '../../state/store';
import { FoyerAIncompleter } from '../components/FoyerAIncompleter';
import { Montant } from '../components/Montant';
import { VerserSurMonCompte } from '../components/VerserSurMonCompte';
import { eur } from '../format';
import { useTelephone } from '../useTelephone';
import { moisSeul } from './Tresorerie.lecture';
import { BarreDesParts, Etat, Eur, type Ouvrir, type Part, Phrase, Porte, Titre, deMois, leJour } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/**
 * Ce que la facture reçue rapporte, puis ce qu'il en reste à te verser
 * (décision 69, planche `termes-comptables.html`).
 *
 * « Encore à te verser » tenait la tête, et le bénéfice se lisait en petit sur
 * la barre : la question du propriétaire vient dans l'autre ordre. Combien me
 * rapporte cette facture, puis combien puis-je en prendre. Les deux montants ne
 * se confondent plus, chacun a son nom et sa ligne.
 */
export function CarteFactureRecue({ aujourdhui, onOuvrir }: { readonly aujourdhui: DateISO; readonly onOuvrir: Ouvrir }) {
  const faits = useFaits((e) => e.faits);
  const f = useMemo(() => facturesRecuesDuMois(faits), [faits]);
  const telephone = useTelephone();
  const attendue = f.factures.length === 0 ? f.prochaine : null;
  const r = f.reste;
  /* Au téléphone, la ligne est dans « Cette semaine » : la page tient sur un écran. */
  const suivant = !telephone && <ProchainPaiement faits={faits} aujourdhui={aujourdhui} apres={attendue?.id ?? null} onOuvrir={onOuvrir} />;
  return (
    <section className={`${p.carte} ${st.heros}`} aria-labelledby="facture-recue">
      <Titre id="facture-recue" info={<ExplicationDeLaFacture />}
        lien={r !== null && !telephone && <button type="button" className={p.lienBouton} aria-haspopup="dialog" onClick={() => onOuvrir('facture')}>Le détail <span aria-hidden="true">&nbsp;›</span></button>}>
        Bénéfice après impôt
      </Titre>
      {(f.factures.length > 0 || attendue !== null) && (
        <p className={st.deQuoi}>{attendue !== null ? 'du prochain paiement' : f.factures.length === 1 ? 'de la facture reçue' : `des ${f.factures.length} factures reçues`}</p>
      )}
      {f.foyerIncomplet !== null ? (
        <p className={st.sur}>
          Ta part d’impôt n’est pas encore calculable&nbsp;: rien ne s’affiche plutôt qu’un montant qui la
          compterait pour zéro. <FoyerAIncompleter manquants={f.foyerIncomplet} />
        </p>
      ) : r !== null ? (
        <>
          <p className={st.grand}><Montant><Chiffre texte={eur(f.aToi ?? 0)} /></Montant></p>
          <button type="button" className={st.ouvre} aria-haspopup="dialog" onClick={() => onOuvrir('facture')}>
            <span className={st.sur}><Provenance f={f} aujourdhui={aujourdhui} court={telephone} /> <i aria-hidden="true">›</i></span>
          </button>
          <Parts factures={f.factures} />
          <Reste r={r} onOuvrir={onOuvrir} />
          {suivant}
        </>
      ) : attendue !== null && attendue.aToi !== null ? (
        <>
          <div className={st.tete}>
            <p className={`${st.grand} ${st.prevu}`}><em>≈</em><Montant><Chiffre texte={eur(attendue.aToi)} /></Montant></p>
            <Etat ton="neutre">rien reçu en {moisSeul(f.mois)}</Etat>
          </div>
          <button type="button" className={st.ouvre} aria-haspopup="dialog" onClick={() => onOuvrir('paiements')}>
            <span className={st.sur}>
              sur <Montant>{eur(attendue.recu)}</Montant>{attendue.recu > attendue.horsTaxes ? ' TTC' : ''} attendus le <b>{leJour(attendue.attendueLe, aujourdhui)}</b>
              {telephone ? '' : ` · ${attendue.clientNom}`} <i aria-hidden="true">›</i>
            </span>
          </button>
          <Parts factures={[attendue]} />
          {suivant}
          <DuMoisDAvant precedent={f.precedent} />
        </>
      ) : (
        <>
          <p className={st.sur}>{f.factures.length > 0 || attendue !== null
            ? <>Ta part d’impôt n’est pas encore calculable&nbsp;: aucun montant ne s’affiche sans elle.</>
            : 'Dès qu’un client te règle, ta part s’affiche ici.'}</p>
          {f.factures.length === 0 && <p className={st.pastille}><Etat ton="neutre">rien reçu en {moisSeul(f.mois)}</Etat></p>}
          {suivant}
          <DuMoisDAvant precedent={f.precedent} />
        </>
      )}
    </section>
  );
}

/** Ce qu'il en reste, et par où c'est passé : versé, avoir, dépenses, du plus grand au plus petit. */
function Reste({ r, onOuvrir }: { readonly r: ResteDuMois; readonly onOuvrir: Ouvrir }) {
  const telephone = useTelephone();
  const retraits = [
    { nom: 'déjà versés', montant: r.verse }, { nom: 'd’avoir', montant: r.avoirs }, { nom: 'de dépenses', montant: r.depenses }
  ].filter((x) => x.montant > 0).sort((a, b) => b.montant - a.montant);
  const note = retraits.length === 0 ? undefined
    : retraits.map((x, i) => <span key={x.nom}>{i > 0 && ' · '}<Montant>{eur(x.montant)}</Montant> {x.nom}</span>);
  const ligne = { nom: 'Reste à te verser', valeur: <Eur m={r.encoreVersable} />, ...(note === undefined ? {} : { note }) };
  return (
    <>
      {r.encoreVersable > 0
        ? <VerserSurMonCompte versable={r.encoreVersable} bouton={(ouvrir) => <Porte {...ligne} {...(telephone ? {} : { geste: 'Me verser' })} onOuvrir={ouvrir} />} />
        : <Porte {...ligne} onOuvrir={() => onOuvrir('facture')}
          valeur={<Etat ton={r.aLaisser > 0 ? 'attention' : 'bon'}>{r.aLaisser > 0 ? 'à laisser sur ton compte' : 'tout est versé'}</Etat>} />}
      {r.reste < 0 && <p className={st.aLaisser}>Tu t’es déjà versé <Montant>{eur(-r.reste)}</Montant> de plus que ce qui te restait.</p>}
      {r.aLaisser > 0 && (
        <p className={st.aLaisser}>
          <Etat ton="attention"><span className={st.horsEcran}>à savoir</span></Etat>{' '}
          <Montant>{eur(r.aLaisser)}</Montant> restent sur ton compte&nbsp;: ils servent à payer ce que tu dois et à garder ta trésorerie de sécurité.
        </p>
      )}
    </>
  );
}

/** Le 1ᵉʳ du mois, ce reste disparaissait avec la facture qui l'avait apporté. */
function DuMoisDAvant({ precedent }: { readonly precedent: FacturesRecues['precedent'] }) {
  const telephone = useTelephone();
  if (precedent === null) return null;
  return (
    <VerserSurMonCompte versable={precedent.encoreVersable} bouton={(ouvrir) => (
      <Porte nom={`Pas encore versé ${deMois(moisSeul(precedent.mois))}`} valeur={<Eur m={precedent.encoreVersable} />}
        {...(telephone ? {} : { note: 'toujours sur ton compte pro', geste: 'Me verser' })} onOuvrir={ouvrir} />
    )} />
  );
}

const ExplicationDeLaFacture = () => (
  <>
    <Phrase><b>Bénéfice après impôt</b>&nbsp;: ce que tu as reçu ce mois-ci, moins la TVA, l’URSSAF et ta part d’impôt. Tes dépenses du mois n’en sont pas encore retirées.</Phrase>
    <Phrase><b>L’impôt</b> vient de ton simulateur&nbsp;: l’impôt prévu pour l’année, réparti sur ce que tu encaisses.</Phrase>
    <Phrase><b>Reste à te verser</b> en retire l’avoir, les dépenses du mois et ce que tu t’es déjà versé.</Phrase>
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
  const recu = <><Montant>{eur(f.recu)}</Montant>{f.recu > f.factures.reduce((t, x) => t + x.horsTaxes, 0) ? ' TTC' : ''}</>;
  if (seule === undefined) return <>sur {recu} reçus en {moisSeul(f.mois)} · {f.factures.length} factures</>;
  return <>sur {recu} reçus le {leJour(seule.recueLe, aujourdhui)}{court ? '' : ` · ${seule.clientNom}`}</>;
}

function Parts({ factures }: { readonly factures: readonly PartDeFacture[] }) {
  const total = (lire: (f: PartDeFacture) => number): number => factures.reduce((t, f) => t + lire(f), 0);
  const parts: readonly Part[] = [
    { nom: 'bénéfice', teinte: 'toi', montant: total((f) => f.aToi ?? 0) },
    { nom: 'impôt', teinte: 'impot', montant: total((f) => f.impot ?? 0) },
    { nom: 'URSSAF', teinte: 'urssaf', montant: total((f) => f.urssaf) },
    { nom: 'TVA', teinte: 'tva', montant: total((f) => f.tva) }
  ];
  return <BarreDesParts tout="Ce que tu as reçu" parts={parts} />;
}

/**
 * Le prochain paiement, TVA comprise : c'est ce qui arrivera sur le compte. Une
 * facture en retard n'a plus de date à annoncer ; « À faire » la réclame.
 */
export function ProchainPaiement({ faits, aujourdhui, apres = null, onOuvrir }: {
  readonly faits: Faits; readonly aujourdhui: DateISO; readonly onOuvrir: Ouvrir;
  /** La facture déjà en tête de la carte : la ligne dit la suivante, ou se tait. */
  readonly apres?: string | null;
}) {
  const factures = useMemo(() => facturesAEncaisser(faits, aujourdhui), [faits, aujourdhui]);
  const prochaine = factures.find((f) => f.statut !== 'en_retard' && f.echeanceLe !== null && f.recette.id !== apres);
  if (prochaine !== undefined && prochaine.echeanceLe !== null) {
    return <Porte nom={apres === null ? 'Prochain paiement attendu' : 'Paiement suivant'} note={`${prochaine.recette.clientNom}, le ${leJour(prochaine.echeanceLe, aujourdhui)}`}
      valeur={<><Eur m={recuDe(prochaine.recette)} />{recuDe(prochaine.recette) > prochaine.recette.montant && ' TTC'}</>} onOuvrir={() => onOuvrir('paiements')} />;
  }
  if (apres !== null) return null;
  const n = factures.length;
  if (n === 0) return <Porte nom="Prochain paiement attendu" note="toutes tes factures sont réglées" valeur="aucun" href="#/factures" />;
  return <Porte nom="Paiements en retard" note={`${n} facture${n > 1 ? 's' : ''}`}
    valeur={<Eur m={factures.reduce((t, f) => t + recuDe(f.recette), 0)} />} onOuvrir={() => onOuvrir('paiements')} />;
}
