/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { faitsVides } from '../../state/schema';
import { dateISO, euros, mois } from '../../domain/types';
import { useFaits } from '../../state/store';
import { Factures } from './Factures';

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  window.location.hash = '#/factures';
});

/**
 * FACTURES A SON ENTRÉE (lot 51, décision 1) : LE FACTURIER ET LES CLIENTS.
 *
 * Les factures étaient un onglet d'Activité, qu'on atteignait en traversant
 * le planning. Leur écran porte la liste et le carnet des clients — leur
 * fiche porte le délai et l'adresse qu'une facture imprime.
 */
describe('l’écran Factures', () => {
  it('ouvre le facturier par défaut, avec l’onglet Clients à côté', async () => {
    render(<Factures />);
    expect(screen.getByRole('tab', { name: /^Factures/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /^Clients/ })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Nouvelle facture' })).toBeTruthy();
  });

  /* Lot 69 bis : le lien d'une pièce du dossier de TVA ouvre le panneau de sa
     facture, où qu'elle soit dans la liste. Valeurs fictives. */
  it('ouvre « TVA à ta charge » sur la facture que l’adresse désigne', async () => {
    useFaits.setState({ faits: {
      ...faitsVides(),
      entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-01') },
      recettes: [{ id: 'r-ancienne', clientNom: 'Client démo', libelle: 'Prestation', montant: euros(1200),
        tvaCollectee: euros(0), emiseLe: dateISO('2026-02-27'), encaisseeLe: dateISO('2026-03-20'),
        modeReglement: 'virement', numero: 'F-1', moisFacture: mois('2026-02') }]
    } });
    window.location.hash = '#/factures/tva-r-ancienne';
    render(<Factures />);
    expect(await screen.findByRole('button', { name: /^Oui, je la paie moi-même/u })).toBeTruthy();
  });

  /* Lot 95 : « Voir ses factures », sur la fiche d'un client. Toutes les
     périodes : ses factures de l'an dernier sont justement celles qu'on y cherche. */
  it('ouvre les factures du client que l’adresse désigne, de toutes les années', async () => {
    const facture = (id: string, clientNom: string, emiseLe: string) => ({
      id, clientNom, libelle: `Prestation ${id}`, montant: euros(1200), tvaCollectee: euros(0),
      emiseLe: dateISO(emiseLe), encaisseeLe: null, modeReglement: null, numero: id
    });
    useFaits.setState({ faits: {
      ...faitsVides(),
      recettes: [facture('A', 'Société & Démo', '2025-02-27'), facture('B', 'Autre démo', '2026-05-27')]
    } });
    window.location.hash = `#/factures/client-${encodeURIComponent('Société & Démo')}`;
    render(<Factures />);
    expect(await screen.findByText('Prestation A')).toBeTruthy();
    expect(screen.queryByText('Prestation B')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tout' }).getAttribute('aria-pressed')).toBe('true');
  });

  /* « Relancer », depuis « À encaisser » de l'Analyse (28/12). Payée entre-temps, elle ne se relance pas. */
  it.each([[null, true], ['2026-05-20', false]] as const)('ouvre la relance que l’adresse désigne, si elle est encore due (%s)', async (payee, ouverte) => {
    useFaits.setState({ faits: {
      ...faitsVides(),
      recettes: [{ id: 'due', clientNom: 'Client démo', libelle: 'Prestation', montant: euros(1200), tvaCollectee: euros(0),
        emiseLe: dateISO('2026-03-27'), echeanceLe: dateISO('2026-04-26'), encaisseeLe: payee === null ? null : dateISO(payee), modeReglement: null, numero: 'F-9' }]
    } });
    window.location.hash = '#/factures/relance-due';
    render(<Factures />);
    await screen.findByRole('heading', { name: 'Factures' });
    if (ouverte) expect(await screen.findByRole('dialog', { name: 'Relancer' })).toBeTruthy();
    else expect(screen.queryByRole('dialog', { name: 'Relancer' })).toBeNull();
  });

  /* L'adresse vient de l'extérieur : « %E0%A4%A » fait lever `decodeURIComponent`. */
  it('ouvre toutes les factures quand l’adresse est mal formée', async () => {
    window.location.hash = '#/factures/client-%E0%A4%A';
    render(<Factures />);
    expect(await screen.findByRole('heading', { name: 'Factures' })).toBeTruthy();
  });

  it('s’ouvre sur l’année', () => {
    render(<Factures />);
    expect(screen.getByRole('button', { name: 'Année' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('ouvre les clients quand l’adresse les désigne', async () => {
    window.location.hash = '#/factures/clients';
    render(<Factures />);
    expect(screen.getByRole('tab', { name: /^Clients/ }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText(/Aucun client enregistré/)).toBeTruthy();
  });

  it('écrit l’onglet choisi dans l’adresse', async () => {
    render(<Factures />);
    await userEvent.click(screen.getByRole('tab', { name: /^Clients/ }));
    expect(window.location.hash).toBe('#/factures/clients');
    await userEvent.click(screen.getByRole('tab', { name: /^Factures/ }));
    expect(window.location.hash).toBe('#/factures');
  });

  it('mène « Nouvelle facture » à la rédaction', async () => {
    render(<Factures />);
    await userEvent.click(await screen.findByRole('button', { name: 'Nouvelle facture' }));
    expect(window.location.hash).toBe('#/facture/nouvelle');
  });
});
