import type { Faits } from './schema';

/**
 * Le dossier n'a encore rien reçu : ni profil, ni client, ni écriture.
 *
 * À part de l'accueil, qui l'employait seul : l'écran du compte s'en sert
 * aussi pour charger sans rien demander (« rien à perdre ici »). Une règle
 * plus large — un prénom déjà saisi compté pour rien — effacerait la saisie
 * de quelqu'un qui a commencé avant de se connecter.
 */
export function dossierVide(f: Faits): boolean {
  const e = f.entreprise;
  return e.nom.trim() === '' && e.prenom.trim() === '' && e.debutActivite === null
    && f.clients.length === 0 && f.missions.length === 0 && f.recettes.length === 0
    && f.depenses.length === 0 && f.echeances.length === 0 && f.mouvementsBancaires.length === 0;
}
