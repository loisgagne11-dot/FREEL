/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VERSION_SCHEMA, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { CLE_CONFIG, CLE_SESSION } from '../../infra/supabase';
import { CLE_SYNCHRO } from '../../infra/synchro.appareil';
import { Compte } from './Compte';
import { messageDInvitation } from './Compte.invites';

const FREEL = { url: 'https://freel-demo.supabase.co', cleAnon: 'sb_publishable_factice' };
const PASSE = 'factice-demo';

/** Le projet, avec un état : invités et compte y vivent, les gestes les changent. */
function projet({ proprietaire = true } = {}) {
  const etat = { compte: true, invites: [
    { courriel: 'camille@exemple.test', inviteLe: '2026-12-22T10:00:00Z', creeLe: null, confirmeLe: null },
    { courriel: 'max@exemple.test', inviteLe: '2026-12-21T10:00:00Z', creeLe: '2026-12-21T12:00:00Z', confirmeLe: null },
    { courriel: 'alex@exemple.test', inviteLe: '2026-12-20T10:00:00Z', creeLe: '2026-12-21T10:00:00Z', confirmeLe: '2026-12-21T10:05:00Z' }
  ] as Record<string, string | null>[] };
  vi.stubGlobal('fetch', vi.fn(async (url: string, o?: RequestInit) => {
    const corps = o?.body === undefined ? {} : JSON.parse(String(o.body)) as Record<string, string>;
    const rep = (code: number, c: unknown) => ({ ok: code < 400, status: code, headers: new Headers(), text: async () => (c === null ? 'null' : JSON.stringify(c)) });
    if (url.includes('/signup')) return rep(403, { code: 403, msg: 'freel_non_invite' });
    if (url.includes('/token')) {
      return etat.compte && corps['password'] === PASSE
        ? rep(200, { access_token: 'neuf', refresh_token: 'r', expires_in: 3600, user: { id: 'user-1', email: 'demo@exemple.test' } })
        : rep(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (url.endsWith('/freel_invites')) return rep(200, proprietaire ? etat.invites : null);
    if (url.endsWith('/freel_inviter')) {
      etat.invites = [{ courriel: corps['courriel']!, inviteLe: '2026-12-24T10:00:00Z', creeLe: null, confirmeLe: null }, ...etat.invites];
    }
    if (url.endsWith('/freel_retirer_invitation')) etat.invites = etat.invites.filter((i) => i['courriel'] !== corps['courriel']);
    if (url.endsWith('/freel_supprimer_mon_compte')) etat.compte = false;
    if (url.includes('/freel_faits?') && etat.compte) {
      return rep(200, [{ version: 1, schema: VERSION_SCHEMA, faits: faitsVides(), maj_le: '2026-12-20T08:00:00Z' }]);
    }
    return rep(200, []);
  }));
  return etat;
}

function connecte(): void {
  window.localStorage.setItem(CLE_SESSION, JSON.stringify({
    jeton: 'j', jetonRafraichissement: 'r', expireLe: Date.now() + 3_600_000, utilisateurId: 'user-1', email: 'demo@exemple.test'
  }));
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', FREEL.url);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', FREEL.cleAnon);
  window.localStorage.clear();
  window.sessionStorage.clear();
  useFaits.setState({ faits: faitsVides(), chargement: { phase: 'pret', migrationEffectuee: false } });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('« Invités »', () => {
  it('chez le propriétaire : l’état de chacun, inviter, retirer', async () => {
    projet();
    connecte();
    render(<Compte />);
    const u = userEvent.setup();
    const liste = await screen.findByRole('list', { name: 'Adresses invitées' });
    expect(within(liste).getByText('Inscrit')).toBeTruthy();
    expect(within(liste).getByText(/courriel pas encore confirmé/)).toBeTruthy();
    // Un compte existe déjà : l'invitation ne se retire plus.
    expect(within(liste).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Retirer camille@exemple.test']);

    await u.type(screen.getByLabelText('Courriel de ton ami'), 'lou@exemple.test');
    await u.click(screen.getByRole('button', { name: 'Inviter' }));
    await u.click(await screen.findByRole('button', { name: 'Retirer lou@exemple.test' }));
    await screen.findByText('lou@exemple.test ne peut plus créer de compte.');
    expect(screen.queryByRole('button', { name: 'Retirer lou@exemple.test' })).toBeNull();
  });

  it('chez un invité, la carte n’existe pas', async () => {
    projet({ proprietaire: false });
    connecte();
    render(<Compte />);
    await screen.findByRole('button', { name: 'Supprimer mon compte…' });
    expect(screen.queryByText('Invités')).toBeNull();
  });

  it('le message dit où aller et avec quelle adresse', () => {
    expect(messageDInvitation('https://freel.exemple.test/')).toMatch(/https:\/\/freel\.exemple\.test\/.*Créer mon compte.*adresse courriel/s);
  });
});

it('une adresse non invitée le lit, et pas le texte du serveur', async () => {
  projet();
  render(<Compte />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole('tab', { name: 'Créer mon compte' }));
  await u.type(screen.getByLabelText('Courriel'), 'lou@exemple.test');
  await u.type(screen.getByLabelText('Mot de passe'), PASSE);
  await u.click(screen.getByRole('button', { name: 'Créer mon compte' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/^Cette adresse n’est pas invitée\./);
});

describe('« Supprimer mon compte »', () => {
  async function ouvrir() {
    connecte();
    window.localStorage.setItem(CLE_SYNCHRO, 'base');
    render(<Compte />);
    const u = userEvent.setup();
    const bouton = await screen.findByRole('button', { name: 'Supprimer mon compte…' });
    // Indisponible tant que l'écran lit le compte.
    await waitFor(() => expect((bouton as HTMLButtonElement).disabled).toBe(false));
    await u.click(bouton);
    return u;
  }

  it('refuse un mauvais mot de passe sans rien toucher', async () => {
    const etat = projet();
    const u = await ouvrir();
    await u.type(screen.getByLabelText('Ton mot de passe'), 'autre');
    await u.click(screen.getByRole('button', { name: 'Supprimer mon compte' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Mot de passe incorrect/);
    expect(etat.compte).toBe(true);
    expect(window.localStorage.getItem(CLE_SESSION)).not.toBeNull();
  });

  it('supprime, oublie la session et la base de synchronisation, puis laisse continuer sans compte', async () => {
    const etat = projet();
    const u = await ouvrir();
    await u.type(screen.getByLabelText('Ton mot de passe'), PASSE);
    await u.click(screen.getByRole('button', { name: 'Supprimer mon compte' }));
    await screen.findByRole('heading', { name: 'Ton compte est supprimé' });
    expect(etat.compte).toBe(false);
    expect(window.localStorage.getItem(CLE_SESSION)).toBeNull();
    expect(window.localStorage.getItem(CLE_SYNCHRO)).toBeNull();
    expect(screen.getByText('Tes données restent sur cet appareil')).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Continuer sans compte' }));
    expect(await screen.findByLabelText('Mot de passe')).toBeTruthy();
    expect(window.localStorage.getItem(CLE_CONFIG)).toBeNull();
  });
});
