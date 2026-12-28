import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { adresseCourante, sousRouteSiEcran, composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import type { Faits } from '../../state/schema';
import { type ARegler, type GroupeARegler, aRegler } from '../../state/selecteurs.aRegler';
import { finAcreDe } from '../../state/selecteurs.reglages';
import { debutTvaDuDe, moisCourant, dateDuJour, vlAu } from '../../state/selecteurs';
import { emetteurDe, numeroSuivant } from '../../state/selecteurs.facture';
import { foyerDe } from '../../state/selecteurs.foyer';
import { champsDuFoyerManquants } from '../../domain/calculs/provisionImpotRevenu';
import { type Session, type StockageLocal, lireSession } from '../../infra/session';
import { lireBase } from '../../infra/synchro.appareil';
import { dateLongue, eur, formaterJours, moisLong } from '../format';
import { Greet } from '../components/Greet';
import { Montant } from '../components/Montant';
import { FAMILLES, familleSynchro, quandSynchro, useEtatSynchro } from '../synchro.affichage';
import { type Theme, themesDisponibles } from '../theme';
import { useTheme } from '../useTheme';
import { useRoute } from '../useRoute';
import { useEtroit } from '../useTelephone';
import { Lignes, SousTitre, TitreSection } from './Config.ligne';
import styles from './Config.module.css';

/**
 * Écran Réglages (planche `docs/design/direction/reglages.html`, validée le
 * 22/12) — dix sections, et « À régler » en tête tant qu'il reste quelque chose.
 * Le fichier garde son nom d'avant le lot 51, comme ses sections.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI LES SECTIONS SONT DANS D'AUTRES FICHIERS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Config était à 39,05 / 40 Ko avant que la liste des sections n'arrive. Le
 * plafond ne se relève pas : chaque section part dans son module, chargé quand
 * on l'ouvre. Ici ne restent que la liste, ses résumés et « À régler ».
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AU TÉLÉPHONE, UNE CHOSE À LA FOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La liste restait au-dessus du formulaire : la section commençait à 712 px,
 * sous neuf entrées, et toucher une entrée semblait ne rien faire. La liste est
 * maintenant une page, la section une autre, et « ‹ Réglages » en revient.
 */
type Section = 'identite' | 'regime' | 'tva' | 'factures' | 'foyer' | 'per' | 'objectifs' | 'tresorerie'
  | 'compte' | 'donnees' | 'affichage';
type Vue = Section | 'regler' | 'liste';

const Identite = composantALaDemande(() => import('./Config.identite').then((m) => m.Identite), false);
const Regime = composantALaDemande(() => import('./Config.regime').then((m) => m.Regime), false);
const Tva = composantALaDemande(() => import('./Config.tva').then((m) => m.Tva), false);
const Factures = composantALaDemande(() => import('./Config.facturation').then((m) => m.Factures), false);
const Foyer = composantALaDemande(() => import('./Config.foyer').then((m) => m.Foyer), false);
const Per = composantALaDemande(() => import('./Config.per').then((m) => m.Per), false);
const Objectifs = composantALaDemande(() => import('./Config.objectifs').then((m) => m.Objectifs), false);
const Tresorerie = composantALaDemande(() => import('./Config.reserve').then((m) => m.Tresorerie), false);
const Compte = composantALaDemande(() => import('./Compte').then((m) => m.Compte), false);
const Donnees = composantALaDemande(() => import('./Config.donnees').then((m) => m.Donnees), false);
const Affichage = composantALaDemande(() => import('./Config.affichage').then((m) => m.Affichage), false);

const SECTIONS = {
  identite: { titre: 'Identité', groupe: 'Ton entreprise', Vue: Identite },
  regime: { titre: 'Régime et cotisations', groupe: 'Ton entreprise', Vue: Regime },
  tva: { titre: 'TVA', groupe: 'Ton entreprise', Vue: Tva },
  factures: { titre: 'Factures', groupe: 'Ton entreprise', Vue: Factures },
  foyer: { titre: 'Foyer fiscal', groupe: 'Tes calculs', Vue: Foyer },
  per: { titre: 'PER, épargne retraite', groupe: 'Tes calculs', Vue: Per },
  objectifs: { titre: 'Objectifs de l’année', groupe: 'Tes calculs', Vue: Objectifs },
  tresorerie: { titre: 'Trésorerie', groupe: 'Tes calculs', Vue: Tresorerie },
  compte: { titre: 'Compte et synchronisation', groupe: 'L’application', Vue: Compte },
  donnees: { titre: 'Données et export', groupe: 'L’application', Vue: Donnees },
  affichage: { titre: 'Affichage', groupe: 'L’application', Vue: Affichage }
} as const satisfies Record<Section, unknown>;
const ORDRE = Object.keys(SECTIONS) as readonly Section[];
const GROUPES = ['Ton entreprise', 'Tes calculs', 'L’application'] as const;

/**
 * Les adresses d'avant (lots 9 à 90) : favoris, liens d'autres écrans. Chacune
 * ouvre la section qui porte aujourd'hui ce qu'on y venait régler — et la ligne,
 * quand le lien n'en visait qu'une (le barème à vérifier, la plateforme).
 */
const ANCIENNES: Readonly<Record<string, readonly [Section, string]>> = {
  profil: ['identite', ''],
  fiscal: ['regime', 'periodes'],
  impot: ['foyer', ''],
  activite: ['objectifs', 'repos'],
  reserve: ['tresorerie', ''],
  facturation: ['factures', 'plateforme']
};

/** Ce que désigne une adresse. Une section inconnue vaut une adresse sans section. */
function lireAdresse(sousRoute: string, ligne: string): { readonly vue: Vue | null; readonly ligne: string } {
  const ancienne = ANCIENNES[sousRoute];
  if (ancienne !== undefined) return { vue: ancienne[0], ligne: ligne === '' ? ancienne[1] : ligne };
  if (sousRoute === 'regler' || sousRoute in SECTIONS) return { vue: sousRoute as Vue, ligne };
  return { vue: null, ligne: '' };
}

export function Config() {
  const faits = useFaits((e) => e.faits);
  const telephone = useEtroit('reglages');
  /**
   * La section ouverte vit dans l'adresse : `#/reglages/compte` ouvre le compte,
   * c'est la destination de la pastille Cloud de la barre du haut, qui annonce
   * une session expirée. Un troisième segment ouvre une ligne :
   * `#/reglages/identite/siret`, pour que « Corriger » mène au champ et non à
   * la page qui le contient.
   *
   * L'état local suit l'adresse, et non l'inverse : `hashchange` arrive après
   * le clic, et la section ne doit pas attendre l'événement pour s'afficher.
   * Monté seul (les tests), l'écran ne lit pas l'adresse d'un autre écran.
   */
  const { ecran, sousRoute, naviguerVers } = useRoute();
  const routeIci = ecran.id === 'reglages' ? sousRoute : '';
  const ligneIci = ecran.id === 'reglages' ? window.location.hash.split('/')[3] ?? '' : '';
  const synchro = useEtatSynchro();
  const session = sessionIci();
  const reste = aRegler(faits, session !== null);

  /* Sans section : la liste au téléphone, ce qui reste à régler au bureau. Fixé
     à l'arrivée et non à chaque rendu : effacer son SIRET pour le retaper
     ferait surgir « À régler » à la place du champ, sous les doigts. */
  const arriver = (): { readonly vue: Vue; readonly ligne: string } => {
    const { vue, ligne } = lireAdresse(routeIci, ligneIci);
    return { vue: vue ?? (telephone ? 'liste' : reste.length > 0 ? 'regler' : 'identite'), ligne };
  };
  const [ici, setIci] = useState(arriver);
  const premiere = useRef(true);
  useEffect(() => {
    if (premiere.current) { premiere.current = false; return; }
    setIci(arriver());
    if (telephone) document.scrollingElement?.scrollTo?.({ top: 0 });
    // L'adresse et la largeur décident ; les faits, non (voir plus haut).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeIci, ligneIci, telephone]);

  function ouvrir(vue: Vue, ligne = ''): void {
    setIci({ vue, ligne });
    naviguerVers('reglages', vue === 'liste' ? '' : ligne === '' ? vue : `${vue}/${ligne}`);
  }

  const { vue, ligne } = ici;
  const [theme] = useTheme();
  const resumes = resumesDesSections(faits, synchroDite(synchro, session), theme);
  const liste = (
    <Liste vue={vue} telephone={telephone} reste={reste} resumes={resumes} onOuvrir={ouvrir} />
  );
  if (vue === 'liste') {
    return <><Greet titre="Réglages" />{liste}</>;
  }

  const titre = vue === 'regler' ? 'À régler' : SECTIONS[vue].titre;
  const VueSection = vue === 'regler' ? null : SECTIONS[vue].Vue;
  const panneau = (
    <div className={styles.panneau} data-section={vue} role="region" aria-label={titre}>
      {/* Une section n'est montée qu'à son ouverture : reprendre une session ou
          lire un barème n'a pas à se produire chaque fois qu'on vient régler
          son profil. La clé la remonte quand l'adresse vise une autre ligne. */}
      {/* Le compte est fait de plusieurs cartes : son titre les coiffe toutes. */}
      {vue === 'compte' && <TitreSection titre={titre} />}
      <Suspense fallback={<p role="status" className={styles.aide}>Chargement…</p>}>
        <Lignes key={`${vue}/${ligne}`} initiale={ligne}>
          {VueSection === null
            ? <ResteARegler reste={reste} onOuvrir={ouvrir} />
            : <VueSection />}
        </Lignes>
      </Suspense>
    </div>
  );

  return telephone
    ? (
      <>
        <button type="button" className={styles.retour} onClick={() => ouvrir('liste')}>‹ Réglages</button>
        {/* Le titre se lit dans la carte, avec son « i » ; l'écrire deux fois
            de suite coûtait 44 px. Le `h1` reste pour le lecteur d'écran. */}
        <div className={styles.invisible}><Greet titre={titre} /></div>
        {panneau}
      </>
    )
    : (
      <>
        <Greet titre="Réglages" />
        <div className={styles.mise}>{liste}{panneau}</div>
      </>
    );
}

/** La liste des sections, chacune avec ce qui y est réglé et ce qui y manque. */
function Liste(
  { vue, telephone, reste, resumes, onOuvrir }: {
    readonly vue: Vue;
    readonly telephone: boolean;
    readonly reste: readonly ARegler[];
    readonly resumes: Readonly<Record<Section, ReactNode>>;
    readonly onOuvrir: (vue: Vue) => void;
  }
) {
  const entree = (cible: Vue, titre: string, resume: ReactNode, nombre: number) => (
    <button key={cible} type="button" className={styles.entree} data-entree={cible}
      aria-current={!telephone && cible === vue ? 'page' : undefined} onClick={() => onOuvrir(cible)}>
      <span className={styles.entreeTexte}>
        <span className={styles.entreeTitre}>{titre}</span>
        <span className={styles.entreeSousTitre}>{resume}</span>
      </span>
      {nombre > 0 && (
        <span className={styles.compteur}>{nombre}<span className={styles.invisible}> à régler</span></span>
      )}
      {telephone && <span className={styles.chevron} aria-hidden="true">›</span>}
    </button>
  );
  return (
    <nav aria-label="Sections des réglages" className={styles.liste}>
      {reste.length > 0 && <div className={styles.groupe}>{entree('regler', 'À régler', resumeARegler(reste), reste.length)}</div>}
      {GROUPES.map((g) => (
        <div key={g} className={styles.groupe} role="group" aria-label={g}>
          <p className={styles.nomGroupe} aria-hidden="true">{g}</p>
          <div className={styles.entrees}>
            {ORDRE.filter((s) => SECTIONS[s].groupe === g).map((s) => entree(
              s, SECTIONS[s].titre, resumes[s], reste.filter((r) => r.section === s).length
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

const NOMS_GROUPES: readonly (readonly [GroupeARegler, string])[] = [
  ['souci', 'Un souci'], ['completer', 'À compléter'], ['conseil', 'Conseillé']
];

function resumeARegler(reste: readonly ARegler[]): string {
  const n = (g: GroupeARegler) => reste.filter((r) => r.groupe === g).length;
  const dit = (k: number, un: string, plusieurs: string) => (k === 0 ? null : `${k} ${k > 1 ? plusieurs : un}`);
  return [
    dit(n('souci'), 'souci', 'soucis'), dit(n('completer'), 'à compléter', 'à compléter'),
    dit(n('conseil'), 'conseil', 'conseils')
  ].filter((x) => x !== null).join(', ');
}

/** « À régler » : le plus grave d'abord, et chaque ligne ouvre son champ. */
function ResteARegler(
  { reste, onOuvrir }: { readonly reste: readonly ARegler[]; readonly onOuvrir: (vue: Vue, ligne: string) => void }
) {
  return (
    <section className={styles.carte}>
      <TitreSection titre="À régler" />
      {reste.length === 0 && <p className={styles.aide}>Tout est réglé.</p>}
      {NOMS_GROUPES.map(([groupe, nom]) => {
        const lignes = reste.filter((r) => r.groupe === groupe);
        return lignes.length > 0 && (
          <div key={groupe}>
            <SousTitre>{nom}</SousTitre>
            <ul className={styles.aRegler}>
              {lignes.map((r) => (
                <li key={`${r.section}/${r.titre}`}>
                  <button type="button" onClick={() => onOuvrir(r.section, r.ligne)}>
                    <span className={styles.entreeTexte}>
                      <b>{r.titre}</b>
                      <small className={groupe === 'souci' ? styles.grave : undefined}>{r.raison}</small>
                    </span>
                    <span className={styles.geste}>{r.geste}</span>
                    <span className={styles.chevron} aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/**
 * Ce que chaque section dit d'elle-même dans la liste. Dérivé des faits à
 * chaque rendu, jamais stocké : un résumé écrit d'avance finit par mentir.
 */
function resumesDesSections(faits: Faits, compte: string, theme: Theme): Readonly<Record<Section, ReactNode>> {
  const e = faits.entreprise;
  const m = moisCourant();
  // La FIN de l'ACRE, pas la case : elle restait cochée, et la liste
  // l'annonçait encore neuf mois après le dernier mois exonéré.
  const fin = finAcreDe(faits);
  const acreEnCours = fin !== null && fin.statut !== 'refuse' && fin.valeur >= m;
  const { enFranchise } = emetteurDe(faits);
  const due = debutTvaDuDe(faits);
  const suite = numeroSuivant(faits, { emiseLe: dateDuJour() });
  const foyer = foyerDe(faits, Number(m.slice(0, 4)));
  const manquants = champsDuFoyerManquants(foyer).length;
  const parts = foyer.partsFiscales;
  return {
    identite: e.nom.trim() === '' ? 'Nom, SIRET, adresse' : e.nom,
    regime: [
      e.typeActivite === 'BNC' ? 'Micro-BNC' : 'Micro-BIC',
      e.typeActivite === 'BNC' && e.caisseRetraite === 'cipav' ? 'Cipav' : null,
      acreEnCours ? 'ACRE' : null,
      e.urssafPeriodicite === 'mensuel' ? 'déclaré chaque mois' : 'déclaré chaque trimestre'
    ].filter((x) => x !== null).join(', '),
    tva: enFranchise ? 'Franchise en base'
      : due !== null && (e.tvaDepuis === null || e.tvaDepuis >= due.mois) ? `Facturée depuis le ${dateLongue(due.le)}`
        : `Facturée depuis ${moisLong(e.tvaDepuis ?? m).toLowerCase()}`,
    factures: e.emissionFactures === 'externe' ? 'Émises avec un autre logiciel'
      : suite.statut === 'refuse' ? 'Numérotation à vérifier' : `Prochaine\u00a0: ${suite.valeur}`,
    foyer: manquants > 0
      ? (vlAu(faits, m) ? 'Facultatif, pour le comparateur' : `${manquants} à compléter`)
      : `${String(parts).replace('.', ',')} part${(parts ?? 0) >= 2 ? 's' : ''}, ${foyer.impositionCommune === true ? 'en couple' : 'seul·e'}`,
    per: faits.plafondsPer?.some((p) => p.annee === Number(m.slice(0, 4)) && p.deLAnnee !== null) === true ? 'Plafond recopié de ton avis' : 'Le plafond de ton avis d’impôt',
    objectifs: <>
      {faits.objectifCaAnnuel === null ? '' : <><Montant>{eur(faits.objectifCaAnnuel)}</Montant> de CA, </>}
      {formaterJours(faits.joursDeReposParAn)} jours de repos
    </>,
    tresorerie: <><Montant>{eur(faits.reserve)}</Montant> de sécurité</>,
    compte,
    donnees: 'Livre CSV, sauvegarde, restauration',
    affichage: `Thème ${themesDisponibles.find((t) => t.id === theme)?.libelle ?? ''}`
  };
}

function stockage(): StockageLocal | null {
  try { return window.localStorage; } catch { return null; }
}
function sessionIci(): Session | null {
  const s = stockage();
  return s === null ? null : lireSession(s);
}
/** L'état du compte, dans les mêmes mots que l'écran Compte. */
function synchroDite(synchro: ReturnType<typeof useEtatSynchro>, session: Session | null): string {
  if (synchro.phase === 'reconnecter') return 'Reconnecte-toi';
  if (session === null) return 'Pas encore relié';
  const s = stockage();
  const base = s === null ? null : lireBase(s, session.utilisateurId);
  if (base === null) return 'Relié, pas encore synchronisé';
  const famille = familleSynchro(synchro.phase);
  if (famille !== 'a-jour') return `Synchronisation\u00a0: ${FAMILLES[famille].pastille}`;
  return `Synchronisé ${quandSynchro(synchro.phase === 'a-jour' ? synchro.le : base.le).court}`;
}

/* Un lien direct vers une section la télécharge avec l'écran, sans attendre
   son premier rendu : les deux allers-retours se suivaient (lot 14). */
const routeConfig = sousRouteSiEcran('reglages', adresseCourante());
if (routeConfig !== null) {
  const { vue } = lireAdresse(routeConfig, '');
  if (vue !== null && vue !== 'regler' && vue !== 'liste') SECTIONS[vue].Vue.lancer();
}
