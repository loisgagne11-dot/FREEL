/**
 * Envoyer une photo vers une autre application par le menu « Partager » du
 * système (OneDrive, par exemple).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE LE MENU NE RENVOIE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `navigator.share` dit seulement « le menu a été validé » ou « il a été
 * fermé ». Il ne dit ni où le fichier est allé, ni son adresse, ni même qu'il
 * est arrivé : une page web ne peut donc PAS en tirer le lien de la pièce. Le
 * lien se colle ensuite à la main ; faire croire qu'il se remplit seul
 * donnerait un « lien enregistré » qui ne désigne rien.
 *
 * Rien d'externe n'est contacté par FREEL : c'est le système qui transmet le
 * fichier, et la politique de contenu n'a pas à bouger.
 */
export type IssuePartage = 'partage' | 'annule' | 'indisponible';

interface NavigateurPartage {
  readonly canShare?: (donnees: { files: File[] }) => boolean;
  readonly share?: (donnees: { files: File[]; title?: string; text?: string }) => Promise<void>;
}

/** Le navigateur sait-il envoyer CE fichier ? Un navigateur de bureau, souvent, non. */
export function peutPartagerFichier(fichier: File, nav: NavigateurPartage = navigator): boolean {
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files: [fichier] });
  } catch {
    return false;
  }
}

export async function partagerFichier(
  fichier: File, nav: NavigateurPartage = navigator, accompagnement: { readonly title?: string; readonly text?: string } = {}
): Promise<IssuePartage> {
  if (!peutPartagerFichier(fichier, nav) || nav.share === undefined) return 'indisponible';
  try {
    // L'objet et le texte : la messagerie choisie dans le menu les reprend
    // (pas toutes — un fichier seul reste un envoi valable).
    await nav.share({ files: [fichier], ...accompagnement });
    return 'partage';
  } catch (e) {
    // Fermer le menu lève `AbortError` : un choix, pas une panne.
    return e instanceof DOMException && e.name === 'AbortError' ? 'annule' : 'indisponible';
  }
}
