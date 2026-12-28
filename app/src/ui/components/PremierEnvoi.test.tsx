/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Faits, VERSION_SCHEMA, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { CLE_CONFIG, CLE_SESSION } from '../../infra/supabase';
import { CLE_SYNCHRO, lireBase, noterSynchronisation } from '../../infra/synchro.appareil';
import type { VerificationProjet } from '../../infra/supabase.verification';
import { sansInvites } from '../../test/sansInvites';
import { Compte } from '../screens/Compte';
import { PremierEnvoiAOuverture } from './PremierEnvoi.ouverture';

const CONFIG = { url: 'https://projet-demo.supabase.co', cleAnon: 'eyJ.factice.anon' };
const TITRE = 'Sauvegarder tes données sur ton compte ?';
const DOSSIER: Faits = {
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, nom: 'Atelier Exemple' },
  clients: [{ id: 'c1', nom: 'Client exemple' }] as never
};
const DEMO: Faits = { ...DOSSIER, entreprise: { ...DOSSIER.entreprise, nom: 'Atelier de démonstration', siret: '000 000 000 00000' } };
const ligne = [{ version: 1, schema: VERSION_SCHEMA, faits: DOSSIER, maj_le: '2026-12-28T18:00:00Z' }];

/** Un compte simulé : `plein` dit si une ligne existe ; une écriture l'y met, sauf `refuse`. */
function serveur(o: { plein?: boolean; panne?: boolean } = {}) {
  let plein = o.plein ?? false;
  const appel = vi.fn(async (url: string, init?: RequestInit) => {
    const rendre = (corps: unknown, status = 200) =>
      ({ ok: status < 400, status, headers: new Headers(), text: async () => JSON.stringify(corps) });
    if (!url.includes('/freel_faits') || url.includes('historique')) return rendre([]);
    if ((init?.method ?? 'GET') === 'GET') return rendre(plein ? ligne : []);
    if (o.panne === true) return rendre({ message: 'panne' }, 500);
    plein = true;
    return rendre(ligne, 201);
  });
  vi.stubGlobal('fetch', sansInvites(appel as never));
  return { ecritures: () => appel.mock.calls.filter(([u, i]) => u.includes('/freel_faits') && (i?.method ?? 'GET') !== 'GET').length };
}

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.localStorage.setItem(CLE_CONFIG, JSON.stringify(CONFIG));
  window.localStorage.setItem(CLE_SESSION, JSON.stringify({
    jeton: 'j', jetonRafraichissement: 'r', expireLe: Date.now() + 3_600_000, utilisateurId: 'user-1', email: 'demo@exemple.test'
  }));
  window.location.hash = '#/pilote';
  useFaits.setState({ faits: DOSSIER, chargement: { phase: 'pret', migrationEffectuee: false } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const laisserPasser = () => new Promise((r) => setTimeout(r, 60));

describe('à l’ouverture de FREEL', () => {
  it('propose le premier envoi, envoie, et ne dit « sauvegardé » qu’après le serveur', async () => {
    const s = serveur();
    render(<PremierEnvoiAOuverture />);
    await screen.findByRole('dialog', { name: TITRE });
    expect(s.ecritures()).toBe(0);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sauvegarder maintenant' }));
    expect(await screen.findByRole('dialog', { name: 'C’est sauvegardé' })).toBeTruthy();
    expect(s.ecritures()).toBe(1);
    // La base est posée : la suite se synchronise seule.
    expect(lireBase(window.localStorage, 'user-1')?.version).toBe(1);
  });

  it('une panne le dit, et ne se fait pas passer pour une sauvegarde', async () => {
    serveur({ panne: true });
    render(<PremierEnvoiAOuverture />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sauvegarder maintenant' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: TITRE })).toBeTruthy();
    expect(window.localStorage.getItem(CLE_SYNCHRO)).toBeNull();
  });

  it('« Plus tard » tient jusqu’à la prochaine ouverture', async () => {
    serveur();
    const { unmount } = render(<PremierEnvoiAOuverture />);
    await userEvent.setup().click(await screen.findByText('Plus tard', { selector: 'div button' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    render(<PremierEnvoiAOuverture />);
    await laisserPasser();
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    window.sessionStorage.clear();
    render(<PremierEnvoiAOuverture />);
    expect(await screen.findByRole('dialog', { name: TITRE })).toBeTruthy();
  });

  it.each<[string, () => void]>([
    ['la démonstration', () => { serveur(); useFaits.setState({ faits: DEMO }); }],
    ['un appareil vide', () => { serveur(); useFaits.setState({ faits: faitsVides() }); }],
    ['un compte déjà rempli', () => { serveur({ plein: true }); }],
    ['un appareil déjà synchronisé', () => { serveur(); noterSynchronisation(window.localStorage, 'user-1', 1, DOSSIER); }],
    ['quelqu’un sans compte', () => { serveur(); window.localStorage.removeItem(CLE_SESSION); }]
  ])('se tait devant %s', async (_nom, preparer) => {
    preparer();
    render(<PremierEnvoiAOuverture />);
    await laisserPasser();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('un autre appareil a écrit entre-temps : rien n’est remplacé, on fait choisir', async () => {
    serveur();
    render(<PremierEnvoiAOuverture />);
    await screen.findByRole('dialog', { name: TITRE });
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => ({
      ok: (i?.method ?? 'GET') === 'GET', status: (i?.method ?? 'GET') === 'GET' ? 200 : 409, headers: new Headers(),
      text: async () => JSON.stringify((i?.method ?? 'GET') === 'GET' ? ligne : { code: '23505', message: 'duplicate key' })
    })));
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Sauvegarder maintenant' }));
    await u.click(await screen.findByRole('button', { name: 'Choisir' }));
    expect(window.location.hash).toBe('#/reglages/compte');
  });
});

describe('sur l’écran du compte, juste après l’inscription', () => {
  it('la question s’ouvre seule sur un compte vide', async () => {
    serveur();
    window.location.hash = '#/reglages/compte';
    const sante = { reglages: { statut: 'erreur', motif: '' }, acces: { faits: { statut: 'protegee' }, historique: { statut: 'protegee' }, legacy: { statut: 'absente' }, le: '2026-12-28T18:00:00Z' }, cleDeService: false, le: '2026-12-28T18:00:00Z' } as unknown as VerificationProjet;
    render(<Compte stockage={window.localStorage} verifier={async () => sante} />);
    expect(await screen.findByRole('dialog', { name: TITRE })).toBeTruthy();
  });
});
