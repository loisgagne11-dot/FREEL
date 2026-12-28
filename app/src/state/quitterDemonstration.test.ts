/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { CLE_SESSION } from '../infra/session';
import { CLE_SYNCHRO, noterSynchronisation } from '../infra/synchro.appareil';
import { dossierVide } from './dossierVide';
import { quitterDemonstration } from './quitterDemonstration';
import { type Faits, faitsVides } from './schema';
import { instantaneAvantRemplacement, useFaits } from './store';

const avecNom = (nom: string, siret = ''): Faits => ({
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, nom, siret },
  clients: [{ id: 'c1', nom: 'Client exemple' }] as never
});
const DEMO = avecNom('Atelier de démonstration', '000 000 000 00000');
const VRAI = avecNom('Atelier Exemple');
const connecter = () => window.localStorage.setItem(CLE_SESSION, JSON.stringify({
  jeton: 'j', jetonRafraichissement: 'r', expireLe: Date.now() + 3_600_000, utilisateurId: 'user-1', email: 'demo@exemple.test'
}));

beforeEach(async () => {
  window.localStorage.clear();
  useFaits.getState().initialiser(window.localStorage);
  await new Promise((r) => setTimeout(r, 0));
  useFaits.setState({ faits: faitsVides(), chargement: { phase: 'pret', migrationEffectuee: false } });
});

describe('quitter la démonstration', () => {
  it('vide l’appareil et ramène au Pilote, où l’accueil propose de se connecter', async () => {
    await useFaits.getState().adopterFaitsDistants(DEMO);
    expect(await quitterDemonstration(window.localStorage)).toEqual({ vers: '#/pilote' });
    expect(dossierVide(useFaits.getState().faits)).toBe(true);
  });

  // Une seule place pour « Revenir à l'état d'avant » : la démo quittée y chassait le vrai dossier.
  it('ne chasse pas le vrai dossier mis de côté, et mène là où il se reprend', async () => {
    await useFaits.getState().adopterFaitsDistants(VRAI);
    await useFaits.getState().adopterFaitsDistants(DEMO);
    expect(await quitterDemonstration(window.localStorage)).toEqual({ vers: '#/reglages/donnees' });
    expect(JSON.parse(instantaneAvantRemplacement()!.brut).entreprise.nom).toBe('Atelier Exemple');
  });

  // Gardée, la base faisait lire « cet appareil a été vidé » : on demandait s'il fallait vider le compte.
  it('connecté, oublie la dernière synchronisation pour que le compte se recharge', async () => {
    connecter();
    noterSynchronisation(window.localStorage, 'user-1', 3, VRAI);
    await useFaits.getState().adopterFaitsDistants(DEMO);
    expect(await quitterDemonstration(window.localStorage)).toEqual({ vers: '#/reglages/compte' });
    expect(window.localStorage.getItem(CLE_SYNCHRO)).toBeNull();
  });
});
