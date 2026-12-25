import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Session } from './supabase';
import { inviter, lireInvites, retirerInvitation, supprimerCompte } from './supabase.comptes';

const CONFIG = { url: 'https://projet-demo.supabase.co', cleAnon: 'eyJ.factice.anon' };
const SESSION: Session = {
  jeton: 'jeton-ancien', jetonRafraichissement: 'r', expireLe: Date.now() + 3_600_000,
  utilisateurId: 'user-1', email: 'demo@exemple.test'
};
const connexion = (id = 'user-1') => ({ access_token: 'jeton-neuf', refresh_token: 'r2', expires_in: 3600, user: { id, email: SESSION.email } });
const INCONNU = { code: 400, corps: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' } };

type Reponse = { readonly code: number; readonly corps: unknown } | 'coupure';

/** Un serveur qui rend ses réponses par nature d'appel, dans l'ordre. */
function serveur(r: { token?: Reponse[]; rpc?: Reponse; tables?: Reponse }) {
  const tokens = [...(r.token ?? [])];
  const appel = vi.fn(async (url: string, _o?: RequestInit) => {
    const choisie: Reponse = url.includes('/token') ? tokens.shift() ?? INCONNU
      : url.includes('/rpc/') ? r.rpc ?? { code: 204, corps: null } : r.tables ?? { code: 200, corps: [] };
    if (choisie === 'coupure') throw new TypeError('Failed to fetch');
    return {
      ok: choisie.code < 400, status: choisie.code,
      text: async () => (choisie.corps === null ? '' : JSON.stringify(choisie.corps))
    };
  });
  vi.stubGlobal('fetch', appel);
  return appel;
}
const appels = (appel: ReturnType<typeof serveur>, morceau: string) => appel.mock.calls.filter(([u]) => u.includes(morceau));

afterEach(() => vi.unstubAllGlobals());

describe('les invités', () => {
  it('`null` pour qui n’est pas propriétaire, comme pour un projet sans invitations', async () => {
    serveur({ rpc: { code: 200, corps: null } });
    expect(await lireInvites(CONFIG, SESSION)).toEqual({ statut: 'ok', valeur: null });
    serveur({ rpc: { code: 404, corps: { code: 'PGRST202' } } });
    expect(await lireInvites(CONFIG, SESSION)).toEqual({ statut: 'ok', valeur: null });
  });

  it('une ligne d’une autre forme est écartée, une date illisible vaut absente', async () => {
    serveur({ rpc: { code: 200, corps: [
      { courriel: 'lou@exemple.test', inviteLe: '2026-12-22T10:00:00Z', creeLe: 'hier', confirmeLe: null },
      { courriel: 3, inviteLe: '2026-12-22T10:00:00Z' }, null
    ] } });
    expect(await lireInvites(CONFIG, SESSION)).toEqual({
      statut: 'ok', valeur: [{ courriel: 'lou@exemple.test', inviteLe: '2026-12-22T10:00:00Z', creeLe: null, confirmeLe: null }]
    });
  });

  it('dit pourquoi une adresse ne s’ajoute pas, ou ne se retire plus', async () => {
    serveur({ rpc: { code: 400, corps: { code: '23514', message: 'violates check constraint' } } });
    expect(await inviter(CONFIG, SESSION, 'lou')).toMatchObject({ motif: expect.stringMatching(/bonne forme/) });
    serveur({ rpc: { code: 400, corps: { code: 'P0001', message: 'freel_deja_inscrit' } } });
    expect(await retirerInvitation(CONFIG, SESSION, 'a@exemple.test')).toMatchObject({ motif: expect.stringMatching(/vient d’être créé/) });
  });
});

describe('supprimer son compte', () => {
  it('se sert de la session NEUVE, et ne coche que ce que la relecture constate', async () => {
    const appel = serveur({ token: [{ code: 200, corps: connexion() }, INCONNU] });
    expect(await supprimerCompte(CONFIG, SESSION, 'factice-demo'))
      .toEqual({ statut: 'supprime', dossierRelu: true, identifiantRelu: true });
    const [rpc] = appels(appel, 'freel_supprimer_mon_compte');
    expect((rpc![1]!.headers as Record<string, string>)['Authorization']).toBe('Bearer jeton-neuf');
  });

  it('un mauvais mot de passe, ou celui d’un autre compte, ne demande rien au serveur', async () => {
    let appel = serveur({ token: [INCONNU] });
    expect(await supprimerCompte(CONFIG, SESSION, 'x')).toMatchObject({ statut: 'refus', motif: expect.stringMatching(/^Mot de passe incorrect/) });
    expect(appels(appel, '/rpc/')).toHaveLength(0);
    appel = serveur({ token: [{ code: 200, corps: connexion('user-2') }] });
    expect(await supprimerCompte(CONFIG, SESSION, 'x')).toMatchObject({ statut: 'refus' });
    expect(appels(appel, '/rpc/')).toHaveLength(0);
  });

  it('un « succès » du serveur ne suffit pas : si le mot de passe ouvre encore, rien n’est supprimé', async () => {
    serveur({ token: [{ code: 200, corps: connexion() }, { code: 200, corps: connexion() }] });
    expect(await supprimerCompte(CONFIG, SESSION, 'factice-demo')).toMatchObject({ statut: 'refus', motif: expect.stringMatching(/n’a pas supprimé/) });
  });

  it('une réponse perdue se tranche en relisant', async () => {
    serveur({ token: [{ code: 200, corps: connexion() }, INCONNU], rpc: 'coupure' });
    expect(await supprimerCompte(CONFIG, SESSION, 'factice-demo')).toMatchObject({ statut: 'supprime', identifiantRelu: true });
    serveur({ token: [{ code: 200, corps: connexion() }, 'coupure'], rpc: 'coupure' });
    expect(await supprimerCompte(CONFIG, SESSION, 'factice-demo')).toMatchObject({ statut: 'refus', motif: expect.stringMatching(/peut-être supprimé/) });
  });

  it('ne coche pas un dossier encore lisible, ni une vérification sans réponse', async () => {
    serveur({ token: [{ code: 200, corps: connexion() }, 'coupure'], tables: { code: 200, corps: [{ user_id: 'user-1' }] } });
    expect(await supprimerCompte(CONFIG, SESSION, 'factice-demo'))
      .toEqual({ statut: 'supprime', dossierRelu: false, identifiantRelu: false });
  });

  it('un script pas encore exécuté se dit, avec quoi faire', async () => {
    serveur({ token: [{ code: 200, corps: connexion() }], rpc: { code: 404, corps: { code: 'PGRST202' } } });
    expect(await supprimerCompte(CONFIG, SESSION, 'factice-demo')).toMatchObject({ statut: 'refus', motif: expect.stringContaining('docs/supabase.sql') });
  });
});

/**
 * Joués le 24/12 sur un Postgres 16 local, avec plusieurs comptes. Ces tests
 * tiennent ce qui ferait tout perdre si une ligne sautait.
 */
describe('le SQL des comptes', () => {
  const lire = (nom: string) => readFileSync(new URL(`../../../docs/${nom}`, import.meta.url), 'utf8')
    .split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
  const invitations = lire('supabase.invitations.sql');
  const suppression = lire('supabase.sql').split('function public.freel_supprimer_mon_compte')[1]!;

  it('la suppression ne connaît que l’appelant, et vérifie que le mot de passe vient d’être tapé', () => {
    expect(suppression).toMatch(/^\(\)/);
    expect(suppression).toContain("raise exception 'freel_mot_de_passe_requis'");
    expect(suppression.indexOf('freel_mot_de_passe_requis')).toBeLessThan(suppression.indexOf('delete from'));
    for (const [, condition] of suppression.matchAll(/delete from [^;]+?where ([^;]+);/g)) expect(condition).toContain('moi');
  });

  it('chaque fonction ouverte à la page est retirée à l’anonyme, et chaque geste exige le propriétaire', () => {
    for (const nom of ['freel_invites()', 'freel_inviter(text)', 'freel_retirer_invitation(text)']) {
      expect(invitations).toContain(`revoke execute on function public.${nom} from public, anon;`);
    }
    expect(invitations.match(/perform public\.freel_exiger_proprietaire\(\);/g)).toHaveLength(2);
    expect(invitations.match(/revoke all on public\.freel_\w+ from anon, authenticated;/g)).toHaveLength(2);
  });

  it('la règle d’inscription rend le mot que l’application reconnaît', () => {
    expect(invitations).toContain("'message', 'freel_non_invite'");
  });
});
