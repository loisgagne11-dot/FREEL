/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VERSION_SCHEMA, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { CLE_CONFIG, CLE_SESSION, configEffective } from '../../infra/supabase';
import { FournisseurToasts } from '../components/Toasts';
import { Accueil } from '../components/Accueil';
import { Compte } from './Compte';

/*
 * FREEL publié avec SON projet : courriel et mot de passe, jamais d'adresse ni
 * de clé. Le 23/12, un navigateur neuf menait à « Adresse du projet, clé
 * publique », sans jamais proposer de se connecter.
 */
const FREEL = { url: 'https://freel-demo.supabase.co', cleAnon: 'sb_publishable_factice' };
const AUTRE = { url: 'https://autre-demo.supabase.co', cleAnon: 'eyJ.factice.anon' };
const SESSION = {
  access_token: 'jeton', refresh_token: 'r', expires_in: 3600, user: { id: 'user-1', email: 'demo@exemple.test' }
};
const DOSSIER = { ...faitsVides(), entreprise: { ...faitsVides().entreprise, nom: 'Atelier Démo', prenom: 'Camille' } };

/** Le serveur : la connexion réussit, le compte porte `faits` (ou rien). */
function serveur(faits: unknown = DOSSIER) {
  const appel = vi.fn(async (url: string, o?: RequestInit) => {
    const corps = url.includes('/auth/v1/token') ? SESSION
      : o?.method === 'POST' && url.endsWith('/freel_faits')
        ? [{ version: 1, schema: VERSION_SCHEMA, faits: JSON.parse(String(o.body)).faits, maj_le: '2026-12-23T08:00:00Z' }]
      : url.includes('/freel_faits?') && faits !== null
        ? [{ version: 3, schema: VERSION_SCHEMA, faits, maj_le: '2026-12-20T08:00:00Z' }] : [];
    return { ok: true, status: 200, headers: new Headers(), text: async () => JSON.stringify(corps) };
  });
  vi.stubGlobal('fetch', appel);
  return appel;
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', FREEL.url);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', FREEL.cleAnon);
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  useFaits.setState({ faits: faitsVides(), chargement: { phase: 'pret', migrationEffectuee: false } });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function seConnecter() {
  const u = userEvent.setup();
  await u.type(await screen.findByLabelText('Courriel'), 'demo@exemple.test');
  await u.type(screen.getByLabelText('Mot de passe'), 'factice-demo');
  await u.click(screen.getByRole('button', { name: 'Me connecter' }));
}

describe('le projet de FREEL, intégré à la publication', () => {
  it('ouvre sur courriel et mot de passe, même si l’onglet avait retenu l’étape 3 du guide', async () => {
    window.sessionStorage.setItem('freel.compte.guide', '3');
    render(<Compte />);
    expect(await screen.findByLabelText('Mot de passe')).toBeTruthy();
    expect(screen.queryByLabelText('Adresse du projet')).toBeNull();
    expect(screen.queryByText(/supabase\.co/)).toBeNull();
  });

  it('montre le mot de passe tapé, sans envoyer le formulaire, et le re-masque dès qu’on valide', async () => {
    const appel = serveur();
    render(<Compte />);
    const u = userEvent.setup();
    const champ = await screen.findByLabelText<HTMLInputElement>('Mot de passe');
    await u.type(screen.getByLabelText('Courriel'), 'demo@exemple.test');
    await u.type(champ, 'factice-demo');
    expect(champ.type).toBe('password');

    await u.click(screen.getByRole('button', { name: 'Afficher le mot de passe' }));
    expect(champ.type).toBe('text');
    expect(champ.value).toBe('factice-demo');
    expect(appel.mock.calls.filter(([url]) => url.includes('/auth/v1/token'))).toHaveLength(0);

    await u.click(screen.getByRole('button', { name: 'Masquer le mot de passe' }));
    expect(champ.type).toBe('password');

    await u.click(screen.getByRole('button', { name: 'Afficher le mot de passe' }));
    await u.click(screen.getByRole('button', { name: 'Me connecter' }));
    expect(champ.type).toBe('password');
  });

  it('cède la place au projet choisi sur ce poste : une session déjà ouverte y tient', () => {
    window.localStorage.setItem(CLE_CONFIG, JSON.stringify(AUTRE));
    expect(configEffective(window.localStorage)?.url).toBe(AUTRE.url);
  });

  it('laisse relier son propre projet, sans y préremplir celui de FREEL, et en revenir', async () => {
    render(<Compte />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Utiliser mon propre projet Supabase' }));
    await u.click(await screen.findByRole('button', { name: 'C’est fait' }));
    await u.click(await screen.findByRole('button', { name: 'C’est fait' }));
    expect((await screen.findByLabelText<HTMLInputElement>('Adresse du projet')).value).toBe('');
    await u.click(screen.getByRole('button', { name: 'Quitter le guide' }));
    expect(await screen.findByRole('heading', { name: 'Retrouve ton dossier' })).toBeTruthy();
  });
});

describe('se connecter sur un appareil vide', () => {
  it('charge le dossier du compte, sans rien demander', async () => {
    serveur();
    render(<Compte />);
    await seConnecter();
    await waitFor(() => expect(useFaits.getState().faits.entreprise.nom).toBe('Atelier Démo'));
    expect(await screen.findByText(/Tes données sont là/)).toBeTruthy();
  });

  it('ne remplace pas ce qui a déjà été saisi ici, même un seul prénom', async () => {
    const appel = serveur();
    useFaits.setState({ faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, prenom: 'Alix' } } });
    render(<Compte />);
    await seConnecter();
    await waitFor(() => expect(appel.mock.calls.some(([u]) => u.includes('/freel_faits?'))).toBe(true));
    await screen.findByRole('button', { name: 'Synchroniser maintenant' });
    await new Promise((r) => setTimeout(r, 50));
    expect(useFaits.getState().faits.entreprise.prenom).toBe('Alix');
  });
});

describe('un compte tout neuf', () => {
  const envois = (appel: ReturnType<typeof serveur>) =>
    appel.mock.calls.filter(([url, o]) => o?.method === 'POST' && String(url).endsWith('/rest/v1/freel_faits'));

  /* Sans cette première écriture, l'appareil n'a pas de base : on remplissait
     cinq étapes en se croyant sauvegardé, et rien ne partait. */
  it('reçoit un premier enregistrement, puis le démarrage s’ouvre', async () => {
    const appel = serveur(null);
    render(<FournisseurToasts><Compte /></FournisseurToasts>);
    await seConnecter();
    await waitFor(() => expect(window.location.hash).toBe('#/pilote/demarrage'));
    expect(envois(appel).length).toBeGreaterThan(0);
  });

  it('n’y est pas ramené quand le démarrage a déjà été ouvert', async () => {
    useFaits.setState({ faits: { ...faitsVides(), aRenseigner: ['entreprise'] } });
    const appel = serveur(null);
    render(<FournisseurToasts><Compte /></FournisseurToasts>);
    await seConnecter();
    await waitFor(() => expect(envois(appel).length).toBeGreaterThan(0));
    expect(window.location.hash).toBe('');
  });
});

describe('l’accueil, sur un navigateur neuf', () => {
  it('propose d’abord de se connecter, puis mène au compte', async () => {
    serveur();
    render(<FournisseurToasts><Accueil /></FournisseurToasts>);
    expect(await screen.findByRole('heading', { name: 'Retrouve ton dossier' })).toBeTruthy();
    for (const nom of ['Commencer sans compte', 'Restaurer une sauvegarde', 'Voir la démonstration']) {
      expect(screen.getByRole('button', { name: nom })).toBeTruthy();
    }
    await seConnecter();
    await waitFor(() => expect(window.location.hash).toBe('#/reglages/compte'));
    expect(window.localStorage.getItem(CLE_SESSION)).toContain('demo@exemple.test');
  });
});
