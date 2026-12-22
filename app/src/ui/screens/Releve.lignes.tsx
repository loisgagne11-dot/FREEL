import { type ReactNode, useMemo, useState } from 'react';
import { ignorerMouvement, marquerSansContrepartie, rapprocherMouvement, retirerMouvement } from '../../state/ecritures.achats';
import { encaisserRecette } from '../../state/ecritures.recettes';
import {
  annulerClassement, classerEnAssurance, classerSansEcriture, payerCotisation, peutDevenirRegle
} from '../../state/ecritures.classement';
import type { EtatAchats } from '../../state/selecteurs.achats';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import { type LigneATrancher, lecteurDeLignes } from '../../state/selecteurs.classement';
import { periodesARegler } from '../../state/selecteurs.obligations';
import { ecrituresRapprochables } from '../../state/selecteurs.rapprochement';
import type { Faits } from '../../state/schema';
import { useFaits } from '../../state/store';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { cleDeLibelle } from '../../domain/calculs/banque.regles';
import { classeeSeule, estATraiter } from '../../domain/calculs/banque.etat';
import { partsDuVirement } from '../../domain/calculs/banque.virement';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { AvertirEcheance, echeanceDite } from '../components/AvertirEcheance';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { Montant } from '../components/Montant';
import { PartImpotDite, VirementAvecImpot } from '../components/VirementAvecImpot';
import { dateCourte, eur, eurExact } from '../format';
import styles from './Releve.module.css';

/** Au-delà, les lignes classées seules plus anciennes se replient. */
const RECENTES = 8;

/**
 * Les lignes du relevé, rangées par ce qu'elles demandent (planche
 * `mouvements.html`, 1) : celles qui t'attendent, celles que FREEL a classées
 * seul — visibles, et annulables d'un geste —, puis celles que tu as déjà
 * tranchées, repliées.
 */
export function LignesDuReleve({ faits, etat }: { readonly faits: Faits; readonly etat: EtatAchats }) {
  /* Une ligne à laquelle on vient de répondre reste à sa place : partie dans le
     repli du bas, il faudrait l'y chercher pour reprendre un clic malheureux. */
  const [repondues, setRepondues] = useState<ReadonlySet<string>>(new Set());
  const [retenu, setRetenu] = useState<string | null>(null);
  const lire = useMemo(() => lecteurDeLignes(faits), [faits]);
  const ecritures = useMemo(() => new Map(ecrituresRapprochables(faits).map((e) => [e.id, e])), [faits]);

  const repondre = (id: string, suite: string | null = null): void => {
    setRepondues((s) => new Set([...s, id]));
    setRetenu(suite);
  };
  const ecritureDe = (m: MouvementBancaire) => ({
    ecriture: m.rapprocheAvec === null ? null : ecritures.get(m.rapprocheAvec) ?? null,
    numero: faits.recettes.find((r) => r.id === m.rapprocheAvec)?.numero ?? ''
  });
  const compteDe = (m: MouvementBancaire): string | null =>
    (faits.comptes.length === 0 ? null : libelleDuCompte(faits.comptes, m.compteId) ?? 'Non précisé');

  /* Une ligne classée qui a le montant d'une échéance compte peut-être deux
     fois : elle demande une réponse, pas un repli. */
  const enHaut = etat.mouvements.filter((m) =>
    estATraiter(m) || repondues.has(m.id) || (!classeeSeule(m) && etat.echeancesEnFace.has(m.id)));
  const seules = etat.mouvements.filter((m) => classeeSeule(m) && !repondues.has(m.id));
  const places = new Set([...enHaut, ...seules].map((m) => m.id));
  const deja = etat.mouvements.filter((m) => !places.has(m.id));

  const tranchee = (m: MouvementBancaire) => (
    <LigneClassee key={m.id} mouvement={m} {...ecritureDe(m)} echeance={etat.echeancesEnFace.get(m.id) ?? null} compte={compteDe(m)}
      prendreLeFocus={repondues.has(m.id)} onRepondu={() => repondre(m.id)} />
  );
  const seule = (m: MouvementBancaire) => (
    <LigneSeule key={m.id} mouvement={m} {...ecritureDe(m)}
      compte={compteDe(m)} onAnnule={() => { annulerClassement(m.id); repondre(m.id); }} />
  );

  return (
    <>
      {enHaut.length > 0 && (
        <section aria-label="À toi de dire">
          <p className={styles.groupe}><span className={styles.pastilleAttend}>à toi de dire</span></p>
          <ul className={styles.liste}>
            {enHaut.map((m) => (estATraiter(m)
              ? <LigneQuiAttend key={m.id} ligne={lire(m)} echeance={etat.echeancesEnFace.get(m.id) ?? null}
                compte={compteDe(m)} onRepondu={(suite) => repondre(m.id, suite)} />
              : tranchee(m)))}
          </ul>
        </section>
      )}
      <p role="status" className={styles.note}>
        {retenu ?? ''}
      </p>

      {seules.length > 0 && (
        <section aria-label="Classées seules">
          <p className={styles.groupe}><span className={styles.pastilleSure}>✓ classées seules</span></p>
          <ul className={styles.liste}>{seules.slice(0, RECENTES).map(seule)}</ul>
          {seules.length > RECENTES && (
            <details className={styles.repli}>
              <summary>Les {seules.length - RECENTES} précédentes</summary>
              <ul className={styles.liste}>{seules.slice(RECENTES).map(seule)}</ul>
            </details>
          )}
        </section>
      )}

      {deja.length > 0 && (
        <details className={styles.repli}>
          <summary>{deja.length} déjà classée{deja.length > 1 ? 's' : ''} par toi</summary>
          <ul className={styles.liste}>{deja.map(tranchee)}</ul>
        </details>
      )}
    </>
  );
}

/** Date, ce que c'est, d'où ça vient, combien, et les gestes : la même ligne partout. */
function Ligne({ mouvement: m, titre, details, compte, gestes, suite }: {
  readonly mouvement: MouvementBancaire;
  readonly titre: ReactNode;
  readonly details: readonly (string | null)[];
  readonly compte: string | null;
  readonly gestes: ReactNode;
  readonly suite?: ReactNode;
}) {
  return (
    <li className={styles.mouvement}>
      <span className={styles.jour}>{dateCourte(m.date)}</span>
      <span className={styles.quoi}>
        <b>{titre}</b>
        <small>
          <span>{m.libelle || 'Sans libellé'}</span>
          {[...details, compte].filter((x) => x !== null).map((x) => <span key={x}>{' · '}{x}</span>)}
        </small>
      </span>
      <span className={`${styles.ligneMontant} ${m.montant < 0 ? styles.debit : styles.credit}`}>
        <Montant>{`${m.montant > 0 ? '+' : ''}${eurExact(m.montant)}`}</Montant>
      </span>
      <span className={styles.gestes}>{gestes}</span>
      {suite !== undefined && suite !== null && <div className={styles.suite}>{suite}</div>}
    </li>
  );
}

/** Ce qu'une ligne rapprochée règle, dans les mots de la planche : « Facture 2026-010, encaissée ». */
const ecritureDite = (m: MouvementBancaire, e: EcritureRapprochable, numero: string): string =>
  (e.nature === 'echeance' ? `${e.libelle}, échéance payée`
    : e.nature === 'recette' && m.montant > 0 ? `${numero ? `Facture ${numero}` : e.libelle}, encaissée` : e.libelle || 'Rapprochée');

function LigneSeule({ mouvement: m, ecriture, numero, compte, onAnnule }: {
  readonly mouvement: MouvementBancaire;
  readonly ecriture: EcritureRapprochable | null;
  /** Le numéro de la facture encaissée, vide sinon. */
  readonly numero: string;
  readonly compte: string | null;
  readonly onAnnule: () => void;
}) {
  const titre = ecriture === null
    ? m.ignoree ? 'Ignorée — ne compte pas dans ton solde' : 'Sans contrepartie'
    : ecritureDite(m, ecriture, numero);
  const signes = ecriture?.nature === 'echeance' ? 'montant et date de l’échéance'
    : ecriture?.nature === 'recette' ? 'montant TTC et date exacts' : 'montant et règle que tu as posée';
  return (
    <Ligne mouvement={m} titre={titre} details={[signes]} compte={compte}
      gestes={(
        <button type="button" className={styles.lien} aria-label={`Annuler le classement de ${m.libelle || 'cette ligne'}`} onClick={onAnnule}>
          Annuler
        </button>
      )} />
  );
}

/** Une ligne que tu as tranchée : ce que tu en as dit, et de quoi le reprendre. */
function LigneClassee({ mouvement: m, ecriture, numero, echeance, compte, prendreLeFocus, onRepondu }: {
  readonly mouvement: MouvementBancaire;
  readonly ecriture: EcritureRapprochable | null;
  readonly numero: string;
  /** L'échéance que ce débit règle probablement : voir `echeanceDuDebit`. */
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  /** On vient d'y répondre : le bouton touché a disparu, le focus va à celui qui reprend. */
  readonly prendreLeFocus: boolean;
  readonly onRepondu: () => void;
}) {
  const [avecImpot, setAvecImpot] = useState(false);
  const versement = m.sansContrepartie === 'remuneration';
  const titre = m.rapprocheAvec !== null ? (ecriture === null ? 'Rapprochée' : ecritureDite(m, ecriture, numero))
    : versement
      ? m.impot == null ? 'Rémunération versée'
        : <>Pour toi <Montant>{eur(partsDuVirement(m).pourToi)}</Montant>, et <PartImpotDite part={m.impot} /></>
      : m.ignoree ? 'Ignorée — ne compte pas dans ton solde' : 'Sans contrepartie';
  const reprendre = (): void => {
    onRepondu();
    if (m.rapprocheAvec !== null) rapprocherMouvement(m.id, null);
    else if (m.ignoree) ignorerMouvement(m.id, false);
    else marquerSansContrepartie(m.id, null);
  };
  return (
    <Ligne mouvement={m} titre={titre} details={[]} compte={compte}
      gestes={(
        <>
          {versement && m.montant < 0 && !avecImpot && (
            <button type="button" className={styles.aussi} onClick={() => setAvecImpot(true)}>
              {m.impot == null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'}
            </button>
          )}
          <button type="button" className={styles.lien} autoFocus={prendreLeFocus} onClick={reprendre}>{m.rapprocheAvec !== null ? 'Défaire' : 'Reprendre'}</button>
        </>
      )}
      suite={avecImpot
        ? <VirementAvecImpot mouvement={m} onFini={() => setAvecImpot(false)} />
        : (
          <>
            {/* Les lignes classées avant que les échéances soient proposées :
                rien d'autre ne dit qu'elles comptent en double. */}
            {echeance !== null && (
              <p className={styles.etat}>
                Même montant qu’une échéance ({echeanceDite(echeance)}). Si c’est elle, elle compte deux
                fois&nbsp;: reprends la ligne pour l’y rattacher.
              </p>
            )}
            <Retirer mouvement={m} />
          </>
        )} />
  );
}

/** Une ligne qui attend : la question, la réponse probable d'un clic, et le reste derrière « Autre chose ». */
function LigneQuiAttend({ ligne, echeance, compte, onRepondu }: {
  readonly ligne: LigneATrancher;
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  readonly onRepondu: (suite: string | null) => void;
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

  let titre = debit ? 'C’est quoi ?' : 'D’où vient cet argent ?';
  let raison = demande.raison;
  let oui: ReactNode = debit ? saisir('depense', 'Un achat, avec sa pièce') : null;
  if (premier !== undefined) {
    const nom = (c: EcritureRapprochable): string =>
      (c.nature === 'echeance' ? echeanceDite(c) : `${c.libelle || 'Sans libellé'} — ${dateCourte(c.date)}`);
    titre = candidats.length === 1 ? `${nom(premier)} ?` : 'Laquelle ?';
    raison = candidats.length === 1 ? 'même montant : à toi de confirmer' : `${candidats.length} écritures du même montant`;
    oui = candidats.map((c) => (
      <button key={c.id} type="button" className={candidats.length === 1 ? styles.oui : styles.action} onClick={() => rattacher(c)}>
        {/* Une échéance impayée est payée par ce geste : il le dit. */}
        {candidats.length === 1 ? (c.aPayer === true ? 'C’est elle, marquer payée' : 'C’est ça')
          : `${nom(c)}${c.aPayer === true ? ' — la marquer payée' : ''}`}
      </button>
    ));
  } else if (facture !== null) {
    titre = `${facture.libelle}, encaissée ?`;
    raison = 'montant TTC exact ; le livre des recettes ne s’efface pas, FREEL te demande';
    oui = (
      <button type="button" className={styles.oui}
        onClick={() => tenter(encaisserRecette(facture.id, m.date, 'virement') ?? rapprocherMouvement(m.id, facture.id))}>
        Oui, l’encaisser
      </button>
    );
  } else if (demande.question === 'urssaf') {
    titre = periodeUrssaf === null ? 'Une cotisation URSSAF ?' : `Ta cotisation URSSAF, ${periodeUrssaf.libelle} ?`;
    raison = periodeUrssaf === null
      ? 'aucune échéance de ce montant : note ce qui a été débité sur l’échéance, puis reviens ici'
      : 'période pas encore déclarée ici : son estimation compte encore dans ton dû';
    if (periodeUrssaf === null && autresPeriodes.length > 0) {
      titre = 'Une cotisation URSSAF : pour quelle période ?';
      raison = 'elle sera notée déclarée et payée';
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
    titre = 'Vers ton compte perso ?';
    oui = (
      <>
        <button type="button" className={styles.oui} onClick={versement}>C’est ça</button>
        <button type="button" className={styles.aussi} onClick={impotCompris}>Il comprend de l’impôt</button>
      </>
    );
  } else if (demande.question === 'repas') {
    titre = 'Un repas ?';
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
    <Ligne mouvement={m} titre={titre} details={[raison]} compte={compte}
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
function Retirer({ mouvement: m }: { readonly mouvement: MouvementBancaire }) {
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
