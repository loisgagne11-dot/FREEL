import { type ReactNode, Suspense, useState } from 'react';
import { classerVirementAvecImpot, marquerSansContrepartie, rapprocherMouvement, retirerMouvement } from '../../state/ecritures.achats';
import { encaisserRecette } from '../../state/ecritures.recettes';
import { payerCotisation } from '../../state/ecritures.classement';
import { encaisserAvecSaTva, noterAutreDepense } from '../../state/ecritures.rangement';
import { classerEnAssurance, rangerDansRecurrente } from '../../state/ecritures.recurrentes';
import { encaisserEtRelier, reglerEcheance, regrouper } from '../../state/ecritures.regroupements';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import type { LigneATrancher } from '../../state/selecteurs.classement';
import { prelevementAnormal } from '../../state/selecteurs.avisImpot';
import { type EcheanceAttendue, echeancesAttendues } from '../../state/selecteurs.attendus';
import { type PropositionGroupee, dettesDuLibelle } from '../../state/selecteurs.regroupements';
import { periodesARegler } from '../../state/selecteurs.obligations';
import { useFaits } from '../../state/store';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { libelleLisible } from '../../domain/calculs/banque.libelle';
import { cleDeLibelle } from '../../domain/calculs/banque.regles';
import { joursEntre } from '../../domain/dates';
import { categorieDevinee } from '../../domain/calculs/banque.question';
import { type CategorieDepense, MUTUELLE, REPAS, nomDeCategorie } from '../../domain/calculs/depenses.categories';
import { rythmeVu } from '../../domain/calculs/depenses.prevues';
import type { NatureDette } from '../../domain/calculs/provisions';
import { AvertirEcheance } from '../components/AvertirEcheance';
import type { EtapeDeReponse } from '../components/AutreChose';
import { EN_UN_CLIC, noteeEn } from '../rubriques';
import { TOUS_LES } from '../rythmes';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { Montant } from '../components/Montant';
import { composantALaDemande } from '../composantALaDemande';
import { eur, auCentime, dateCourte, eurExact } from '../format';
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
export function Ligne({ date, montant, titre, banque, details, compte, gestes, suite, depliee, onDeplier, enCarte = false }: {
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
  /** Dans la carte « À vérifier », 370 px : la date rejoint le libellé, la question prend la largeur. */
  readonly enCarte?: boolean;
}) {
  return (
    <li className={enCarte ? `${styles.mouvement} ${styles.enCarte}` : styles.mouvement}>
      {!enCarte && <span className={styles.jour}>{`${date.slice(8, 10)}/${date.slice(5, 7)}`}</span>}
      <span className={styles.quoi}>
        <b>{onDeplier === undefined ? titre
          : <button type="button" className={styles.deplier} aria-expanded={depliee === true} onClick={onDeplier}>{titre}</button>}</b>{' '}
        <small>
          {enCarte && `${dateCourte(date).replace(/\s\d{4}$/u, '')}, `}<span>{libelleLisible(banque) || 'Sans libellé'}</span>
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

/** À 20 % près : au-delà, dire « payée » une échéance de 1 100 € pour 512 € se choisit, ne se suppose pas. */
const ressemble = (e: EcheanceAttendue, debite: number): boolean => !e.montantConnu || Math.abs(e.montant - debite) <= e.montant * 0.2;

/** Ce que la proposition a repéré : « 2 virements · même total que ces 3 prélèvements ». */
function raisonDuGroupe({ nature, lignes, ecritures, exacte }: PropositionGroupee): readonly ReactNode[] {
  const virements = lignes.length > 1 ? `${lignes.length} ${nature === 'autre_compte' ? 'virements' : 'lignes'}` : null;
  if (nature === 'autre_compte') {
    return [virements, exacte ? ecritures.length === 1 ? 'même montant que ce prélèvement' : `même total que ces ${ecritures.length} prélèvements` : lignes.length > 1 ? 'dis ce qu’ils ont payé' : 'dis ce qu’il a payé'];
  }
  return [virements, ecritures.length === 1 ? 'même total' : <Montant key="m">{`${ecritures.map((e) => auCentime(e.montant)).join(' + ')}${ecritures[0]?.nature === 'recette' ? ' TTC' : ''}`}</Montant>];
}

/** Une ligne qui attend : la question, la réponse probable d'un clic, et le reste derrière « Autre ». */
export function LigneQuiAttend({ ligne, groupe = null, echeance, compte, onRepondu, breve = false, enCarte = false, avecPiece = false }: {
  readonly ligne: LigneATrancher;
  readonly groupe?: PropositionGroupee | null;
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  readonly onRepondu: (suite: string | null) => void;
  /** Sur la carte du compte : la question sans ce qui l'a fait poser, que la fenêtre du relevé dit. */
  readonly breve?: boolean;
  readonly enCarte?: boolean;
  /** Dans Achats, on vient poser une facture : le formulaire s'ouvre d'ici, prérempli de la ligne. */
  readonly avecPiece?: boolean;
}) {
  const { mouvement: m, candidats, facture, factures, periodeUrssaf, demande, autreMontant, recurrente, partage, tvaAbsente } = ligne;
  const telephone = useTelephone();
  const [ouverte, setOuverte] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const [fenetre, setFenetre] = useState<EtapeDeReponse | null>(null);
  const [dette, setDette] = useState<NatureDette | null>(null);
  const [enSuspens, setEnSuspens] = useState(false);
  const faits = useFaits((e) => e.faits);
  const debit = m.montant < 0;
  const premier = candidats[0];
  /* Les autres périodes que ce débit peut régler. Seule la plus probable était
     proposée : un trimestre payé en retard, d'un autre montant que le calcul,
     n'avait aucune réponse juste. */
  const urssaf = demande.question === 'urssaf' && premier === undefined && groupe === null && autreMontant === null;
  const jumeau = urssaf ? faits.mouvementsBancaires.find((x) => x.id !== m.id && x.date < m.date && Math.abs(x.montant - m.montant) < 0.005 && joursEntre(x.date, m.date) <= 92 && cleDeLibelle(x.libelle) === cleDeLibelle(m.libelle)) : undefined;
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
  /** « Repas », « Matériel » : d'un clic. « Autre dépense » les notait sans dire quoi, et la catégorie se refaisait dans Achats. */
  const noter = (categorie: CategorieDepense) => (): void => { noterAutreDepense(m.id, categorie); onRepondu(noteeEn(m.libelle, categorie)); };
  const enUnClic = (): ReactNode => {
    const devinee = categorieDevinee(m.libelle);
    return <>
      {devinee !== null && principal(nomDeCategorie(devinee), noter(devinee))}
      {EN_UN_CLIC.filter((c) => c !== devinee).map((c) => <span key={c}>{second(nomDeCategorie(c), noter(c))}</span>)}
    </>;
  };
  /** « TVA » : l'échéance de cette nature si une seule ressemble au montant ; sinon, on choisit laquelle. */
  const regler = (nature: NatureDette): void => {
    const siennes = echeancesAttendues(faits).filter((e) => e.reglable && e.dette === nature);
    const proches = siennes.filter((e) => ressemble(e, -m.montant));
    const seule = proches.length === 1 ? proches[0] : undefined;
    if (seule !== undefined) { tenter(reglerEcheance(m.id, seule.id)); return; }
    setDette(nature);
    setFenetre('echeance');
  };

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
  } else if (factures.length > 1) {
    details = ['plusieurs clients te doivent ce montant TTC'];
    ecritAilleurs = true;
    oui = factures.map((f) => <span key={f.id}>{second(f.libelle.replace(/^Facture /u, ''), () => tenter(encaisserRecette(f.id, m.date, 'virement') ?? rapprocherMouvement(m.id, f.id)))}</span>);
  } else if (tvaAbsente !== null) {
    details = [<Montant key="t">{`notée ${auCentime(tvaAbsente.montant)} sans TVA, reçue ${auCentime(m.montant)} TTC`}</Montant>];
    ecritAilleurs = true;
    oui = principal('Oui, ajouter sa TVA', () => tenter(encaisserAvecSaTva(m.id, tvaAbsente.id)));
  } else if (autreMontant !== null) {
    details = [autreMontant.estimee ? autreMontant.montantConnu ? 'FREEL l’avait estimée' : 'ton avis donne le montant exact' : 'le montant prélevé fera foi'];
    ecritAilleurs = true;
    const payer = (): void => tenter(reglerEcheance(m.id, autreMontant.id));
    /* Quatre fois l'impôt prévu : « marquer payée » laissait passer un avis faux
       jusqu'au dernier prélèvement (décision 68). */
    const anormal = autreMontant.dette === 'impot' && autreMontant.montantConnu && prelevementAnormal(-m.montant, autreMontant.montant);
    if (anormal) {
      details = [<Montant key="i">{`${eur(-m.montant - autreMontant.montant)} de plus que prévu : ton avis est peut-être faux`}</Montant>];
      oui = <><a className={styles.oui} href={`#/obligations/revenus-${autreMontant.exercice + 1}`}>Comparer avec ton avis</a>{second('C’est normal, marquer payée', payer)}</>;
    } else oui = principal('Oui, marquer payée', payer);
  } else if (recurrente !== null) {
    const { recurrente: r, occurrenceLe } = recurrente;
    const meme = r.variable || Math.abs(r.montantTtc + m.montant) < 0.005;
    details = [`revient ${TOUS_LES[r.rythme]}`];
    oui = principal(meme ? 'C’est ça' : `Oui, ${auCentime(-m.montant)} désormais`, () => { rangerDansRecurrente(m.id, r.id, occurrenceLe); onRepondu(null); });
  } else if (urssaf) {
    ecritAilleurs = true;
    details = [periodeUrssaf !== null ? 'période pas encore déclarée ici : son estimation compte encore dans ton dû'
      : autresPeriodes.length > 0 ? 'dis pour quelle période : elle sera notée déclarée et payée'
        : jumeau !== undefined ? `même montant que le prélèvement du ${dateCourte(jumeau.date)}, déjà réglé`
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
    details = [<Montant key="a">{`ton acompte du ${dateCourte(partage.le)} est de ${auCentime(partage.impot)}`}</Montant>];
    oui = (
      <>
        {principal('Oui', () => { if (classerVirementAvecImpot(m.id, { montant: partage.impot, exercice: partage.exercice })) onRepondu(null); })}
        {second('Non', versement)}
        {second('Autre montant', () => setFenetre('impot'))}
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
    oui = (
      <>
        <a className={styles.oui} href={`#/achats/repas:${encodeURIComponent(m.id)}`}>Repas pro, photo du ticket</a>
        {second('Ticket plus tard', () => { noterAutreDepense(m.id, REPAS); onRepondu(noteeEn(m.libelle, REPAS)); })}
      </>
    );
  } else if (demande.question === 'assurance') {
    /* D'un clic quand le relevé montre déjà le rythme ; sinon le formulaire le
       demande, et il est rempli du reste. */
    const rythme = rythmeVu(m, faits.mouvementsBancaires);
    // Une mutuelle n'est pas une RC Pro : le formulaire s'ouvre, rempli du reste.
    oui = categorieDevinee(m.libelle) === MUTUELLE ? principal('Mutuelle', () => setFenetre('revient')) : principal('RC Pro', () => {
      if (rythme === null) { setFenetre('revient'); return; }
      const suivies = classerEnAssurance(m.id, fournisseurDepuisLibelle(m.libelle), rythme);
      onRepondu(`Retenu : RC Pro revient ${TOUS_LES[rythme]}, et se rangera seule dans tes achats.`
        + (suivies === 0 ? '' : suivies === 1 ? ' Une autre ligne en attente l’a suivie.' : ` ${suivies} autres lignes en attente l’ont suivie.`));
    });
  } else if (debit && (dettesDuLibelle(m.libelle)?.size ?? 0) > 2) {
    details = ['aucun montant attendu ne correspond'];
    ecritAilleurs = true;
    oui = <>{second('TVA', () => regler('tva'))}{second('Impôt', () => regler('impot'))}{second('CFE', () => regler('cfe'))}</>;
  } else if (debit) {
    oui = <>{avecPiece && <a className={styles.oui} href={`#/achats/depense:${encodeURIComponent(m.id)}`}>Un achat, avec sa pièce</a>}{enUnClic()}{second('Elle revient', () => setFenetre('revient'))}</>;
  }

  const montant = somme(groupe?.lignes ?? [m]);
  const montrer = !telephone || enCarte || ouverte || refus !== null || enSuspens;
  return (
    <Ligne date={m.date} montant={montant} titre={questionDe(ligne, groupe).replace(/ \?$/u, '\u00a0?')} banque={m.libelle} compte={compte} enCarte={enCarte}
      /* Sur la carte, la raison ne se dit que si la réponse écrit ailleurs qu'au relevé. */
      details={breve && !ecritAilleurs ? [] : details}
      {...(telephone && !enCarte ? { depliee: montrer, onDeplier: () => setOuverte((o) => !o) } : {})}
      gestes={montrer && !enSuspens && (
        <>
          {oui}
          <button type="button" className={oui === null ? styles.oui : styles.lien} aria-haspopup="dialog" onClick={() => setFenetre('choix')}>{oui === null ? 'Répondre' : 'Autre'}</button>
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
              <AutreChose mouvement={m} echeance={echeance} depart={fenetre} dette={dette}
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
      precision={`${libelleLisible(m.libelle) || 'sans libellé'}, ${dateCourte(m.date)}`}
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
