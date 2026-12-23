/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CLE_CONFIG, CLE_SESSION } from '../../infra/supabase';
import { dateISO } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { etatPilote } from '../../state/selecteurs.pilote';
import { useFaits } from '../../state/store';
import { Pilote } from '../screens/Pilote';
import { CarteARenseigner } from '../screens/Pilote.demarrage';
import { Accueil } from './Accueil';
import { FournisseurToasts } from './Toasts';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-23T09:00:00Z'));
  window.localStorage.clear();
  window.location.hash = '';
  useFaits.setState({ faits: faitsVides(), chargement: { phase: 'pret', migrationEffectuee: false } });
});

const faits = () => useFaits.getState().faits;
const rendre = () => render(<FournisseurToasts><Accueil /></FournisseurToasts>);
const u = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const cliquer = async (role: 'button' | 'radio', name: string) => u().click(await screen.findByRole(role, { name }));
const ecrire = (nom: string | RegExp, valeur: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: valeur } });
const titre = (name: string) => screen.findByRole('heading', { name });

async function ouvrirA(etape: string, o: Partial<Faits> = {}): Promise<void> {
  useFaits.setState({ faits: { ...faitsVides(), aRenseigner: ['entreprise', 'regime', 'vl', 'mission', 'annee', 'foyer', 'iban'], ...o } });
  window.location.hash = `#/pilote/demarrage-${etape}`;
  rendre();
}
const SIRET = '123 456 789 01237'; // Inventé : seule sa clé de contrôle est juste.
const FICHE = {
  siret: '12345678901237', nom: 'CAMILLE DEMO', prenom: 'Camille', nomExploitant: 'DEMO', forme: '1000', adresse: '1 RUE DE L EXEMPLE',
  codePostal: '00000', ville: 'VILLE-DEMO', creeeLe: '2025-09-01', ape: '70.22Z', active: true
};
function connecte(fiche: unknown): void {
  window.localStorage.setItem(CLE_CONFIG, JSON.stringify({ url: 'https://demo.supabase.co', cleAnon: 'cle' }));
  window.localStorage.setItem(CLE_SESSION, JSON.stringify({ jeton: 'j', jetonRafraichissement: 'r', expireLe: Date.now() + 9e6, utilisateurId: 'u', email: 'demo@exemple.test' }));
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => JSON.stringify({ fiche }) }));
}

describe('le parcours entier', () => {
  it('sans compte, de l’entreprise au foyer, et chaque étape s’enregistre', async () => {
    rendre();
    await cliquer('button', 'Commencer');
    await titre('Ton entreprise');
    ecrire('Prénom', 'Camille'); ecrire(/^Nom/, 'Camille Démo'); ecrire('Début d’activité', '2026-09-01');
    await cliquer('button', 'Continuer');

    await titre('Comment es-tu déclaré ?');
    expect(faits().entreprise).toMatchObject({ prenom: 'Camille', debutActivite: '2026-09-01' });
    await cliquer('button', 'Continuer');
    expect(screen.getByRole('alert').textContent).toMatch(/chaque ligne/);
    for (const r of ['Micro-entreprise', 'Services', 'Chaque trimestre']) await cliquer('radio', r);
    await u().click(within(screen.getByRole('radiogroup', { name: /ACRE/ })).getByRole('radio', { name: 'Oui' }));
    await cliquer('radio', 'Je ne sais pas');
    await cliquer('radio', 'Je n’en facture pas');
    await cliquer('button', 'Continuer');

    await titre('Sur quoi travailles-tu en ce moment ?');
    expect(faits().entreprise).toMatchObject({ typeActivite: 'BIC_service', urssafPeriodicite: 'trimestriel', acre: true, tvaDepuis: null });
    ecrire('Client', 'Client Démo'); ecrire(/Tarif par jour/, '400'); ecrire('Début', '2026-11-02'); ecrire(/^Fin/, '2027-04-30');
    expect(screen.getByText('20 jours')).toBeTruthy();
    ecrire('Déjà facturé jusqu’à', '2026-11');
    ecrire('Il te paie à', 'net_30');
    await cliquer('button', 'Continuer');

    await titre('Qu’as-tu encaissé en 2026 ?');
    expect(faits().missions[0]).toMatchObject({ clientNom: 'Client Démo', tjm: 400, debut: '2026-11-02', fin: '2027-04-30', statut: 'active' });
    expect(faits().missions[0]?.entites[0]?.rythmes[0]).toMatchObject({ du: '2026-12-01', au: '2027-04-30' });
    expect(faits().clients[0]).toMatchObject({ nom: 'Client Démo', delaiPaiement: 'net_30' });
    await u().click(screen.getByRole('button', { name: /Écrire un total par mois/ }));
    ecrire(/septembre 2026/, '3 000');
    ecrire('Solde de ton compte', '-120,50');
    await cliquer('radio', '3ᵉ trim.');
    await cliquer('button', 'Continuer');

    await titre('Ton foyer fiscal');
    expect(faits()).toMatchObject({ soldeInitial: -120.5, soldeInitialAu: '2026-12-23' });
    expect(faits().recettes[0]).toMatchObject({ montant: 3000, reprise: true });
    expect(faits().periodesDeclarees).toHaveLength(3);
    ecrire('Parts', '1,5'); await cliquer('radio', 'Seul'); ecrire(/Autres revenus/, '0');
    await cliquer('button', 'Terminer');
    expect(screen.getByRole('alert').textContent).toMatch(/réduit ton impôt/);
    await cliquer('radio', 'Rien de tout ça');
    await cliquer('button', 'Terminer');

    expect(faits()).toMatchObject({ partsFiscales: 1.5, impositionCommune: false, autresRevenusFoyer: 0, foyerAnnee: 2026 });
    // Le foyer est complet : l'impôt se calcule, le Pilote ne redemande rien.
    expect(etatPilote(faits()).foyerIncomplet).toBeNull();
    expect(faits().aRenseigner).toEqual(['iban', 'vl']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('avec le versement libératoire, s’arrête à l’année', async () => {
    await ouvrirA('entreprise', { entreprise: { ...faitsVides().entreprise, versementLiberatoire: true } });
    await titre('Ton entreprise');
    expect(screen.getByText(/1 sur 4/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ton foyer/ })).toBeNull();
  });
});

describe('le SIRET', () => {
  it('trouve l’entreprise, et n’enregistre rien avant « Oui, c’est moi »', async () => {
    connecte(FICHE);
    rendre();
    await cliquer('button', 'Commencer');
    await titre('Quel est ton SIRET ?');
    ecrire('SIRET', '123 456 789 01234');
    await cliquer('button', 'Chercher');
    expect(screen.getByRole('alert').textContent).toMatch(/clé de contrôle/);
    ecrire('SIRET', SIRET);
    await cliquer('button', 'Chercher');
    await titre('C’est bien toi ?');
    expect(faits().entreprise.nom).toBe('');
    await cliquer('button', 'Oui, c’est moi');
    expect(faits().entreprise).toMatchObject({ siret: FICHE.siret, prenom: 'Camille', codeApe: '70.22Z', debutActivite: '2025-09-01', ville: 'VILLE-DEMO' });
  });

  it('dit qu’une société n’est pas calculée, sans rien enregistrer', async () => {
    connecte({ ...FICHE, forme: '5720' });
    rendre();
    await cliquer('button', 'Commencer');
    await titre('Quel est ton SIRET ?');
    ecrire('SIRET', SIRET);
    await cliquer('button', 'Chercher');
    await titre('FREEL ne sait pas encore calculer pour une société');
    expect(screen.getByText('SASU')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Oui, c’est moi' })).toBeNull();
    expect(faits().entreprise.nom).toBe('');
  });

  it('inconnu de l’annuaire, passe à la saisie en gardant le SIRET', async () => {
    connecte(null);
    rendre();
    await cliquer('button', 'Commencer');
    await titre('Quel est ton SIRET ?');
    ecrire('SIRET', SIRET);
    await cliquer('button', 'Chercher');
    await titre('Ton entreprise');
    expect(screen.getByLabelText<HTMLInputElement>(/^SIRET/).value).toBe(SIRET);
  });
});

it('le régime réel est refusé, et rien n’est écrit', async () => {
  await ouvrirA('regime');
  await cliquer('radio', 'Réel');
  await titre('FREEL ne sait pas encore calculer au régime réel');
  expect(faits().aRenseigner).toContain('regime');
});

it('rouvrir l’étape de la mission la corrige, sans en ajouter une', async () => {
  await ouvrirA('mission');
  await titre('Sur quoi travailles-tu en ce moment ?');
  ecrire('Client', 'Client Démo'); ecrire(/Tarif/, '400'); ecrire('Début', '2026-12-01');
  expect(screen.getByText('Jours prévus jusqu’au 31 mars 2027.')).toBeTruthy();
  await cliquer('button', 'Continuer');
  window.location.hash = '#/pilote/demarrage-mission';
  await titre('Sur quoi travailles-tu en ce moment ?');
  ecrire(/Tarif/, '450');
  await cliquer('button', 'Continuer');
  expect(faits().missions).toHaveLength(1);
  expect(faits().missions[0]?.tjm).toBe(450);
});

it('un mois avec TVA demande les deux montants', async () => {
  const e = faitsVides().entreprise;
  await ouvrirA('annee', { entreprise: { ...e, debutActivite: dateISO('2026-10-01'), tvaDepuis: '2026-11' as never } });
  await u().click(await screen.findByRole('button', { name: /Écrire un total par mois/ }));
  expect(screen.getAllByLabelText(/TVA$/)).toHaveLength(2);
  ecrire(/novembre 2026.*TVA/, '200'); ecrire(/novembre 2026.*HT/, '1000');
  await cliquer('button', 'Terminer');
  expect(faits().recettes[0]).toMatchObject({ montant: 1000, tvaCollectee: 200 });
});

it('l’adresse n’ouvre rien sur un dossier commencé sans le démarrage', async () => {
  useFaits.setState({ faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, prenom: 'Camille' } } });
  window.location.hash = '#/pilote/demarrage';
  rendre();
  await vi.waitFor(() => expect(window.location.hash).toBe('#/pilote'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

describe('la carte du Pilote', () => {
  it('liste ce qui manque, chaque ligne sur sa question', () => {
    useFaits.setState({ faits: { ...faitsVides(), aRenseigner: ['annee', 'iban'] } });
    render(<CarteARenseigner />);
    expect(screen.getByRole('heading', { name: 'Il reste 2 choses à renseigner' })).toBeTruthy();
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['#/pilote/demarrage-annee', '#/reglages/factures/iban']);
  });

  it('le Pilote dit ce qu’il attend, au lieu d’un compte et d’une année à zéro', async () => {
    useFaits.setState({ faits: { ...faitsVides(), aRenseigner: ['annee'] } });
    render(<FournisseurToasts><Pilote /></FournisseurToasts>);
    expect(await screen.findByRole('heading', { name: 'Ton compte et ton année' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Ton année 2026' })).toBeNull();
    // Foyer pas encore dit, et rien d'imposable : aucun montant à l'écran, donc rien de sous-évalué.
    expect(screen.queryByText('Montants sous-évalués')).toBeNull();
  });

  it('se tait sur un dossier d’avant le démarrage, et une fois tout rempli', () => {
    const { container, rerender } = render(<CarteARenseigner />);
    expect(container.innerHTML).toBe('');
    useFaits.setState({ faits: { ...faitsVides(), aRenseigner: [] } });
    rerender(<CarteARenseigner />);
    expect(container.innerHTML).toBe('');
  });
});
