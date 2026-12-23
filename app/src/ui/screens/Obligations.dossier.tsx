import { type ReactNode, useId, useMemo, useState } from 'react';
import { AUTOLIQUIDEE_EXPLIQUEE } from '../../domain/calculs/autoliquidation.libelle';
import { type DateISO, type Euros, type Mois, type Resolution, dateISO, euros } from '../../domain/types';
import { type Obligation, dateDeLEtape } from '../../domain/calculs/obligations';
import type { NatureDeclaration } from '../../domain/calculs/declarations.declarees';
import { type Echeance, LIBELLE_NATURE, estPayee } from '../../domain/calculs/provisions';
import {
  type PeriodeUrssaf, idAppelDeDeclaration, moisDeLaPeriode, periodeDuMois
} from '../../domain/calculs/declarations';
import { useFaits } from '../../state/store';
import { recettesEncaissees, sousAcreLe, tvaDueNonPortee, tvaEnDedansDe } from '../../state/selecteurs';
import { PiecesSansTva } from '../components/PiecesSansTva';
import { baseDesAcomptes, ventilationDeclaration } from '../../state/selecteurs.obligations';
import { erreurCase5HY } from '../../state/selecteurs.avisImpot';
import { cfeAuDouzieme, cfeDueSansReference } from '../../state/selecteurs.cfe';
import { PART_ACOMPTE } from '../../domain/calculs/casesDeDeclaration';
import type { PeriodeTva } from '../../domain/calculs/casesDeDeclaration.periode';
import { dossierTvaDuTrimestre } from '../../state/selecteurs.dossierTva';
import {
  annulerDeclaration, annulerDeclarationUrssaf, declarerPeriode, enregistrerPaiement
} from '../../state/ecritures.echeances';
import { estATraiter } from '../../domain/calculs/banque.etat';
import { rapprocherMouvement } from '../../state/ecritures.achats';
import { payerCotisation } from '../../state/ecritures.classement';
import { lecteurDeLignes } from '../../state/selecteurs.classement';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { FormulaireDeclarationUrssaf } from '../components/DeclarationUrssaf';
import { FormulairePaiement } from '../components/FormulairePaiement';
import { Montant } from '../components/Montant';
import { useToast } from '../components/Toasts';
import { auCentime, dateCourte, eur, pct } from '../format';
import {
  avanceLisible, etapeQuiAttend, jourMois, jourMoisCourt, jourSitue, moisLongDe, motsDEtat, nomCourt, phraseDuPrelevement
} from './Obligations.lecture';
import type { ChampsEcheance } from './Obligations.saisie';
import { Mots } from './Obligations.liste';
import { EditeurPiece } from './Obligations.piece';
import { Info } from '../components/Info';
import { AvisImpot } from './Obligations.avis';
import a from './Obligations.avis.module.css';
import styles from './Obligations.module.css';
import { Redevabilite } from './Obligations.redevabilite';
import g from './Obligations.gestes.module.css';
import t from './Argent.tva.module.css';

/**
 * Le dossier d'une obligation : le montant, une phrase, un geste. Chargé au clic — ou, au bureau, avec la
 * première ligne qu'il montre par défaut.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN SEUL MODÈLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le nom et l'état, le montant en grand, ce qu'il faut en savoir, le geste
 * (planche `obligations-trois-vues`). L'URSSAF à déclarer a deux pas, parce que
 * le geste en a deux : recopier là-bas, noter ici. L'ancien dossier disait les
 * mêmes chiffres sans dire dans quel ordre s'en servir.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES GESTES DES DEUX ANCIENNES CARTES VIVENT ICI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Échéances reçues » et « Périodes URSSAF » portaient : déclarer à une date
 * (et à zéro), corriger cette date — jamais future, vide pour « non
 * enregistrée » —, annuler la déclaration (et l'appel qu'elle a créé, la
 * conséquence dite), enregistrer le paiement (date et montant réellement
 * parti, écart conservé), repasser à payer (confirmé), corriger, supprimer.
 * Chacun est ici, au même endroit que les chiffres qui le justifient.
 */

export interface ProprietesDossier {
  readonly obligation: Obligation;
  readonly aujourdhui: DateISO;
  /** Ouvre la saisie : corriger une échéance, ou saisir celle qu'un dossier attend. */
  readonly onSaisir: (s: { readonly initiale: Echeance | null; readonly prerempli?: Partial<ChampsEcheance> }) => void;
  /** Ouvre un registre par-dessus l'écran. */
  /** La période, pour la TVA : le panneau des lignes s'ouvre sur celle de l'obligation. */
  readonly onRegistre: (r: 'livre' | 'tva' | 'des', periode?: PeriodeTva) => void;
  /**
   * Où il s'affiche. `liste` : à côté de sa ligne, qui porte déjà le nom,
   * l'état et le montant. `volet` : sous une poignée, sans titre visible.
   * `panneau` : le dialogue écrit le nom. `seul` : ouvert par son adresse, sans
   * ligne dans la liste — tout est à dire.
   */
  readonly cadre: 'liste' | 'volet' | 'panneau' | 'seul';
}

export function Dossier(p: ProprietesDossier) {
  const o = p.obligation;
  const nom = nomCourt(o, p.aujourdhui);
  const enTete = p.cadre !== 'liste';
  return (
    <div className={p.cadre === 'volet' ? `${styles.dossier} ${styles.enVolet}` : styles.dossier}>
      {(p.cadre === 'liste' || p.cadre === 'seul') && <h2 className={enTete ? styles.titrePanneau : styles.horsEcran}>{nom}</h2>}
      {/* Le titre du dialogue le nomme pour qui l'écoute ; on l'écrit pour qui le lit. */}
      {p.cadre === 'volet' && <p className={styles.titrePanneau} aria-hidden="true">{nom}</p>}
      {enTete && <p className={styles.motsDeTete}><Mots mots={motsDEtat(o, p.aujourdhui)} /></p>}
      <DebitQuiRessemble {...p} />
      {etapeQuiAttend(o)?.etat === 'non_suivi' && o.declaration?.etat === 'non_suivi' && (
        <p className={g.aide}>FREEL ne suivait pas encore cette démarche à cette date. L’as-tu faite&nbsp;?</p>
      )}
      {enTete && <GrosDuDossier o={o} />}
      <Corps {...p} />
    </div>
  );
}

/**
 * Le montant en grand, là où aucune ligne ne le porte déjà — sauf quand le
 * corps le donne à recopier (Europe, revenus) ou l'a dans son champ (une
 * période URSSAF à déclarer).
 */
function GrosDuDossier({ o }: { readonly o: Obligation }) {
  const dansLeCorps = o.dossier === 'des' || o.dossier === 'revenus'
    || (/^urssaf-/u.test(o.id) && o.declaration !== undefined && !['fait', 'a_venir'].includes(o.declaration.etat));
  return dansLeCorps ? null : <Gros montant={o.montant} />;
}

function Corps(p: ProprietesDossier) {
  switch (p.obligation.dossier) {
    // Une période URSSAF a son dossier ; un appel saisi que rien ne porte
    // (une régularisation, la CFP), le sien.
    case 'urssaf': return /^urssaf-/u.test(p.obligation.id) ? <DossierUrssaf {...p} /> : <DossierSaisi {...p} />;
    case 'tva': return <DossierTva {...p} />;
    case 'des': return <DossierDes {...p} />;
    case 'cfe': return <DossierCfe {...p} />;
    case 'impot': return <DossierImpot {...p} />;
    case 'revenus': return <DossierRevenus {...p} />;
    case 'formalite': return <DossierFormalite {...p} />;
    case 'piece': return <EditeurPiece id={p.obligation.periode} aujourdhui={p.aujourdhui} />;
    default: return null;
  }
}

/* ─────────────────────────────────────────────────────────────────────────
   Les morceaux communs
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Ce que la limite a de plus à dire que la ligne : d'où vient une date
 * calculée, ou pourquoi le jour manque. La date elle-même est dans l'état.
 */
function Limite({ o }: { readonly o: Obligation }) {
  const e = etapeQuiAttend(o);
  if (e === null || e.limite.statut === 'publie') return null;
  if (e.limite.statut === 'refuse') return <p className={g.aide}>{e.limite.motif}</p>;
  return <p className={g.aide}>Date calculée.<Info libelle="D’où vient cette date">{e.limite.source}.</Info></p>;
}

const enPhrase = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Le montant du dossier, en grand et au centime : celui qu'on recopie ou qu'on compare au relevé. */
function Gros({ montant }: { readonly montant: Resolution<Euros> | null }) {
  if (montant === null || montant.statut === 'refuse') return null;
  return (
    <p className={styles.grandChiffre}>
      <Montant>{montant.statut === 'hypothese' ? `≈ ${eur(montant.valeur)}` : auCentime(montant.valeur)}</Montant>
    </p>
  );
}

/**
 * « Un débit de 214 € est passé le 15 décembre. C'est elle ? » : le relevé a
 * déjà la réponse, la poser ici évite d'aller l'y chercher. La même lecture que
 * le Relevé (`lecteurDeLignes`), et les mêmes écritures.
 */
function DebitQuiRessemble({ obligation: o }: ProprietesDossier) {
  const faits = useFaits((e) => e.faits);
  const signaler = useToast();
  const [ecarte, setEcarte] = useState<string | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const trouve = useMemo(() => {
    const impayees = new Set(o.saisies.filter((e) => !estPayee(e)).map((e) => e.id));
    const aDeclarer = /^urssaf-/u.test(o.id) && o.declaration?.etat !== 'fait';
    if (impayees.size === 0 && !aDeclarer) return null;
    const lire = lecteurDeLignes(faits);
    for (const m of faits.mouvementsBancaires) {
      if (m.montant >= 0 || !estATraiter(m)) continue;
      const l = lire(m);
      const echeance = l.candidats.find((c) => impayees.has(c.id));
      if (echeance !== undefined) return { m, echeance: echeance.id };
      if (aDeclarer && l.periodeUrssaf?.id === o.periode) return { m, echeance: null };
    }
    return null;
  }, [faits, o]);
  if (trouve === null || trouve.m.id === ecarte) return null;
  const { m, echeance } = trouve;
  const oui = (): void => {
    const motif = echeance === null ? payerCotisation(m.id, o.periode) : rapprocherMouvement(m.id, echeance);
    setRefus(motif);
    if (motif === null) signaler(echeance === null ? 'Notée déclarée et payée, d’après ton relevé.' : 'Paiement noté, d’après ton relevé.');
  };
  return (
    <div className={styles.question} role="group" aria-label="Un débit de ton relevé">
      <p>
        <strong>Un débit de <Montant>{auCentime(-m.montant)}</Montant> est passé le {jourMois(m.date)} sur ton relevé.</strong>{' '}
        C’est ce paiement&nbsp;?
      </p>
      {refus !== null && <p role="alert" className={g.refus}>{refus}</p>}
      <div className={g.actions}>
        <button type="button" className={g.bouton} onClick={oui}>{echeance === null ? 'Oui, déclaré et payé' : 'Oui, c’est payé'}</button>
        <button type="button" className={g.bouton} onClick={() => setEcarte(m.id)}>Non</button>
      </div>
    </div>
  );
}

/** Une ligne de chiffres : `.e-li`, le libellé et sa précision à gauche, le montant à droite. */
function Chiffre({ libelle, precision, montant, exact = false }: {
  readonly libelle: string; readonly precision?: ReactNode; readonly montant: Euros;
  /** Au centime : les lignes d'un total écrit au centime. */
  readonly exact?: boolean;
}) {
  return (
    <div className={styles.chiffre}>
      <span className={styles.intitule}>{libelle}{precision !== undefined && <small>{precision}</small>}</span>
      <span className={styles.montant}><Montant>{exact ? auCentime(montant) : eur(montant)}</Montant></span>
    </div>
  );
}

/**
 * Le geste daté d'une déclaration : « Je l'ai déclarée le… », puis la date
 * qui se lit ET se corrige au même endroit — vide, elle dit « date non
 * enregistrée » (le cas de toute déclaration notée avant le lot 28), jamais
 * future : on ne déclare pas demain.
 */
function DeclarerLe(
  { nature, periodes, faite, faiteLe, libelle, verbe, aujourdhui, apres }: {
    readonly nature: NatureDeclaration;
    readonly periodes: readonly string[];
    readonly faite: boolean;
    readonly faiteLe: DateISO | null;
    /** Le bouton qui ouvre le geste. */
    readonly libelle: string;
    /** « Déclarée », « Déposée ». */
    readonly verbe: string;
    readonly aujourdhui: DateISO;
    /** Ce que la déclaration change, dit dans le message. */
    readonly apres?: string;
  }
) {
  const id = useId();
  const signaler = useToast();
  const [ouvert, setOuvert] = useState(false);
  const [date, setDate] = useState<string>(aujourdhui);
  const [erreur, setErreur] = useState<string | null>(null);

  if (faite) {
    return (
      <div className={g.actions}>
        <label className={g.champ}>
          <span className={g.libelle}>{verbe} le</span>
          <input
            type="date"
            className={g.saisie}
            value={faiteLe ?? ''}
            max={aujourdhui}
            onChange={(e) => {
              const saisie = e.target.value;
              if (saisie !== '' && saisie > aujourdhui) return;
              declarerPeriode(nature, periodes, saisie === '' ? null : dateISO(saisie));
            }}
          />
        </label>
        <button
          type="button"
          className={g.supprimer}
          onClick={() => { annulerDeclaration(nature, periodes); signaler(`${verbe} : marque retirée.`); }}
        >
          Annuler la déclaration
        </button>
      </div>
    );
  }
  if (!ouvert) {
    return (
      <div className={g.actions}>
        <button type="button" className={g.contour} onClick={() => setOuvert(true)}>{libelle}</button>
      </div>
    );
  }
  const enregistrer = (): void => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setErreur('La date est obligatoire : c’est elle qui dit si c’était à l’heure.'); return; }
    if (date > aujourdhui) { setErreur('Cette date n’est pas encore arrivée : on note ce qui est fait, pas prévu.'); return; }
    declarerPeriode(nature, periodes, dateISO(date));
    signaler(`${verbe} le ${dateCourte(date)}.${apres === undefined ? '' : ` ${apres}`}`);
    setOuvert(false);
  };
  return (
    <div className={g.formulaire}>
      <p className={g.champ}>
        <label className={g.libelle} htmlFor={`${id}-date`}>{verbe} le</label>
        <input id={`${id}-date`} type="date" className={g.saisie} value={date} max={aujourdhui}
          onChange={(e) => setDate(e.target.value)} />
      </p>
      {erreur !== null && <p role="alert" className={g.refus}>{erreur}</p>}
      <div className={g.actions}>
        <button type="button" className={g.contour} onClick={enregistrer}>Enregistrer</button>
        <button type="button" className={g.bouton} onClick={() => setOuvert(false)}>Fermer</button>
      </div>
    </div>
  );
}

/**
 * Les échéances saisies d'une obligation, et leur paiement.
 *
 * Payer se prouve par une DATE et un MONTANT : celui qui est réellement
 * parti diffère plus souvent qu'on ne croit (régularisation, changement de
 * taux, majoration), et l'écart n'est pas une erreur — c'est lui qui explique
 * un solde qui ne tombe pas juste. Repasser à payer efface les deux : confirmé.
 */
function Appels({ saisies, onSaisir, prelevement = false }: {
  readonly saisies: readonly Echeance[];
  readonly onSaisir: ProprietesDossier['onSaisir'];
  /** Un prélèvement que l'administration fait seule : on le « pointe ». */
  readonly prelevement?: boolean;
}) {
  if (saisies.length === 0) return null;
  // Seul et sans écart, l'appel redirait le montant et la date du dossier.
  const seul = saisies.length === 1;
  return (
    <div className={styles.appels}>
      {saisies.map((e) => <Appel key={e.id} echeance={e} onSaisir={onSaisir} prelevement={prelevement} seul={seul} />)}
    </div>
  );
}

function Appel({ echeance: e, onSaisir, prelevement, seul }: {
  readonly echeance: Echeance;
  readonly onSaisir: ProprietesDossier['onSaisir'];
  readonly prelevement: boolean;
  readonly seul: boolean;
}) {
  const signaler = useToast();
  const [payer, setPayer] = useState(false);
  const payee = e.payeeLe !== null;
  const ecart = e.montantPaye === null ? 0 : e.montantPaye - e.montant;
  const nom = LIBELLE_NATURE[e.nature];
  return (
    <div className={styles.appel}>
      {(!seul || ecart !== 0) && <div className={styles.chiffre}>
        <span className={styles.intitule}>
          {payee ? `Payée le ${jourMois(e.payeeLe as string)}` : `Échéance du ${jourMois(e.echeanceLe)}`}
          <small>
            {nom}
            {/* L'écart se montre, signe compris : il explique un solde. */}
            {ecart !== 0 && (
              <span className={g.ecart}>
                {' · '}{ecart > 0 ? '+' : '−'}<Montant>{eur(euros(Math.abs(ecart)))}</Montant> sur l’appel de{' '}
                <Montant>{eur(e.montant)}</Montant>
              </span>
            )}
          </small>
        </span>
        <span className={styles.montant}><Montant>{eur(e.montantPaye ?? e.montant)}</Montant></span>
      </div>}
      {payer
        ? (
          <FormulairePaiement
            avecAides
            focaliser
            montantAppele={e.montant}
            libelleValider={prelevement ? 'Pointer le prélèvement' : 'Enregistrer le paiement'}
            onAnnuler={() => setPayer(false)}
            onValider={(payeeLe, montantPaye) => {
              enregistrerPaiement(e.id, payeeLe, montantPaye);
              signaler(montantPaye === null
                ? 'Paiement enregistré. L’échéance sort du dû.'
                : 'Paiement enregistré, avec son écart au montant appelé.');
              setPayer(false);
            }}
          />
        )
        : (
          <div className={g.actions}>
            {payee
              ? (
                /* Repasser à payer efface la date du débit et le montant
                   réellement parti — l'écart compris. Rien ne les retrouve. */
                <ConfirmationSurPlace
                  libelle="Repasser à payer"
                  precision={`${nom}, échéance le ${dateCourte(e.echeanceLe)}`}
                  classeDeclencheur={g.bouton}
                  consequence={(
                    <>
                      Le paiement du {dateCourte(e.payeeLe)}
                      {' '}(<Montant>{eur(e.montantPaye ?? e.montant)}</Montant>)
                      {' '}sera oublié&nbsp;: l’échéance redevient due, et revient dans le dû.
                    </>
                  )}
                  libelleConfirmer="Repasser à payer"
                  libelleGarder="Garder le paiement"
                  onConfirmer={() => { enregistrerPaiement(e.id, null, null); signaler(`${nom} : repassée à payer.`); }}
                />
              )
              : (
                <button type="button" className={g.contour} onClick={() => setPayer(true)}>
                  {prelevement ? 'Pointer le prélèvement' : 'Payé le…'}
                </button>
              )}
            <button type="button" className={g.bouton} onClick={() => onSaisir({ initiale: e })}>Corriger</button>
          </div>
        )}
    </div>
  );
}

/** « de janvier », « d’avril » : l'élision devant une voyelle. */
const deMois = (m: string): string => {
  const nom = moisLongDe(`${m.slice(0, 7)}-01`);
  return /^[aeiou]/u.test(nom) ? `d’${nom}` : `de ${nom}`;
};

const premierJour = (m: string): DateISO => dateISO(`${m.slice(0, 7)}-01`);
const finDuMois = (m: string): DateISO =>
  dateISO(new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10));

/* ─────────────────────────────────────────────────────────────────────────
   URSSAF — le modèle des autres
   ───────────────────────────────────────────────────────────────────────── */

function DossierUrssaf({ obligation: o, aujourdhui, onSaisir }: ProprietesDossier) {
  const faits = useFaits((e) => e.faits);
  const periodicite = faits.entreprise.urssafPeriodicite;
  const mois = useMemo(() => moisDeLaPeriode(o.periode, periodicite), [o.periode, periodicite]);
  const periode: PeriodeUrssaf = periodeDuMois(mois[0] as Mois, periodicite, aujourdhui);
  const ventilation = useMemo(() => ventilationDeclaration(faits, mois), [faits, mois]);
  // Les recettes de la période, telles que la déclaration les compte : celles
  // que `recettesEncaissees` retient, avec leur numéro et leur client.
  const comptees = useMemo(() => {
    const dans = new Set<string>(mois);
    return recettesEncaissees(faits).filter((r) => dans.has(r.encaisseeLe.slice(0, 7)));
  }, [faits, mois]);
  const factures = useMemo(() => {
    // Le hors-taxes COMPTÉ, pas celui du document : avec une TVA à ta charge,
    // la liste ne faisait plus la somme du montant à déclarer.
    const ht = new Map(comptees.map((r) => [r.id, r.montant]));
    return faits.recettes.flatMap((r) => {
      const compte = ht.get(r.id);
      return compte === undefined ? [] : [{ ...r, compte }];
    }).sort((a, b) => b.compte - a.compte);
  }, [faits, comptees]);
  // Une TVA due mais pas encore fixée est encore dans le chiffre d'affaires :
  // déclaré tel quel, l'URSSAF prend des cotisations sur de la TVA.
  const sansTva = useMemo(() => {
    const due = tvaDueNonPortee(faits);
    return factures.filter(due);
  }, [faits, factures]);
  const tvaDedans = sansTva.reduce((t, r) => t + tvaEnDedansDe(r), 0);
  const signaler = useToast();
  const acre = mois.some(sousAcreLe(faits));
  const declaree = o.declaration?.etat === 'fait';
  const assiette = o.assiette ?? euros(0);
  const quand = mois.length > 1
    ? `${deMois(mois[0] as string)} à ${moisLongDe(`${mois[mois.length - 1] as string}-01`)}`
    : deMois(mois[0] as string);
  /* La limite reportée après la panne d'octobre ne se devine pas : elle suit la période dans `detail`. */
  const tolerance = o.detail.split(' · ').find((x) => x.startsWith('Limite officielle'));

  if (declaree) {
    const avance = avanceLisible(o.declaration?.avance ?? null);
    return (
      <>
        <p className={g.aide}>
          {assiette === 0 ? 'Déclarée à zéro' : 'Déclarée'}
          {o.declaration?.faiteLe == null ? ', date non notée' : ` le ${jourSitue(o.declaration.faiteLe, aujourdhui)}`}
          {avance === null ? '' : `, ${avance}`}.
          {o.paiement?.etat === 'fait' && o.paiement.faiteLe !== null && <> Payée le {jourSitue(o.paiement.faiteLe, aujourdhui)}.</>}
          {o.paiement?.etat === 'en_cours' && <> Prélevée le {jourMois(dateDeLEtape(o.paiement))}&nbsp;; quand le débit arrive sur ton relevé, FREEL le relie.</>}
          {o.paiement?.etat === 'a_pointer' && <> Prélèvement prévu le {jourMois(dateDeLEtape(o.paiement))}&nbsp;: est-il passé&nbsp;?</>}
        </p>
        <Appels saisies={o.saisies} onSaisir={onSaisir} />
        <DeclareeUrssaf o={o} periode={periode} aujourdhui={aujourdhui} />
      </>
    );
  }

  if (!periode.close) {
    /* Une période en cours ne se déclare pas : l'URSSAF ouvre la déclaration
       après sa clôture, et la cocher d'avance sortirait du volet « à
       provisionner » ce qu'on va encore encaisser. */
    const parMois = mois.map((m) => ({
      m, total: euros(comptees.filter((r) => r.encaisseeLe.slice(0, 7) === m).reduce((t, r) => t + r.montant, 0))
    })).filter((x) => x.total !== 0).sort((a, b) => b.total - a.total);
    return (
      <>
        <p className={g.aide}>
          {assiette === 0
            ? <>Rien d’encaissé {mois.length > 1 ? 'ce trimestre' : 'ce mois'} pour l’instant.</>
            : <>Sur <Montant>{eur(assiette)}</Montant> HT encaissés à ce jour. Le montant montera à chaque encaissement jusqu’à la fin {mois.length > 1 ? 'du trimestre' : 'du mois'}.</>}
        </p>
        {parMois.length > 1 && (
          <div className={styles.chiffres}>
            {parMois.map((x) => <Chiffre key={x.m} libelle={enPhrase(moisLongDe(`${x.m}-01`))} montant={x.total} />)}
          </div>
        )}
        <Appels saisies={o.saisies} onSaisir={onSaisir} />
      </>
    );
  }

  const copier = (): void => {
    // `clipboard` peut manquer ou refuser : le montant reste sélectionnable.
    void navigator.clipboard?.writeText(String(assiette))
      .then(() => signaler(`${eur(assiette)} : copié.`), () => signaler('Copie impossible ici : sélectionne le montant.'));
  };
  return (
    <>
      {tolerance !== undefined && <p className={g.aide}>{tolerance}.</p>}
      <ol className={styles.etapes}>
        <li>
          <p className={g.aide}>Sur le site de l’Urssaf, déclare tes recettes {quand}, hors taxes</p>
          <div className={styles.aRecopier}>
            <span className={styles.valeur}><Montant>{eur(assiette)}</Montant></span>
            <span className={g.actions}>
              <button type="button" className={g.bouton} aria-label="Copier le montant à déclarer" onClick={copier}>Copier</button>
              <a className={g.bouton} href="https://www.autoentrepreneur.urssaf.fr" target="_blank" rel="noopener noreferrer"
                aria-label="Ouvrir le site de l’Urssaf, dans un nouvel onglet">Ouvrir ↗</a>
            </span>
          </div>
          {tvaDedans > 0 && (
            <p className={g.aide}>
              Dont <Montant>{eur(tvaDedans)}</Montant> de TVA que tu dois sur {sansTva.length > 1 ? `${sansTva.length} factures payées` : 'une facture payée'} sans TVA.
              Fixe-la d’abord&nbsp;: ce montant baissera d’autant. <a href="#/factures">Ouvrir Factures</a>
            </p>
          )}
          {factures.length === 0
            ? <p className={g.aide}>Rien encaissé&nbsp;: la déclaration à zéro est obligatoire.</p>
            : (
              <details className={styles.detail}>
                <summary>{factures.length} facture{factures.length > 1 ? 's' : ''} encaissée{factures.length > 1 ? 's' : ''}</summary>
                <ul className={styles.factures} aria-label="Factures encaissées sur la période">
                  {factures.map((r) => (
                    <li key={r.id}>
                      <span>{r.clientNom || r.libelle}<small>{r.numero ?? r.libelle} · {jourMoisCourt(r.encaisseeLe ?? '')}</small></span>
                      <span className={styles.montant}><Montant>{eur(r.compte)}</Montant></span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
        </li>
        <li>
          <p className={g.aide}>Note ce qu’il te demande de payer</p>
          {/* Le geste unique : la déclaration ET l'appel qu'elle crée. Le montant
              calculé est dans le champ : l'écrire aussi au-dessus le disait deux fois. */}
          <FormulaireDeclarationUrssaf periode={periode} enPlace>
            {ventilation.statut === 'refuse'
              ? <p className={g.refus}>À vérifier sur le site&nbsp;: un taux manque. {ventilation.motif}</p>
              : assiette > 0 && (
                <details className={styles.detail}>
                  <summary>D’où vient ce montant&nbsp;?</summary>
                  <div className={styles.chiffres}>
                    {([
                      ['Cotisations', `${pct(ventilation.valeur.cotisations / assiette)}${acre ? ' avec l’ACRE' : ''}`, ventilation.valeur.cotisations],
                      ['Impôt sur le revenu', `versement libératoire, ${pct(ventilation.valeur.impot / assiette)}`, ventilation.valeur.impot],
                      ['CFP', `formation professionnelle, ${pct(ventilation.valeur.cfp / assiette)}`, ventilation.valeur.cfp]
                    ] as const).filter(([, , montant]) => montant > 0).sort((a, b) => b[2] - a[2])
                      .map(([libelle, precision, montant]) => (
                        <Chiffre key={libelle} libelle={libelle} precision={precision} montant={montant} exact />
                      ))}
                  </div>
                </details>
              )}
          </FormulaireDeclarationUrssaf>
        </li>
      </ol>
      <Appels saisies={o.saisies} onSaisir={onSaisir} />
    </>
  );
}

/** Une période déclarée : sa date, corrigeable, et le geste qui la défait. */
function DeclareeUrssaf({ o, periode, aujourdhui }: { readonly o: Obligation; readonly periode: PeriodeUrssaf; readonly aujourdhui: DateISO }) {
  const signaler = useToast();
  const echeances = useFaits((e) => e.faits.echeances);
  const appel = echeances.find((e) => e.id === idAppelDeDeclaration(periode.id) && !estPayee(e));
  /* Déduite d'un paiement rattaché, la déclaration n'est écrite nulle part :
     « Annuler » n'aurait rien à défaire, et le bouton serait resté sans effet. */
  const ecrite = useFaits((e) => e.faits.periodesDeclarees)
    .some((p) => p.nature === 'urssaf' && (periode.mois as readonly string[]).includes(p.periode));
  const annuler = (): void => {
    annulerDeclarationUrssaf(periode);
    signaler(appel === undefined
      ? `${periode.libelle} n’est plus marquée déclarée.`
      : `${periode.libelle} n’est plus marquée déclarée, et son appel quitte le dû.`);
  };
  return (
    <div className={g.actions}>
      <label className={g.champ}>
        <span className={g.libelle}>Déclarée le</span>
        <input
          type="date"
          className={g.saisie}
          aria-label={`Date de déclaration de ${periode.libelle}`}
          value={o.declaration?.faiteLe ?? ''}
          max={aujourdhui}
          onChange={(e) => {
            const saisie = e.target.value;
            if (saisie !== '' && saisie > aujourdhui) return;
            declarerPeriode('urssaf', periode.mois, saisie === '' ? null : dateISO(saisie));
          }}
        />
      </label>
      {/* « Annuler » seul, posé près d'un paiement, se lisait « annuler le
          paiement » : il défait la déclaration, et un paiement reste. */}
      {!ecrite ? null : appel === undefined
        ? <button type="button" className={g.supprimer} onClick={annuler}>Annuler la déclaration</button>
        : (
          <ConfirmationSurPlace
            libelle="Annuler la déclaration"
            precision={periode.libelle}
            classeDeclencheur={g.supprimer}
            consequence={(
              <>
                L’appel de <Montant>{eur(appel.montant)}</Montant> créé par la déclaration,
                pas encore payé, quitte le dû&nbsp;; les cotisations de {periode.libelle} redeviennent
                estimées.
              </>
            )}
            libelleConfirmer="Annuler la déclaration"
            libelleGarder="Garder la déclaration"
            onConfirmer={annuler}
          />
        )}
    </div>
  );
}

/** Une échéance saisie que rien de prévu ne porte : un appel de régularisation, la CFP. */
function DossierSaisi({ obligation: o, onSaisir }: ProprietesDossier) {
  return (
    <>
      <Limite o={o} />
      <Appels saisies={o.saisies} onSaisir={onSaisir} prelevement={o.nature === 'impot'} />
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   TVA — CA3, CA12, acomptes, TVA autoliquidée
   ───────────────────────────────────────────────────────────────────────── */

function bornesTva(o: Obligation): { readonly du: DateISO; readonly au: DateISO; readonly nature: NatureDeclaration } | null {
  if (o.id.startsWith('ca12-')) return { du: dateISO(`${o.periode}-01-01`), au: dateISO(`${o.periode}-12-31`), nature: 'ca12' };
  if (!o.id.startsWith('ca3-')) return null;
  if (/-T\d$/u.test(o.periode)) {
    const mois = moisDeLaPeriode(o.periode, 'trimestriel');
    return { du: premierJour(mois[0] as string), au: finDuMois(mois[2] as string), nature: 'ca3' };
  }
  return { du: premierJour(o.periode), au: finDuMois(o.periode), nature: 'ca3' };
}

/** La période de la déclaration que porte l'obligation. */
function periodeDe(bornes: { readonly nature: NatureDeclaration }, o: Obligation): PeriodeTva {
  if (bornes.nature === 'ca12') return { sorte: 'ca12', debut: `${o.periode}-01` as Mois, pas: 12 };
  if (/-T\d$/u.test(o.periode)) {
    const mois = moisDeLaPeriode(o.periode, 'trimestriel');
    return { sorte: 'ca3', debut: mois[0] as Mois, pas: 3 };
  }
  return { sorte: 'ca3', debut: o.periode as Mois, pas: 1 };
}

function DossierTva({ obligation: o, aujourdhui, onSaisir, onRegistre }: ProprietesDossier) {
  const faits = useFaits((e) => e.faits);
  const bornes = bornesTva(o);
  const du = bornes?.du ?? null;
  const au = bornes?.au ?? null;
  const dossier = useMemo(
    () => (du === null || au === null ? null : dossierTvaDuTrimestre(faits, du, au, new Date(`${aujourdhui}T12:00:00`))),
    [faits, du, au, aujourdhui]
  );
  const limite = o.paiement?.limite ?? o.declaration?.limite;
  const prelevement = phraseDuPrelevement(o);
  return (
    <>
      <p className={g.aide}>{o.detail}</p>
      {/* Déposée, la CA3 a donné l'ordre de télérèglement : la limite à
          respecter n'est plus la question, le jour du débit l'est. */}
      {prelevement === null ? <Limite o={o} /> : <p className={g.aide}>{prelevement}.</p>}
      <Redevabilite faits={faits} />
      {/* Le nom qui manque, demandé là où il manque : une date tirée de
          l'enseigne (« Atelier … ») serait fausse une fois sur deux. */}
      {o.declaration?.limite.statut === 'refuse' && faits.entreprise.nomExploitant.trim() === '' && <NomExploitant />}
      {o.id.startsWith('tva-acompte-') && <CalculAcompte o={o} aujourdhui={aujourdhui} onRegistre={onRegistre} />}
      {dossier !== null && (
        <div className={styles.chiffres}>
          <Chiffre libelle="TVA collectée" precision="sur tes encaissements de la période" montant={dossier.collectee} />
          <Chiffre libelle="TVA déductible" precision="sur tes achats" montant={dossier.deductible} />
          {dossier.autoliquideeDue > 0 && (
            <Chiffre libelle="TVA autoliquidée" precision={`sur des services achetés hors de France : ${AUTOLIQUIDEE_EXPLIQUEE}`} montant={dossier.autoliquideeDue} />
          )}
        </div>
      )}
      {bornes !== null && (
        <button type="button" className={styles.lienVert} onClick={() => onRegistre('tva', periodeDe(bornes, o))}>Les lignes de la déclaration</button>
      )}
      {/* Le montant qui ne se calcule pas dit pourquoi, pièces nommées (lot 67) :
          « — » seul laissait croire à une déclaration néant. */}
      {o.montant?.statut === 'refuse' && (dossier === null
        ? <p className={g.refus}>◇ {o.montant.motif}</p>
        : (
          <div className={styles.question}>
            <strong>◇ Montant pas encore calculable.</strong>
            <Info libelle="Pourquoi le montant ne se calcule pas">{o.montant.motif}</Info>
          </div>
        ))}
      {/* Chaque pièce nommée mène au geste qui la règle (lot 69 bis, planche
          tva-a-ta-charge, C) : le motif seul disait quoi, pas où le faire. */}
      {o.montant?.statut === 'refuse' && <PiecesSansTva dossier={dossier} />}
      {bornes !== null && o.declaration !== undefined && (
        <DeclarerLe
          nature={bornes.nature}
          periodes={[o.periode]}
          faite={o.declaration.etat === 'fait'}
          faiteLe={o.declaration.faiteLe}
          libelle="Marquer déposée"
          verbe="Déposée"
          aujourdhui={aujourdhui}
        />
      )}
      <Appels saisies={o.saisies} onSaisir={onSaisir} />
      {/* Le paiement se pointe sur une échéance : sans elle, rien ne le note. */}
      {o.saisies.length === 0 && o.paiement !== undefined && limite !== undefined && (
        <div className={g.actions}>
          <button
            type="button"
            className={g.bouton}
            onClick={() => onSaisir({
              initiale: null,
              prerempli: {
                nature: 'tva',
                obligation: o.id,
                ...(limite.statut === 'refuse' ? {} : { echeanceLe: limite.valeur }),
                ...(o.montant === null || o.montant.statut === 'refuse' ? {} : { montant: o.montant.valeur })
              }
            })}
          >
            Saisir le paiement
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Un acompte ne se déclare pas, il se paie : son rationnel est un calcul en
 * trois lignes, pas une liste de cases (planche du lot 68, A). La base est la
 * case 57 de la CA12 de l'an passé — la même que celle que le panneau des
 * lignes affiche : une source.
 */
function CalculAcompte({ o, aujourdhui, onRegistre }: {
  readonly o: Obligation; readonly aujourdhui: DateISO; readonly onRegistre: ProprietesDossier['onRegistre'];
}) {
  const faits = useFaits((e) => e.faits);
  const annee = Number(o.periode.slice(0, 4));
  const mois = o.periode.endsWith('-07') ? 7 : 12;
  const base = useMemo(() => baseDesAcomptes(faits, annee - 1, aujourdhui), [faits, annee, aujourdhui]);
  return (
    <>
      {base.statut !== 'refuse' && o.montant !== null && o.montant.statut !== 'refuse' && (
        <dl className={t.calcul} aria-label="D’où vient le montant">
          <div><dt>Base des acomptes {annee}<br /><span className={g.aide}>case 57 de ta CA12 {annee - 1}</span></dt>
            <dd><Montant>{eur(euros(base.valeur))}</Montant></dd></div>
          <div><dt>Part de {mois === 7 ? 'juillet' : 'décembre'}</dt><dd>× {Math.round(PART_ACOMPTE[mois] * 100)}&nbsp;%</dd></div>
          <div className={t.egal}><dt>À payer</dt><dd><Montant>{eur(o.montant.valeur)}</Montant></dd></div>
        </dl>
      )}
      <p className={g.aide}>
        Estimé&nbsp;: ton espace professionnel fait foi.
        <Info libelle="Comment se calcule la case 57">
          Case 57 = TVA due (16) − déductible (22), hors cessions et livraisons à soi-même.
          Sous 1&nbsp;000&nbsp;€, aucun acompte.
        </Info>
      </p>
      <div className={g.actions}>
        <button type="button" className={styles.lienVert}
          onClick={() => onRegistre('tva', { sorte: 'ca12', debut: `${annee - 1}-01` as Mois, pas: 12 })}>
          Voir la CA12 {annee - 1}
        </button>
      </div>
    </>
  );
}

/*
 * Le nom de famille se saisit au Profil, et là seulement (maquette
 * `reglages-facturation` : « un seul champ, une seule source »). Le dossier le
 * redemandait avec son propre champ et son bouton : deux endroits pour un même
 * fait, et le contrôle visuel du lot 30 l'a relevé. La phrase de la limite dit
 * pourquoi il manque ; ici, seulement le chemin vers le champ.
 */
function NomExploitant() {
  return (
    <p className={g.aide}>
      <a href="#/reglages" className={styles.lienVert}>Le renseigner dans ton profil</a>
    </p>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   DES, CFE, impôt, déclaration de revenus, formalité
   ───────────────────────────────────────────────────────────────────────── */

function DossierDes({ obligation: o, aujourdhui, onRegistre }: ProprietesDossier) {
  const d = o.declaration;
  return (
    <>
      <p className={styles.grandChiffre}><Montant>{eur(o.assiette ?? euros(0))}</Montant></p>
      <p className={g.aide}>
        Prestations de {moisLongDe(`${o.periode}-01`)} {o.periode.slice(0, 4)} à des clients de l’Union, à
        déclarer aux douanes. {o.detail}
      </p>
      <Limite o={o} />
      <button type="button" className={styles.lienVert} onClick={() => onRegistre('des')}>Les lignes à reporter</button>
      {d !== undefined && (
        <DeclarerLe
          nature="des"
          periodes={[o.periode]}
          faite={d.etat === 'fait'}
          faiteLe={d.faiteLe}
          libelle="Marquer déposée"
          verbe="Déposée"
          aujourdhui={aujourdhui}
          apres="Elle sort du retard, et l’amende avec elle."
        />
      )}
    </>
  );
}

function DossierCfe({ obligation: o, aujourdhui, onSaisir }: ProprietesDossier) {
  const limite = o.paiement?.limite;
  return (
    <>
      {o.saisies.length > 0 ? <p className={g.aide}>Montant de ton avis.</p> : <p className={g.aide}>{o.detail}</p>}
      <Limite o={o} />
      <EstimationCfe o={o} aujourdhui={aujourdhui} />
      {o.declaration !== undefined && (
        <DeclarerLe
          nature="cfe_1447c"
          periodes={[o.periode]}
          faite={o.declaration.etat === 'fait'}
          faiteLe={o.declaration.faiteLe}
          libelle="Je l’ai déclarée le…"
          verbe="Déclarée"
          aujourdhui={aujourdhui}
        />
      )}
      <Appels saisies={o.saisies} onSaisir={onSaisir} />
      {o.paiement !== undefined && o.saisies.length === 0 && (
        <div className={g.actions}>
          {/* Saisie, la CFE entre dans le dû ; tant qu'elle ne l'est pas, ton
              disponible est surestimé d'autant. */}
          <button
            type="button"
            className={g.contour}
            onClick={() => onSaisir({
              initiale: null,
              prerempli: { nature: 'cfe', ...(limite === undefined || limite.statut === 'refuse' ? {} : { echeanceLe: limite.valeur }) }
            })}
          >
            Saisir l’avis
          </button>
          <a className={styles.lienVert} href="#/simulateurs/cfe">L’estimer</a>
        </div>
      )}
    </>
  );
}

/**
 * D'où vient ce qui est mis de côté pour la CFE (planche du lot 68, D) : pas
 * de case à reporter — la 1447-C ne porte aucun montant —, seulement l'avis
 * dont l'estimation part et la part de l'année écoulée. Les mêmes sélecteurs
 * que la Trésorerie : une source.
 */
function EstimationCfe({ o, aujourdhui }: { readonly o: Obligation; readonly aujourdhui: DateISO }) {
  const faits = useFaits((e) => e.faits);
  const maintenant = useMemo(() => new Date(`${aujourdhui}T12:00:00`), [aujourdhui]);
  const cetteAnnee = o.periode === aujourdhui.slice(0, 4);
  const douzieme = cetteAnnee && o.saisies.length === 0 ? cfeAuDouzieme(faits, maintenant) : null;
  const sansReference = cetteAnnee && o.saisies.length === 0 && cfeDueSansReference(faits, maintenant);
  return (
    <>
      {douzieme !== null && (
        <dl className={t.calcul} aria-label="D’où vient l’estimation">
          <div><dt>{douzieme.commune === null ? `Ton avis ${Number(o.periode) - 1}` : `Estimée pour ${douzieme.commune}`}</dt><dd><Montant>{eur(douzieme.reference)}</Montant></dd></div>
          <div><dt>Mis de côté à fin {moisLongDe(aujourdhui)}</dt><dd>× {douzieme.douziemes}/12</dd></div>
          <div className={t.egal}><dt>De côté aujourd’hui</dt><dd><Montant>{eur(douzieme.montant)}</Montant></dd></div>
        </dl>
      )}
      {sansReference && (
        <p className={g.aide}>◇ Due cette année, et ni avis de l’an passé ni base publiée pour ta commune&nbsp;: rien de côté avant l’avis de novembre.</p>
      )}
      {o.declaration !== undefined && (
        <p className={g.aide}>
          La 1447-C ne porte aucun montant.
          <Info libelle="Ce que demande la 1447-C">
            Ta date de début et ton adresse sont dans FREEL, le reste du formulaire porte sur tes
            locaux. Le montant exact arrive avec l’avis, en novembre.
          </Info>
        </p>
      )}
    </>
  );
}

function DossierImpot({ obligation: o, aujourdhui, onSaisir }: ProprietesDossier) {
  return (
    <>
      <p className={g.aide}>
        {o.saisies.length === 0 && `${o.detail} `}
        {o.paiement?.etat !== 'fait' && 'Prélevé tout seul : rien à faire, sinon le pointer quand il passe au relevé.'}
      </p>
      <Limite o={o} />
      <Appels saisies={o.saisies} onSaisir={onSaisir} prelevement />
      {/* Un acompte de l'année en cours n'a pas encore d'avis à comparer. */}
      {Number(o.periode) < Number(aujourdhui.slice(0, 4)) && (
        <a className={styles.lienVert} href={`#/obligations/revenus-${Number(o.periode) + 1}`}>Comparer avec ton avis</a>
      )}
      {o.saisies.length === 0 && (
        <div className={g.actions}>
          <button
            type="button"
            className={g.contour}
            onClick={() => onSaisir({ initiale: null, prerempli: { nature: 'impot', exercice: Number(o.periode) } })}
          >
            Saisir l’avis
          </button>
        </div>
      )}
    </>
  );
}

function DossierRevenus({ obligation: o, aujourdhui, onRegistre }: ProprietesDossier) {
  const tva = useFaits((e) => e.faits.entreprise.tvaDepuis !== null);
  const d = o.declaration;
  const annee = Number(o.periode) - 1;
  const cases = o.cases;
  const faits = useFaits((e) => e.faits);
  const erreur = useMemo(() => erreurCase5HY(faits, annee), [faits, annee]);
  const lignes = cases === undefined ? [] : (['5TE', '5HQ'] as const).filter((c) => cases[c] > 0 || (c === '5HQ' && cases['5TE'] === 0));
  const vides = (['5TE', '5HQ'] as const).filter((c) => !lignes.includes(c));
  const recettes = cases === undefined ? 0 : cases['5TE'] + cases['5HQ'];
  const lesCases = (
    <div className={a.lesCases}>
      <section>
        <h3 className={a.titre}>À remplir</h3>
        <ul className={a.cases}>
          {lignes.map((c) => (
            <li key={c}>
              <code>{c}</code>
              <b>Recettes encaissées en {annee}{tva ? ', HT' : ''}</b>
              <span className={a.montant}><Montant>{eur(cases?.[c] ?? 0)}</Montant></span>
              {c === '5TE' && <small>Impôt déjà payé avec l’URSSAF (versement libératoire).</small>}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className={a.titre}>À laisser vides</h3>
        <ul className={a.cases}>
          {/* Le contre-exemple du lot 116 : remplie du bénéfice, elle a fait payer
              deux fois des contributions déjà versées à l'URSSAF. */}
          <li>
            <code className={a.vide}>5HY</code>
            <b>Revenus à imposer aux contributions sociales</b>
            <small>
              Tu les paies déjà à l’URSSAF.
              {erreur !== null && <> Remplie par erreur, elle te coûterait <span className={a.cout}><Montant>{eur(erreur.cout)}</Montant></span>.</>}
            </small>
          </li>
          {vides.map((c) => (
            <li key={c}>
              <code className={a.vide}>{c}</code>
              <b>{c === '5TE' ? 'Versement libératoire' : 'Recettes imposées au barème'}</b>
              <small>{c === '5TE' ? `Tu ne l’avais pas choisi en ${annee}.` : 'Ton impôt est déjà payé avec l’URSSAF.'}</small>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className={a.titre}>Peut-être déjà inscrits, à vérifier</h3>
        <ul className={a.cases}>
          <li><code>1AJ</code><b>Salaires</b><small>D’après ta fiche de paie de décembre {annee}.</small></li>
          <li><code>1AP</code><b>Allocations chômage, ARCE</b><small>D’après l’attestation de France Travail.</small></li>
          <li><code>6NS</code><b>Versements sur ton PER</b><small>D’après l’attestation de ton assureur.</small></li>
        </ul>
      </section>
    </div>
  );
  return (
    <>
      {(d?.etat === 'fait' || faits.avisImpot?.some((x) => x.annee === annee) === true) && (
        <AvisImpot annee={annee} recettes={recettes} caseRecettes={lignes.map((c) => `case ${c}`).join(' et ')} aujourdhui={aujourdhui} />
      )}
      {/* Une fois déclarée, on vient pour l'avis : les cases se replient. */}
      {d?.etat === 'fait' ? <details className={a.texte}><summary>Revoir les cases</summary>{lesCases}</details> : lesCases}
      <p className={g.aide}>
        {d?.limite.statut === 'refuse' ? d.limite.motif
          : d === undefined ? '' : `En ligne avant le ${jourSitue(d.limite.valeur, aujourdhui)} pour ton département.`}
        <Info libelle="Quel formulaire, quel département">
          Formulaire complémentaire 2042-C-PRO. C’est le département de ton domicile au 1ᵉʳ janvier qui fait foi.
        </Info>
      </p>
      <p className={g.aide}>
        Le montant brut{tva ? ', hors taxes' : ''}&nbsp;: l’administration retire elle-même l’abattement de 34&nbsp;%.
        Ne déduis rien.
      </p>
      {d !== undefined && (
        <DeclarerLe
          nature="revenus"
          periodes={[o.periode]}
          faite={d.etat === 'fait'}
          faiteLe={d.faiteLe}
          libelle="Je l’ai déclarée le…"
          verbe="Déclarée"
          aujourdhui={aujourdhui}
        />
      )}
      <div className={g.actions}>
        <button type="button" className={g.bouton} onClick={() => onRegistre('livre')}>Voir le livre des recettes</button>
      </div>
    </>
  );
}

/** Où la liste vit : impots.gouv.fr, relu le 22/12/2026. L'application n'en recommande aucune. */
const LISTE_DES_PLATEFORMES = 'https://www.impots.gouv.fr/je-consulte-la-liste-des-plateformes-agreees';

/**
 * La plateforme agréée, choisie ici. Le dossier renvoyait à Réglages pour un
 * seul champ : la même écriture se fait sur place, le reste (la date
 * d'inscription, la première facture émise) se complète là-bas.
 */
function DossierFormalite({ obligation: o, aujourdhui }: ProprietesDossier) {
  const entreprise = useFaits((e) => e.faits.entreprise);
  const signaler = useToast();
  const id = useId();
  const modifierEntreprise = useFaits((e) => e.modifierEntreprise);
  const [nom, setNom] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const plateforme = entreprise.plateformeAgreee;
  const reception = o.id === 'facturation-electronique-reception';
  if (plateforme !== null) {
    return (
      <>
        {!reception && <p className={g.aide}>{o.detail}</p>}
        <p className={g.aide}>
          Inscrite&nbsp;: {plateforme.nom}{plateforme.depuis === null ? '' : `, depuis le ${jourSitue(plateforme.depuis, aujourdhui)}`}.
        </p>
        <div className={g.actions}><a className={styles.lienVert} href="#/reglages/facturation">Modifier dans Réglages</a></div>
      </>
    );
  }
  const enregistrer = (): void => {
    if (nom.trim() === '') { setErreur('Écris le nom de la plateforme que tu as choisie.'); return; }
    modifierEntreprise({ plateformeAgreee: { nom: nom.trim(), depuis: null } });
    signaler(`Plateforme agréée : ${nom.trim()}.`);
  };
  return (
    <>
      <p className={g.aide}>
        {reception
          ? 'Pour recevoir les factures électroniques de tes fournisseurs. Aucune sanction n’est prévue en 2026.'
          : o.detail}
      </p>
      <Limite o={o} />
      <p className={g.champ}>
        <label className={g.libelle} htmlFor={`${id}-plateforme`}>Ma plateforme</label>
        <input id={`${id}-plateforme`} className={g.saisie} autoComplete="off" value={nom} onChange={(e) => setNom(e.target.value)} />
      </p>
      {erreur !== null && <p role="alert" className={g.refus}>{erreur}</p>}
      <div className={g.actions}>
        <button type="button" className={g.contour} onClick={enregistrer}>Enregistrer</button>
      </div>
      <a className={styles.lienVert} href={LISTE_DES_PLATEFORMES} target="_blank" rel="noopener noreferrer">La liste officielle ↗</a>
    </>
  );
}
