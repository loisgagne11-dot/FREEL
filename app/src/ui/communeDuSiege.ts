import type { FichierCfe } from '../domain/calculs/communeCfe';
import { prefixeCodePostal, trouverCommuneCfe } from '../domain/calculs/communeCfe.recherche';
import { ecrireFaits, useFaits } from '../state/store';

/**
 * Retient ce que l'administration publie pour la commune du siège, afin que la
 * CFE estimée se provisionne partout et pas seulement au simulateur.
 *
 * Le fichier est servi AVEC l'application : l'adresse ne part chez personne.
 * L'écriture attend la relecture du compte (`useAccordeAuCompte`), et n'a lieu
 * que si quelque chose change : réécrire à chaque ouverture enverrait le dossier
 * au compte pour rien, et ferait se croiser deux appareils.
 */
export async function retenirLaCommune(): Promise<void> {
  const { codePostal, ville } = useFaits.getState().faits.entreprise;
  const prefixe = prefixeCodePostal(codePostal);
  if (prefixe === null || ville.trim() === '') return;
  let fichier: FichierCfe;
  try {
    const reponse = await fetch(`${import.meta.env.BASE_URL}cfe/${prefixe}.json`);
    if (!reponse.ok) return;
    fichier = await reponse.json() as FichierCfe;
  } catch {
    return; // Hors ligne : ce qui était retenu reste, on relira à la prochaine ouverture.
  }
  const commune = trouverCommuneCfe(fichier, codePostal, ville);
  // Relu APRÈS l'attente : écrire l'état d'avant effacerait ce qui a été saisi entre-temps.
  const { faits } = useFaits.getState();
  if (commune === null || faits.entreprise.codePostal !== codePostal || faits.entreprise.ville !== ville) return;
  const releve = { codePostal, ville, commune };
  if (JSON.stringify(faits.communeCfe) !== JSON.stringify(releve)) ecrireFaits({ ...faits, communeCfe: releve });
}
