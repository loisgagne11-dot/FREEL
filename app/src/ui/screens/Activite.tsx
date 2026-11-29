import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { annulerAuPinceau, poserAuPinceau, retirerAjustements } from '../../state/ecritures.activite';
import { type Application, type Changements, type Pinceau, aucunChangement } from '../../state/pinceau';
import { type CaseVisee, useGestePinceau } from './Activite.geste';
import type { RetourDuGeste } from './Activite.pinceau';
import { dateDuJour, moisCourant, vlAu } from '../../state/selecteurs';
import {
  type PoidsClient,
  type MoisEnChiffres as ChiffresDuMois,
  craDuMoisParMission, etatActivite, moisEnChiffres, planningDeLaSemaine, planningDuMois
} from '../../state/selecteurs.activite';
import { VueSemaine } from '../components/VueSemaine';
import { MoisEnChiffres } from '../components/MoisEnChiffres';
import { CraCard } from '../components/CraCard';
import { useToast } from '../components/Toasts';
import type { JourDeLaSemaine } from '../../state/selecteurs.activite';
import type { Creneau, Portee } from '../../domain/calculs/planning';
import { creneauxDeLaPortee } from '../../domain/calculs/planning';
import { arretDuClient } from '../../domain/calculs/clientsOperationnels.lecture';
import type { Affectation, SaisieDemiJournee } from '../components/EditeurDemiJournee';
import {
  previsionDuMoisParMission, rapportParMission, tarifDeLaJournee
} from '../../state/selecteurs.activite';

import type { DateISO, Mois } from '../../domain/types';
import type { Mission } from '../../state/schema';
import { Greet } from '../components/Greet';
import { Info } from '../components/Info';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { Sheet } from '../components/Sheet';
import { dateCourte, eur, formaterJours, moisLong } from '../format';
import { decalerMois } from '../../domain/calculs/periode';
import styles from './Activite.module.css';
import { Montant } from '../components/Montant';
import { useRoute } from '../useRoute';
import { moisDuPlanningVise, viseUnPlanning } from '../adressePlanning';
import { ChoixAnnee } from '../components/ChoixAnnee';
import { finDeVisibilite } from '../../domain/calculs/carnetDeCommandes.echeance';
import { titreDuCarnet } from './Activite.missions.titre';

/**
 * Les formulaires arrivent à l'ouverture de leur panneau.
 *
 * Ils ne servent qu'à un geste explicite — créer, modifier — et pèsent le tiers
 * de cet écran. Consulter son planning, ce qu'on fait dix fois pour une
 * modification, n'a pas à payer leur téléchargement.
 */
const FormulaireMission = lazy(() => import('./Activite.formulaires')
  .then((m) => ({ default: m.FormulaireMission })));

/** L'onglet Missions — le carnet de commandes (lot 48) —, même motif : il ne sert pas au planning. */
const OngletMissions = composantALaDemande(() => import('./Activite.missions')
  .then((m) => m.OngletMissions), true);

/**
 * Les cartes de l'onglet Analyse, à son ouverture.
 *
 * Elles répondent à une autre question que celle qui amène sur l'écran —
 * « combien ça rapporte », pas « qu'ai-je travaillé » —, et l'ouverture du
 * planning n'a pas à les payer.
 */
const CartePrevision = composantALaDemande(() => import('./Activite.analyse')
  .then((m) => m.CartePrevision), true);
const CarteRapportParMission = composantALaDemande(() => import('./Activite.analyse')
  .then((m) => m.CarteRapportParMission), true);
/**
 * Le formulaire de pose de congés, différé.
 *
 * On pose ses vacances trois ou quatre fois par an et on ouvre le plan de
 * charge tous les matins : voir l'en-tête de son module.
 */
/**
 * L'analyse du chiffre d'affaires de l'année — tuiles, graphe, composition —,
 * venue de l'écran Argent (lot 51) : c'est une analyse de l'activité, pas de
 * la trésorerie. Voir l'en-tête de `Argent.performance`.
 */
const AnalyseDeLAnnee = composantALaDemande(() => import('./Argent.performance')
  .then((m) => m.AnalyseDeLAnnee), true);

/**
 * Le compte rendu d'activité, venu des Outils (lot 51) : il découle du
 * planning qu'on regarde ici, et c'était le seul outil qui ne simulait rien.
 * La carte arrive avec son onglet ; l'atelier, qui emporte le document et sa
 * feuille autonome, à son ouverture seulement.
 */
const CarteCra = composantALaDemande(() => import('./Outils.craCarte')
  .then((m) => m.CarteCra), true);
const GenerateurCra = composantALaDemande(() => import('./Outils.cra')
  .then((m) => m.GenerateurCra), false);

/**
 * L'éditeur d'une demi-journée n'existe qu'après un clic sur la grille : il
 * arrive à ce moment-là. L'écran a franchi son budget au lot 6 (40,15 / 40 Ko)
 * en prenant l'onglet Factures, et l'invariant n°7 dit d'extraire ce qui n'a
 * rien à faire au premier affichage — l'éditeur en est.
 */
const EditeurDemiJournee = lazy(() => import('../components/EditeurDemiJournee')
  .then((m) => ({ default: m.EditeurDemiJournee })));

const PlageDeConges = composantALaDemande(() => import('./Activite.conges')
  .then((m) => m.PlageDeConges), true);

const CarteTarifJournalier = composantALaDemande(() => import('./Activite.analyse')
  .then((m) => m.CarteTarifJournalier), true);

/**
 * La barre de pinceaux arrive avec l'écran, au repos : le fragment d'Activité
 * n'a pas la place de la porter (voir son en-tête). Tant qu'elle n'est pas là,
 * aucun pinceau n'est en main, et la grille ouvre l'éditeur comme avant.
 */
const BarrePinceaux = composantALaDemande(() => import('./Activite.pinceau')
  .then((m) => m.BarrePinceaux), true);

/**
 * La vue mois, au repos elle aussi.
 *
 * L'écran s'ouvre sur la SEMAINE (voir `vue`, plus bas) : le mois ne sert
 * qu'au clic sur « Mois ». Le pinceau a fait passer le fragment de l'écran à
 * 41,1 / 40 Ko ; le plafond ne se relève pas (invariant n° 7), et c'est la vue
 * que le premier affichage ne montre pas qui sort. Téléchargée au repos, elle
 * est là bien avant le premier clic.
 */
const VueMois = composantALaDemande(() => import('../components/VueMois')
  .then((m) => m.VueMois), true);

/** Un geste qu'on peut défaire, et d'où il est parti (pour le double-clic). */
interface Annulable {
  readonly changements: Changements;
  readonly origine: string | null;
  readonly le: number;
}

/** L'attente d'un formulaire, dans son panneau. Sobre : elle dure un instant. */
function EnAttenteDeFormulaire() {
  return (
    <p role="status" style={{ color: 'var(--muted-2)', fontSize: '13px' }}>
      Chargement…
    </p>
  );
}

/**
 * Écran Activité — le planning, les missions, le compte rendu et l’analyse.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CALENDRIER EST DANS LA PAGE, PAS DANS UNE FENÊTRE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne version ouvrait les congés dans une modale : on ne pouvait pas
 * voir en même temps les jours posés et leur effet sur l'occupation, alors que
 * c'est exactement la question qu'on se pose en les posant. Le design cible le
 * met dans le flux de la page, et le taux d'occupation se met à jour sous les
 * yeux.
 *
 * Aucun chiffre n'est écrit ici : jours ouvrables, fériés et occupation
 * viennent de `domain/calculs/activite.ts`.
 */

type Section = 'charge' | 'missions' | 'compte-rendu' | 'analyse';

/**
 * L'onglet que désigne l'adresse.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'ONGLET VIT DANS L'URL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un état local rouvrait toujours le planning : l'action rapide
 * « Télécharger le CRA » et la carte « Ce que le mois a produit » ne
 * pouvaient pas désigner l'onglet où elles mènent. `nouvelle-mission` et
 * `conges` sont des GESTES, pas des
 * onglets : ils ouvrent le panneau ou descendent à la carte, puis l'adresse
 * redevient celle de l'onglet — un rechargement ne doit pas rouvrir un
 * formulaire qu'on a fermé.
 */
export function sectionDeLaRoute(sousRoute: string): Section {
  if (sousRoute.startsWith(PREFIXE_MISSION)) return 'missions';
  switch (sousRoute) {
    case 'missions':
    case 'nouvelle-mission': return 'missions';
    case 'compte-rendu': return 'compte-rendu';
    case 'analyse': return 'analyse';
    default: return 'charge';
  }
}

/** L'ancre stable de la carte des congés, que vise `#/activite/conges`. */
export const ID_CARTE_CONGES = 'carte-conges';

/**
 * `#/activite/mission-<id>` : un GESTE, comme `nouvelle-mission` — il ouvre la
 * mission, puis l'adresse redevient celle de l'onglet. C'est là que mène
 * « Préparer la suite » d'une fin annoncée (lot 48) : prolonger la fin, dire
 * la reconduction ou arrêter la mission se font dans son formulaire, et y
 * déposer l'utilisateur sur la liste lui ferait chercher la ligne.
 */
export const PREFIXE_MISSION = 'mission-';

/**
 * Les onglets, et ce que chacun contient — ceux de la maquette `activite.html`
 * (lot 51) : Planning, Missions, Compte rendu, Analyse. Les factures et les
 * clients ont leur écran.
 *
 * Le compte est calculé À L'AFFICHAGE (`sections()` ci-dessous) : le mettre ici
 * en dur donnerait un nombre figé, et le mettre dans l'état en ferait une
 * valeur dérivée persistée — ce que l'invariant n°1 interdit.
 *
 * Le planning n'a pas de compte : ce n'est pas une liste. Une pastille y
 * afficherait un nombre dont on chercherait ce qu'il dénombre.
 */
const sections = (nbMissions: number) => [
  { id: 'charge' as Section, libelle: 'Planning' },
  { id: 'missions' as Section, libelle: 'Missions', compte: nbMissions },
  { id: 'compte-rendu' as Section, libelle: 'Compte rendu' },
  { id: 'analyse' as Section, libelle: 'Analyse' }
];

/** Le titre de l'écran suit l'onglet : il dit ce qu'on regarde, pas où l'on est. */
const PLANNING = {
  titre: 'Ton plan de charge',
  sousTitre: 'Les congés posés sortent du dénominateur : le même travail sur moins de jours fait monter l’occupation.'
};
const TITRES: Readonly<Record<Section, { readonly titre: string; readonly sousTitre: string }>> = {
  charge: PLANNING,
  /* Le titre de l'onglet Missions est calculé (`titreDuCarnet`) : « Couvert
     jusqu'au 31 juillet. » Celui-ci ne sert que de sous-titre. */
  missions: {
    titre: '',
    sousTitre: 'Tes missions : ce qui est signé, ce qui reste à produire, ce qui s’arrête.'
  },
  'compte-rendu': {
    titre: 'Tes comptes rendus',
    sousTitre: 'Le document que tu remets à ton client, tiré du planning : rien à ressaisir.'
  },
  analyse: {
    titre: 'Ce que ton activité rapporte',
    sousTitre: 'Le chiffre d’affaires de l’année, d’où il vient, et ce que chaque mission rapporte.'
  }
};

export interface ProprietesActivite {
  /**
   * Le mois partagé par les écrans, tenu par `App`, et de quoi le changer.
   *
   * Les flèches de la grille le déplacent : c'est LE mois de l'application,
   * pas un second — et la seule commande de période de l'écran depuis que la
   * barre du haut n'en porte plus (lot 51). `undefined` retombe sur un état
   * local ouvert sur le mois de l'horloge — le cas des tests qui montent cet
   * écran seul.
   */
  readonly mois?: Mois;
  readonly onMois?: (m: Mois) => void;
}

export function Activite({ mois: moisChoisi, onMois }: ProprietesActivite = {}) {
  const faits = useFaits((e) => e.faits);
  const signaler = useToast();

  const { ecran, sousRoute, naviguerVers } = useRoute();
  // Monté seul (les tests), l'écran ne lit pas l'adresse d'un autre écran.
  const routeIci = ecran.id === 'activite' ? sousRoute : '';
  /* L'état local suit l'adresse, et non l'inverse : `hashchange` arrive après
     le clic, et l'onglet ne doit pas attendre l'événement pour s'afficher. */
  const [section, setSection] = useState<Section>(() => sectionDeLaRoute(routeIci));
  /*
   * `#/activite/compte-rendu` ouvre l'onglet ET l'atelier — quand on y vient
   * d'ailleurs. Une action rapide qui dépose sur l'onglet sans rien ouvrir ne
   * fait pas gagner le second geste, elle le déplace : « Télécharger le CRA »
   * doit ouvrir l'atelier. Mais le clic sur l'onglet écrit la même adresse, et
   * lui ne doit RIEN ouvrir : il a déjà changé la section quand l'adresse
   * arrive, et c'est à cela qu'on le reconnaît.
   */
  const [craOuvert, setCraOuvert] = useState(() => sectionDeLaRoute(routeIci) === 'compte-rendu');
  useEffect(() => {
    const cible = sectionDeLaRoute(routeIci);
    if (cible === 'compte-rendu' && section !== 'compte-rendu') setCraOuvert(true);
    setSection(cible);
    // Volontaire : seule l'ADRESSE doit déclencher ce recalage ; la section
    // n'est lue que pour savoir d'où vient le changement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeIci]);
  const [panneau, setPanneau] = useState<Panneau>(
    () => (routeIci === 'nouvelle-mission' ? { type: 'mission', id: null }
      : routeIci.startsWith(PREFIXE_MISSION) ? { type: 'mission', id: missionDeLaRoute(routeIci) }
        : { type: 'ferme' })
  );

  function changerDeSection(cible: Section): void {
    setSection(cible);
    naviguerVers('activite', cible === 'charge' ? '' : cible);
  }

  const [versConges, setVersConges] = useState(false);

  /* Les deux gestes : ils agissent, puis rendent l'adresse de leur onglet par
     `replace` — le « retour » du navigateur ne doit pas rejouer le geste. */
  useEffect(() => {
    if (routeIci === 'nouvelle-mission') {
      setPanneau({ type: 'mission', id: null });
      window.location.replace('#/activite/missions');
    } else if (routeIci.startsWith(PREFIXE_MISSION)) {
      setPanneau({ type: 'mission', id: missionDeLaRoute(routeIci) });
      window.location.replace('#/activite/missions');
    } else if (routeIci === 'conges') {
      setVersConges(true);
      window.location.replace('#/activite');
    }
  }, [routeIci]);

  /* La descente attend que le plan de charge soit À L'ÉCRAN : venu de
     l'onglet Factures, la carte des congés n'existe pas encore au moment où
     l'adresse change, et la chercher tout de suite ne trouverait rien. */
  useEffect(() => {
    if (!versConges || section !== 'charge') return;
    const carte = document.getElementById(ID_CARTE_CONGES);
    carte?.scrollIntoView?.({ block: 'start' });
    // Le focus suit le regard : au clavier, la page descendrait sans que la
    // tabulation reparte de là.
    carte?.focus({ preventScroll: true });
    setVersConges(false);
  }, [versConges, section]);
  const [moisLocal, setMoisLocal] = useState<Mois>(() => moisDuPlanningVise(routeIci) ?? moisCourant());
  const mois = moisChoisi ?? moisLocal;
  const setMois = onMois ?? setMoisLocal;
  const annee = Number(mois.slice(0, 4));

  /*
   * Changer d'année — en tête de l'onglet Analyse, comme de la Trésorerie —
   * garde le mois et n'en change que le millésime : de mars 2026, choisir 2025
   * donne mars 2025. C'est le mois qu'on regardait, dans l'année demandée.
   */
  const changerAnnee = (a: number): void => setMois(`${a}${mois.slice(4)}` as Mois);
  const idGroupe = useId();

  const etat = useMemo(() => etatActivite(faits, mois), [faits, mois]);
  // Même source que le CRA : rythmes, ajustements, fériés et congés. En
  // produire une seconde version garantirait qu'elles divergent.
  const previsions = useMemo(
    () => previsionDuMoisParMission(faits, mois), [faits, mois]
  );
  // Sur l'ANNÉE et non sur le mois : « quelle mission me rapporte quoi » est
  // une question commerciale, et un mois de congés ou un mois creux ferait
  // passer une bonne mission pour une mauvaise.
  const rapports = useMemo(
    () => rapportParMission(faits, annee), [faits, annee]
  );
  const tarif = useMemo(
    () => tarifDeLaJournee(faits, annee), [faits, annee]
  );

  /*
   * L'écran s'ouvre sur la SEMAINE.
   *
   * C'est la maille où l'on corrige — le rythme remplit le mois d'un coup, et
   * ce qu'on redresse, on le redresse à la semaine parce que c'est l'horizon
   * dont on se souvient. Le dessin ouvre là, et notre propre commentaire de
   * `VueSemaine` le disait déjà depuis le début.
   *
   * Il ouvrait sur le mois pour une raison qui a disparu : la pose des congés
   * ne vivait que dans le calendrier mensuel, et ouvrir sur la semaine l'aurait
   * rendue introuvable. Les congés ont désormais leur propre carte, toujours
   * affichée — le verrou est levé.
   */
  const [vue, setVue] = useState<'mois' | 'semaine'>(() => (moisDuPlanningVise(routeIci) === null ? 'semaine' : 'mois'));
  const [ancreSemaine, setAncreSemaine] = useState<DateISO>(() => {
    const vise = moisDuPlanningVise(routeIci);
    return vise === null ? dateDuJour() : `${vise}-01` as DateISO;
  });

  /* `#/activite/planning-<AAAA-MM>` (voir `adressePlanning`) : un GESTE, comme
     `mission-<id>` — il ouvre le planning sur ce mois, en vue mois, puis
     l'adresse redevient celle de l'onglet. Le mois visé est celui de
     l'APPLICATION : la grille, le résumé et le compte rendu le lisent tous. La
     semaine s'ancre au premier du mois, pour que la bascule vers « Semaine » ne
     ramène pas à aujourd'hui. */
  useEffect(() => {
    if (!viseUnPlanning(routeIci)) return;
    const vise = moisDuPlanningVise(routeIci);
    if (vise !== null) {
      setMois(vise);
      setVue('mois');
      setAncreSemaine(`${vise}-01` as DateISO);
      /* En haut de la page : venue d'une ligne au bas des factures, la sonde
         arrivait au milieu de la grille, son mois et ses flèches hors de vue
         sous la barre du haut — et c'est le mois qu'on vient vérifier. */
      document.scrollingElement?.scrollTo?.({ top: 0 });
    }
    window.location.replace('#/activite');
  }, [routeIci, setMois]);
  /** La demi-journée qu'on est en train d'éditer, telle qu'on l'a cliquée. */
  const [aEditer, setAEditer] = useState<{
    readonly date: DateISO;
    /* Le créneau cliqué voyage avec la question : l'éditeur s'ouvre sur cette
       portée-là, et non sur la journée entière — c'est l'après-midi qu'on
       visait, pas le jour. */
    readonly creneau: Creneau;
  } | null>(null);
  const semaine = useMemo(
    () => planningDeLaSemaine(faits, ancreSemaine), [faits, ancreSemaine]
  );
  const planningMois = useMemo(() => planningDuMois(faits, mois), [faits, mois]);
  const chiffres = useMemo(() => moisEnChiffres(faits, mois), [faits, mois]);
  const cras = useMemo(() => craDuMoisParMission(faits, mois), [faits, mois]);

  /*
   * La journée éditée se cherche dans la vue AFFICHÉE.
   *
   * Une semaine peut chevaucher deux mois : chercher dans le planning mensuel
   * ne trouverait pas le 31 août cliqué depuis la semaine du 1ᵉʳ septembre, et
   * l'éditeur s'ouvrirait vide sur une journée qui existe.
   */
  const jourEdite = aEditer === null
    ? null
    : (vue === 'mois' ? planningMois : semaine).jours
      .find((j) => j.date === aEditer.date) ?? null;

  /*
   * LA MISSION TERMINÉE QUI TIENT DÉJÀ LA JOURNÉE RESTE PROPOSABLE.
   *
   * La liste n'offrait que les missions ACTIVES. C'est juste pour DÉCLARER une
   * journée neuve — on n'affecte pas du travail à une mission close. Mais
   * l'éditeur s'ouvre pré-rempli sur l'occupant de la moitié cliquée, et une
   * mission terminée n'y figurant pas, le pré-remplissage retombait sur la
   * PREMIÈRE mission active : cliquer une journée d'une mission finie puis
   * enregistrer sans rien toucher la transférait en silence à une autre
   * mission. Deux CRA faussés d'un coup, et le geste avait l'air d'être resté
   * sans effet.
   *
   * Une mission terminée entre donc dans la liste dès qu'elle occupe DÉJÀ la
   * journée éditée — jamais autrement.
   */
  const affectations = useMemo(
    () => affectationsPossibles(faits, occupantsDuJour(jourEdite), jourEdite?.date ?? null),
    [faits, jourEdite]
  );

  /**
   * Les flèches suivent la vue.
   *
   * En vue semaine, avancer d'un mois ferait sauter quatre semaines : la
   * flèche cesserait de vouloir dire « la suivante », et on ne saurait plus
   * où l'on est. Le mois suit tout de même la semaine, pour que le retour à
   * la vue mensuelle tombe au bon endroit.
   */
  function decalerSemaine(pas: number): void {
    const d = new Date(`${ancreSemaine}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + pas * 7);
    const nouvelle = d.toISOString().slice(0, 10) as DateISO;
    setAncreSemaine(nouvelle);
    setMois(nouvelle.slice(0, 7) as Mois);
  }

  const reculer = () => (vue === 'semaine' ? decalerSemaine(-1) : setMois(decalerMois(mois, -1)));
  const avancer = () => (vue === 'semaine' ? decalerSemaine(1) : setMois(decalerMois(mois, 1)));

  /**
   * Ouvre l'éditeur sur la demi-journée cliquée.
   *
   * ─────────────────────────────────────────────────────────────────────────
   * POURQUOI LE CLIC NE BASCULE PLUS
   * ─────────────────────────────────────────────────────────────────────────
   *
   * Il basculait le travail, et rien d'autre : rempli ↔ vide. Trois choses en
   * étaient inatteignables — le congé (qui vivait dans une SECONDE grille, en
   * dessous), le lieu, et le choix du client quand deux missions revendiquent
   * la même moitié.
   *
   * Cette dernière est la plus coûteuse : sans elle, on ne pouvait pas RETIRER
   * une matinée à un client, seulement l'ajouter. Deux rythmes qui prévoient
   * tous deux le vendredi donnaient une journée et demie sur un seul vendredi,
   * une occupation au-dessus de 100 %, et aucun geste pour la corriger.
   *
   * Le dessin ouvre un éditeur — « clique n'importe quelle demi-journée pour
   * l'attribuer, poser un congé ou la libérer ». C'est un clic de plus sur le
   * geste courant, et c'est le prix des trois autres. L'éditeur s'ouvre
   * pré-rempli sur ce que la moitié porte déjà : ouvrir par erreur ne coûte
   * qu'une fermeture.
   */
  function ouvrirEditeur(
    date: DateISO, _missionId: string, _entiteId: string, creneau: Creneau
  ): void {
    setAEditer({ date, creneau });
  }

  /* ── Le pinceau ─────────────────────────────────────────────────────── */

  /*
   * Ce qu'on pose, et sur quelle portée. Rien n'en est stocké : ce n'est pas
   * un fait, c'est l'outil qu'on a en main — un rechargement le repose.
   */
  const [pinceau, setPinceau] = useState<Pinceau | null>(null);
  const [portee, setPortee] = useState<Portee>('journee');
  /** Les gestes qu'on peut défaire, du plus ancien au plus récent. */
  const [annulables, setAnnulables] = useState<readonly Annulable[]>([]);
  const [retour, setRetour] = useState<RetourDuGeste | null>(null);
  /** Les missions qu'un pinceau peut porter : celles que l'éditeur propose. */
  const missionsEnCours = useMemo(
    () => affectationsPossibles(faits, new Set(), dateDuJour()), [faits]
  );
  // Effacer agit sur la journée : une correction se retire jour par jour.
  const porteeEffective: Portee = pinceau?.type === 'effacer' ? 'journee' : portee;

  /** Retient un geste pour « Annuler » et Ctrl+Z — vingt au plus, en mémoire. */
  function retenir(application: Application, origine: string | null): void {
    if (aucunChangement(application.changements)) return;
    setAnnulables((pile) => [
      ...pile.slice(-19), { changements: application.changements, origine, le: Date.now() }
    ]);
  }

  function poser(dates: readonly DateISO[], isole: boolean, origine: CaseVisee): void {
    if (pinceau === null) return;
    const application = poserAuPinceau({ pinceau, portee: porteeEffective, dates, isole });
    retenir(application, isole ? `${origine.date}|${origine.creneau}` : null);
    setRetour({ id: Date.now(), pinceau, application });
  }

  const annulerLeDernier = useCallback((): void => {
    const dernier = annulables.at(-1);
    if (dernier === undefined) return;
    setAnnulables((pile) => pile.slice(0, -1));
    setRetour({ id: Date.now(), annules: annulerAuPinceau(dernier.changements) });
  }, [annulables]);

  /*
   * LE DOUBLE-CLIC OUVRE LE DÉTAIL SANS RIEN POSER.
   *
   * Son premier clic a déjà posé le pinceau sur la case : sans retour en
   * arrière, ouvrir l'éditeur pour un cas particulier modifierait d'abord la
   * journée qu'on venait justement examiner. Le geste de ce premier clic est
   * donc défait, s'il est le dernier et vient de cette case-là.
   */
  function ouvrirDepuisLaGrille(c: CaseVisee, double: boolean): void {
    const dernier = annulables.at(-1);
    if (double && dernier !== undefined && dernier.origine === `${c.date}|${c.creneau}`
      && Date.now() - dernier.le < 1500) {
      annulerAuPinceau(dernier.changements);
      setAnnulables((pile) => pile.slice(0, -1));
      setRetour(null);
    }
    setAEditer({ date: c.date, creneau: c.creneau });
  }

  const joursAffiches = (vue === 'mois' ? planningMois : semaine).jours;
  const geste = useGestePinceau({
    actif: pinceau !== null,
    jours: joursAffiches,
    creneaux: creneauxDeLaPortee(porteeEffective),
    onPoser: poser,
    onOuvrir: ouvrirDepuisLaGrille,
    onLacher: () => setPinceau(null)
  });

  /**
   * Écrit ce que l'éditeur a rendu : un geste de pinceau sur un seul jour.
   *
   * Toutes les affectations sont touchées, pas seulement celle qu'on désigne —
   * celle qu'on désigne prend la moitié, les autres la RENDENT (voir
   * `state/pinceau`). L'écran le faisait lui-même, en une écriture par mission
   * puis une pour le congé ; c'est maintenant la même règle et la même
   * écriture unique que le pinceau, et le geste s'annule comme lui.
   */
  function appliquerSaisie(date: DateISO, saisie: SaisieDemiJournee): void {
    const application = poserAuPinceau({
      pinceau: saisie.type === 'travail'
        ? { type: 'travail', missionId: saisie.missionId, entiteId: saisie.entiteId, lieu: saisie.lieu }
        : { type: saisie.type },
      portee: saisie.portee,
      dates: [date],
      isole: true
    });
    retenir(application, null);
    // Le message d'un geste de pinceau plus ancien ne décrit plus le dernier.
    setRetour(null);
    setAEditer(null);
    signaler(messageDeSaisie(saisie, affectations));
  }

  return (
    <>
      <Greet
        {...TITRES[section]}
        {...(section === 'missions'
          ? { titre: titreDuCarnet(finDeVisibilite(faits.missions, dateDuJour()), dateDuJour()) }
          : {})}
        {...(section === 'charge' ? { repere: <ResumeDuMois chiffres={chiffres} /> } : {})}
        actions={(
          <>
            {/* Contour et non vert plein : « + Nouveau », dans la barre du
                haut, est déjà l'action pleine de l'écran (une seule par écran). */}
            {section === 'missions' && etat.missions.length > 0 && (
              <button type="button" className={styles.actionPilule}
                onClick={() => setPanneau({ type: 'mission', id: null })}>
                <span aria-hidden="true">+</span>Ajouter une mission
              </button>
            )}
            {/* L'Analyse raisonne à l'année : sa commande est l'année, dans
                l'en-tête, comme la Trésorerie. Le planning garde ses flèches
                dans sa carte — une seule commande de période par vue. */}
            {section === 'analyse' && <ChoixAnnee annee={annee} onAnnee={changerAnnee} />}
          </>
        )}
      />

      <div className={styles.sections}>
        <Onglets
          idGroupe={idGroupe}
          onglets={sections(etat.missions.length)}
          actif={section}
          onChange={changerDeSection}
          libelle="Sections de l’écran Activité"
        />

        <PanneauOnglet idGroupe={idGroupe} id="charge" actif={section === 'charge'}>
          {/*
            * DEUX COLONNES, COMME LE DESSIN.
            *
            * ─────────────────────────────────────────────────────────────
            * CE QU'UNE COLONNE UNIQUE FORÇAIT
            * ─────────────────────────────────────────────────────────────
            *
            * Tout s'empilait sur près de quatre mille pixels, et « Le mois en
            * chiffres » n'arrivait qu'en quatrième position — après la grille,
            * après le calendrier des congés. Ce qui répond en une seconde à
            * « comment va ce mois » était sous la ligne de flottaison, et la
            * seule façon de le remonter aurait été de repousser la grille
            * qu'on vient précisément consulter.
            *
            * Une colonne unique FORCE un arbitrage que deux colonnes n'ont pas
            * à rendre : ici la grille tient la largeur, et les chiffres se
            * lisent en regard sans que rien ne cède sa place.
            *
            * ─────────────────────────────────────────────────────────────
            * L'ORDRE DU DOCUMENT RESTE CELUI DE LA LECTURE
            * ─────────────────────────────────────────────────────────────
            *
            * La colonne latérale vient APRÈS la principale dans le document, et
            * la grille ne s'en sert pas pour les réordonner. Un lecteur d'écran
            * et un parcours au clavier suivent donc l'ordre du texte —
            * plan de charge, congés, analyse, puis chiffres et compte rendu.
            * Repositionner en CSS ce que le document ordonne autrement fabrique
            * une page qui se lit dans un sens et se tabule dans un autre.
            *
            * Sous 1100 px la grille retombe à une colonne, et l'empilement
            * reprend cet ordre-là — pas un autre.
            */}
          <div className={styles.deuxColonnes}>
            <div className={styles.principale}>
              {/* Sans planning, l'occupation se déduit encore d'une division — et
                  elle se trompe dès que la facturation ne suit pas le travail : un
                  mois facturé au trimestre s'affiche à 0 %. Le dire vaut mieux que
                  de laisser croire à un mois creux. */}
              {etat.sourceCharge === 'facturation' && etat.missions.length > 0 && (
                <p className={styles.bandeau} role="status">
                  Occupation estimée depuis les montants facturés, faute de rythme
                  saisi sur les missions du mois.
                  <Info libelle="Pourquoi cette estimation est fragile">
                    Sans planning, les jours travaillés se déduisent du montant
                    facturé divisé par le tarif journalier. Un mois facturé au
                    trimestre affiche alors 0 % d’occupation alors qu’il a été
                    travaillé, et un forfait au résultat ne se convertit pas en
                    jours. Saisir le rythme de la mission remplace cette estimation
                    par les journées réellement retenues.
                  </Info>
                </p>
              )}

              {etat.recettesSansTarif > 0 && (
                <p className={styles.bandeau} role="status">
                  {etat.recettesSansTarif}{' '}
                  {etat.recettesSansTarif > 1 ? 'recettes du mois n’ont' : 'recette du mois n’a'} pas de
                  tarif journalier connu&nbsp;: {etat.recettesSansTarif > 1 ? 'elles ne sont' : 'elle n’est'} pas
                  {' '}comptée{etat.recettesSansTarif > 1 ? 's' : ''} dans l’occupation.
                  <Info libelle="Pourquoi ces recettes ne sont pas comptées">
                    Les jours facturés se déduisent du montant divisé par le tarif
                    journalier de la mission. Sans tarif, les compter à un montant
                    supposé fabriquerait de l’occupation. Renseigner le TJM de la
                    mission du client suffit à les faire entrer dans la mesure.
                  </Info>
                </p>
              )}

              <section className={styles.carte} aria-labelledby={`${idGroupe}-calendrier`}>
                {/*
                  * L'en-tête dit CE QU'ON REGARDE, et la bascule est à sa droite.
                  *
                  * La carte s'annonçait « Congés de juin 2026 » dans les deux vues.
                  * C'était vrai du calendrier mensuel — on y pose ses congés — et
                  * faux de la semaine, qui montre le plan de charge et où les congés
                  * ne sont qu'une des choses affichées. Un titre qui ne décrit que la
                  * moitié de ce qu'il coiffe apprend à ne plus le lire.
                  */}
                <div className={styles.enteteCarte}>
                  <h2 id={`${idGroupe}-calendrier`} className={styles.titreCarte}>
                    {vue === 'mois' ? 'Vue mois' : 'Vue semaine'}
                    <Info libelle="Ce que la grille montre">
                      Chaque journée porte deux créneaux. Ceux dont la position a été
                      saisie disent le matin ou l’après-midi&nbsp;; les autres — toute
                      journée d’avant cette version — sont RÉPARTIS pour pouvoir être
                      dessinés, et n’affichent donc pas de lieu. Sans pinceau, un
                      clic ouvre le détail de la moitié visée&nbsp;; avec un
                      pinceau, il la pose. Ramener une journée à ce que le rythme
                      prévoit efface la correction au lieu d’en poser une. Les
                      jours fériés sont teintés et nommés&nbsp;: le rythme ne les
                      remplit pas, mais tu peux y poser une astreinte.
                    </Info>
                  </h2>

                  {/*
                    * LA NAVIGATION DE PÉRIODE EST DANS L'EN-TÊTE DE LA CARTE.
                    *
                    * Elle vivait dans l'en-tête de la PAGE, où elle s'affichait
                    * sur les trois onglets — alors que ni Missions ni Clients ne
                    * dépend du mois affiché : `lignesDeMission` et
                    * `delaisParClient` ne le reçoivent même pas. Des flèches qui
                    * ne changent rien à ce qu'on regarde apprennent à ne plus
                    * s'en servir.
                    *
                    * Elle est donc rendue avec la grille qu'elle déplace, comme
                    * le dessin, et disparaît des onglets qu'elle ne concerne pas.
                    */}
                  <div className={styles.navigationMois}>
                    <button
                      type="button"
                      className={styles.pas}
                      onClick={() => reculer()}
                      aria-label={vue === 'semaine' ? 'Semaine précédente' : 'Mois précédent'}
                    >
                      <span aria-hidden="true">‹</span>
                    </button>
                    {/* La période est annoncée aux lecteurs d'écran à chaque
                        changement : sans cela, les flèches déplacent une vue
                        dont on n'entend jamais l'état. */}
                    <span
                      className={styles.moisCourant}
                      role="status"
                      aria-label="Période affichée"
                    >
                      {vue === 'semaine' ? `Sem. du ${dateCourte(semaine.lundi)}` : moisLong(mois)}
                    </span>
                    <button
                      type="button"
                      className={styles.pas}
                      onClick={() => avancer()}
                      aria-label={vue === 'semaine' ? 'Semaine suivante' : 'Mois suivant'}
                    >
                      <span aria-hidden="true">›</span>
                    </button>
                  </div>

                  {/* Semaine ou mois : la spec prévoit les deux. Le mois donne la
                      vue d'ensemble, la semaine est la maille où l'on corrige —
                      une grille de trente-et-un jours oblige à retrouver le bon. */}
                  {/* La SEMAINE en premier, comme le dessin : c'est la vue par
                      défaut, et une bascule dont l'état actif n'est pas le premier
                      segment se lit à l'envers. Les pictogrammes sont décoratifs —
                      le mot porte seul le sens, et le bouton reste compréhensible
                      si la police d'icônes ne rend rien. */}
                  <div className={styles.bascule} role="group" aria-label="Vue du planning">
                    <button
                      type="button"
                      className={`${styles.vue} ${vue === 'semaine' ? styles.vueActive : ''}`}
                      aria-pressed={vue === 'semaine'}
                      onClick={() => setVue('semaine')}
                    >
                      <span className={styles.iconeVue} aria-hidden="true">▤</span>
                      Semaine
                    </button>
                    <button
                      type="button"
                      className={`${styles.vue} ${vue === 'mois' ? styles.vueActive : ''}`}
                      aria-pressed={vue === 'mois'}
                      onClick={() => setVue('mois')}
                    >
                      <span className={styles.iconeVue} aria-hidden="true">▦</span>
                      Mois
                    </button>
                  </div>
                </div>

                <Suspense fallback={null}>
                  <BarrePinceaux
                    affectations={missionsEnCours}
                    pinceau={pinceau}
                    onPinceau={setPinceau}
                    portee={portee}
                    onPortee={setPortee}
                    vue={vue}
                    onRaccourci={() => {
                      const premier = joursAffiches[0];
                      if (premier !== undefined) {
                        poser(joursAffiches.map((j) => j.date), false, { date: premier.date, creneau: 'matin' });
                      }
                    }}
                    retour={retour}
                    peutAnnuler={annulables.length > 0}
                    onAnnuler={annulerLeDernier}
                  />
                </Suspense>

                {/* Les gestes du pinceau sont délégués ici, pour les deux vues :
                    voir `Activite.geste`. */}
                <div className={pinceau !== null ? styles.auPinceau : undefined} {...geste.proprietes}>
                {vue === 'mois'
                  ? (
                    <Suspense fallback={<EnAttenteDeFormulaire />}>
                      <VueMois
                        planning={planningMois}
                        libellePeriode={moisLong(mois)}
                        aujourdhui={dateDuJour()}
                        onBasculer={ouvrirEditeur}
                        apercu={geste.apercu}
                      />
                    </Suspense>
                  )
                  : (
                    <VueSemaine
                      planning={semaine}
                      aujourdhui={dateDuJour()}
                      onBasculer={ouvrirEditeur}
                      apercu={geste.apercu}
                      onRevenirAuRythme={() => {
                        const n = retirerAjustements(semaine.jours.map((j) => j.date));
                        // L'effet se voit — la grille change sous les yeux — mais
                        // pas son ampleur : sept cases redevenues identiques ne
                        // disent pas combien de corrections ont été retirées.
                        signaler(n === 1
                          ? 'Correction retirée : la journée reprend le rythme.'
                          : `${n} corrections retirées : les journées reprennent le rythme.`);
                      }}
                    />
                  )}
                </div>
              </section>


              {/*
                * LA SECONDE GRILLE A DISPARU, ET C'EST L'ÉDITEUR QUI L'A PERMIS.
                *
                * Une carte « Congés du mois » vivait ici, avec son propre
                * calendrier du même mois. Deux trames de trente cases l'une
                * au-dessus de l'autre, la première pour « qu'ai-je travaillé »,
                * la seconde pour « quand suis-je absent » — et il fallait
                * quitter l'une pour agir sur l'autre.
                *
                * Elle existait pour UNE raison : le clic sur le plan de charge
                * ne savait que basculer du travail, donc poser un congé d'un
                * clic demandait une grille à part. Le commentaire qui les
                * séparait le disait lui-même. Depuis que le clic ouvre un
                * éditeur qui offre les trois réponses — travail, congé, libre —
                * la seconde grille ne répond plus à aucune question que la
                * première ne traite déjà. L'utilisateur l'a dit avant nous.
                *
                * Ce qu'elle portait et qui ne se déduit pas de la grille a été
                * REPLACÉ, pas perdu : la pose d'une PLAGE ci-dessous — trois
                * semaines de vacances ne se posent pas en trente clics, même
                * bons — et les deux comptes du mois dans « Le mois en chiffres ».
                */}
              <section id={ID_CARTE_CONGES} tabIndex={-1} className={styles.carte}
                aria-labelledby={`${idGroupe}-plage`}>
                <h2 id={`${idGroupe}-plage`} className={styles.titreCarte}>
                  Congés
                  <Info libelle="Effet des congés sur l’occupation">
                    Un jour posé sort du dénominateur&nbsp;: le même travail sur
                    moins de jours disponibles fait monter l’occupation, ce qui est
                    le sens de la mesure. Un congé posé un jour férié ou un week-end
                    n’est pas consommé, et n’est donc pas compté.
                    {' '}Pour une journée isolée, clique-la directement sur le plan
                    de charge&nbsp;: l’éditeur y propose «&nbsp;Congé&nbsp;».
                  </Info>
                </h2>

                <Suspense fallback={null}><PlageDeConges /></Suspense>
              </section>

            </div>

            <aside className={styles.laterale} aria-label="Chiffres du mois">
              {/*
                * LES CHIFFRES VIENNENT APRÈS LA GRILLE, COMME DANS LE DESSIN.
                *
                * On ouvre cet onglet pour voir ce qu'on a travaillé, pas pour lire
                * un taux : il fallait dépasser trois cartes de nombres avant
                * d'atteindre la grille qu'on venait consulter. Le dessin range le
                * plan de charge en tête de la colonne, et les chiffres du mois dans
                * le rail — c'est-à-dire, sur une seule colonne, dessous.
                */}
              <section className={styles.carte} aria-labelledby={`${idGroupe}-chiffres`}>
                <h2 id={`${idGroupe}-chiffres`} className={styles.titreCarte}>
                  Le mois en chiffres
                  <Info libelle="Ce que ce panneau mesure">
                    Du TEMPS, et sur le mois affiché. Le CA est celui que le travail
                    du mois produit, pas celui qui est rentré sur le compte&nbsp;: les
                    deux diffèrent de tout le délai de paiement. La part de
                    télétravail ne porte que sur les demi-journées dont le lieu a été
                    renseigné, et le panneau dit combien elles sont — une part
                    calculée sur deux demi-journées ne mesure pas le mois.
                  </Info>
                </h2>

                <MoisEnChiffres chiffres={chiffres} />
              </section>

              <CraCard cras={cras} periode={moisLong(mois)} />

            </aside>
          </div>

        </PanneauOnglet>

        <PanneauOnglet idGroupe={idGroupe} id="missions" actif={section === 'missions'}>
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <OngletMissions
              idGroupe={idGroupe}
              onOuvrirMission={(id) => setPanneau({ type: 'mission', id })}
            />
          </Suspense>
        </PanneauOnglet>

        <PanneauOnglet idGroupe={idGroupe} id="compte-rendu" actif={section === 'compte-rendu'}>
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <CarteCra annee={annee} onOuvrir={() => setCraOuvert(true)} />
          </Suspense>
        </PanneauOnglet>

        {/* L'atelier n'est MONTÉ qu'une fois ouvert : il parcourt les douze mois
            de l'année pour proposer ceux qui portent des journées, et ce
            parcours n'a pas à se faire tant que personne ne le demande. */}
        {craOuvert && (
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <GenerateurCra ouvert annee={annee} onFermer={() => setCraOuvert(false)} />
          </Suspense>
        )}

        {/*
          * L'ANALYSE A SON ONGLET (lot 51).
          *
          * Ces cartes répondent à « combien ça rapporte », une question
          * commerciale qu'on se pose en fin de mois. Elles étaient sous la
          * grille du planning, qu'il fallait dépasser pour les lire ; le
          * chiffre d'affaires de l'année, sa composition et la dépendance
          * client étaient sous Argent, loin de l'activité qui les produit. Les
          * voici ensemble — l'année d'abord, puis le mois.
          */}
        <PanneauOnglet idGroupe={idGroupe} id="analyse" actif={section === 'analyse'}>
          {/* Une colonne à intervalles réguliers : les cartes viennent de deux
              écrans, chacune avec ses marges, et collées elles se lisaient
              comme une seule. */}
          <div className={styles.principale}>
            <Suspense fallback={<EnAttenteDeFormulaire />}>
              <AnalyseDeLAnnee annee={annee} />
            </Suspense>

              {/*
                * DEUX RÉPARTITIONS CLIENT, ET CE N'EST PAS UN DOUBLON.
                *
                * Celle du dessus est en JOURS et sur le MOIS : où passe le temps,
                * maintenant. Celle-ci est en EUROS et sur l'ANNÉE : le risque de
                * perdre celui qui pèse 60 % du chiffre d'affaires.
                *
                * Elles ne coïncident pas, et c'est ce qui les rend utiles ensemble —
                * un client qui prend 40 % des journées pour 15 % du chiffre est mal
                * tarifé, et aucune des deux ne le dit seule. Cette carte portait le
                * titre « Le mois en chiffres » tout en mesurant l'année : le titre
                * dit maintenant ce qu'elle mesure.
                */}
              <section className={styles.carte} aria-labelledby={`${idGroupe}-dependance`}>
                <h2 id={`${idGroupe}-dependance`} className={styles.titreCarte}>
                  Ta dépendance client, sur l’année
                  <Info libelle="Pourquoi elle se mesure sur l’année">
                    Un client peut ne rien régler en août sans que la dépendance
                    ait bougé. Mesurée sur un seul mois, la concentration sauterait
                    d’un client à l’autre au gré des règlements et n’apprendrait
                    rien. Elle porte donc sur le chiffre d’affaires encaissé de
                    l’année.
                  </Info>
                </h2>

                <dl className={styles.detail}>
                  <div className={styles.ligne}>
                    <dt>Encaissé ce mois</dt>
                    <dd><Montant>{eur(etat.caDuMois)}</Montant></dd>
                  </div>
                </dl>

                {etat.poidsClients.length === 0
                  ? (
                    <p className={styles.vide}>
                      Aucun encaissement cette année&nbsp;: la dépendance client ne
                      se mesure pas encore.
                    </p>
                  )
                  : <DependanceClients poids={etat.poidsClients} />}
              </section>

            <Suspense fallback={<EnAttenteDeFormulaire />}>
              <CartePrevision previsions={previsions} mois={mois} />
              <CarteRapportParMission rapports={rapports} annee={annee} />
              <CarteTarifJournalier
                tarif={tarif}
                annee={annee}
                auBareme={!vlAu(faits, mois)}
              />
            </Suspense>
          </div>
        </PanneauOnglet>
      </div>

      <Sheet
        ouvert={panneau.type === 'mission'}
        titre={panneau.type === 'mission' && panneau.id !== null ? 'Modifier la mission' : 'Nouvelle mission'}
        onFermer={() => setPanneau({ type: 'ferme' })}
      >
        {panneau.type === 'mission' && (
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <FormulaireMission id={panneau.id} onFini={() => setPanneau({ type: 'ferme' })} />
          </Suspense>
        )}
      </Sheet>

      {/* L'ÉDITEUR REMPLACE LA QUESTION « À QUELLE MISSION ? ».
          C'était la même question, posée seulement quand plusieurs missions
          étaient candidates, et sans pouvoir répondre « congé » ni « personne ».
          Une feuille de plus n'aurait rien ajouté : celle-ci la contient. */}
      <Sheet
        ouvert={aEditer !== null}
        titre="Cette demi-journée"
        onFermer={() => setAEditer(null)}
      >
        {jourEdite !== null && aEditer !== null && (
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <EditeurDemiJournee
              jour={jourEdite}
              creneauInitial={aEditer.creneau}
              affectations={affectations}
              onEnregistrer={(saisie) => appliquerSaisie(aEditer.date, saisie)}
              onAnnuler={() => setAEditer(null)}
            />
          </Suspense>
        )}
      </Sheet>
    </>
  );
}

/** L'identifiant d'une mission dans `#/activite/mission-<id>`. */
const missionDeLaRoute = (sousRoute: string): string =>
  decodeURIComponent(sousRoute.slice(PREFIXE_MISSION.length));

/** Ce qu'un panneau latéral affiche. `id` à `null` pour une création. */
type Panneau =
  | { readonly type: 'ferme' }
  | { readonly type: 'mission'; readonly id: string | null };

/**
 * Le repère chiffré de l'en-tête : jours travaillés et occupation.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * IL REMPLACE TROIS TUILES, IL NE S'Y AJOUTE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran ouvrait sur une rangée de trois cartes — jours ouvrables, jours
 * travaillés, congés de l'année — qu'il fallait dépasser pour atteindre la
 * grille qu'on venait consulter. Le dessin met la réponse sur la ligne du
 * titre, en une phrase, et garde le détail pour le panneau.
 *
 * Ajouter ce repère SANS retirer les tuiles aurait ramené le défaut qu'on
 * venait de corriger : l'occupation affichée deux fois sur le même écran, avec
 * deux calculs qui n'étaient pas les mêmes. D'où la même source que le
 * panneau — `moisEnChiffres` — et une seule.
 *
 * Le libellé suit la SOURCE. Des journées lues sur le planning sont des jours
 * travaillés, un fait ; les mêmes déduites d'un montant divisé par un tarif
 * sont des équivalent-jours, une estimation. Le même mot pour les deux ferait
 * passer l'une pour l'autre.
 */
function ResumeDuMois({ chiffres }: { readonly chiffres: ChiffresDuMois }) {
  const nom = chiffres.source === 'planning' ? 'travaillés' : 'équivalent-jours';
  return (
    <>
      <strong>{formaterJours(chiffres.joursTravailles)} j</strong> {nom}
      {/* L'occupation s'abstient quand aucun jour n'est ouvrable : un mois
          entièrement pris en congé n'a pas une occupation de 0 %, il n'en a
          pas. Afficher zéro ferait lire un mois catastrophique. */}
      {chiffres.occupation !== null && (
        <>
          {' · '}
          <strong>{Math.round(chiffres.occupation * 100)} %</strong> occupé
        </>
      )}
    </>
  );
}

/**
 * La dépendance client.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE STATISTIQUE QUI EST UN RISQUE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Perdre un client qui pèse 60 % du chiffre d'affaires ne se rattrape pas en
 * un trimestre. C'est une des rares choses qu'une application de comptabilité
 * peut voir venir — à condition de la mesurer et de la montrer avant que
 * l'événement arrive.
 *
 * Aucun seuil n'est posé : dire « au-delà de 50 %, c'est dangereux » serait
 * une opinion déguisée en règle, et elle dépend du métier, du carnet, de la
 * durée des missions. Les parts sont affichées, le lecteur juge.
 */
function DependanceClients({ poids }: { poids: readonly PoidsClient[] }) {
  return (
    <>
      <div className={styles.barreClients} role="img"
        aria-label={poids
          .map((p) => `${p.nom} ${Math.round(p.part * 100)} %`)
          .join(', ')}>
        {poids.map((p, i) => (
          <div
            key={p.nom}
            className={styles.partClient}
            style={{ width: `${p.part * 100}%`, opacity: 1 - i * 0.16 }}
          />
        ))}
      </div>

      <ul className={styles.legendeClients}>
        {poids.map((p, i) => (
          <li key={p.nom} className={styles.entreeClient}>
            <span className={styles.pastilleClient} style={{ opacity: 1 - i * 0.16 }}
              aria-hidden="true" />
            <span className={styles.nomClient}>{p.nom}</span>
            <span className={styles.partTexte}>{Math.round(p.part * 100)} %</span>
            <span className={styles.montantClient}><Montant>{eur(p.montant)}</Montant></span>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Saisie du carnet
   ───────────────────────────────────────────────────────────────────────── */




/** Le pays en clair. Un code à deux lettres ne se lit pas d'un coup d'œil. */


/* ─────────────────────────────────────────────────────────────────────────
   Présentation
   ───────────────────────────────────────────────────────────────────────── */


/**
 * Où une demi-journée PEUT être rattachée.
 *
 * Toutes les affectations des missions en cours, pas la première : le choix
 * appartient à l'utilisateur dès qu'il y en a plus d'une. Une journée
 * rattachée au mauvais client fausse deux CRA d'un coup — celui qui la reçoit
 * à tort, et celui à qui elle manque.
 *
 * La teinte voyage avec le libellé : c'est elle qui fait le lien entre la
 * liste de l'éditeur et la bande colorée qu'on vient de cliquer sur la grille.
 *
 * Un client ARRÊTÉ avant la date éditée n'est plus proposé (lot 31) : l'arrêt
 * borne ses plages et retire ses corrections postérieures, et le choisir ici
 * recréerait une correction après l'arrêt — une journée chez un client parti,
 * que le CRA et la facture compteraient.
 *
 * Il ne peut pas tenir la case qu'on édite : toute journée qu'il tient — par
 * une plage ou par une correction — repousse sa fin d'autant (`finDuClient`).
 * L'exception faite à la mission terminée n'a donc pas lieu d'être ici, et le
 * pré-remplissage ne peut pas retomber sur un autre à sa place.
 */
function affectationsPossibles(
  faits: { readonly missions: readonly Mission[] },
  dejaLa: ReadonlySet<string>,
  date: DateISO | null
): readonly Affectation[] {
  const arreteAvant = (m: Mission, e: Mission['entites'][number]): boolean => {
    if (date === null) return false;
    const arret = arretDuClient(m, e);
    return arret !== null && arret < date;
  };
  return faits.missions
    .filter((m) => m.statut === 'active' || m.entites.some((e) => dejaLa.has(cleAffectation(m.id, e.id))))
    .flatMap((m) => m.entites.filter((e) => !arreteAvant(m, e)).map((e) => ({
      missionId: m.id,
      entiteId: e.id,
      couleur: e.couleur,
      libelle: m.entites.length > 1 && e.nom !== ''
        ? `${m.description !== '' ? m.description : m.clientNom} — ${e.nom}`
        : (m.description !== '' ? m.description : m.clientNom)
    })));
}

/**
 * Qui occupe déjà la journée éditée, toutes moitiés confondues.
 *
 * Une seule des deux peut porter la mission terminée qu'on vient de cliquer,
 * et c'est celle qu'il faut pouvoir garder.
 */
function occupantsDuJour(jour: JourDeLaSemaine | null): ReadonlySet<string> {
  if (jour === null) return new Set();
  return new Set(jour.creneaux.flatMap(
    (c) => c.occupants.map((o) => cleAffectation(o.missionId, o.entiteId))
  ));
}

/** L'identité d'une affectation, la même que celle de l'éditeur. */
const cleAffectation = (missionId: string, entiteId: string): string =>
  `${missionId}\u00b7${entiteId}`;

/**
 * Ce que la saisie vient de faire, dit après coup.
 *
 * Le panneau se referme sur une grille qui a changé en plusieurs endroits à la
 * fois — la moitié saisie, et celle qu'une autre mission vient de rendre. Sans
 * cette phrase, il faudrait comparer deux états de la grille de mémoire.
 */
function messageDeSaisie(
  saisie: SaisieDemiJournee, affectations: readonly Affectation[]
): string {
  const quoi = saisie.portee === 'journee'
    ? 'Journée'
    : saisie.portee === 'matin' ? 'Matin' : 'Après-midi';
  if (saisie.type === 'conge') return `${quoi} posé en congé.`;
  if (saisie.type === 'libre') return `${quoi} libéré : ni travail, ni congé.`;
  const nom = affectations
    .find((a) => a.missionId === saisie.missionId && a.entiteId === saisie.entiteId)
    ?.libelle ?? 'la mission';
  return `${quoi} attribué à ${nom}.`;
}

/* ─────────────────────────────────────────────────────────────────────────
   Clients opérationnels et rythme
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Teintes de repli, dans l'ordre.
 *
 * Une couleur oubliée à la saisie ne doit pas produire deux blocs identiques
 * au planning : c'est justement là qu'on distingue deux donneurs d'ordre.
 */
