import { useEffect, useState } from 'react';
import type { CommuneCfe, FichierCfe } from '../domain/calculs/communeCfe';
import { prefixeCodePostal, trouverCommuneCfe } from '../domain/calculs/communeCfe.recherche';

export type RechercheCommune =
  | { readonly etat: 'sans-adresse' | 'cherche' | 'introuvable' }
  | { readonly etat: 'trouvee'; readonly commune: CommuneCfe };

/**
 * La commune du siège, lue dans un fichier servi AVEC l'application : ni le
 * code postal ni la ville ne partent chez un tiers. Hors ligne ou fichier
 * absent, elle est « introuvable », et l'écran demande les deux valeurs.
 */
export function useCommuneCfe(codePostal: string, ville: string): RechercheCommune {
  const prefixe = prefixeCodePostal(codePostal);
  const [fichier, setFichier] = useState<{ readonly prefixe: string; readonly contenu: FichierCfe | null } | null>(null);
  useEffect(() => {
    if (prefixe === null) return undefined;
    let vivant = true;
    void (async () => {
      let contenu: FichierCfe | null = null;
      try {
        const reponse = await fetch(`${import.meta.env.BASE_URL}cfe/${prefixe}.json`);
        if (reponse.ok) contenu = await reponse.json() as FichierCfe;
      } catch { /* introuvable : dit à l'écran */ }
      if (vivant) setFichier({ prefixe, contenu });
    })();
    return () => { vivant = false; };
  }, [prefixe]);
  if (prefixe === null) return { etat: 'sans-adresse' };
  if (fichier === null || fichier.prefixe !== prefixe) return { etat: 'cherche' };
  const commune = fichier.contenu === null ? null : trouverCommuneCfe(fichier.contenu, codePostal, ville);
  return commune === null ? { etat: 'introuvable' } : { etat: 'trouvee', commune };
}
