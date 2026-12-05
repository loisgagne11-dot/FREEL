/**
 * Le lien vers une pièce rangée AILLEURS (OneDrive, un autre disque en ligne).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN LIEN N'EST PAS UNE PIÈCE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `justificatifId` désigne un fichier que FREEL conserve avec son empreinte :
 * c'est lui qui rend une TVA récupérable et qui prouve que le document n'a pas
 * changé. Un lien ne prouve rien — le fichier peut être déplacé, remplacé ou
 * supprimé chez son hébergeur sans que l'application le sache. Il sert à
 * RETROUVER la facture, jamais à la justifier : aucun calcul ne le lit.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE ADRESSE SAISIE EST HOSTILE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle est ensuite rendue en lien cliquable, et peut venir d'un fichier importé.
 * `javascript:` ou `data:` y exécuteraient du code au clic : seul `https:` passe.
 * Une adresse portant `utilisateur:mot-de-passe@` afficherait un hôte qui n'est
 * pas celui où le clic mène (`https://onedrive.live.com@autre.example/`) : refusée
 * aussi. Aucun domaine n'est imposé — l'utilisateur range où il veut — mais
 * l'hôte réel est toujours affiché à côté du lien.
 */
export const LONGUEUR_MAX_LIEN = 2048;

export type LienPiece =
  | { readonly statut: 'ok'; readonly lien: string; readonly hote: string }
  | { readonly statut: 'refuse'; readonly motif: string };

export function lirePieceEnLigne(saisie: string): LienPiece {
  const lien = saisie.trim();
  const refus = (motif: string): LienPiece => ({ statut: 'refuse', motif });
  if (lien === '') return refus('Colle l’adresse du fichier ou du dossier.');
  if (lien.length > LONGUEUR_MAX_LIEN) return refus('Cette adresse est trop longue pour être un lien de partage.');
  // `new URL` retire en silence tabulations et retours à la ligne : une adresse
  // qui en contient ne serait pas celle qu'on a vérifiée.
  if (/[\s\u0000-\u001f\u007f]/.test(lien)) return refus('Cette adresse contient des espaces ou des caractères de contrôle.');
  let url: URL;
  try {
    url = new URL(lien);
  } catch {
    return refus('Cette adresse n’est pas lisible : colle le lien de partage en entier.');
  }
  if (url.protocol !== 'https:') return refus('Seule une adresse en https:// est acceptée.');
  if (url.username !== '' || url.password !== '') {
    return refus('Une adresse qui contient un identifiant ou un mot de passe est refusée.');
  }
  if (!url.hostname.includes('.')) return refus('Cette adresse ne désigne aucun site.');
  return { statut: 'ok', lien, hote: url.hostname };
}

/** Le lien d'un fait, ou `null` : le champ est facultatif, donc `undefined` existe. */
export function lienDe(fait: { readonly lienPiece?: string | null }): string | null {
  return fait.lienPiece ?? null;
}
