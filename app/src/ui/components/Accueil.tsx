import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useFaits } from '../../state/store';
import { dossierVide } from '../../state/dossierVide';
import { dateDuJour } from '../../state/selecteurs';
import { Sheet } from './Sheet';
import { useRoute } from '../useRoute';
import type { CleEtape } from './Demarrage';
import styles from './Accueil.module.css';

/** Différé : il porte le client du compte, inutile à qui commence sans. */
const ConnexionAccueil = lazy(() => import('./Accueil.connexion').then((m) => ({ default: m.ConnexionAccueil })));

/** Le démarrage guidé, téléchargé à qui commence : les autres ne le verront jamais. */
const Demarrage = lazy(() => import('./Demarrage').then((m) => ({ default: m.Demarrage })));

/** `#/pilote/demarrage` l'ouvre au début, `#/pilote/demarrage-annee` sur une seule question. */
const GESTE = /^demarrage(?:-(entreprise|regime|mission|annee|foyer))?$/u;

/** FREEL a-t-il son projet ? Les deux valeurs s'écrivent à la publication, ensemble. */
const freelASonProjet = (): boolean =>
  Boolean(import.meta.env['VITE_SUPABASE_URL']) && Boolean(import.meta.env['VITE_SUPABASE_ANON_KEY']);

/**
 * L'accueil à la première ouverture.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE VOYAIT QUELQU'UN QUI OUVRAIT L'APPLICATION POUR LA PREMIÈRE FOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un Pilote à zéro : « 0 € encaissés », « rien à traiter », et aucune piste
 * pour en sortir. Les trois façons d'y mettre ses données existaient — la
 * reprise depuis le compte, la restauration d'une sauvegarde, la saisie du
 * profil — mais rangées au fond de Config, là où personne ne va avant d'avoir
 * compris l'outil.
 *
 * L'accueil les met devant, une fois, sans en imposer aucune.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * QUAND IL S'OUVRE — UNE DÉRIVATION, PAS UN DRAPEAU
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Quand le dossier est vide, une fois le chargement fini. Rien n'est stocké
 * dans les faits (invariant n°1) : « vide » se constate. La reprise depuis ce
 * navigateur, elle, est automatique — un dossier qui en vient n'est pas vide,
 * et ne voit donc jamais l'accueil.
 *
 * Seule l'envie de ne plus le voir se retient, dans le stockage du
 * navigateur, comme le thème : une préférence d'affichage, pas un fait. Elle
 * s'oublie dès que le dossier se remplit — si on repart de zéro plus tard,
 * l'accueil revient, et c'est précisément le moment où il sert.
 */

const CLE_ECARTE = 'freel.accueil.ecarte.v1';

function lireEcarte(): boolean {
  try { return window.localStorage.getItem(CLE_ECARTE) === 'oui'; } catch { return false; }
}

function ecrireEcarte(oui: boolean): void {
  try {
    if (oui) window.localStorage.setItem(CLE_ECARTE, 'oui');
    else window.localStorage.removeItem(CLE_ECARTE);
  } catch { /* stockage indisponible : l'accueil reviendra, sans dommage */ }
}

export function Accueil() {
  const faits = useFaits((e) => e.faits);
  const pret = useFaits((e) => e.chargement.phase === 'pret');
  const vide = dossierVide(faits);
  const [ecarte, setEcarte] = useState(lireEcarte);

  // Le dossier s'est rempli : l'envie de ne plus voir l'accueil s'oublie,
  // pour qu'il revienne si l'on repart un jour de zéro.
  useEffect(() => {
    if (!vide && ecarte) { ecrireEcarte(false); setEcarte(false); }
  }, [vide, ecarte]);

  /* Un geste, comme `#/pilote/encaissements` : l'adresse redevient celle du
     Pilote, et recharger la page ne rouvre rien. Il se tient ici et non dans le
     Pilote : l'étape 1 remplit le dossier, et l'accueil qui l'a ouvert se
     fermerait sous elle. */
  const { ecran, sousRoute } = useRoute();
  const geste = ecran.id === 'pilote' ? GESTE.exec(sousRoute) : null;
  const visee = (geste?.[1] ?? null) as CleEtape | null;
  const demande = geste !== null;
  const [demarrage, setDemarrage] = useState<{ readonly depuis: CleEtape | null } | null>(null);
  // Un dossier tenu sans démarrage n'a rien à reprendre : l'étape 4 y écrirait des totaux par-dessus ses factures.
  const permis = vide || faits.aRenseigner !== undefined;
  useEffect(() => {
    if (!demande || !pret) return;
    if (permis) setDemarrage({ depuis: visee });
    window.location.replace('#/pilote');
  }, [demande, pret, permis, visee]);

  const ecarter = useCallback((): void => {
    ecrireEcarte(true);
    setEcarte(true);
    setDemarrage(null);
  }, []);

  const [refusDemo, setRefusDemo] = useState<string | null>(null);
  const adopter = useFaits((e) => e.adopterFaitsDistants);
  async function voirLaDemonstration(): Promise<void> {
    setRefusDemo(null);
    try {
      const reponse = await fetch(`${import.meta.env.BASE_URL}jeu-de-demonstration.json`);
      if (!reponse.ok) throw new Error('indisponible');
      const brut: unknown = await reponse.json();
      // Recalé sur la date du jour, comme depuis Données : un jeu figé au
      // 10 juin montrerait en novembre quatre périodes « en retard ».
      const { recalerJeuBrut } = await import('../../state/demonstration.recalage');
      const refus = await adopter(recalerJeuBrut(brut, dateDuJour()));
      if (refus !== null) { setRefusDemo(refus); return; }
      ecarter();
    } catch {
      setRefusDemo('Le jeu de démonstration n’a pas pu être chargé. Vérifie ta connexion, puis réessaie.');
    }
  }

  if (!pret) return null;
  if (demarrage !== null) {
    return (
      <Suspense fallback={null}>
        <Demarrage depuis={demarrage.depuis} onFermer={ecarter} onDemonstration={() => void voirLaDemonstration()} refusDemo={refusDemo} />
      </Suspense>
    );
  }
  // Le compte se lit, ou une sauvegarde se choisit : l'accueil s'ouvrait
  // par-dessus l'écran où « Quitter la démo » venait de mener.
  if (!vide || ecarte || (ecran.id === 'reglages' && /^(?:compte|donnees)/u.test(sousRoute))) return null;

  return (
    <Sheet
      ouvert
      variante="atelier"
      titre="Bienvenue dans Freel"
      sousTitre="par où commencer ?"
      onFermer={ecarter}
    >
      <ContenuAccueil onFini={ecarter} onCommencer={() => setDemarrage({ depuis: null })}
        onDemonstration={() => void voirLaDemonstration()} refusDemo={refusDemo} />
    </Sheet>
  );
}

function ContenuAccueil({ onFini, onCommencer, onDemonstration, refusDemo }: {
  readonly onFini: () => void; readonly onCommencer: () => void;
  readonly onDemonstration: () => void; readonly refusDemo: string | null;
}) {
  function aller(route: string): void {
    onFini();
    window.location.hash = route;
  }

  /*
   * Le mode démo se choisit à côté de la connexion, sur sa propre carte
   * (Loïs, 28/12). En lien sous « Restaurer une sauvegarde », il passait pour
   * une note de bas de page : on croyait devoir créer un compte pour voir.
   */
  const demonstration = (
    <section className={styles.porteDemo} aria-label="Mode démo">
      <h3 className={styles.titreChemin}>Juste regarder&nbsp;?</h3>
      <p className={styles.texte}>FREEL déjà rempli, avec une entreprise fictive. Sans compte.</p>
      <button type="button" className={styles.secondaire} onClick={onDemonstration}>
        Entrer en mode démo
      </button>
      {refusDemo !== null && <p role="alert" className={styles.refus}>{refusDemo}</p>}
    </section>
  );

  /*
   * Se connecter D'ABORD (planche `connexion.html`, 23/12). L'accueil offrait
   * le compte sous « Reprendre l'ancienne application » : sur un navigateur
   * neuf, quelqu'un dont le dossier est sur le compte ne s'y reconnaissait
   * pas, fermait la fenêtre, et plus rien ne lui proposait de se connecter.
   */
  if (freelASonProjet()) {
    return (
      <div className={styles.deuxPortes}>
        <Suspense fallback={<p className={styles.texte}>Chargement…</p>}>
          <ConnexionAccueil onConnecte={() => aller('#/reglages/compte')} />
        </Suspense>
        <div className={styles.sansCompte}>
          {demonstration}
          <div className={styles.autres} role="group" aria-label="Sans compte">
            <button type="button" className={styles.lien} onClick={onCommencer}>
              Commencer sans compte
            </button>
            <button type="button" className={styles.lien} onClick={() => aller('#/reglages/donnees')}>
              Restaurer une sauvegarde
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.accueil}>
      <p className={styles.chapeau}>
        Freel suit ce que tu encaisses, ce que tu dois à l’URSSAF et aux impôts,
        et ce que tu peux te verser. Tout reste dans ce navigateur, sauf si tu
        relies un compte.
      </p>

      <ul className={styles.chemins}>
        <li className={styles.chemin}>
          <h3 className={styles.titreChemin}>Commencer avec mes données</h3>
          <p className={styles.texte}>
            Cinq étapes, que tu peux laisser et reprendre.
          </p>
          <button type="button" className={styles.principal} onClick={onCommencer}>
            Commencer
          </button>
        </li>
        <li className={styles.chemin}>
          <h3 className={styles.titreChemin}>J’ai déjà un compte</h3>
          <p className={styles.texte}>
            Connecte-toi pour retrouver ton dossier, y compris celui de
            l’ancienne application.
          </p>
          <button type="button" className={styles.secondaire} onClick={() => aller('#/reglages/compte')}>
            Aller au compte
          </button>
        </li>
        <li className={styles.chemin}>
          <h3 className={styles.titreChemin}>Restaurer une sauvegarde</h3>
          <p className={styles.texte}>
            Un fichier JSON ou une archive ZIP exportés de Freel, sur un autre
            appareil ou avant une réinstallation.
          </p>
          <button type="button" className={styles.secondaire} onClick={() => aller('#/reglages/donnees')}>
            Aller aux données
          </button>
        </li>
      </ul>

      {demonstration}
    </div>
  );
}
