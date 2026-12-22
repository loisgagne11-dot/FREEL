import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { annulerAuPinceau, poserAuPinceau, retirerAjustements } from '../../state/ecritures.activite';
import { type Application, type Changements, type Pinceau, aucunChangement } from '../../state/pinceau';
import { type CaseVisee, useGestePinceau } from './Activite.geste';
import type { RetourDuGeste } from './Activite.pinceau';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import { joursDuMoisJusquA } from '../../state/selecteurs.activite.annee';
import {
  type MoisEnChiffres as ChiffresDuMois,
  congesTravailles, craDuMoisParMission, etatActivite, moisEnChiffres, planningDeLaSemaine, planningDuMois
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
import type { DateISO, Mois } from '../../domain/types';
import type { Mission } from '../../state/schema';
import { Greet } from '../components/Greet';
import { Info } from '../components/Info';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { Sheet } from '../components/Sheet';
import { dateCourte, formaterJours, moisLong } from '../format';
import { decalerMois } from '../../domain/calculs/periode';
import styles from './Activite.module.css';
import { CongesATrancher } from './Activite.aTrancher';
import { useRoute } from '../useRoute';
import { moisDeLaClotureVisee, moisDuCompteRenduVise, moisDuPlanningVise, viseUnPlanning } from '../adressePlanning';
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
 * L'onglet Analyse — « Ce que tu gagnes vraiment » (lot 50) —, à son
 * ouverture.
 *
 * Il répond à une autre question que celle qui amène sur l'écran — « combien
 * il me reste », pas « qu'ai-je travaillé » —, et l'ouverture du planning n'a
 * pas à le payer. Il pèse plus que le reste de l'écran : dedans, il aurait
 * fait passer le morceau d'Activité au-delà de son budget de 40 Ko, qui ne se
 * relève pas (invariant n° 7). Voir l'en-tête de `Activite.analyse`.
 */
const OngletAnalyse = composantALaDemande(() => import('./Activite.analyse')
  .then((m) => m.OngletAnalyse), true);

/**
 * Le compte rendu d'activité, venu des Outils (lot 51) : il découle du
 * planning qu'on regarde ici, et c'était le seul outil qui ne simulait rien.
 * La carte arrive avec son onglet ; l'atelier, qui emporte le document et sa
 * feuille autonome, à son ouverture seulement.
 */
const ClotureDuMois = composantALaDemande(() => import('./Activite.cloture')
  .then((m) => m.ClotureDuMois), true);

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

type Section = 'charge' | 'missions' | 'compte-rendu' | 'cloture' | 'analyse';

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
 * onglets : ils ouvrent le panneau ou mettent le pinceau « Congé » en main, puis l'adresse
 * redevient celle de l'onglet — un rechargement ne doit pas rouvrir un
 * formulaire qu'on a fermé.
 */
export function sectionDeLaRoute(sousRoute: string): Section {
  if (sousRoute.startsWith(PREFIXE_MISSION)) return 'missions';
  if (moisDeLaClotureVisee(sousRoute) !== null) return 'cloture';
  if (moisDuCompteRenduVise(sousRoute) !== null) return 'compte-rendu';
  switch (sousRoute) {
    case 'missions':
    case 'nouvelle-mission': return 'missions';
    case 'compte-rendu': return 'compte-rendu';
    case 'cloture': return 'cloture';
    case 'analyse': return 'analyse';
    default: return 'charge';
  }
}

/** L'ancre du plan de charge, que vise `#/activite/conges`. */
export const ID_CARTE_PLANNING = 'carte-planning';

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
/*
 * Le sous-titre ORIENTE (lot 75, audit du 19/12) : il dit à quoi sert la page,
 * pas une règle de calcul. « Les congés posés sortent du dénominateur… »
 * expliquait l'occupation à qui venait poser sa journée ; la règle reste là où
 * on la cherche — la bulle des Congés et le dénominateur sous la jauge.
 */
const PLANNING = {
  titre: 'Ton plan de charge',
  aide: 'Où tu travailles, jour par jour : tes comptes rendus et tes factures en partent.'
};
const TITRES: Readonly<Record<Section, { readonly titre: string; readonly sousTitre?: string; readonly aide?: string }>> = {
  charge: PLANNING,
  /* Le titre de l'onglet Missions est calculé (`titreDuCarnet`) : « Couvert
     jusqu'au 31 juillet. » Celui-ci ne sert que de sous-titre. */
  missions: {
    titre: '',
    aide: 'Tes missions : ce qui est signé, ce qui reste à produire, ce qui s’arrête.'
  },
  'compte-rendu': {
    titre: 'Tes comptes rendus',
    aide: 'Le document que tu remets à ton client, tiré du planning : rien à ressaisir.'
  },
  /* Le titre porte le mois : il se complète au rendu (`Clôturer juin 2026`). */
  cloture: {
    titre: 'Clôturer le mois',
    aide: 'Quatre étapes, dans l’ordre. Rien à cocher : chacune se lit à ce que tu as déjà fait.'
  },
  // Lu par un lecteur d'écran seulement : l'écran commence par ses onglets.
  analyse: { titre: 'Analyse' }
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
  /** Le mois que l'adresse demande à l'atelier ; `null` : il choisit le sien. */
  const [moisDuCra, setMoisDuCra] = useState(() => moisDuCompteRenduVise(routeIci));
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

  const [moisLocal, setMoisLocal] = useState<Mois>(() => moisDuPlanningVise(routeIci) ?? moisCourant());
  const mois = moisChoisi ?? moisLocal;
  const setMois = onMois ?? setMoisLocal;
  const annee = Number(mois.slice(0, 4));
  const idGroupe = useId();

  const etat = useMemo(() => etatActivite(faits, mois), [faits, mois]);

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
  /* `#/activite/cloture-<AAAA-MM>` (lot 74) : la carte du Pilote, du 1ᵉʳ au 5,
     vise la clôture du mois PRÉCÉDENT. Le mois se pose, puis l'adresse redevient
     celle de l'onglet — le même geste que le planning. */
  useEffect(() => {
    const vise = moisDeLaClotureVisee(routeIci);
    if (vise === null) return;
    setMois(vise);
    window.location.replace('#/activite/cloture');
  }, [routeIci, setMois]);
  /* `#/activite/compte-rendu-<AAAA-MM>` : le Pilote nomme le mois sur son
     bouton, l'atelier s'ouvre sur celui-là. Même geste que la clôture. */
  useEffect(() => {
    const vise = moisDuCompteRenduVise(routeIci);
    if (vise === null) return;
    setMoisDuCra(vise);
    setMois(vise);
    window.location.replace('#/activite/compte-rendu');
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
  // Décision 35 : les jours posés en congé ET travaillés, à trancher.
  const conflits = useMemo(() => congesTravailles(faits), [faits]);
  const aTrancher = useMemo(() => new Set<string>(conflits.map((c) => c.date)), [conflits]);
  const chiffres = useMemo(() => moisEnChiffres(faits, mois), [faits, mois]);
  /* Le mois en cours se dit en deux temps : ce que porte le planning, et ce
     qui en est déjà fait (lot 75, audit du 19/12). La règle des « faits » est
     celle de « Ton année » — jusqu'à aujourd'hui compris. */
  const jourDuMois = dateDuJour();
  const quandLeMois: QuandLeMois = mois < jourDuMois.slice(0, 7) ? 'passe' : mois > jourDuMois.slice(0, 7) ? 'avenir' : 'en_cours';
  const faitsDuMois = useMemo(
    () => (quandLeMois === 'en_cours' ? joursDuMoisJusquA(faits, mois, jourDuMois).travailles : null),
    [faits, mois, quandLeMois, jourDuMois]
  );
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
  /* `#/activite/conges` (« + Nouveau › Congés ») met le pinceau « Congé » en
     main et descend au plan de charge (décision 37) : un clic pose un jour,
     un glissé une plage. Le geste attend que la grille soit À L'ÉCRAN : venu
     d'un autre onglet, elle n'existe pas encore quand l'adresse change. */
  useEffect(() => {
    if (!versConges || section !== 'charge') return;
    setPinceau({ type: 'conge' });
    const carte = document.getElementById(ID_CARTE_PLANNING);
    carte?.scrollIntoView?.({ block: 'start' });
    // Le focus suit le regard : au clavier, la page descendrait sans que la
    // tabulation reparte de là.
    carte?.focus({ preventScroll: true });
    setVersConges(false);
  }, [versConges, section]);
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
      {/* L'Analyse commence par son premier chiffre : l'accueil le repoussait à
          mi-écran au téléphone (planche `analyse-propositions.html`). */}
      {section === 'analyse' ? <h1 className={styles.horsEcran}>{TITRES.analyse.titre}</h1> : (
      <Greet
        {...TITRES[section]}
        {...(section === 'missions'
          ? { titre: titreDuCarnet(finDeVisibilite(faits.missions, dateDuJour()), dateDuJour()) }
          : {})}
        {...(section === 'cloture' ? { titre: `Clôturer ${moisLong(mois)}` } : {})}
        {...(section === 'charge' ? { repere: <ResumeDuMois chiffres={chiffres} quand={quandLeMois} faitsALaDate={faitsDuMois} /> } : {})}
        actions={(
          <>
            {/* Contour et non vert plein : « + Nouveau », dans la barre du
                haut, est déjà l'action pleine de l'écran (une seule par écran). */}
            {section === 'charge' && (
              <button type="button" className={styles.actionPilule}
                onClick={() => changerDeSection('cloture')}>
                Clôturer {moisLong(mois)}
              </button>
            )}
            {section === 'cloture' && (
              <button type="button" className={styles.actionPilule}
                onClick={() => changerDeSection('charge')}>
                Retour au planning
              </button>
            )}
            {section === 'missions' && etat.missions.length > 0 && (
              <button type="button" className={styles.actionPilule}
                onClick={() => setPanneau({ type: 'mission', id: null })}>
                <span aria-hidden="true">+</span>Ajouter une mission
              </button>
            )}
            {/* L'Analyse n'a plus de commande dans l'en-tête : son année est
                en tête du bénéfice, la seule carte qu'elle gouverne
                (maquette v2, « une seule commande »). */}
          </>
        )}
      />
      )}

      <div className={styles.sections}>
        {/* La clôture n'est pas un cinquième onglet : les quatre sont ceux de la
            maquette `activite.html`. Elle s'ouvre par son geste, depuis le planning,
            et se quitte par « Planning ». */}
        {section !== 'cloture' && (
          <Onglets
            idGroupe={idGroupe}
            onglets={sections(etat.missions.length)}
            actif={section}
            onChange={changerDeSection}
            libelle="Sections de l’écran Activité"
          />
        )}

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
            * plan de charge, puis chiffres et compte rendu.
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

              <section id={ID_CARTE_PLANNING} tabIndex={-1} className={styles.carte}
                aria-labelledby={`${idGroupe}-calendrier`}>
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
                    {/* Une seule bulle pour lire ET saisir la grille (lot 76,
                        audit du 19/12 : six « i » sur la seule vue semaine) :
                        celle du pinceau, à côté de ses puces, y est entrée
                        mot pour mot. */}
                    <Info libelle="Comment lire et remplir la grille">
                      Chaque journée porte deux créneaux. Ceux dont la position a été
                      saisie disent le matin ou l’après-midi&nbsp;; les autres — toute
                      journée d’avant cette version — sont RÉPARTIS pour pouvoir être
                      dessinés, et n’affichent donc pas de lieu. Sans pinceau, un
                      clic ouvre le détail de la moitié visée. Avec un pinceau,
                      choisis ce que tu poses, puis touche un jour&nbsp;: il le
                      reçoit, même un samedi ou un férié. Glisse pour une plage — au
                      téléphone, appuie un instant avant de glisser, pour ne pas
                      confondre avec le défilement&nbsp;; Maj + clic pose du dernier
                      jour touché à celui-ci. Une plage saute les week-ends, les
                      fériés et les congés déjà posés. Au clavier&nbsp;: flèches,
                      Maj + flèches pour étendre, Entrée pour poser. Le double-clic
                      (au téléphone, l’appui long sans glisser) ouvre le détail
                      d’une demi-journée. «&nbsp;Effacer&nbsp;» rend les journées au
                      rythme — ramener une journée à ce que le rythme prévoit efface
                      la correction au lieu d’en poser une&nbsp;; un congé se retire
                      avec «&nbsp;Libre&nbsp;». Les jours fériés sont teintés et
                      nommés&nbsp;: le rythme ne les remplit pas, mais tu peux y
                      poser une astreinte.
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

                <CongesATrancher conflits={conflits} />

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
                        aTrancher={aTrancher}
                      />
                    </Suspense>
                  )
                  : (
                    <VueSemaine
                      planning={semaine}
                      aujourdhui={dateDuJour()}
                      onBasculer={ouvrirEditeur}
                      apercu={geste.apercu}
                      aTrancher={aTrancher}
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
                * LA CARTE « CONGÉS » EST RETIRÉE (décision 37, propriétaire,
                * 19/12 : « ça sert à rien, je peux les mettre en un clic
                * au-dessus »). Le pinceau « Congé » pose un jour d'un clic, une
                * plage d'un glissé — week-ends, fériés et congés déjà posés
                * sautés —, et « + Nouveau › Congés » le met en main. La règle
                * de l'occupation qu'elle portait est dans « Le mois en
                * chiffres ».
                */}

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
                    {' '}Un jour posé en congé sort du dénominateur&nbsp;: le même
                    travail sur moins de jours disponibles fait monter
                    l’occupation, ce qui est le sens de la mesure. Un congé posé
                    un jour férié ou un week-end n’est pas consommé, et n’est donc
                    pas compté.
                  </Info>
                </h2>

                <MoisEnChiffres chiffres={chiffres} mois={moisLong(mois)} />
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

        {/* La clôture est un constat dérivé : son morceau n'arrive qu'à
            l'ouverture de l'onglet. Les gestes mènent aux écrans qui les font. */}
        <PanneauOnglet idGroupe={idGroupe} id="cloture" actif={section === 'cloture'}>
          {section === 'cloture' && (
            <Suspense fallback={<EnAttenteDeFormulaire />}>
              <ClotureDuMois
                mois={mois}
                onAller={(cible) => {
                  if (cible === 'compte-rendu') naviguerVers('activite', 'compte-rendu');
                  else naviguerVers(cible === 'factures' ? 'factures' : 'obligations');
                }}
              />
            </Suspense>
          )}
        </PanneauOnglet>

        {/* L'atelier n'est MONTÉ qu'une fois ouvert : il parcourt les douze mois
            de l'année pour proposer ceux qui portent des journées, et ce
            parcours n'a pas à se faire tant que personne ne le demande. */}
        {craOuvert && (
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <GenerateurCra key={moisDuCra ?? ''} ouvert annee={moisDuCra === null ? annee : Number(moisDuCra.slice(0, 4))} moisVise={moisDuCra}
              onFermer={() => { setCraOuvert(false); setMoisDuCra(null); }} />
          </Suspense>
        )}

        {/*
          * L'ANALYSE A SON ONGLET (lot 51), ET SON MORCEAU (lot 50).
          *
          * « Ce que tu gagnes vraiment » : le bénéfice net après impôt et ce
          * qui l'explique, d'après la maquette `direction/analyse.html`. Le
          * chiffre d'affaires facturé, le résultat projeté et le tarif
          * effectif qui vivaient ici sont partis avec la version 2 (décision
          * 27) ; la dépendance client et ce que chaque mission rapporte sont
          * dans ses cartes du bas.
          */}
        <PanneauOnglet idGroupe={idGroupe} id="analyse" actif={section === 'analyse'}>
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <OngletAnalyse mois={mois} />
          </Suspense>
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
 *
 * Et il suit le TEMPS (lot 75, audit du 19/12) : le planning d'un mois en
 * cours porte aussi ses journées à venir. « 15,5 j travaillés » le 15 décembre
 * en annonçait 6,5 qui n'avaient pas eu lieu ; le mois en cours dit « au
 * planning, dont … faits », un mois à venir « au planning », un mois passé
 * « travaillés ».
 */
type QuandLeMois = 'passe' | 'en_cours' | 'avenir';

function ResumeDuMois({ chiffres, quand, faitsALaDate }: {
  readonly chiffres: ChiffresDuMois;
  readonly quand: QuandLeMois;
  /** Les journées du planning jusqu'à aujourd'hui compris ; `null` hors du mois en cours. */
  readonly faitsALaDate: number | null;
}) {
  const jours = <strong>{formaterJours(chiffres.joursTravailles)} j</strong>;
  return (
    <>
      {chiffres.source !== 'planning' ? <>{jours} équivalent-jours</>
        : quand === 'passe' ? <>{jours} travaillés</>
          : quand === 'avenir' || faitsALaDate === null ? <>{jours} au planning</>
            : <>{jours} au planning, dont <strong>{formaterJours(faitsALaDate)}</strong> faits</>}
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
