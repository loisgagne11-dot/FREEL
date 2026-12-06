/**
 * Ouvrir un courriel prêt dans la messagerie de l'utilisateur.
 *
 * Une navigation vers `mailto:` ne quitte pas la page : le système passe la
 * main à la messagerie. Isolée ici pour que l'écran se teste sans naviguer
 * (jsdom ne sait pas le faire) et pour que rien d'autre qu'un `mailto:` ne
 * passe par là — une adresse `javascript:` ou `https:` n'a rien à faire dans
 * un bouton « Envoyer par courriel ».
 */
export function ouvrirMessagerie(lien: string): void {
  if (!lien.startsWith('mailto:')) return;
  window.location.href = lien;
}
