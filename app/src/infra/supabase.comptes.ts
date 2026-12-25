import { type ConfigSupabase, type Resultat, type Session, TABLE_FAITS, TABLE_HISTORIQUE, appeler, seConnecter } from './supabase';

/**
 * Inviter quelqu'un, supprimer son compte (lot 122).
 *
 * Tout passe par des fonctions de la base (`docs/supabase.invitations.sql`,
 * `docs/supabase.sql`) : la page n'a ni clé de service, ni droit sur ces
 * tables. Le serveur décide ; ici, on demande, on relit, et on le dit.
 */

/** Une adresse invitée, et où en est son compte. */
export interface Invite {
  readonly courriel: string;
  readonly inviteLe: string;
  /** Un compte existe à cette adresse : l'invitation ne se retire plus. */
  readonly creeLe: string | null;
  /** L'adresse est confirmée : la personne peut se connecter. */
  readonly confirmeLe: string | null;
}

const fonction = (config: ConfigSupabase, session: Session, nom: string, corps: object = {}) =>
  appeler(config, `/rest/v1/rpc/${nom}`, { method: 'POST', jeton: session.jeton, body: JSON.stringify(corps) });

const date = (v: unknown): string | null =>
  (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);

/**
 * Les invités, ou `null` pour qui n'est pas propriétaire du projet.
 *
 * Un projet où les invitations ne sont pas installées répond 404 : pour
 * l'écran, c'est la même chose, il n'y a personne à inviter.
 */
export async function lireInvites(config: ConfigSupabase, session: Session): Promise<Resultat<readonly Invite[] | null>> {
  const r = await fonction(config, session, 'freel_invites');
  if (r.statut === 'erreur') return r.code === 404 ? { statut: 'ok', valeur: null } : r;
  if (!Array.isArray(r.valeur)) return { statut: 'ok', valeur: null };
  return {
    statut: 'ok',
    valeur: r.valeur.flatMap((brut: unknown): Invite[] => {
      const o = (brut ?? {}) as Record<string, unknown>;
      const inviteLe = date(o['inviteLe']);
      return typeof o['courriel'] === 'string' && inviteLe !== null
        ? [{ courriel: o['courriel'], inviteLe, creeLe: date(o['creeLe']), confirmeLe: date(o['confirmeLe']) }]
        : [];
    })
  };
}

export type IssueGeste = { readonly statut: 'ok' } | { readonly statut: 'refus'; readonly motif: string };

function issue(r: Resultat<unknown>): IssueGeste {
  if (r.statut === 'ok') return r;
  if (r.codeErreur === 'freel_deja_inscrit') {
    return { statut: 'refus', motif: 'Son compte vient d’être créé : l’invitation ne se retire plus.' };
  }
  // 400 sans code à nous : la contrainte de la table, qui ne porte que sur la forme de l'adresse.
  return { statut: 'refus', motif: r.code === 400 ? 'Cette adresse n’a pas la bonne forme : vérifie-la.' : r.motif };
}

export const inviter = async (config: ConfigSupabase, session: Session, courriel: string): Promise<IssueGeste> =>
  issue(await fonction(config, session, 'freel_inviter', { courriel }));

export const retirerInvitation = async (config: ConfigSupabase, session: Session, courriel: string): Promise<IssueGeste> =>
  issue(await fonction(config, session, 'freel_retirer_invitation', { courriel }));

/* ── Supprimer son compte ──────────────────────────────────────────────── */

export type IssueSuppression =
  /** Chaque point dit si la relecture l'a constaté : on ne coche pas ce qu'on n'a pas vu. */
  | { readonly statut: 'supprime'; readonly dossierRelu: boolean; readonly identifiantRelu: boolean }
  | { readonly statut: 'refus'; readonly motif: string };

const refus = (motif: string): IssueSuppression => ({ statut: 'refus', motif });

/** Un identifiant ou un mot de passe que le serveur ne reconnaît pas — et non une panne. */
const inconnu = (r: Resultat<Session>): boolean => r.statut === 'erreur' && r.code === 400;

async function tableVide(config: ConfigSupabase, session: Session, table: string): Promise<boolean> {
  const r = await appeler(config, `/rest/v1/${table}?select=user_id&limit=1`, { jeton: session.jeton });
  return r.statut === 'ok' ? Array.isArray(r.valeur) && r.valeur.length === 0 : r.code === 404;
}

/**
 * Supprime le compte : dossier, états précédents et identifiant.
 *
 * Le mot de passe est repassé au serveur, qui rend une session NEUVE ; c'est
 * elle, et non celle de l'appareil, que la fonction de la base accepte.
 *
 * La preuve est la même connexion, refusée : si le mot de passe qui vient de
 * marcher ne marche plus, l'identifiant n'existe plus. Une réponse perdue en
 * route se tranche de la même façon — la suppression a pu passer sans qu'on
 * l'apprenne, et dire « échec » ferait recommencer sur un compte disparu.
 */
export async function supprimerCompte(
  config: ConfigSupabase, session: Session, motDePasse: string
): Promise<IssueSuppression> {
  const neuve = await seConnecter(config, session.email, motDePasse);
  if (neuve.statut === 'erreur') {
    return refus(inconnu(neuve) ? 'Mot de passe incorrect : rien n’a été supprimé.' : neuve.motif);
  }
  if (neuve.valeur.utilisateurId !== session.utilisateurId) {
    return refus('Ce mot de passe ouvre un autre compte : reconnecte-toi, puis réessaie. Rien n’a été supprimé.');
  }

  const r = await fonction(config, neuve.valeur, 'freel_supprimer_mon_compte');
  const sansReponse = r.statut === 'erreur' && (r.panne !== undefined || (r.code ?? 0) >= 500);
  if (r.statut === 'erreur' && !sansReponse) {
    if (r.code === 404) {
      return refus('Ce projet ne sait pas encore supprimer un compte : réexécute le script de la base '
        + '(docs/supabase.sql) dans son éditeur SQL. Rien n’a été supprimé.');
    }
    return refus(r.codeErreur === 'freel_fichiers_restants'
      ? 'Des fichiers sont encore rangés à ton nom sur le serveur : il faut d’abord les y effacer. Rien n’a été supprimé.'
      : `${r.motif} Rien n’a été supprimé.`);
  }

  const apres = await seConnecter(config, session.email, motDePasse);
  if (apres.statut === 'ok') return refus('Le serveur n’a pas supprimé le compte : réessaie.');
  const identifiantRelu = inconnu(apres);
  if (sansReponse && !identifiantRelu) {
    return refus('Le serveur n’a pas répondu : le compte est peut-être supprimé. Vérifie ta connexion, puis réessaie.');
  }
  const [faits, historique] = await Promise.all(
    [TABLE_FAITS, TABLE_HISTORIQUE].map((t) => tableVide(config, neuve.valeur, t))
  );
  return { statut: 'supprime', dossierRelu: faits === true && historique === true, identifiantRelu };
}
