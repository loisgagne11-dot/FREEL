import { type ReactNode, Suspense, lazy, useCallback, useEffect, useId, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { moisCourant } from '../../state/selecteurs';
import type { DateISO, Mois } from '../../domain/types';
import { Greet } from '../components/Greet';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { Sheet } from '../components/Sheet';
import styles from './Activite.module.css';
import dessin from './Activite.planning.module.css';
import { type Demande, OngletPlanning, type Vue } from './Activite.planning';
import { useRoute } from '../useRoute';
import { moisDeLaClotureVisee, moisDuCompteRenduVise, moisDuPlanningVise, viseUnPlanning } from '../adressePlanning';
import { useTelephone } from '../useTelephone';
import type { VueDesMissions } from './Activite.missions';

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
 * Le compte rendu d'activité, venu des Outils (lot 51) : il découle du planning
 * qu'on regarde ici. Il arrive avec son onglet, document compris.
 */
const OngletComptesRendus = composantALaDemande(() => import('./Activite.compteRendu')
  .then((m) => m.OngletComptesRendus), true);

/** « Prévu et payé », les courbes de l'URSSAF et de l'impôt (décision 74) : une page, pas un cinquième onglet. */
const PageEcarts = composantALaDemande(() => import('./Activite.ecarts').then((m) => m.PageEcarts));
const viseLesEcarts = (sousRoute: string): boolean => /^ecarts(?:-|$)/u.test(sousRoute);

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
 * pouvaient pas désigner l'onglet où elles mènent. `nouvelle-mission`,
 * `conges` et `cloture` sont des GESTES, pas des onglets : ils ouvrent un
 * panneau, préparent la pose des congés ou descendent à « Pour boucler le
 * mois », puis l'adresse redevient celle de l'onglet — un rechargement ne doit
 * pas rouvrir un formulaire qu'on a fermé.
 */
export function sectionDeLaRoute(sousRoute: string): Section {
  if (sousRoute.startsWith(PREFIXE_MISSION) || sousRoute.startsWith(PREFIXE_FICHE)) return 'missions';
  // Venu des courbes, « ‹ Analyse » retrouve son onglet sans passer par le planning.
  if (viseLesEcarts(sousRoute)) return 'analyse';
  if (moisDuCompteRenduVise(sousRoute) !== null) return 'compte-rendu';
  switch (sousRoute) {
    case 'missions':
    case 'nouvelle-mission': return 'missions';
    case 'compte-rendu': return 'compte-rendu';
    case 'analyse': return 'analyse';
    default: return 'charge';
  }
}

/**
 * `#/activite/mission-<id>` : un GESTE, comme `nouvelle-mission` — il ouvre la
 * mission, puis l'adresse redevient celle de l'onglet. C'est là que mène
 * « Préparer la suite » d'une fin annoncée (lot 48) : prolonger la fin, dire
 * la reconduction ou arrêter la mission se font dans son formulaire, et y
 * déposer l'utilisateur sur la liste lui ferait chercher la ligne.
 */
export const PREFIXE_MISSION = 'mission-';

/** `#/activite/missions-<id>` : la fiche ouverte est dans l'adresse, « retour » la referme. */
const PREFIXE_FICHE = 'missions-';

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

/**
 * Le titre de l'écran suit l'onglet : il dit ce qu'on regarde. Le « i » porte
 * ce que trois bulles se partageaient sur la page (lire la grille, la remplir,
 * ce que mesurent les nombres) : une seule, à côté du titre.
 */
const PLANNING = {
  titre: 'Ton planning',
  aide: (
    <>
      Où tu travailles, jour par jour : tes comptes rendus et tes factures en partent. Plein, c’est fait ; hachuré,
      c’est prévu.{' '}
      <b>Choisir des jours :</b> touche-les un par un, glisse sur une période, ou Maj + clic jusqu’au dernier. Au
      téléphone, appuie un instant avant de glisser. Au clavier : flèches, Maj + flèches, Entrée, Échap. Une période
      laisse de côté les week-ends, les fériés et les congés ; touche-les un par un pour y poser une astreinte.{' '}
      <b>« Remettre comme prévu »</b> retire ta correction : la journée reprend le rythme de la mission.{' '}
      <b>Les nombres :</b> le CA est celui que produit le travail du mois, pas ce qui est rentré sur le compte. Un jour
      de congé sort des jours à travailler, donc l’occupation monte à travail égal. Le télétravail ne compte que les
      jours dont le lieu est dit.
    </>
  )
};
const TITRES: Readonly<Record<Section, { readonly titre: string; readonly sousTitre?: string; readonly aide?: ReactNode }>> = {
  charge: PLANNING,
  missions: {
    titre: 'Tes missions',
    aide: 'Ce qui est signé, ce qui reste à produire, et quand ton planning se vide. Plein : des jours sont posés. Hachuré : la mission court, rien n’est encore posé. Un prospect ne compte dans aucun total.'
  },
  'compte-rendu': {
    titre: 'Tes comptes rendus',
    aide: 'Le document que tu remets à ton client, tiré du planning : les jours ne se ressaisissent pas, et corriger une journée au planning le met à jour. Un par client, sans montants : c’est lui qui le signe.'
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
  const missions = useFaits((e) => e.faits.missions);

  const { ecran, sousRoute, naviguerVers } = useRoute();
  // Monté seul (les tests), l'écran ne lit pas l'adresse d'un autre écran.
  const routeIci = ecran.id === 'activite' ? sousRoute : '';
  /* L'état local suit l'adresse, et non l'inverse : `hashchange` arrive après
     le clic, et l'onglet ne doit pas attendre l'événement pour s'afficher. */
  const [section, setSection] = useState<Section>(() => sectionDeLaRoute(routeIci));
  /*
   * `#/activite/compte-rendu` ouvre l'onglet ET le document — quand on y vient
   * d'ailleurs. Au téléphone, l'onglet montre d'abord la liste des mois :
   * « Télécharger le CRA », qui y déposerait sans rien ouvrir, ne ferait pas
   * gagner le second geste, il le déplacerait. Le clic sur l'onglet, lui, a déjà
   * changé la section quand l'adresse arrive : c'est à cela qu'on le reconnaît.
   */
  const [cra, setCra] = useState<{ readonly mois: Mois | null; readonly ouvrir: boolean }>(
    () => ({ mois: moisDuCompteRenduVise(routeIci), ouvrir: sectionDeLaRoute(routeIci) === 'compte-rendu' })
  );
  useEffect(() => {
    const cible = sectionDeLaRoute(routeIci);
    if (cible === 'compte-rendu' && section !== 'compte-rendu') setCra({ mois: moisDuCompteRenduVise(routeIci), ouvrir: true });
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
    if (cible === 'compte-rendu') setCra({ mois: null, ouvrir: false });
    setSection(cible);
    naviguerVers('activite', cible === 'charge' ? '' : cible);
  }

  /** Ce qu'on vient faire au planning : voir `Demande`. */
  const [demande, setDemande] = useState<Demande | null>(null);
  const demandeLue = useCallback(() => setDemande(null), []);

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
      setDemande({ type: 'conges' });
      window.location.replace('#/activite');
    } else if (routeIci === 'cloture') {
      setDemande({ type: 'cloture' });
      window.location.replace('#/activite');
    }
  }, [routeIci]);

  const telephone = useTelephone();
  const [vueMissions, setVueMissions] = useState<VueDesMissions>('liste');
  const ficheOuverte = routeIci.startsWith(PREFIXE_FICHE) ? decoder(routeIci.slice(PREFIXE_FICHE.length)) : '';

  const [moisLocal, setMoisLocal] = useState<Mois>(() => moisDuPlanningVise(routeIci) ?? moisCourant());
  const mois = moisChoisi ?? moisLocal;
  const setMois = onMois ?? setMoisLocal;
  const idGroupe = useId();

  /*
   * L'écran s'ouvre sur le MOIS (décision 58).
   *
   * Il ouvrait sur la semaine parce que c'est là qu'on corrigeait. Depuis que
   * les jours se choisissent d'abord, le mois corrige aussi bien, et il répond
   * seul aux deux questions qu'on vient poser : ce qui est fait, ce qu'il reste
   * à boucler.
   */
  const [vue, setVue] = useState<Vue>('mois');

  /* `#/activite/planning-<AAAA-MM>` (voir `adressePlanning`) : un GESTE, comme
     `mission-<id>` — il ouvre le planning sur ce mois, en vue mois, puis
     l'adresse redevient celle de l'onglet. Le mois visé est celui de
     l'APPLICATION : la grille, les nombres et le compte rendu le lisent tous. */
  useEffect(() => {
    if (!viseUnPlanning(routeIci)) return;
    const vise = moisDuPlanningVise(routeIci);
    if (vise !== null) {
      setMois(vise);
      setVue('mois');
      /* En haut de la page : venue d'une ligne au bas des factures, la sonde
         arrivait au milieu de la grille, son mois et ses flèches hors de vue
         sous la barre du haut — et c'est le mois qu'on vient vérifier. */
      document.scrollingElement?.scrollTo?.({ top: 0 });
    }
    window.location.replace('#/activite');
  }, [routeIci, setMois]);
  /* `#/activite/cloture-<AAAA-MM>` (lot 74) : la carte du Pilote, du 1ᵉʳ au 5,
     vise la clôture du mois PRÉCÉDENT. Le mois se pose, la page descend à
     « Pour boucler le mois », puis l'adresse redevient celle de l'onglet. */
  useEffect(() => {
    const vise = moisDeLaClotureVisee(routeIci);
    if (vise === null) return;
    setMois(vise);
    setVue('mois');
    setDemande({ type: 'cloture' });
    window.location.replace('#/activite');
  }, [routeIci, setMois]);
  /* `#/activite/compte-rendu-<AAAA-MM>` : le Pilote nomme le mois sur son
     bouton, le document s'ouvre sur celui-là. Même geste que la clôture. */
  useEffect(() => {
    const vise = moisDuCompteRenduVise(routeIci);
    if (vise === null) return;
    setCra({ mois: vise, ouvrir: true });
    setMois(vise);
    window.location.replace('#/activite/compte-rendu');
  }, [routeIci, setMois]);
  /** « Préciser » d'un compte rendu : le planning de ce mois, ces jours déjà choisis. */
  function preciser(m: Mois, dates: readonly DateISO[]): void {
    setMois(m);
    setVue('mois');
    setDemande({ type: 'choisir', dates });
    changerDeSection('charge');
  }

  if (viseLesEcarts(routeIci)) return <Suspense fallback={<EnAttenteDeFormulaire />}><PageEcarts cible={routeIci} /></Suspense>;
  return (
    <>
      {/* L'Analyse commence par son premier chiffre : l'accueil le repoussait à
          mi-écran au téléphone (planche `analyse-propositions.html`). */}
      {section === 'analyse' ? <h1 className={styles.horsEcran}>{TITRES.analyse.titre}</h1> : (
      <div className={section === 'charge' || (section === 'missions' && telephone) ? dessin.tete : undefined}>
        <Greet
          {...TITRES[section]}
          {...(section === 'missions' && telephone ? { aide: undefined } : {})}
          actions={section === 'charge'
            ? (
              <div className={dessin.bascule} role="group" aria-label="Vue du planning">
                <button type="button" aria-pressed={vue === 'mois'} onClick={() => setVue('mois')}>Mois</button>
                <button type="button" aria-pressed={vue === 'semaine'} onClick={() => setVue('semaine')}>Semaine</button>
              </div>
            )
            : section === 'missions' && missions.length > 0 && (
              /* Contour et non vert plein : « + Nouveau », dans la barre du haut,
                 est déjà l'action pleine de l'écran (une seule par écran). */
              <>
                {telephone && ficheOuverte === '' && (
                  <div className={dessin.bascule} role="group" aria-label="Vue des missions">
                    <button type="button" aria-pressed={vueMissions === 'liste'} onClick={() => setVueMissions('liste')}>Liste</button>
                    <button type="button" aria-pressed={vueMissions === 'mois'} onClick={() => setVueMissions('mois')}>Par mois</button>
                  </div>
                )}
                <button type="button" className={telephone ? styles.actionRonde : styles.actionPilule} aria-label="Ajouter une mission"
                  onClick={() => setPanneau({ type: 'mission', id: null })}>
                  <span aria-hidden="true">+</span>{!telephone && 'Ajouter une mission'}
                </button>
              </>
            )}
        />
      </div>
      )}

      <div className={styles.sections}>
        <Onglets
          idGroupe={idGroupe}
          onglets={sections(missions.length)}
          actif={section}
          onChange={changerDeSection}
          libelle="Sections de l’écran Activité"
        />

        <PanneauOnglet idGroupe={idGroupe} id="charge" actif={section === 'charge'}>
          <OngletPlanning
            mois={mois} onMois={setMois} vue={vue} onVue={setVue}
            demande={demande} onDemandeLue={demandeLue}
            onCompteRendu={() => { changerDeSection('compte-rendu'); setCra({ mois, ouvrir: true }); }}
            onAller={naviguerVers}
          />
        </PanneauOnglet>

        <PanneauOnglet idGroupe={idGroupe} id="missions" actif={section === 'missions'}>
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            <OngletMissions
              choisie={ficheOuverte}
              vue={vueMissions}
              onChoisir={(id) => naviguerVers('activite', id === '' ? 'missions' : `${PREFIXE_FICHE}${encodeURIComponent(id)}`)}
              onOuvrirMission={(id, viser) => setPanneau({ type: 'mission', id, viser })}
            />
          </Suspense>
        </PanneauOnglet>

        <PanneauOnglet idGroupe={idGroupe} id="compte-rendu" actif={section === 'compte-rendu'}>
          <Suspense fallback={<EnAttenteDeFormulaire />}>
            {/* La clé remonte l'onglet quand un autre mois est visé : ce qu'on y
                avait choisi ne vaut plus. */}
            <OngletComptesRendus
              key={`${cra.mois ?? ''}${cra.ouvrir ? '!' : ''}`} annee={Number((cra.mois ?? mois).slice(0, 4))}
              moisVise={cra.mois} ouvrir={cra.ouvrir} onPreciser={preciser}
            />
          </Suspense>
        </PanneauOnglet>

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
            <FormulaireMission id={panneau.id} viser={panneau.viser} onFini={() => setPanneau({ type: 'ferme' })} />
          </Suspense>
        )}
      </Sheet>
    </>
  );
}

/** L'identifiant d'une mission dans `#/activite/mission-<id>`. */
const missionDeLaRoute = (sousRoute: string): string =>
  decodeURIComponent(sousRoute.slice(PREFIXE_MISSION.length));

/** Une adresse abîmée à la main ne désigne aucune fiche, et ne casse pas l'écran. */
function decoder(t: string): string {
  try { return decodeURIComponent(t); } catch { return ''; }
}

/** Ce qu'un panneau latéral affiche. `id` à `null` pour une création. */
type Panneau =
  | { readonly type: 'ferme' }
  | { readonly type: 'mission'; readonly id: string | null; readonly viser?: 'rythme' | undefined };
