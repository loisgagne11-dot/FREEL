import { type ReactNode, useMemo } from 'react';
import type { Euros } from '../../domain/types';
import { type EtatDeLaCfe, type FinDAnnee, type GroupeDeFactures, finDAnnee } from '../../state/selecteurs.finDAnnee';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { Statut, type TonStatut } from '../components/Statut';
import { dateLongue, eur } from '../format';
import { useTelephone } from '../useTelephone';
import st from './Pilote.finDAnnee.module.css';

/**
 * « Avant le 31 décembre » (décision 40, planche `fin-d-annee.html`) : quatre
 * points à vérifier, du 1ᵉʳ au 31 décembre, dans un volet qu'ouvre une ligne
 * d'« À faire » (décision 43).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ELLE NE REFAIT PAS « À FAIRE »
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La CFE y est déjà, avec son montant et son bouton « Payer » : la première
 * planche la répétait juste dessous. La liste n'en dit que l'état.
 *
 * Au téléphone, la phrase courte ; toucher la ligne ouvre le détail.
 */
export function ListeFinDAnnee() {
  const faits = useFaits((e) => e.faits);
  const f = useMemo(() => finDAnnee(faits), [faits]);
  const telephone = useTelephone();
  const lignes = [ligneCfe(f), ligneFactures(f), lignePer(f), ligneOptions(f)];

  return (
      <ul id="fin-d-annee" className={st.lignes} aria-label="Avant le 31 décembre">
        {lignes.map((l) => (
          <li key={l.cle} className={st.ligne}>
            {telephone && l.detail !== null
              ? (
                <details>
                  <summary className={st.resume}>
                    <Entete l={l} court />
                    {l.court !== null && <span className={st.court}>{l.court}</span>}
                  </summary>
                  <div className={st.detail}>{l.detail}{l.lien}</div>
                </details>
              )
              : <><Entete l={l} />{l.detail}{l.lien}</>}
          </li>
        ))}
      </ul>
  );
}

interface Ligne {
  readonly cle: string;
  readonly titre: string;
  /** Au téléphone, où la pastille prend la moitié de la ligne. */
  readonly titreCourt: string;
  readonly statut: { readonly ton: TonStatut; readonly libelle: string };
  /** La phrase du téléphone, repliée ; `null` quand la pastille dit déjà tout. */
  readonly court: ReactNode;
  readonly detail: ReactNode;
  readonly lien: ReactNode;
}

function Entete({ l, court = false }: { readonly l: Ligne; readonly court?: boolean }) {
  return (
    <span className={st.entete}>
      <span className={st.nom}>{court ? l.titreCourt : l.titre}</span>
      {l.statut.ton === 'ok'
        ? <Statut ton="ok" libelle={l.statut.libelle} signe="✓" />
        : <Statut ton={l.statut.ton} libelle={l.statut.libelle} />}
    </span>
  );
}

const CFE: Readonly<Record<EtatDeLaCfe, { readonly statut: Ligne['statut']; readonly detail: string | null }>> = {
  payee: { statut: { ton: 'ok', libelle: 'payée' }, detail: null },
  a_payer: { statut: { ton: 'attente', libelle: 'pas encore payée' }, detail: 'Le paiement est dans « À faire ».' },
  en_retard: { statut: { ton: 'retard', libelle: 'en retard' }, detail: 'Le paiement est dans « À faire ».' },
  montant_manquant: {
    statut: { ton: 'attente', libelle: 'montant non saisi' },
    detail: 'Saisis le montant de ton avis depuis « À faire ».'
  },
  pas_due: { statut: { ton: 'ok', libelle: 'pas due cette année' }, detail: null }
};

function ligneCfe(f: FinDAnnee): Ligne {
  const { statut, detail } = CFE[f.cfe.etat];
  const texte = f.cfe.payeeLe !== null ? `Payée le ${dateLongue(f.cfe.payeeLe)}.` : detail;
  return {
    cle: 'cfe', titre: `CFE ${f.annee}`, titreCourt: `CFE ${f.annee}`, statut, court: null, lien: null,
    detail: texte === null ? null : <p>{texte}</p>
  };
}

/* ── Les factures : 2026 ou 2027 ? ─────────────────────────────────────── */

const Ht = ({ m }: { readonly m: Euros }) => <strong><Montant>{eur(m)}</Montant>&nbsp;HT</strong>;

/**
 * « 3 920 € de marge prévue sous le plafond » : le mot et le nombre de la
 * Trésorerie (glossaire). Au-dessus, un dépassement : une marge négative ne se
 * lit pas.
 */
const margePrevue = (m: Euros): ReactNode => m >= 0
  ? <><Montant>{eur(m)}</Montant> HT de marge prévue sous le plafond</>
  : <><Montant>{eur(-m)}</Montant> HT au-dessus du plafond</>;

/** « 31 décembre » : l'année est celle de la phrase. */
const jourEtMois = (d: string): string => dateLongue(d).replace(/ \d{4}$/u, '');

function ligneFactures(f: FinDAnnee): Ligne {
  const { cetteAnnee, anneeSuivante, marge } = f.factures;
  const suivante = f.annee + 1;
  const aucune = cetteAnnee === null && anneeSuivante === null;
  return {
    cle: 'factures',
    titre: `Tes factures à encaisser : ${f.annee} ou ${suivante} ?`,
    titreCourt: 'Factures à encaisser',
    statut: aucune ? { ton: 'ok', libelle: 'aucune à encaisser' } : { ton: 'neutre', libelle: 'à savoir' },
    court: aucune ? null : (
      <>
        {cetteAnnee !== null && <><Ht m={cetteAnnee.montant} /> comptent pour {f.annee} si l’argent arrive d’ici le 31. </>}
        {anneeSuivante !== null && <><Ht m={anneeSuivante.montant} />, attendus {anneeSuivante.seule === null ? 'plus tard' : `le ${jourEtMois(anneeSuivante.seule.echeanceLe)}`}, pour {suivante}.</>}
      </>
    ),
    detail: (
      <>
        {/* La règle d'abord : c'est elle qu'on croit connaître à l'envers. */}
        <p>Une facture compte l’année où elle est <strong>encaissée</strong>, pas celle où tu l’envoies.</p>
        {cetteAnnee !== null && (
          <p>
            <Sujet g={cetteAnnee} pluriel="échues ou à échéance d’ici le 31 décembre" />.{' '}
            {marge === null
              ? <>{accord(cetteAnnee, 'Payée')} en décembre, {accord(cetteAnnee, 'elle compte', 'elles comptent')} pour {f.annee}&nbsp;; en janvier, pour {suivante}.</>
              : <>{accord(cetteAnnee, 'Payée')} en décembre, {margePrevue(marge.enDecembre)} de {f.annee}&nbsp;;{' '}
                {accord(cetteAnnee, 'payée')} en janvier, {margePrevue(marge.enJanvier)}, et {accord(cetteAnnee, 'elle compte', 'elles comptent')} pour {suivante}.</>}
          </p>
        )}
        {anneeSuivante !== null && (
          <p>
            <Sujet g={anneeSuivante} pluriel={`à échéance en ${suivante}`} />&nbsp;:{' '}
            {accord(anneeSuivante, 'payée à cette date, elle comptera', 'payées à cette date, elles compteront')} pour {suivante}.
          </p>
        )}
      </>
    ),
    lien: aucune ? null : <a className={st.lien} href="#/factures">Voir les factures</a>
  };
}

const accord = (g: GroupeDeFactures, un: string, plusieurs = `${un}s`): string => (g.nombre > 1 ? plusieurs : un);

function Sujet({ g, pluriel }: { readonly g: GroupeDeFactures; readonly pluriel: string }) {
  return g.seule === null
    ? <>{g.nombre} factures, <Ht m={g.montant} />, {pluriel}</>
    : <>{g.seule.client}, <Ht m={g.montant} />, échéance le {jourEtMois(g.seule.echeanceLe)}</>;
}

/* ── Le PER ────────────────────────────────────────────────────────────── */

function lignePer(f: FinDAnnee): Ligne {
  const p = f.plafondPer;
  const verse = f.per === null ? null : <><Montant>{eur(f.per)}</Montant> déjà versés.</>;
  const perdu = p?.perdu ?? null;
  return {
    cle: 'per',
    titre: 'Verser sur un PER, si tu en as un',
    titreCourt: 'Verser sur un PER',
    statut: perdu !== null
      ? { ton: 'attente', libelle: `${eur(perdu.montant)} se perdent le 31` }
      : { ton: 'neutre', libelle: 'avant le 31/12' },
    court: p === null
      ? <>Recopie le plafond de ton avis pour savoir combien.</>
      : <><Montant>{eur(p.encore)}</Montant> encore déductibles en {f.annee}.</>,
    detail: (
      <p>
        {p !== null && <><strong><Montant>{eur(p.encore)}</Montant></strong> encore déductibles sur <Montant>{eur(p.total)}</Montant>. </>}
        {perdu !== null && (
          <><Montant>{eur(perdu.montant)}</Montant> de {perdu.annee} se perdent le 31 décembre&nbsp;: pour les utiliser, verse{' '}
            <Montant>{eur(perdu.aVerser)}</Montant> d’ici là. </>
        )}
        {p === null && <>Jusqu’à tes 70 ans, un versement fait en {f.annee} se déduit de tes revenus de {f.annee}, dans la limite du plafond écrit sur ton avis d’impôt. </>}
        {/* L'impôt de l'activité est alors payé sur le chiffre d'affaires : la
            déduction ne l'atteint pas. */}
        {f.options.vl && <>Sous versement libératoire, il ne réduit que l’impôt des autres revenus de ton foyer. </>}
        {verse}
      </p>
    ),
    lien: <a className={st.lien} href="#/reglages/per">{p === null ? 'Recopier mon plafond' : 'Voir ce que ça change'}</a>
  };
}

/* ── Les options, et leurs dates ───────────────────────────────────────── */

function ligneOptions(f: FinDAnnee): Ligne {
  const { vl, vlChange, vlOuverte, reel, franchise } = f.options;
  // Ouverte pour l'année en cours : une activité qui vient de naître.
  const creation = !vl && vlChange === null && vlOuverte.annee <= f.annee;
  const fermeCeMois = creation && vlOuverte.limite <= `${f.annee}-12-31`;
  const limiteVl = <strong>{dateLongue(vlOuverte.limite)}</strong>;
  return {
    cle: 'options',
    titre: 'Tes options et leurs dates',
    titreCourt: 'Options et dates',
    statut: fermeCeMois
      ? { ton: 'attente', libelle: 'une se ferme le 31' }
      : { ton: 'ok', libelle: 'rien ne ferme' },
    court: fermeCeMois
      ? <>Versement libératoire pour {f.annee}&nbsp;: au plus tard le {dateLongue(vlOuverte.limite)}.</>
      : reel.statut !== 'refuse'
        ? <>Prochaine date&nbsp;: {dateLongue(reel.valeur)}, le régime réel.</>
        : <>Versement libératoire&nbsp;: au plus tard le {dateLongue(vlOuverte.limite)}.</>,
    detail: (
      <>
        <p>
          Versement libératoire&nbsp;:{' '}
          {vlChange !== null
            ? <>{vlChange.actif ? 'tu y passes' : 'tu en sors'} le {dateLongue(`${vlChange.le}-01`)}.</>
            : vl
              // On en sort à la date où l'on y entre : « au plus tard le 30 septembre ».
              ? <>tu y es. Pour en sortir en {f.annee + 2}, dis-le au plus tard le <strong>30&nbsp;septembre {f.annee + 1}</strong>.</>
              : creation
                ? <>tu viens de créer ton activité, tu peux encore le demander pour {vlOuverte.annee}, au plus tard le {limiteVl}.</>
                : <>fermé pour {f.annee + 1} depuis le 30 septembre. Pour {vlOuverte.annee}, demande-le au plus tard le {limiteVl}.</>}
        </p>
        <p>
          Régime réel pour {f.annee}&nbsp;:{' '}
          {reel.statut === 'refuse'
            ? <>ouvert jusqu’au dépôt de ta déclaration, au printemps {f.annee + 1}. La date n’est pas encore publiée.</>
            : <>ouvert jusqu’au <strong>{dateLongue(reel.valeur)}</strong>.</>}
        </p>
        {/* « Deux années incluant celle au cours de laquelle elle est exercée »
            (BOI-TVA-DECLA-40-10-20 § 230) : prise en décembre, elle ne couvre
            guère plus d'un an. « Vaut deux ans » l'aurait promise deux fois
            plus longue. */}
        {franchise && (
          <p>
            TVA&nbsp;: tu es en franchise. L’option pour la facturer prend effet au 1ᵉʳ du mois où tu la déclares.
            Prise ce mois-ci, elle couvre {f.annee} et {f.annee + 1}, puis se reconduit de deux ans en deux ans.
          </p>
        )}
      </>
    ),
    lien: <a className={st.lien} href="#/simulateurs/frais-reels">Comparer les régimes</a>
  };
}
