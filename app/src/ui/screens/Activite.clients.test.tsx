/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Client, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { dateISO, euros } from '../../domain/types';
import { chargerJeu, le } from '../../test/jeu-d-essai';
import { Factures } from './Factures';

const telephone = (oui: boolean): void => {
  vi.stubGlobal('matchMedia', () => ({ matches: oui, addEventListener: () => {}, removeEventListener: () => {} }));
};
const facture = (id: string, clientNom: string, emise: string, payee: string | null, plus: Partial<Recette> = {}): Recette => ({
  id, clientNom, libelle: 'Prestation', montant: euros(900), tvaCollectee: euros(0), emiseLe: dateISO(emise),
  encaisseeLe: payee === null ? null : dateISO(payee), modeReglement: 'virement', numero: `F-${id}`, ...plus
} as Recette);
const belge: Client = {
  id: 'c-be', nom: 'Client Belge Démo', adresse: '', siret: '', email: '', delaiPaiement: 'net_30', pays: 'BE', tvaIntracom: ''
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(le(2026, 12, 15));
  telephone(false);
  useFaits.setState({ faits: chargerJeu() });
  window.location.hash = '#/factures/clients';
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const fiche = (nom: string) => screen.findByRole('region', { name: `Fiche de ${nom}` });
const texte = (e: HTMLElement): string => (e.textContent ?? '').replace(/[\s  ]+/g, ' ');

describe('la page Clients au bureau', () => {
  it('montre la liste et la fiche du premier client, avec toutes ses coordonnées', async () => {
    render(<Factures />);
    const f = await fiche('Agence Démo Conseil');
    const t = texte(f);
    for (const attendu of ['Client depuis avril 2025', '2 factures sans TVA', '2 000 € à ta charge', '8 640 € TTC',
      '26 jours', 'prévu 30 jours fin de mois', 'Attendue le 31 décembre, dans 16 jours', 'vers le 26 décembre',
      'Il n’a jamais dépassé la date prévue.', 'Les 12 dernières des 19 factures réglées', 'Courriel', 'Adresse',
      'SIRET', 'France', 'Délai prévu', 'Lieu habituel', 'Conseil en organisation']) expect(t).toContain(attendu);
  });

  it('ouvre la fiche touchée, et l’écrit dans l’adresse', async () => {
    render(<Factures />);
    await userEvent.click(await screen.findByRole('button', { name: /Société Démo Direct/ }));
    const f = await fiche('Société Démo Direct');
    expect(texte(f)).toContain('Il a dépassé la date prévue une fois, de 1 jour.');
    expect(window.location.hash).toMatch(/^#\/factures\/clients-.+/);
  });

  it('change d’année depuis le titre', async () => {
    render(<Factures />);
    await fiche('Agence Démo Conseil');
    await userEvent.click(screen.getByRole('button', { name: 'Année précédente' }));
    expect(screen.getAllByText(/Facturé en 2025/).length).toBeGreaterThan(0);
  });

  it('mène « Nouvelle facture » à une facture au nom du client', async () => {
    render(<Factures />);
    const lien = within(await fiche('Agence Démo Conseil')).getByRole('link', { name: 'Nouvelle facture' });
    expect(lien.getAttribute('href')).toBe('#/facture/nouvelle:Agence%20D%C3%A9mo%20Conseil');
  });

  it('propose de créer la fiche d’un client qui n’est que sur des factures, son nom repris', async () => {
    useFaits.setState({ faits: { ...faitsVides(), recettes: [facture('a', 'Sans Fiche Démo', '2026-12-01', null)] } });
    render(<Factures />);
    await userEvent.click(within(await fiche('Sans Fiche Démo')).getByRole('button', { name: 'Créer sa fiche' }));
    expect((await screen.findByLabelText<HTMLInputElement>(/^Nom/)).value).toBe('Sans Fiche Démo');
  });

  it('réclame le numéro de TVA d’un client européen, et relance une facture en retard', async () => {
    useFaits.setState({ faits: { ...faitsVides(), clients: [belge],
      recettes: [facture('r', belge.nom, '2026-10-01', null)] } });
    render(<Factures />);
    const f = await fiche(belge.nom);
    expect(texte(f)).toContain('N° de TVA manquant');
    expect(texte(f)).toContain('en retard de 45 jours');
    await userEvent.click(within(f).getByRole('button', { name: 'Relancer' }));
    await userEvent.click(await screen.findByRole('button', { name: /J’ai envoyé/ }));
    expect(useFaits.getState().faits.recettes[0]?.relancesLe).toEqual(['2026-12-15']);
  });

  it('sans aucun client, dit quoi faire', async () => {
    useFaits.setState({ faits: faitsVides() });
    render(<Factures />);
    expect(await screen.findByText(/Aucun client enregistré/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Ajouter un client' })).toHaveLength(1);
  });
});

describe('la page Clients au téléphone', () => {
  beforeEach(() => telephone(true));

  it('montre la liste d’abord, puis la fiche, et rend le focus à la ligne au retour', async () => {
    render(<Factures />);
    const ligne = await screen.findByRole('button', { name: /Société Démo Direct/ });
    expect(screen.queryByRole('region', { name: /^Fiche de/ })).toBeNull();
    await userEvent.click(ligne);
    const f = await fiche('Société Démo Direct');
    expect(document.activeElement?.textContent).toBe('Société Démo Direct');
    expect(within(f).getByRole('button', { name: /Il te doit/ }).getAttribute('aria-expanded')).toBe('true');
    expect(within(f).getByRole('button', { name: /Ses coordonnées/ }).getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(within(f).getByRole('button', { name: /Tous les clients/ }));
    const retour = await screen.findByRole('button', { name: /Société Démo Direct/ });
    expect(document.activeElement).toBe(retour);
  });

  it('ouvre la liste sur une adresse qui ne désigne plus personne', async () => {
    window.location.hash = '#/factures/clients-disparu';
    render(<Factures />);
    expect(await screen.findByRole('button', { name: /Agence Démo Conseil/ })).toBeTruthy();
  });
});
