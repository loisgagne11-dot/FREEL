import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTelephone } from '../useTelephone';
import type { DateISO } from '../../domain/types';
import { decaler } from '../../domain/calculs/calendrier';
import type { Obligation } from '../../domain/calculs/obligations';
import type { Echeance } from '../../domain/calculs/provisions';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { etatDesPieces, obligationsEntre, paiementsSansPeriode } from '../../state/selecteurs.obligations';
import { type PeriodeTva, periodeTvaParDefaut } from '../../domain/calculs/casesDeDeclaration';
import { aTraiter, compteursParEcran } from '../../state/selecteurs.aTraiter';
import { Greet } from '../components/Greet';
import { Montant } from '../components/Montant';
import { AvecInfo } from '../components/Intitule';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toasts';
import { useRoute } from '../useRoute';
import { eur } from '../format';
import {
  anneesDuSegment, dateAuCalendrier, jourSitue, listeAFaire, nomCourt, obligationDeLaCle, resumeDesPieces,
  titreObligations
} from './Obligations.lecture';
import { CalendrierObligations } from './Obligations.calendrier';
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

/** Les pièces, au clic sur leur porte : on ne les ouvre que quand un client les demande. */
const PiecesAFournir = lazy(() => import('./Obligations.pieces')
  .then((m) => ({ default: m.PiecesAFournir })));

/** Une clé d'adresse lisible : `#/obligations/urssaf-2026-T2`, encodée à l'aller. */
function decoder(cle: string): string {
  try { return decodeURIComponent(cle); } catch { return cle; }
}

/** Ce que le panneau de saisie reçoit : l'échéance à corriger, ou ce qu'un dossier sait déjà. */
type Saisie = { readonly initiale: Echeance | null; readonly prerempli?: Partial<ChampsEcheance> };

/** Le registre ouvert par-dessus l'écran, ou aucun. */
type Registre = 'livre' | 'des' | 'tva';

const TITRES: Readonly<Record<Registre, string>> = {
  tva: 'Déclaration de TVA',
  livre: 'Livre des recettes',
  des: 'Déclaration européenne de services'
};

/** À quoi chacun sert, sous son nom : le sigle « DES » ne disait rien. */
const USAGES: Readonly<Record<Registre, string>> = {
  livre: 'chaque encaissement, à présenter en cas de contrôle',
  tva: 'les lignes à recopier dans ta déclaration',
  des: 'services vendus à des entreprises de l’Union'
};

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
 * `obligations-a-faire.html`, décision 45).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES DATES ET DES GESTES, PAS DES COMPTES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le prévu et le payé de l'année sont à l'Analyse, les provisions à la
 * Trésorerie. Ici : la liste de ce qui attend un geste, le dossier qui le fait
 * faire, et le calendrier d'une année.
 *
 * Le titre, la liste, les dossiers et le calendrier lisent la même liste,
 * `obligationsEntre`. Le NOMBRE du titre, lui, vient des sujets « à traiter » :
 * ceux de la pastille du rail. Chaque sujet compté a donc sa ligne ici — un
 * paiement sans période, un livre incomplet —, sans quoi le titre dirait
 * « trois choses » au-dessus de deux lignes.
 *
 * Au téléphone, une vue à la fois : la liste et le calendrier empilés
 * faisaient deux écrans de haut (remarque du propriétaire, 22/12).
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
     l'adresse redevient celle de l'écran — fermer le panneau puis recharger ne
     doit pas le rouvrir. */
  useEffect(() => {
    if (routeIci === '') return;
    if (estRegistre(routeIci)) setRegistre(routeIci);
    else if (routeIci === 'saisir') setSaisie({ initiale: null });
    else setDemandee(decoder(routeIci));
    window.location.replace('#/obligations');
  }, [routeIci]);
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
  const annees = anneesDuSegment(toutes, aujourdhui, anneeVue);
  const liste = useMemo(() => listeAFaire(toutes, aujourdhui), [toutes, aujourdhui]);
  const [choisie, setChoisie] = useState<string | null>(null);
  const telephone = useTelephone();
  const [vue, setVue] = useState<'faire' | 'calendrier'>('faire');
  const [porte, setPorte] = useState<'pieces' | 'registres' | null>(null);
  const [panneauDossier, setPanneauDossier] = useState(false);
  const colonne = useRef<HTMLElement>(null);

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
    if (onAnnee !== undefined && a !== anneeVue) onAnnee(a);
  }, [demandee, aPreciser, toutes, telephone, onAnnee, anneeVue]);

  const ouverte = (choisie === null ? undefined : toutes.find((o) => o.id === choisie))
    ?? liste.aFaire[0] ?? liste.aSuivre[0] ?? liste.ensuite;
  const ouvrir = (o: Obligation): void => {
    setChoisie(o.id);
    if (telephone) setPanneauDossier(true);
  };
  /* Du calendrier, le dossier est au-dessus : sans défiler jusqu'à lui, le clic
     paraissait sans effet sur un écran de portable. */
  const ouvrirDuCalendrier = (o: Obligation): void => {
    ouvrir(o);
    if (!telephone) colonne.current?.scrollIntoView?.({ block: 'nearest' });
  };
  const fermerDossier = useCallback(() => setPanneauDossier(false), []);
  const fermerSaisie = useCallback(() => setSaisie(null), []);
  const fermerPorte = useCallback(() => setPorte(null), []);
  const fermerRegistre = useCallback(() => setRegistre(null), []);
  const ouvrirRegistre = (r: Registre, p?: PeriodeTva): void => {
    /* Un panneau ne s'ouvre pas sur un autre : deux pièges de focus se
       disputeraient la tabulation. Celui d'où l'on vient se ferme d'abord. */
    setPanneauDossier(false);
    setPorte(null);
    setPeriodeTva(p ?? null);
    setRegistre(r);
  };

  const dossier = (enPanneau: boolean) => ouverte !== null && (
    <Suspense fallback={<p role="status" className={styles.vide}>Chargement…</p>}>
      <Dossier
        key={ouverte.id}
        obligation={ouverte}
        aujourdhui={aujourdhui}
        enPanneau={enPanneau}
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

  const montrer = (v: typeof vue): boolean => !telephone || vue === v;
  const rienAFaire = liste.aFaire.length === 0 && aPreciser.length === 0 && livre === undefined;

  return (
    <>
      <Greet titre={titreObligations(nombre, toutes, aujourdhui)} sousTitre={jourEnToutesLettres(aujourdhui)} />

      <div className={ob.page}>
        {telephone && (
          <div className={`${ob.segment} ${ob.bascule}`} role="group" aria-label="Vue">
            {(['faire', 'calendrier'] as const).map((v) => (
              <button key={v} type="button" className={v === vue ? `${ob.option} ${ob.choisie}` : ob.option}
                aria-pressed={v === vue} onClick={() => setVue(v)}>
                {v === 'calendrier' ? 'Calendrier' : <>À faire{nombre > 0 && <span className={ob.compte}> {nombre}</span>}</>}
              </button>
            ))}
          </div>
        )}

        {montrer('faire') && (
          <div className={ob.rangee}>
            <section className={ob.carte} aria-labelledby={`${idGroupe}-faire`}>
              <AvecInfo
                libelle="L’ordre de la liste, et ce que coûte un retard"
                info={(
                  <>
                    Dans l’ordre d’urgence&nbsp;: un retard d’abord, puis la limite la plus proche. L’Urssaf compte
                    <Montant>60,10&nbsp;€</Montant> par déclaration manquante, et des majorations&nbsp;; une déclaration à zéro est due aussi
                    (<a href="https://entreprendre.service-public.gouv.fr/vosdroits/F23257" target="_blank" rel="noopener noreferrer">service-public</a>,
                    vérifié en décembre 2026).
                  </>
                )}
              >
                <h2 id={`${idGroupe}-faire`} className={ob.titreCarte}>{rienAFaire ? 'À suivre' : 'À faire'}</h2>
              </AvecInfo>
              <ul className={ob.liste} aria-label={rienAFaire ? 'À suivre' : 'À faire'}>
                {/* En tête : tant que la réponse manque, la somme reste
                    provisionnée alors qu'elle est partie. */}
                {aPreciser.map((e) => (
                  <li key={e.id}>
                    <Ligne nom="Un paiement URSSAF sans période" signe="a_faire" etat="à préciser"
                      quand={jourSitue(e.payeeLe as DateISO, aujourdhui)} montant={eur(e.montantPaye ?? e.montant)}
                      onOuvrir={() => setSaisie({ initiale: e })} />
                  </li>
                ))}
                {liste.aFaire.map((o) => (
                  <li key={o.id}>
                    <LigneObligation obligation={o} aujourdhui={aujourdhui} ouverte={!telephone && o.id === ouverte?.id} onOuvrir={ouvrir} />
                  </li>
                ))}
                {livre !== undefined && (
                  <li>
                    <Ligne nom="Livre des recettes" signe="a_faire" etat="à compléter"
                      quand={`${livre.nombre} mode${livre.nombre > 1 ? 's' : ''} de règlement`} onOuvrir={() => ouvrirRegistre('livre')} />
                  </li>
                )}
              </ul>
              {(liste.aSuivre.length > 0 || liste.ensuite !== null) && (
                <ul className={rienAFaire ? ob.liste : `${ob.liste} ${ob.suite}`} aria-label="Ensuite">
                  {liste.aSuivre.map((o) => (
                    <li key={o.id}>
                      <LigneObligation obligation={o} aujourdhui={aujourdhui} ouverte={!telephone && o.id === ouverte?.id} onOuvrir={ouvrir} />
                    </li>
                  ))}
                  {liste.ensuite !== null && (
                    <li>
                      <LigneObligation obligation={liste.ensuite} aujourdhui={aujourdhui} avant="Ensuite, "
                        ouverte={!telephone && liste.ensuite.id === ouverte?.id} onOuvrir={ouvrir} />
                    </li>
                  )}
                </ul>
              )}
              {/* Une liste sans échéance saisie n'est pas une bonne nouvelle : le
                  dû ne connaît alors que des estimations. */}
              {faits.echeances.length === 0 && (
                <p className={ob.alerte}>
                  Aucune échéance saisie&nbsp;: ton disponible est <strong>surestimé</strong> tant qu’il n’y en a pas.{' '}
                  <button type="button" className={ob.lienVert} onClick={() => setSaisie({ initiale: null })}>Saisir une échéance</button>
                </p>
              )}
            </section>

            {!telephone && (
              <section ref={colonne} className={ob.carte} aria-label="Dossier">
                {ouverte === null ? <p className={ob.vide}>Rien à ouvrir.</p> : dossier(false)}
              </section>
            )}
          </div>
        )}

        {montrer('calendrier') && (
          <CalendrierObligations
            obligations={toutes}
            annee={anneeVue}
            annees={annees}
            aujourdhui={aujourdhui}
            choisie={choisie}
            onAnnee={onAnnee}
            onOuvrir={ouvrirDuCalendrier}
            onAgenda={() => { void mettreDansLAgenda(); }}
          />
        )}

        {montrer('faire') && (
          <section className={`${ob.carte} ${ob.portes}`} aria-label="Pièces et registres">
            <Ligne nom="Pièces pour tes clients" signe={null} etat={null}
              quand={resumeDesPieces(etatDesPieces(faits, aujourdhui))} onOuvrir={() => setPorte('pieces')} />
            <Ligne nom="Registres, en cas de contrôle" signe={null} etat={null}
              quand="recettes · TVA · services en Europe" onOuvrir={() => setPorte('registres')} />
          </section>
        )}
      </div>

      <Sheet
        ouvert={telephone && panneauDossier && ouverte !== null}
        titre={ouverte === null ? '' : nomCourt(ouverte, aujourdhui)}
        variante="volet"
        onFermer={fermerDossier}
      >
        {telephone && panneauDossier && dossier(true)}
      </Sheet>

      <Sheet
        ouvert={porte !== null}
        titre={porte === 'registres' ? 'Registres, en cas de contrôle' : 'Pièces pour tes clients'}
        onFermer={fermerPorte}
      >
        {porte === 'pieces' && (
          <Suspense fallback={<p role="status" className={styles.vide}>Chargement…</p>}>
            <PiecesAFournir faits={faits} aujourdhui={aujourdhui} />
          </Suspense>
        )}
        {porte === 'registres' && (
          <ul className={ob.liste}>
            {(['livre', 'tva', 'des'] as const).map((r) => (
              <li key={r}><Ligne nom={TITRES[r]} signe={null} etat={null} quand={USAGES[r]} onOuvrir={() => ouvrirRegistre(r)} /></li>
            ))}
          </ul>
        )}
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

/** « Mardi 15 décembre 2026 ». */
function jourEnToutesLettres(d: DateISO): string {
  const t = new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
