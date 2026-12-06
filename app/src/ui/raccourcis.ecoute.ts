import { ECRANS } from './navigation';
import { lireFrappe, raccourcisActifs } from './raccourcis';
import { EVENEMENT_RACCOURCI, type ActionRaccourci } from './raccourcis.evenement';

/**
 * Après `g`, la destination doit suivre vite : passé ce délai, un « g » tapé
 * puis oublié ferait d'un « f » frappé plus tard un départ vers Factures.
 */
const DELAI_DESTINATION_MS = 1500;

/**
 * Pose l'écouteur unique des raccourcis ; rend de quoi le retirer.
 *
 * « Aller à » se fait ici, par le hash, comme un clic sur le rail. Le reste
 * (chercher, nouveau, aide) appartient à des composants chargés à part : on
 * le leur demande par un événement, plutôt que d'importer ici la palette ou le
 * menu.
 */
export function installerRaccourcis(): () => void {
  let attend = false;
  let minuterie: ReturnType<typeof setTimeout> | undefined;

  function surTouche(e: KeyboardEvent): void {
    if (!raccourcisActifs()) return;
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
    executer(lecture.action);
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
