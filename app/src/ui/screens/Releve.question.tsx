import { type ReactNode, Suspense, useState } from 'react';
import { classerVirementAvecImpot, marquerSansContrepartie, rapprocherMouvement, retirerMouvement } from '../../state/ecritures.achats';
import { encaisserRecette } from '../../state/ecritures.recettes';
import { payerCotisation } from '../../state/ecritures.classement';
import { classerEnAssurance, rangerDansRecurrente } from '../../state/ecritures.recurrentes';
import { encaisserEtRelier, reglerEcheance, regrouper } from '../../state/ecritures.regroupements';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import type { LigneATrancher } from '../../state/selecteurs.classement';
import type { PropositionGroupee } from '../../state/selecteurs.regroupements';
import { periodesARegler } from '../../state/selecteurs.obligations';
import { useFaits } from '../../state/store';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { categorieDevinee } from '../../domain/calculs/banque.question';
import { rythmeVu } from '../../domain/calculs/depenses.prevues';
import { AvertirEcheance } from '../components/AvertirEcheance';
import type { EtapeDeReponse } from '../components/AutreChose';
import { TOUS_LES } from '../rythmes';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { Montant } from '../components/Montant';
import { composantALaDemande } from '../composantALaDemande';
import { auCentime, dateCourte, eurExact } from '../format';
import { nomDuCandidat, questionDe, somme } from '../questionsDuReleve';
import { useTelephone } from '../useTelephone';
import styles from './Releve.module.css';

/* Les fenêtres amènent les échéances calculées et trois formulaires : on ne les
   télécharge qu'au toucher. */
const AutreChose = composantALaDemande(() => import('../components/AutreChose').then((m) => m.AutreChose), false);

/**
 * Une ligne du relevé, et la question qu'elle pose — au Relevé, sur la carte du
 * compte (lot 90) et dans Achats. À part des trois : le même geste écrit deux
 * fois aurait fini par payer une échéance d'un côté et pas de l'autre.
 */

/** Date, ce que c'est, ce que la banque en dit, combien, et les gestes : la même ligne partout. */
export function Ligne({ date, montant, titre, banque, details, compte, gestes, suite, depliee, onDeplier }: {
  readonly date: string;
  readonly montant: number;
  /** En premier et en gras : la question, ou ce que la ligne a réglé. */
  readonly titre: ReactNode;
  /** Le libellé de la banque, dessous : « PRLV DGFIP 4521 » ne dit rien à personne. */
  readonly banque: string;
  readonly details: readonly ReactNode[];
  readonly compte: string | null;
  readonly gestes: ReactNode;
  readonly suite?: ReactNode;
  /** Au téléphone et sur une ligne réglée, les gestes viennent au toucher. */
  readonly depliee?: boolean;
  readonly onDeplier?: (() => void) | undefined;
}) {
  return (
    <li className={styles.mouvement}>
      <span className={styles.jour}>{`${date.slice(8, 10)}/${date.slice(5, 7)}`}</span>
      <span className={styles.quoi}>
        <b>{onDeplier === undefined ? titre
          : <button type="button" className={styles.deplier} aria-expanded={depliee === true} onClick={onDeplier}>{titre}</button>}</b>{' '}
        <small>
          <span>{banque || 'Sans libellé'}</span>
          {[...details, compte].filter((x) => x !== null).map((x, i) => <span key={i}>{' · '}{x}</span>)}
        </small>
      </span>{' '}
      <span className={`${styles.ligneMontant} ${montant < 0 ? styles.debit : styles.credit}`}>
        <Montant>{`${montant > 0 ? '+' : ''}${eurExact(montant)}`}</Montant>
        {onDeplier !== undefined && <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true"><path d={depliee === true ? 'M2 8l4-4 4 4' : 'M2 4l4 4 4-4'} /></svg>}
      </span>
      <span className={styles.gestes}>{gestes}</span>
      {suite !== undefined && suite !== null && <div className={styles.suite}>{suite}</div>}
    </li>
  );
}

/** Ce que la proposition a repéré : « 2 virements · même total que ces 3 prélèvements ». */
function raisonDuGroupe({ nature, lignes, ecritures, exacte }: PropositionGroupee): readonly ReactNode[] {
  const virements = lignes.length > 1 ? `${lignes.length} ${nature === 'autre_compte' ? 'virements' : 'lignes'}` : null;
  if (nature === 'autre_compte') {
    return [virements, exacte ? ecritures.length === 1 ? 'même montant que ce prélèvement' : `même total que ces ${ecritures.length} prélèvements` : lignes.length > 1 ? 'dis ce qu’ils ont payé' : 'dis ce qu’il a payé'];
  }
  return [virements, ecritures.length === 1 ? 'même total' : <Montant key="m">{`${ecritures.map((e) => auCentime(e.montant)).join(' + ')}${ecritures[0]?.nature === 'recette' ? ' TTC' : ''}`}</Montant>];
}

/** Une ligne qui attend : la question, la réponse probable d'un clic, et le reste derrière « Autre chose ». */
export function LigneQuiAttend({ ligne, groupe = null, echeance, compte, onRepondu, breve = false }: {
  readonly ligne: LigneATrancher;
  readonly groupe?: PropositionGroupee | null;
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  readonly onRepondu: (suite: string | null) => void;
  /** Sur la carte du compte : la question sans ce qui l'a fait poser, que la fenêtre du relevé dit. */
  readonly breve?: boolean;
}) {
  const { mouvement: m, candidats, facture, periodeUrssaf, demande, autreMontant, recurrente, partage } = ligne;
  const telephone = useTelephone();
  const [ouverte, setOuverte] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const [fenetre, setFenetre] = useState<EtapeDeReponse | null>(null);
  const [enSuspens, setEnSuspens] = useState(false);
  const faits = useFaits((e) => e.faits);
  const debit = m.montant < 0;
  const premier = candidats[0];
  /* Les autres périodes que ce débit peut régler. Seule la plus probable était
     proposée : un trimestre payé en retard, d'un autre montant que le calcul,
     n'avait aucune réponse juste. */
  const urssaf = demande.question === 'urssaf' && premier === undefined && groupe === null && autreMontant === null;
  const autresPeriodes = urssaf ? periodesARegler(faits, m.date).filter((p) => p.id !== periodeUrssaf?.id) : [];

  /** Écrit, et dit le refus s'il y en a un ; sinon la ligne reste en place, classée. */
  const tenter = (motif: string | null, suite: string | null = null): void => {
    setEnSuspens(false);
    setRefus(motif);
    if (motif === null) onRepondu(suite);
  };
  const versement = (): void => { marquerSansContrepartie(m.id, 'remuneration'); onRepondu(null); };

  const principal = (texte: string, faire: () => void) => <button type="button" className={styles.oui} onClick={faire}>{texte}</button>;
  const second = (texte: string, faire: () => void) => <button type="button" className={styles.aussi} onClick={faire}>{texte}</button>;
  const saisir = (genre: 'depense' | 'repas', texte: string) => (
    <a className={styles.oui} href={`#/achats/${genre}:${encodeURIComponent(m.id)}`}>{texte}</a>
  );

  let details: readonly ReactNode[] = [demande.raison];
  let ecritAilleurs = false;
  let oui: ReactNode = null;
  if (groupe !== null) {
    const { ecritures, lignes, nature } = groupe;
    const relier = (): void => tenter(ecritures[0]?.nature === 'recette' ? encaisserEtRelier(m.id, ecritures.map((e) => e.id))
      : regrouper(nature, lignes.map((x) => x.id), ecritures.map((e) => ({ id: e.id, montant: e.montant }))));
    details = raisonDuGroupe(groupe);
    ecritAilleurs = true;
    oui = nature === 'direct'
      ? principal(ecritures[0]?.nature === 'recette' ? ecritures.length === 2 ? 'Oui, les deux' : `Oui, les ${ecritures.length}` : 'C’est ça', relier)
      : groupe.exacte ? <>{principal('C’est ça', relier)}{second('Choisir', () => setFenetre('autre_compte'))}</>
        : principal(lignes.length > 1 ? 'Choisir ce qu’ils ont payé' : 'Choisir ce qu’il a payé', () => setFenetre('autre_compte'));
  } else if (premier !== undefined) {
    details = [candidats.length === 1 ? 'même montant : à toi de confirmer' : `${candidats.length} écritures du même montant`];
    oui = candidats.map((c) => (
      <button key={c.id} type="button" className={candidats.length === 1 ? styles.oui : styles.action} onClick={() => tenter(rapprocherMouvement(m.id, c.id))}>
        {/* Une échéance impayée est payée par ce geste : il le dit. */}
        {candidats.length === 1 ? (c.aPayer === true ? 'C’est elle, marquer payée' : 'C’est ça')
          : `${nomDuCandidat(c)}${c.aPayer === true ? ' — la marquer payée' : ''}`}
      </button>
    ));
  } else if (facture !== null) {
    details = ['montant TTC exact ; le livre des recettes ne s’efface pas, FREEL te demande'];
    ecritAilleurs = true;
    oui = principal('Oui, l’encaisser', () => tenter(encaisserRecette(facture.id, m.date, 'virement') ?? rapprocherMouvement(m.id, facture.id)));
  } else if (autreMontant !== null) {
    details = [autreMontant.estimee ? autreMontant.montantConnu ? 'FREEL l’avait estimée' : 'ton avis donne le montant exact' : 'le montant prélevé fera foi'];
    ecritAilleurs = true;
    oui = principal('Oui, marquer payée', () => tenter(reglerEcheance(m.id, autreMontant.id)));
  } else if (recurrente !== null) {
    const { recurrente: r, occurrenceLe } = recurrente;
    const meme = r.variable || Math.abs(r.montantTtc + m.montant) < 0.005;
    details = [`revient ${TOUS_LES[r.rythme]}`];
    oui = principal(meme ? 'C’est ça' : `Oui, ${auCentime(-m.montant)} désormais`, () => { rangerDansRecurrente(m.id, r.id, occurrenceLe); onRepondu(null); });
  } else if (urssaf) {
    ecritAilleurs = true;
    details = [periodeUrssaf !== null ? 'période pas encore déclarée ici : son estimation compte encore dans ton dû'
      : autresPeriodes.length > 0 ? 'dis pour quelle période : elle sera notée déclarée et payée'
        : 'aucune échéance de ce montant : note ce qui a été débité sur l’échéance, puis reviens ici'];
    oui = (
      <>
        {periodeUrssaf !== null && principal('Oui, déclarée et payée', () => tenter(payerCotisation(m.id)))}
        {autresPeriodes.map((p) => (
          <button key={p.id} type="button" className={styles.action} onClick={() => tenter(payerCotisation(m.id, p.id))}>
            {periodeUrssaf === null ? p.libelle : `Non, ${p.libelle}`}
          </button>
        ))}
        {periodeUrssaf === null && autresPeriodes.length === 0 && <a className={styles.oui} href="#/obligations/saisir">Noter ce paiement</a>}
      </>
    );
  } else if (partage !== null) {
    details = [`ton échéance d’impôt du ${dateCourte(partage.le)}`];
    oui = (
      <>
        {principal('C’est ça', () => { if (classerVirementAvecImpot(m.id, { montant: partage.impot, exercice: partage.exercice })) onRepondu(null); })}
        {second('Ajuster', () => setFenetre('impot'))}
      </>
    );
  } else if (demande.question === 'perso') {
    oui = (
      <>
        {principal('C’est ça', () => { if (echeance === null) versement(); else setEnSuspens(true); })}
        {second('Il comprend de l’impôt', () => setFenetre('impot'))}
      </>
    );
  } else if (demande.question === 'repas') {
    oui = saisir('repas', 'Repas pro, photo du ticket');
  } else if (demande.question === 'assurance') {
    /* D'un clic quand le relevé montre déjà le rythme ; sinon le formulaire le
       demande, et il est rempli du reste. */
    const rythme = rythmeVu(m, faits.mouvementsBancaires);
    oui = principal('Assurance RC Pro', () => {
      if (rythme === null) { setFenetre('revient'); return; }
      const suivies = classerEnAssurance(m.id, fournisseurDepuisLibelle(m.libelle), rythme);
      onRepondu(`Retenu : RC Pro revient ${TOUS_LES[rythme]}, et se rangera seule dans tes achats.`
        + (suivies === 0 ? '' : suivies === 1 ? ' Une autre ligne en attente l’a suivie.' : ` ${suivies} autres lignes en attente l’ont suivie.`));
    });
  } else if (debit) {
    const categorie = categorieDevinee(m.libelle);
    oui = saisir('depense', categorie === null ? 'Un achat, avec sa pièce' : `${categorie}, ajouter la facture`);
  }

  const montant = somme(groupe?.lignes ?? [m]);
  const montrer = !telephone || ouverte || refus !== null || enSuspens;
  return (
    <Ligne date={m.date} montant={montant} titre={questionDe(ligne, groupe).replace(/ \?$/u, '\u00a0?')} banque={m.libelle} compte={compte}
      /* Sur la carte, la raison ne se dit que si la réponse écrit ailleurs qu'au relevé. */
      details={breve && !ecritAilleurs ? [] : details}
      {...(telephone ? { depliee: montrer, onDeplier: () => setOuverte((o) => !o) } : {})}
      gestes={montrer && !enSuspens && (
        <>
          {oui}
          <button type="button" className={oui === null ? styles.oui : styles.lien} aria-haspopup="dialog" onClick={() => setFenetre('choix')}>{oui === null ? 'Répondre' : 'Autre chose'}</button>
        </>
      )}
      suite={(
        <>
          {refus !== null && <p role="alert" className={styles.echec}>{refus}</p>}
          {enSuspens && echeance !== null && (
            <AvertirEcheance
              echeance={echeance}
              classes={{ cadre: styles.avertir, gestes: styles.actions, geste: styles.action }}
              onPointer={() => tenter(rapprocherMouvement(m.id, echeance.id))}
              onQuandMeme={versement}
              onAnnuler={() => setEnSuspens(false)}
            />
          )}
          {fenetre !== null && (
            <Suspense fallback={null}>
              <AutreChose ligne={ligne} echeance={echeance} depart={fenetre}
                virements={fenetre === 'autre_compte' ? groupe?.lignes.map((x) => x.id) : undefined}
                prelevements={fenetre === 'autre_compte' ? groupe?.ecritures.map((e) => e.id) : undefined}
                onRepondu={(suite) => { setFenetre(null); onRepondu(suite); }} onFermer={() => setFenetre(null)} />
            </Suspense>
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
