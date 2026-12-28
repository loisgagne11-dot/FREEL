/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { FichierCfe } from '../../domain/calculs/communeCfe';
import { dateISO, euros } from '../../domain/types';
import type { Echeance } from '../../domain/calculs/provisions';
import { type Faits, faitsVides, type Recette } from '../../state/schema';
import { useFaits } from '../../state/store';
import { FOYER_SANS_ALLEGEMENT } from '../../test/foyer';
import { Outils } from './Outils';

const LE = new Date('2026-11-30T09:00:00Z');

/* Une commune inventée : elle publie sa base jusqu'à 32 600 € de chiffre d'affaires, pas au-delà. */
const COMMUNES: FichierCfe = { taux: 2025, bases: 2026, grilles: [[300, 600, 0, 0, 0, 0]], communes: [['Ville-Test', '00000', 25, 0]] };

const recette = (montant: number, le: string, id = le): Recette => ({
  id, clientNom: 'Client', libelle: 'Prestation', montant: euros(montant), emiseLe: dateISO(le), encaisseeLe: dateISO(le),
  modeReglement: 'virement', numero: id
});
const avis = (annee: number, montant: number): Echeance => ({
  id: `cfe-${annee}`, nature: 'cfe', montant: euros(montant), echeanceLe: dateISO(`${annee}-12-15`), payeeLe: null, montantPaye: null
});
const FOYER = { partsFiscales: 1, autresRevenusFoyer: euros(0), ...FOYER_SANS_ALLEGEMENT };

function semer(reste: Partial<Faits> = {}, entreprise: Partial<Faits['entreprise']> = {}): void {
  const base = faitsVides();
  useFaits.setState({ faits: { ...base, entreprise: { ...base.entreprise, debutActivite: dateISO('2022-01-01'), ...entreprise }, ...reste } });
}
const SIEGE = { codePostal: '00000', ville: 'Ville-Test' };

async function ouvrir(vue = '', annee?: number, onAnnee?: (a: number) => void) {
  window.location.hash = `#/simulateurs${vue}`;
  render(<Outils {...(annee === undefined ? {} : { annee })} {...(onAnnee === undefined ? {} : { onAnnee })} />);
  await waitFor(() => expect(screen.queryByText('Chargement…')).toBeNull());
}
/** Le texte de l'écran, espaces insécables compris. */
const texte = (): string => (document.body.textContent ?? '').replace(/[\s\u00a0\u202f]+/gu, ' ');
const champ = (nom: string | RegExp) => screen.getByLabelText<HTMLInputElement>(nom);
const valeur = (nom: string | RegExp): string => champ(nom).value.replace(/[\u00a0\u202f]/gu, ' ');
const saisir = (nom: string | RegExp, v: string) => fireEvent.change(champ(nom), { target: { value: v } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: LE });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => COMMUNES })));
  semer();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('l’écran Simulateurs', () => {
  it('montre un simulateur à la fois, chacun à son adresse', async () => {
    await ouvrir();
    expect(screen.getByRole('heading', { level: 1, name: 'Simulateurs' })).toBeTruthy();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Impôt sur le revenu', 'Versement libératoire', 'Frais réels', 'CFE']);
    expect(screen.getByRole('heading', { name: 'Ton revenu de 2026' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Ce qui fait ta CFE' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'CFE' }));
    expect(await screen.findByRole('heading', { name: 'Ce qui fait ta CFE' })).toBeTruthy();
    expect(window.location.hash).toBe('#/simulateurs/cfe');
  });

  it('n’enregistre rien : une saisie ne touche pas aux faits', async () => {
    semer({ recettes: [recette(40000, '2026-03-20')], ...FOYER });
    const avant = JSON.stringify(useFaits.getState().faits);
    await ouvrir();
    saisir('Chiffre d’affaires HT', '70000');
    saisir('Versements PER', '2000');
    expect(JSON.stringify(useFaits.getState().faits)).toBe(avant);
    fireEvent.click(screen.getByRole('button', { name: 'Revenir à tes données' }));
    expect(valeur('Chiffre d’affaires HT')).toBe('40 000');
  });
});

describe('l’impôt', () => {
  it('part de l’encaissé, et suit l’année', async () => {
    semer({ recettes: [recette(8000, '2025-03-20'), recette(12000, '2026-03-20')] });
    const onAnnee = vi.fn();
    await ouvrir('', 2026, onAnnee);
    expect(valeur('Chiffre d’affaires HT')).toBe('12 000');
    fireEvent.click(screen.getByRole('button', { name: 'Année précédente' }));
    expect(onAnnee).toHaveBeenCalledWith(2025);
    cleanup();
    await ouvrir('', 2025);
    expect(valeur('Chiffre d’affaires HT')).toBe('8 000');
  });

  it('compte les factures à recevoir, et dit la part prévue', async () => {
    semer({ recettes: [recette(12000, '2026-03-20'), { ...recette(5000, '2026-11-20'), encaisseeLe: null, modeReglement: null }] });
    await ouvrir();
    expect(valeur('Chiffre d’affaires HT')).toBe('17 000');
    // Encaissé ou projeté : écrit à côté du montant (28/12), jamais un projeté qui se lirait comme acquis.
    expect(texte()).toContain('projeté au 31 décembre : 12 000 € encaissés, 5 000 € attendus');
  });

  it('écrit l’impôt de chaque tranche, le total, le taux moyen et le CA avant la suivante', async () => {
    // 60 000 € → 39 600 € imposables : 11 % de 17 979 + 30 % de 10 021.
    semer({ recettes: [recette(60000, '2026-03-20')], ...FOYER });
    await ouvrir();
    expect(texte()).toMatch(/1 978 €/u);
    expect(texte()).toMatch(/3 006 €/u);
    expect(texte()).toMatch(/taux moyen 12,6 %/u);
    expect(screen.getByText('Impôt du foyer 2026').parentElement?.textContent?.replace(/\s/gu, ' ')).toContain('4 984 €');
    // (84 577 − 39 600) / 0,66.
    expect(texte()).toMatch(/Encore 68 147 € de CA HT ?avant la tranche à 41 %/u);
    expect(texte()).toMatch(/le plafond du micro, 83 600 € HT/u);
  });

  it('applique la décote', async () => {
    semer({ recettes: [recette(22720, '2026-03-20')], ...FOYER });
    await ouvrir();
    expect(screen.getByText('Décote')).toBeTruthy();
  });

  it('dit à quoi il manque un foyer, et où le renseigner', async () => {
    semer({ recettes: [recette(60000, '2026-03-20')] });
    await ouvrir();
    expect(texte()).toContain('Pour une personne seule, sans autre revenu : ton foyer n’est pas renseigné.');
    expect(screen.getByRole('link', { name: 'Le renseigner' }).getAttribute('href')).toBe('#/reglages/impot');
  });

  it('laisse changer la situation, les pensions, les réductions et les crédits', async () => {
    semer({ recettes: [recette(60000, '2026-03-20')], ...FOYER });
    await ouvrir();
    fireEvent.click(screen.getByRole('button', { name: /Pensions, réductions/ }));
    saisir('Réductions d’impôt', '500');
    expect(texte()).toMatch(/−500 € par rapport à tes données/u);
    fireEvent.change(screen.getByLabelText('Situation'), { target: { value: 'commune' } });
    expect(screen.getByLabelText('Parts du foyer').textContent).toBe('2');
    expect(champ('Pensions versées')).toBeTruthy();
    expect(champ('Crédits d’impôt')).toBeTruthy();
  });

  it('dit quand la situation, non renseignée, change le montant', async () => {
    semer({ recettes: [recette(60000, '2026-03-20')], ...FOYER, partsFiscales: 2, impositionCommune: null });
    await ouvrir();
    expect(texte()).toContain('Seul ou en couple, le montant change : le plus élevé est retenu.');
  });

  it('donne les seuils, leur source et le jour où on l’a lue', async () => {
    await ouvrir();
    const seuils = screen.getByText('Seuils et source').closest('details') as HTMLElement;
    expect(within(seuils).getAllByRole('row', { hidden: true })).toHaveLength(6);
    expect(seuils.textContent).toMatch(/service-public\.gouv\.fr.*vérifié le/u);
    expect(seuils.textContent).not.toContain('https://');
  });
});

describe('le versement libératoire', () => {
  it('dit non au-dessus du plafond, de combien, et la prochaine date', async () => {
    semer({ recettes: [recette(60000, '2026-03-20')], ...FOYER });
    await ouvrir('/liberatoire');
    // 39 600 − 29 579 : le revenu de 2026 ouvre l'option de 2028.
    expect(texte()).toContain('Non, 10 021 € au‑dessus du plafond.');
    expect(texte()).toContain('Prochaine demande au plus tard le 30 septembre 2027.');
  });

  it('dit oui, de combien, sous le plafond', async () => {
    semer({ recettes: [recette(40000, '2026-03-20')], ...FOYER });
    await ouvrir('/liberatoire');
    expect(texte()).toMatch(/Oui, [\d ]+ € d’impôt en moins\. ?À demander à l’Urssaf/u);
  });

  it('dit non quand on y a droit sans y gagner', async () => {
    semer({ recettes: [recette(12000, '2026-03-20')], ...FOYER });
    await ouvrir('/liberatoire');
    // Rien au barème ; 2,2 % de 12 000 € au libératoire.
    expect(texte()).toContain('Non, tu paierais 264 € de plus.');
    expect(texte()).toContain('Tu y as droit, sans y gagner.');
  });

  it('ne répond pas sans le foyer, et mène à lui', async () => {
    semer({ recettes: [recette(40000, '2026-03-20')] });
    await ouvrir('/liberatoire');
    expect(texte()).toContain('On ne peut pas encore répondre.');
    expect(screen.getByRole('link', { name: 'Les renseigner' }).getAttribute('href')).toBe('#/reglages/impot');
  });

  it('suit ce qu’on essaie dans l’onglet Impôt', async () => {
    semer({ recettes: [recette(60000, '2026-03-20')], ...FOYER });
    await ouvrir();
    saisir('Chiffre d’affaires HT', '40000');
    fireEvent.click(screen.getByRole('tab', { name: 'Versement libératoire' }));
    expect(await screen.findByText(/d’impôt en moins/)).toBeTruthy();
  });
});

describe('les frais réels', () => {
  it('compare au micro, et bascule quand les frais dépassent l’équilibre', async () => {
    semer({ recettes: [recette(60000, '2026-03-20')], ...FOYER });
    await ouvrir('/frais-reels');
    expect(texte()).toMatch(/Non, le micro te laisse ≈ [\d ]+ € de plus\. ?Choix ouvert jusqu’au 20 mai 2027/u);
    expect(texte()).toMatch(/le réel gagne à partir de [\d ]+ €/u);
    saisir('Tes frais de 2026', '30000');
    expect(texte()).toMatch(/Oui, le réel te laisse ≈ [\d ]+ € de plus/u);
    expect(texte()).toContain('Ajoute à tes frais le coût d’un comptable');
  });

  it('répond même quand un mois de l’année est sous l’ACRE, et le dit', async () => {
    semer({ recettes: [recette(60000, '2026-10-20')], ...FOYER }, { acre: true, debutActivite: dateISO('2026-01-01') });
    await ouvrir('/frais-reels');
    expect(texte()).toContain('le micro te laisse');
    expect(texte()).toContain('Calculé sans l’ACRE');
  });

  it('s’abstient quand le foyer n’est pas renseigné', async () => {
    semer({ recettes: [recette(60000, '2026-03-20')] });
    await ouvrir('/frais-reels');
    expect(texte()).toContain('On ne peut pas encore répondre.');
    expect(screen.getByRole('link', { name: 'Renseigner ton foyer' })).toBeTruthy();
  });

  it('de janvier à mai, propose les deux exercices ouverts, celui qui périme d’abord', async () => {
    vi.setSystemTime(new Date('2027-02-10T09:00:00Z'));
    semer({ recettes: [recette(60000, '2026-03-20')], ...FOYER });
    await ouvrir('/frais-reels');
    expect(screen.getByText('Les déclarer pour 2026 ?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Année suivante' }));
    expect(screen.getByText('Les déclarer pour 2027 ?')).toBeTruthy();
  });
});

describe('la CFE', () => {
  it('prend la base et le taux de la commune du siège', async () => {
    semer({ recettes: [recette(20000, '2024-05-01')] }, SIEGE);
    await ouvrir('/cfe');
    await waitFor(() => expect(valeur('Taux')).toBe('25'));
    expect(valeur('Base minimum')).toBe('600');
    // La commune retenue se lit sur sa propre ligne, et l'adresse dont elle vient est à un lien.
    expect(screen.getByText('Commune du siège').parentElement?.textContent).toMatch(/Commune du siège.*Ville-Test/u);
    expect(screen.getByRole('link', { name: 'Voir l’adresse' }).getAttribute('href')).toBe('#/reglages/profil');
    // 600 × 25 % = 150, plus 3 % = 154,5 — l'année suivante dit aussi son montant.
    expect(texte()).toMatch(/À payerau plus tard le 15 décembre 2026 ?≈ 155 €/u);
    expect(screen.getByRole('link', { name: 'Saisir l’avis' }).getAttribute('href')).toBe('#/obligations/cfe-paiement-2026');
  });

  it('n’envoie ni le code postal ni la ville', async () => {
    semer({}, SIEGE);
    await ouvrir('/cfe');
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const adresses = vi.mocked(fetch).mock.calls.map((c) => String(c[0]));
    expect(adresses.every((a) => a.endsWith('cfe/00.json'))).toBe(true);
  });

  it('n’invente pas une base que la commune ne publie pas', async () => {
    semer({ recettes: [recette(60000, '2024-05-01')] }, SIEGE);
    await ouvrir('/cfe');
    await waitFor(() => expect(texte()).toContain('non publiée pour ta commune : de 250 € à 2 509 €'));
    expect(texte()).toContain('Il manque la base minimum : recopie-la depuis ton avis.');
    saisir('Base minimum', '1000');
    expect(texte()).toMatch(/≈ 258 €/u);
    saisir('Base minimum', '9000');
    expect(texte()).toContain('hors de la fourchette');
  });

  it('sans adresse, la demande et laisse saisir', async () => {
    semer({ recettes: [recette(20000, '2024-05-01')] });
    await ouvrir('/cfe');
    expect(screen.getByRole('link', { name: 'La renseigner' }).getAttribute('href')).toBe('#/reglages/profil');
    saisir('Base minimum', '600');
    saisir('Taux', '25');
    expect(texte()).toMatch(/15 décembre 2026 ?155 €/u);
  });

  it('exonère l’année de création, et rappelle la 1447-C', async () => {
    semer({}, { debutActivite: dateISO('2026-03-01') });
    await ouvrir('/cfe');
    expect(texte()).toContain('l’année de création est exonérée');
    expect(texte()).toMatch(/1447-C au plus tard le/u);
    expect(screen.queryByLabelText('Base minimum')).toBeNull();
  });

  it('dispense à 5 000 € ou moins, sous le masque des montants', async () => {
    semer({ recettes: [recette(4000, '2024-05-01')] });
    await ouvrir('/cfe');
    expect(screen.getByText('5 000 € de chiffre d’affaires ou moins').closest('[data-montant]')).toBeTruthy();
  });

  it('ramène à douze mois : 3 900 € en six mois ne dispensent pas', async () => {
    semer({ recettes: [recette(3900, '2025-09-01')] }, { debutActivite: dateISO('2025-07-01') });
    await ouvrir('/cfe');
    expect(texte()).toContain('3 900 € en 6 mois, ramenés à 12');
    expect(texte()).not.toContain('Rien à payer');
  });

  it('constate l’avis déjà saisi, et ne le redemande pas', async () => {
    semer({ recettes: [recette(20000, '2024-05-01')], echeances: [avis(2026, 410)] }, SIEGE);
    await ouvrir('/cfe');
    expect(texte()).toMatch(/ton avis, compté dans le dû ?410 €/u);
    expect(screen.queryByRole('link', { name: 'Saisir l’échéance' })).toBeNull();
  });
});
