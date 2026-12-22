import { type ReactNode, useState } from 'react';
import { marquerSansContrepartie, rapprocherMouvement, retirerMouvement } from '../../state/ecritures.achats';
import { encaisserRecette } from '../../state/ecritures.recettes';
import {
  classerEnAssurance, classerSansEcriture, payerCotisation, peutDevenirRegle
} from '../../state/ecritures.classement';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import type { LigneATrancher } from '../../state/selecteurs.classement';
import { periodesARegler } from '../../state/selecteurs.obligations';
import { useFaits } from '../../state/store';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { cleDeLibelle } from '../../domain/calculs/banque.regles';
import { AvertirEcheance } from '../components/AvertirEcheance';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { Montant } from '../components/Montant';
import { VirementAvecImpot } from '../components/VirementAvecImpot';
import { dateCourte, eurExact } from '../format';
import { nomDuCandidat, questionDe } from '../questionsDuReleve';
import styles from './Releve.module.css';

/**
 * Une ligne du relevé, et la question qu'elle pose — au Relevé et sur la carte
 * du compte (lot 90). À part des deux : le même geste écrit deux fois aurait
 * fini par payer une échéance d'un côté et pas de l'autre.
 */

/** Date, ce que c'est, d'où ça vient, combien, et les gestes : la même ligne partout. */
export function Ligne({ mouvement: m, titre, details, compte, gestes, suite, depliee, onDeplier }: {
  readonly mouvement: MouvementBancaire;
  readonly titre: ReactNode;
  readonly details: readonly (string | null)[];
  readonly compte: string | null;
  readonly gestes: ReactNode;
  readonly suite?: ReactNode;
  /** Une ligne réglée se lit d'abord ; la corriger est rare, ses gestes viennent au toucher. */
  readonly depliee?: boolean;
  readonly onDeplier?: () => void;
}) {
  const nom = m.libelle || 'Sans libellé';
  return (
    <li className={styles.mouvement}>
      <span className={styles.jour}>{`${m.date.slice(8, 10)}/${m.date.slice(5, 7)}`}</span>
      <span className={styles.quoi}>
        <b>{onDeplier === undefined ? nom
          : <button type="button" className={styles.deplier} aria-expanded={depliee === true} onClick={onDeplier}>{nom}</button>}</b>
        <small>
          <span>{titre}</span>
          {[...details, compte].filter((x) => x !== null).map((x) => <span key={x}>{' · '}{x}</span>)}
        </small>
      </span>
      <span className={`${styles.ligneMontant} ${m.montant < 0 ? styles.debit : styles.credit}`}>
        <Montant>{`${m.montant > 0 ? '+' : ''}${eurExact(m.montant)}`}</Montant>
        {onDeplier !== undefined && <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true"><path d={depliee === true ? 'M2 8l4-4 4 4' : 'M2 4l4 4 4-4'} /></svg>}
      </span>
      <span className={styles.gestes}>{gestes}</span>
      {suite !== undefined && suite !== null && <div className={styles.suite}>{suite}</div>}
    </li>
  );
}

/** Ce qu'une ligne rapprochée règle, dans les mots de la planche : « Facture 2026-010, encaissée ». */
export const ecritureDite = (m: MouvementBancaire, e: EcritureRapprochable, numero: string): string =>
  (e.nature === 'echeance' ? `${e.libelle}, échéance payée`
    : e.nature === 'recette' && m.montant > 0 ? `${numero ? `Facture ${numero}` : e.libelle}, encaissée` : e.libelle || 'Rapprochée');

/** Une ligne qui attend : la question, la réponse probable d'un clic, et le reste derrière « Autre chose ». */
export function LigneQuiAttend({ ligne, echeance, compte, onRepondu, breve = false }: {
  readonly ligne: LigneATrancher;
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  readonly onRepondu: (suite: string | null) => void;
  /** Sur la carte du compte : la question sans ce qui l'a fait poser, que la fenêtre du relevé dit. */
  readonly breve?: boolean;
}) {
  const { mouvement: m, candidats, facture, periodeUrssaf, demande } = ligne;
  const [refus, setRefus] = useState<string | null>(null);
  const [avecImpot, setAvecImpot] = useState(false);
  const [autreChose, setAutreChose] = useState(false);
  const faits = useFaits((e) => e.faits);
  /* Les autres périodes que ce débit peut régler. Seule la plus probable était
     proposée : un trimestre payé en retard, d'un autre montant que le calcul,
     n'avait aucune réponse juste. */
  const autresPeriodes = demande.question === 'urssaf' && candidats.length === 0
    ? periodesARegler(faits, m.date).filter((p) => p.id !== periodeUrssaf?.id) : [];
  /* Le classement demandé, tenu en attente tant qu'on n'a pas répondu de
     l'échéance de même montant. */
  const [enSuspens, setEnSuspens] = useState<(() => void) | null>(null);
  const debit = m.montant < 0;

  /** Écrit, et dit le refus s'il y en a un ; sinon la ligne reste en place, classée. */
  const tenter = (motif: string | null): void => {
    setEnSuspens(null);
    setRefus(motif);
    if (motif === null) onRepondu(null);
  };
  const rattacher = (e: EcritureRapprochable): void => tenter(rapprocherMouvement(m.id, e.id));
  const saufEcheance = (classer: () => void): void => {
    if (echeance === null) classer(); else setEnSuspens(() => classer);
  };
  /** Une réponse qui devient une règle : on dit laquelle, et ce qu'elle a déjà rangé. */
  const avecRegle = (ou: string, pareilles: number): void => onRepondu(!peutDevenirRegle(m.libelle) ? null
    : `Retenu : « ${cleDeLibelle(m.libelle)?.toUpperCase()} » à ${eurExact(Math.abs(m.montant))} ira seul ${ou}.`
      + (pareilles === 0 ? '' : pareilles === 1 ? ' Une autre ligne en attente l’a suivi.' : ` ${pareilles} autres lignes en attente l’ont suivi.`));

  const versement = (): void => saufEcheance(() => { marquerSansContrepartie(m.id, 'remuneration'); onRepondu(null); });
  const impotCompris = (): void => saufEcheance(() => setAvecImpot(true));
  const premier = candidats[0];

  const ouvrirAutre = (
    <button type="button" className={styles.lien} aria-expanded={autreChose} onClick={() => setAutreChose((o) => !o)}>
      Autre chose
    </button>
  );
  const saisir = (genre: 'depense' | 'repas', texte: string, principal = true) => (
    <a className={principal ? styles.oui : styles.action} href={`#/achats/${genre}:${encodeURIComponent(m.id)}`}>{texte}</a>
  );

  let raison = demande.raison;
  let oui: ReactNode = debit ? saisir('depense', 'Un achat, avec sa pièce') : null;
  if (premier !== undefined) {
    raison = candidats.length === 1 ? 'même montant : à toi de confirmer' : `${candidats.length} écritures du même montant`;
    oui = candidats.map((c) => (
      <button key={c.id} type="button" className={candidats.length === 1 ? styles.oui : styles.action} onClick={() => rattacher(c)}>
        {/* Une échéance impayée est payée par ce geste : il le dit. */}
        {candidats.length === 1 ? (c.aPayer === true ? 'C’est elle, marquer payée' : 'C’est ça')
          : `${nomDuCandidat(c)}${c.aPayer === true ? ' — la marquer payée' : ''}`}
      </button>
    ));
  } else if (facture !== null) {
    raison = 'montant TTC exact ; le livre des recettes ne s’efface pas, FREEL te demande';
    oui = (
      <button type="button" className={styles.oui}
        onClick={() => tenter(encaisserRecette(facture.id, m.date, 'virement') ?? rapprocherMouvement(m.id, facture.id))}>
        Oui, l’encaisser
      </button>
    );
  } else if (demande.question === 'urssaf') {
    raison = periodeUrssaf === null
      ? 'aucune échéance de ce montant : note ce qui a été débité sur l’échéance, puis reviens ici'
      : 'période pas encore déclarée ici : son estimation compte encore dans ton dû';
    if (periodeUrssaf === null && autresPeriodes.length > 0) {
      raison = 'dis pour quelle période : elle sera notée déclarée et payée';
    }
    oui = (
      <>
        {periodeUrssaf !== null && (
          <button type="button" className={styles.oui} onClick={() => tenter(payerCotisation(m.id))}>Oui, déclarée et payée</button>
        )}
        {autresPeriodes.map((p) => (
          <button key={p.id} type="button" className={styles.action} onClick={() => tenter(payerCotisation(m.id, p.id))}>
            {periodeUrssaf === null ? p.libelle : `Non, ${p.libelle}`}
          </button>
        ))}
        {periodeUrssaf === null && autresPeriodes.length === 0 && <a className={styles.oui} href="#/obligations/saisir">Noter ce paiement</a>}
      </>
    );
  } else if (demande.question === 'perso') {
    oui = (
      <>
        <button type="button" className={styles.oui} onClick={versement}>C’est ça</button>
        <button type="button" className={styles.aussi} onClick={impotCompris}>Il comprend de l’impôt</button>
      </>
    );
  } else if (demande.question === 'repas') {
    oui = saisir('repas', 'Repas pro, photo du ticket');
  } else if (demande.question === 'assurance') {
    oui = (
      <button type="button" className={styles.oui}
        onClick={() => avecRegle('en RC Pro', classerEnAssurance(m.id, fournisseurDepuisLibelle(m.libelle)))}>
        Assurance RC Pro
      </button>
    );
  }

  return (
    <Ligne mouvement={m} titre={questionDe(ligne)} compte={compte}
      /* Sur la carte, la raison ne se dit que si la réponse écrit ailleurs qu'au relevé. */
      details={[breve && facture === null && demande.question !== 'urssaf' ? null : raison]}
      gestes={avecImpot || enSuspens !== null ? null : <>{oui}{ouvrirAutre}</>}
      suite={(
        <>
          {refus !== null && <p role="alert" className={styles.echec}>{refus}</p>}
          {avecImpot && (
            <VirementAvecImpot mouvement={m} onFini={() => { setAvecImpot(false); onRepondu(null); }} />
          )}
          {enSuspens !== null && echeance !== null && (
            <AvertirEcheance
              echeance={echeance}
              classes={{ cadre: styles.avertir, gestes: styles.actions, geste: styles.action }}
              onPointer={() => rattacher(echeance)}
              onQuandMeme={() => { setEnSuspens(null); enSuspens(); }}
              onAnnuler={() => setEnSuspens(null)}
            />
          )}
          {autreChose && !avecImpot && enSuspens === null && (
            <>
              <span className={styles.actions}>
                {debit && demande.question !== 'inconnu' && saisir('depense', 'Un achat, avec sa pièce', false)}
                {/* Proposée sur les DÉBITS seulement : un crédit ne peut pas être
                    un virement qu'on s'est versé. */}
                {debit && demande.question !== 'perso' && (
                  <>
                    <button type="button" className={styles.action} onClick={versement}>Rémunération que je me suis versée</button>
                    <button type="button" className={styles.action} onClick={impotCompris}>Versement à moi, impôt compris</button>
                  </>
                )}
                <button type="button" className={styles.action}
                  onClick={() => saufEcheance(() => avecRegle('en « sans contrepartie »', classerSansEcriture(m.id, 'autre')))}>
                  Sans contrepartie
                </button>
                {/* Ce que le geste fait au solde est dit dans l'aide de la carte,
                    puis sur la ligne une fois ignorée. */}
                <button type="button" className={styles.action}
                  onClick={() => avecRegle('parmi les ignorées', classerSansEcriture(m.id, 'ignorer'))}>
                  Ignorer
                </button>
              </span>
              <Retirer mouvement={m} />
            </>
          )}
        </>
      )} />
  );
}

/** Retirer UNE ligne — celle d'un autre compte, un doublon — sans effacer tout le relevé. */
export function Retirer({ mouvement: m }: { readonly mouvement: MouvementBancaire }) {
  return (
    <ConfirmationSurPlace
      libelle="Retirer du relevé"
      precision={`${m.libelle || 'sans libellé'}, ${dateCourte(m.date)}`}
      classeDeclencheur={styles.actionDiscrete}
      consequence={(
        <>
          Cette ligne quittera le relevé
          {m.rapprocheAvec !== null && ', avec son rapprochement — la pièce rapprochée reste au registre'}.
          {' '}Un nouvel import du même relevé la ramènerait.
        </>
      )}
      libelleConfirmer="Retirer la ligne"
      onConfirmer={() => retirerMouvement(m.id)}
    />
  );
}
