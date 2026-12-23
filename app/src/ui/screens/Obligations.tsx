import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTelephone } from '../useTelephone';
import type { DateISO } from '../../domain/types';
import { decaler } from '../../domain/calculs/calendrier';
import type { Obligation } from '../../domain/calculs/obligations';
import type { Echeance } from '../../domain/calculs/provisions';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { avisAComparer } from '../../state/selecteurs.avisImpot';
import { obligationsEntre, paiementsSansPeriode } from '../../state/selecteurs.obligations';
import { type PeriodeTva, periodeTvaParDefaut } from '../../domain/calculs/casesDeDeclaration.periode';
import { aTraiter, compteursParEcran } from '../../state/selecteurs.aTraiter';
import { Greet } from '../components/Greet';
import { Montant } from '../components/Montant';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toasts';
import { useRoute } from '../useRoute';
import { auCentime } from '../format';
import {
  type MotsDEtat, anneesDuSegment, dateAuCalendrier, jourSitue, listeAFaire, nomCourt, obligationDeLaCle, titreCourt,
  titreObligations
} from './Obligations.lecture';
import type { Registre } from './Obligations.documents';
import { Ligne, LigneObligation } from './Obligations.liste';
import type { ChampsEcheance } from './Obligations.saisie';
import styles from './Argent.module.css';
import ob from './Obligations.module.css';

/**
 * Les trois registres, chacun à l'ouverture de son panneau : on les ouvre
 * pour justifier ou déclarer — quatre fois par an pour la TVA, une fois par
 * mois au plus pour la DES —, et regarder ses échéances n'a pas à en payer le
 * téléchargement.
 */
const LivreDesRecettes = lazy(() => import('./Argent.livre')
  .then((m) => ({ default: m.LivreDesRecettes })));
const DeclarationServices = lazy(() => import('./Argent.des')
  .then((m) => ({ default: m.DeclarationServices })));
const DossierTvaPanneau = lazy(() => import('./Argent.tva')
  .then((m) => ({ default: m.DossierTvaPanneau })));

/**
 * La saisie d'une échéance, au clic : huit champs, un aperçu du solde de
 * l'avis, la répétition — rien que l'écran n'ait à porter pour qu'on le lise.
 */
const PanneauSaisie = lazy(() => import('./Obligations.saisie')
  .then((m) => ({ default: m.PanneauSaisie })));

/**
 * Le dossier d'une obligation, au clic — au bureau, avec la première ligne
 * qu'il montre par défaut. Ses gestes et leurs formulaires n'ont rien à faire
 * dans le paquet d'un écran qu'on ouvre pour lire.
 */
const Dossier = lazy(() => import('./Obligations.dossier')
  .then((m) => ({ default: m.Dossier })));

/** Les deux autres vues, au clic sur leur bouton : l'écran s'ouvre sur « À faire ». */
const RoadmapObligations = lazy(() => import('./Obligations.roadmap')
  .then((m) => ({ default: m.RoadmapObligations })));
const DocumentsObligations = lazy(() => import('./Obligations.documents')
  .then((m) => ({ default: m.DocumentsObligations })));

/** Une clé d'adresse lisible : `#/obligations/urssaf-2026-T2`, encodée à l'aller. */
function decoder(cle: string): string {
  try { return decodeURIComponent(cle); } catch { return cle; }
}

/** Ce que le panneau de saisie reçoit : l'échéance à corriger, ou ce qu'un dossier sait déjà. */
type Saisie = { readonly initiale: Echeance | null; readonly prerempli?: Partial<ChampsEcheance> };

const TITRES: Readonly<Record<Registre, string>> = {
  tva: 'Déclaration de TVA',
  livre: 'Livre des recettes',
  des: 'Déclaration européenne de services'
};

type Vue = 'faire' | 'roadmap' | 'documents';
const VUES: readonly { readonly id: Vue; readonly libelle: string }[] = [
  { id: 'faire', libelle: 'À faire' }, { id: 'roadmap', libelle: 'Roadmap' }, { id: 'documents', libelle: 'Documents' }
];
/** Une vue a son adresse : « retour » et un rechargement y ramènent. */
const adresseDe = (v: Vue): string => (v === 'faire' ? '#/obligations' : `#/obligations/${v}`);
const vueDe = (route: string): Vue | null =>
  (route === '' ? 'faire' : route === 'roadmap' || route === 'documents' ? route : null);

const estRegistre = (r: string): r is Registre => r === 'livre' || r === 'des' || r === 'tva';

/**
 * Jusqu'où l'écran lit les obligations : la fin de l'année affichée, et au
 * moins une année devant soi — l'horizon de « à traiter ». Une limite plus
 * courte aurait caché, en décembre, l'URSSAF du quatrième trimestre que le
 * titre annonce pour janvier.
 */
const HORIZON_JOURS = 366;

export interface ProprietesObligations {
  /**
   * L'année affichée — celle du mois partagé par les écrans, tenu par `App`.
   * `undefined` retombe sur l'année de l'horloge : le cas des tests qui
   * montent cet écran seul.
   */
  readonly annee?: number;
  /** De quoi la changer, depuis l'en-tête. Absent, l'écran n'en affiche pas la commande. */
  readonly onAnnee?: (annee: number) => void;
}

/**
 * Écran Obligations — ce qu'il y a à faire, et quand (planche
 * `obligations-trois-vues.html`, décision 49).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES DATES ET DES GESTES, PAS DES COMPTES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le prévu et le payé de l'année sont à l'Analyse, les provisions à la
 * Trésorerie. Ici : la liste de ce qui attend un geste, le dossier qui le fait
 * faire, la roadmap, et les documents qu'un client ou un contrôle demande.
 *
 * Une vue à la fois, au bureau comme au téléphone (demande du propriétaire,
 * 22/12) : empilées, elles faisaient deux écrans de haut et le regard passait
 * de l'une à l'autre.
 *
 * Le titre, la liste, les dossiers et la roadmap lisent la même liste,
 * `obligationsEntre`. Le NOMBRE du titre, lui, vient des sujets « à traiter » :
 * ceux de la pastille du rail. Chaque sujet compté a donc sa ligne ici — un
 * paiement sans période, un livre incomplet —, sans quoi le titre dirait
 * « trois choses » au-dessus de deux lignes.
 */
export function Obligations({ annee, onAnnee }: ProprietesObligations = {}) {
  const faits = useFaits((e) => e.faits);
  const signaler = useToast();
  const { ecran, sousRoute } = useRoute();
  const routeIci = ecran.id === 'obligations' ? sousRoute : '';
  /* La période du panneau des lignes de TVA : celle de l'obligation dont on
     vient, ou à défaut celle qu'on déclare (`periodeTvaParDefaut`). Sans
     elle, le panneau ouvrait un trimestre devant une CA12 annuelle. */
  const [periodeTva, setPeriodeTva] = useState<PeriodeTva | null>(null);
  const [registre, setRegistre] = useState<Registre | null>(
    () => (estRegistre(routeIci) ? routeIci : null)
  );
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const [demandee, setDemandee] = useState<string | null>(null);
  /* Les adresses d'ici sont des GESTES, comme `#/activite/conges` : elles
     ouvrent un registre (`livre`, `tva`, `des`), la saisie (`saisir`, de
     « + Nouveau ») ou un dossier (`urssaf-2026-T2`, `saisie-<échéance>`), puis
     l'adresse redevient celle de la vue — fermer le panneau puis recharger ne
     doit pas le rouvrir. `roadmap` et `documents`, elles, sont des LIEUX :
     elles restent. */
  const [vue, setVue] = useState<Vue>(() => vueDe(routeIci) ?? 'faire');
  const vueCourante = useRef(vue);
  useEffect(() => { vueCourante.current = vue; }, [vue]);
  useEffect(() => {
    if (ecran.id !== 'obligations') return;
    const lieu = vueDe(routeIci);
    if (lieu !== null) { setVue(lieu); return; }
    if (estRegistre(routeIci)) setRegistre(routeIci);
    else if (routeIci === 'saisir') setSaisie({ initiale: null });
    else {
      setDemandee(decoder(routeIci));
      window.location.replace(adresseDe('faire'));
      return;
    }
    window.location.replace(adresseDe(vueCourante.current));
  }, [routeIci, ecran.id]);
  const allerA = (v: Vue): void => {
    setVue(v);
    window.location.hash = adresseDe(v);
  };
  const idGroupe = useId();

  const aujourdhui = dateDuJour();
  const anneeVue = annee ?? Number(aujourdhui.slice(0, 4));
  const fin = [`${anneeVue}-12-31`, decaler(aujourdhui, HORIZON_JOURS)].sort().at(-1) as DateISO;
  const toutes = useMemo(
    () => obligationsEntre(faits, '1970-01-01' as DateISO, fin, aujourdhui),
    [faits, fin, aujourdhui]
  );
  const sujets = useMemo(() => aTraiter(faits), [faits]);
  const nombre = compteursParEcran(sujets).obligations ?? 0;
  const aPreciser = useMemo(() => paiementsSansPeriode(faits), [faits]);
  const livre = sujets.find((x) => x.id === 'livre-recettes-incomplet');
  const avis = useMemo(() => avisAComparer(faits, aujourdhui), [faits, aujourdhui]);
  const annees = anneesDuSegment(toutes, aujourdhui, anneeVue);
  const liste = useMemo(() => listeAFaire(toutes, aujourdhui), [toutes, aujourdhui]);
  const [choisie, setChoisie] = useState<string | null>(null);
  const telephone = useTelephone();
  /* La roadmap s'ouvre autour d'aujourd'hui ; une année se choisit. */
  const [autour, setAutour] = useState(true);
  const [panneauDossier, setPanneauDossier] = useState(false);

  // Ce qu'une adresse demande : un dossier — en panneau au téléphone —, ou la
  // période qui manque à un paiement.
  useEffect(() => {
    if (demandee === null) return;
    setDemandee(null);
    const paiement = aPreciser.find((e) => `saisie-${e.id}` === demandee);
    if (paiement !== undefined) { setSaisie({ initiale: paiement }); return; }
    const o = obligationDeLaCle(toutes, demandee);
    if (o === undefined) return;
    setChoisie(o.id);
    if (telephone) setPanneauDossier(true);
    const a = Number(dateAuCalendrier(o).slice(0, 4));
    if (onAnnee !== undefined && a !== anneeVue) { onAnnee(a); setAutour(false); }
  }, [demandee, aPreciser, toutes, telephone, onAnnee, anneeVue]);

  const ouverte = (choisie === null ? undefined : toutes.find((o) => o.id === choisie))
    ?? liste.aFaire[0] ?? liste.aSuivre[0] ?? liste.ensuite;
  const dansLaListe = ouverte !== null && [...liste.aFaire, ...liste.aSuivre, liste.ensuite].includes(ouverte);
  const ouvrir = (o: Obligation): void => {
    setChoisie(o.id);
    // La roadmap prend toute la largeur : son dossier s'ouvre par-dessus.
    if (telephone || vue === 'roadmap') setPanneauDossier(true);
  };
  const fermerDossier = useCallback(() => setPanneauDossier(false), []);
  const fermerSaisie = useCallback(() => setSaisie(null), []);
  const fermerRegistre = useCallback(() => setRegistre(null), []);
  const ouvrirRegistre = (r: Registre, p?: PeriodeTva): void => {
    /* Un panneau ne s'ouvre pas sur un autre : deux pièges de focus se
       disputeraient la tabulation. Celui d'où l'on vient se ferme d'abord. */
    setPanneauDossier(false);
    setPeriodeTva(p ?? null);
    setRegistre(r);
  };

  const dossier = (cadre: 'liste' | 'volet' | 'panneau' | 'seul') => ouverte !== null && (
    <Suspense fallback={<p role="status" className={styles.vide}>Chargement…</p>}>
      <Dossier
        key={ouverte.id}
        obligation={ouverte}
        aujourdhui={aujourdhui}
        cadre={cadre}
        onSaisir={(s) => { setPanneauDossier(false); setSaisie(s); }}
        onRegistre={ouvrirRegistre}
      />
    </Suspense>
  );

  /* Le fichier se fabrique au clic : son générateur et le téléchargement
     n'ont rien à faire dans le paquet de l'écran, qu'on ouvre pour lire. */
  async function mettreDansLAgenda(): Promise<void> {
    const [{ calendrierDesObligations }, { telecharger }] = await Promise.all([
      import('../../state/selecteurs.calendrier'),
      import('../../infra/telechargement')
    ]);
    telecharger(
      `freel-obligations-${aujourdhui}.ics`,
      calendrierDesObligations(faits, new Date(), aujourdhui),
      'text/calendar;charset=utf-8'
    );
    signaler('Fichier prêt : importe-le dans ton agenda. Sans serveur, il ne se met pas à jour seul.');
  }

  const rienAFaire = liste.aFaire.length === 0 && aPreciser.length === 0 && livre === undefined;

  const chargement = <p role="status" className={styles.vide}>Chargement…</p>;
  const onglets = (
    <Onglets onglets={VUES} actif={vue} onChange={allerA} libelle="Vue" idGroupe={idGroupe} segmente />
  );
  const ligne = (o: Obligation) => (
    <li key={o.id}>
      <LigneObligation obligation={o} aujourdhui={aujourdhui} ouverte={!telephone && o.id === ouverte?.id} onOuvrir={ouvrir} />
    </li>
  );

  return (
    <>
      <Greet
        titre={telephone ? titreCourt(nombre, toutes, aujourdhui) : titreObligations(nombre, toutes, aujourdhui)}
        {...(telephone ? {} : { sousTitre: jourEnToutesLettres(aujourdhui), actions: <div className={ob.vues}>{onglets}</div> })}
      />
      {telephone && <div className={ob.vues}>{onglets}</div>}

      <PanneauOnglet idGroupe={idGroupe} id="faire" actif={vue === 'faire'}>
        <div className={ob.panneauAFaire}>
          <section className={ob.aFaire} aria-label={rienAFaire ? 'À suivre' : 'À faire'}>
            {!rienAFaire && (
              <ul className={ob.liste} aria-label="À faire">
                {/* En tête : tant que la réponse manque, la somme reste
                    provisionnée alors qu'elle est partie. */}
                {aPreciser.map((e) => (
                  <li key={e.id}>
                    <Ligne nom="Un paiement URSSAF sans période"
                      mots={attente('À préciser', `parti le ${jourSitue(e.payeeLe as DateISO, aujourdhui)}`)}
                      montant={auCentime(e.montantPaye ?? e.montant)} onOuvrir={() => setSaisie({ initiale: e })} />
                  </li>
                ))}
                {liste.aFaire.map(ligne)}
                {livre !== undefined && (
                  <li>
                    <Ligne nom="Livre des recettes"
                      mots={attente('À compléter', `${livre.nombre} mode${livre.nombre > 1 ? 's' : ''} de règlement`)}
                      onOuvrir={() => ouvrirRegistre('livre')} />
                  </li>
                )}
              </ul>
            )}
            {(liste.aSuivre.length > 0 || avis !== null) && (
              <>
                <p className={ob.sousTitre}>À suivre</p>
                <ul className={ob.liste} aria-label="À suivre">
                  {liste.aSuivre.map(ligne)}
                  {avis !== null && (
                    <li>
                      <Ligne nom={`Ton avis d’impôt ${avis}`} mots={attente('À comparer', 'deux montants à recopier')}
                        onOuvrir={() => setDemandee(`revenus-${avis + 1}`)} />
                    </li>
                  )}
                </ul>
              </>
            )}
            {liste.ensuite !== null && (
              <>
                <p className={ob.sousTitre}>Ensuite</p>
                <ul className={ob.liste} aria-label="Ensuite">{ligne(liste.ensuite)}</ul>
              </>
            )}
            {/* Une liste sans échéance saisie n'est pas une bonne nouvelle : le
                dû ne connaît alors que des estimations. */}
            {faits.echeances.length === 0 && faits.aRenseigner === undefined && (
              <p className={ob.alerte}>
                Aucune échéance saisie&nbsp;: ton disponible est <strong>surestimé</strong> tant qu’il n’y en a pas.{' '}
                <button type="button" className={ob.lienVert} onClick={() => setSaisie({ initiale: null })}>Saisir une échéance</button>
              </p>
            )}
            <details className={ob.risque}>
              <summary>Que risques-tu en cas de retard&nbsp;?</summary>
              <p>
                L’Urssaf compte <Montant>60,10&nbsp;€</Montant> par déclaration manquante, et des majorations. Une déclaration
                à zéro est due aussi (<a href="https://entreprendre.service-public.gouv.fr/vosdroits/F23257" target="_blank" rel="noopener noreferrer">service-public</a>,
                vérifié en décembre 2026). La liste est dans l’ordre d’urgence&nbsp;: un retard d’abord, puis la limite la plus proche.
              </p>
            </details>
          </section>

          {!telephone && (
            <section className={ob.aCote} aria-label="Dossier">
              {ouverte === null ? <p className={ob.vide}>Rien à ouvrir.</p> : dossier(dansLaListe ? 'liste' : 'seul')}
            </section>
          )}
        </div>
      </PanneauOnglet>

      <PanneauOnglet idGroupe={idGroupe} id="roadmap" actif={vue === 'roadmap'}>
        <Suspense fallback={chargement}>
          <RoadmapObligations
            obligations={toutes}
            annee={autour ? null : anneeVue}
            annees={annees}
            aujourdhui={aujourdhui}
            jusquau={fin}
            onAnnee={onAnnee === undefined ? undefined : (a) => { setAutour(a === null); if (a !== null) onAnnee(a); }}
            onOuvrir={ouvrir}
            onAgenda={() => { void mettreDansLAgenda(); }}
          />
        </Suspense>
      </PanneauOnglet>

      <PanneauOnglet idGroupe={idGroupe} id="documents" actif={vue === 'documents'}>
        <Suspense fallback={chargement}>
          <DocumentsObligations faits={faits} aujourdhui={aujourdhui} onRegistre={ouvrirRegistre} />
        </Suspense>
      </PanneauOnglet>

      <Sheet
        ouvert={panneauDossier && ouverte !== null}
        titre={ouverte === null ? '' : nomCourt(ouverte, aujourdhui)}
        variante={telephone ? 'volet' : 'panneau'}
        onFermer={fermerDossier}
      >
        {panneauDossier && dossier(telephone ? 'volet' : 'panneau')}
      </Sheet>

      <Sheet
        ouvert={saisie !== null}
        titre={saisie === null || saisie.initiale === null ? 'Saisir une échéance' : 'Corriger l’échéance'}
        onFermer={fermerSaisie}
      >
        {saisie !== null && (
          <Suspense fallback={<p role="status" className={styles.vide}>Chargement…</p>}>
            <PanneauSaisie
              initiale={saisie.initiale}
              prerempli={saisie.prerempli}
              aujourdhui={aujourdhui}
              onFermer={fermerSaisie}
            />
          </Suspense>
        )}
      </Sheet>

      <Sheet
        ouvert={registre !== null}
        titre={registre === null ? '' : TITRES[registre]}
        onFermer={fermerRegistre}
      >
        {registre !== null && (
          <Suspense fallback={<p role="status" className={styles.vide}>Chargement…</p>}>
            {registre === 'livre' && <LivreDesRecettes idGroupe={idGroupe} />}
            {registre === 'des' && <DeclarationServices idGroupe={idGroupe} />}
            {registre === 'tva' && (
              <DossierTvaPanneau periode={periodeTva ?? periodeTvaParDefaut(aujourdhui, faits.entreprise)} />
            )}
          </Suspense>
        )}
      </Sheet>
    </>
  );
}

/** Les mots d'une ligne qui n'est pas une obligation datée. */
const attente = (fort: string, suite: string): MotsDEtat => ({ fort, ton: 'attente', suite });

/** « Mardi 15 décembre 2026 ». */
function jourEnToutesLettres(d: DateISO): string {
  const t = new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
