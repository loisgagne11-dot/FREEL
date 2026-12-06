import { ECRANS } from './navigation';
import { lireFrappe, raccourcisActifs } from './raccourcis';
import { EVENEMENT_RACCOURCI, type ActionRaccourci } from './raccourcis.evenement';
import { TELEPHONE } from './useTelephone';

/**
 * Après `g`, la destination doit suivre vite : passé ce délai, un « g » tapé
 * puis oublié ferait d'un « f » frappé plus tard un départ vers Factures.
 */
const DELAI_DESTINATION_MS = 1500;

/**
 * Pose l'écouteur unique des raccourcis ; rend de quoi le retirer.
 *
 * « Aller à » se fait ici, par le hash, comme un clic sur le rail. Chercher
 * et Nouveau appartiennent à des composants déjà montés : on le leur demande
 * par un événement, plutôt que d'importer ici la palette ou le menu. L'aide,
 * elle, n'existe pas encore au premier « ? » — personne ne l'écouterait :
 * c'est l'appelant qui la charge (`surAide`).
 */
export function installerRaccourcis(surAide: () => void): () => void {
  let attend = false;
  let minuterie: ReturnType<typeof setTimeout> | undefined;

  function surTouche(e: KeyboardEvent): void {
    if (!raccourcisActifs() || auTelephone()) return;
    const dialogueOuvert = document.querySelector('[aria-modal="true"]') !== null;
    const lecture = lireFrappe(e, attend, dialogueOuvert);
    attend = lecture.attendDestination;
    clearTimeout(minuterie);
    if (attend) {
      e.preventDefault();
      minuterie = setTimeout(() => { attend = false; }, DELAI_DESTINATION_MS);
    }
    if (lecture.action === null) return;
    e.preventDefault();
    if (lecture.action.type === 'aide') surAide();
    else executer(lecture.action);
  }

  window.addEventListener('keydown', surTouche);
  return () => {
    window.removeEventListener('keydown', surTouche);
    clearTimeout(minuterie);
  };
}

function executer(action: ActionRaccourci): void {
  if (action.type === 'aller') {
    const chemin = ECRANS.find((e) => e.id === action.ecran)?.chemin;
    if (chemin !== undefined) window.location.hash = chemin;
    return;
  }
  window.dispatchEvent(new CustomEvent<ActionRaccourci>(EVENEMENT_RACCOURCI, { detail: action }));
}

/**
 * Au téléphone, aucun raccourci : ni l'aide ni l'interrupteur n'y sont
 * montrés (pas de clavier physique, en général). Les laisser actifs sans
 * l'interrupteur, c'était, pour qui branche un clavier à sa tablette étroite,
 * des raccourcis d'une lettre qu'aucune commande visible ne coupe — ce que
 * WCAG 2.1.4 interdit. La requête est celle de `useTelephone` : une seule
 * définition du téléphone.
 */
function auTelephone(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(TELEPHONE).matches;
}
