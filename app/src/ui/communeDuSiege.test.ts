import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { faitsVides } from '../state/schema';
import { useFaits } from '../state/store';
import { retenirLaCommune } from './communeDuSiege';

const FICHIER = { taux: 2025, bases: 2026, grilles: [[1, 2, 3, 4, 5, 6]], communes: [['VILLE-EXEMPLE', '00100', 30, 0]] };
const poser = (ville = 'Ville Exemple'): void => {
  const f = faitsVides();
  useFaits.setState({ faits: { ...f, entreprise: { ...f.entreprise, codePostal: '00100', ville } } });
};
const servir = (avant?: () => void) => vi.stubGlobal('fetch', vi.fn(async () => { avant?.(); return { ok: true, json: async () => FICHIER }; }));
beforeEach(() => { poser(); });
afterEach(() => { vi.unstubAllGlobals(); useFaits.setState({ faits: faitsVides() }); });

it('retient la commune avec l’adresse, et ne réécrit rien la fois d’après', async () => {
  servir();
  await retenirLaCommune();
  const { faits } = useFaits.getState();
  expect(faits.communeCfe).toMatchObject({ codePostal: '00100', commune: { taux: 30, anneeBases: 2026 } });
  await retenirLaCommune();
  expect(useFaits.getState().faits).toBe(faits);
});

it('garde ce qui a été saisi pendant la lecture du fichier', async () => {
  servir(() => { useFaits.setState((e) => ({ faits: { ...e.faits, joursDeReposParAn: 31 } })); });
  await retenirLaCommune();
  expect(useFaits.getState().faits).toMatchObject({ joursDeReposParAn: 31, communeCfe: { ville: 'Ville Exemple' } });
});

it('hors ligne, garde le relevé d’avant', async () => {
  servir();
  await retenirLaCommune();
  const { faits } = useFaits.getState();
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('hors ligne'); }));
  await retenirLaCommune();
  expect(useFaits.getState().faits).toBe(faits);
});
