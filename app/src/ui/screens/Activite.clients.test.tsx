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
/** La page ouvre sur l'année : une fiche se choisit dans la liste. */
const ouvrir = async (nom: string): Promise<HTMLElement> => {
  render(<Factures />);
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(nom) }));
  return fiche(nom);
};
const texte = (e: HTMLElement): string => (e.textContent ?? '').replace(/[\s  ]+/g, ' ');

describe('la page Clients au bureau', () => {
  it('montre dans la fiche d’un client toutes ses coordonnées', async () => {
    const f = await ouvrir('Agence Démo Conseil');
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
    await screen.findByRole('region', { name: 'Tous tes clients en 2026' });
    await userEvent.click(screen.getByRole('button', { name: 'Année précédente' }));
    expect(await screen.findByRole('region', { name: 'Tous tes clients en 2025' })).toBeTruthy();
  });

  it('mène « Nouvelle facture » à une facture au nom du client', async () => {
    const lien = within(await ouvrir('Agence Démo Conseil')).getByRole('link', { name: 'Nouvelle facture' });
    expect(lien.getAttribute('href')).toBe('#/facture/nouvelle:Agence%20D%C3%A9mo%20Conseil');
  });

  it('propose de créer la fiche d’un client qui n’est que sur des factures, son nom repris', async () => {
    useFaits.setState({ faits: { ...faitsVides(), recettes: [facture('a', 'Sans Fiche Démo', '2026-12-01', null)] } });
    await userEvent.click(within(await ouvrir('Sans Fiche Démo')).getByRole('button', { name: 'Créer sa fiche' }));
    expect((await screen.findByLabelText<HTMLInputElement>(/^Nom/)).value).toBe('Sans Fiche Démo');
  });

  it('réclame le numéro de TVA d’un client européen, et relance une facture en retard', async () => {
    useFaits.setState({ faits: { ...faitsVides(), clients: [belge],
      recettes: [facture('r', belge.nom, '2026-10-01', null)] } });
    const f = await ouvrir(belge.nom);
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

/* La mission de l'agence partagée entre deux clients finaux à partir de juillet. */
const deuxFinaux = () => {
  const jeu = chargerJeu();
  const [m, ...autres] = jeu.missions;
  const a = m?.entites[0];
  const dernier = a?.rythmes[1];
  if (m === undefined || a === undefined || dernier === undefined) throw new Error('jeu d’essai changé');
  const partage = { ...dernier, du: dateISO('2026-07-01'), au: dateISO('2026-12-31') };
  useFaits.setState({ faits: { ...jeu, missions: [{ ...m, entites: [
    { ...a, nom: 'Client Final A', rythmes: [a.rythmes[0]!, { ...dernier, au: dateISO('2026-06-30') },
      { ...partage, parJour: { lun: 1, mar: 1 } }, ...a.rythmes.slice(2)] },
    { ...a, id: 'ent-b', nom: 'Client Final B', ajustements: {}, rythmes: [{ ...partage, parJour: { mer: 1, jeu: 1 } }] }
  ] }, ...autres] } });
};

describe('la page Clients s’ouvre sur l’année, tous clients réunis', () => {
  const lAnnee = () => screen.findByRole('region', { name: 'Tous tes clients en 2026' });

  it('dit l’encaissé, l’attendu, le délai, les mois et les paiements', async () => {
    render(<Factures />);
    const t = texte(await lAnnee());
    for (const attendu of ['2 clients facturés, 12 factures payées', '6 589 €HT, de janvier à novembre',
      '9 000 €HT, soit 10 800 € TTC', 'rien en retard, prochaine échéance dans 16 jours', '26 joursdélai habituel',
      'novembre : 7 200 € reçus, 1 500 € remboursés', 'dans 25 jours', '4 jours en avance',
      'Voir les 12 factures payées']) expect(t).toContain(attendu);
    expect(screen.queryByRole('region', { name: /^Fiche de/ })).toBeNull();
  });

  it('revient à l’année par le total de la liste', async () => {
    await ouvrir('Agence Démo Conseil');
    await userEvent.click(screen.getByRole('button', { name: /Tous tes clients/ }));
    expect(await lAnnee()).toBeTruthy();
    expect(window.location.hash).toBe('#/factures/clients');
  });

  it('partage l’encaissé entre clients finaux, ou entre clients facturés', async () => {
    deuxFinaux();
    render(<Factures />);
    const r = await lAnnee();
    expect(texte(within(r).getByRole('list', { name: 'Encaissé par client final' })))
      .toBe('Client Final A57 685 €120 jours, Agence Démo Conseil80 %Client Final B12 395 €26 jours, Agence Démo Conseil17 %'
        + 'Société Démo Direct2 400 €4 jours, en direct3 %');
    await userEvent.click(within(r).getByRole('button', { name: 'Client facturé' }));
    expect(texte(within(r).getByRole('list', { name: 'Encaissé par client facturé' })))
      .toBe('Agence Démo Conseil70 080 €11 factures97 %Société Démo Direct2 400 €1 facture3 %');
  });

  it('montre sur la fiche d’une agence ses clients finaux, et rien quand il n’y en a qu’un', async () => {
    deuxFinaux();
    const f = await ouvrir('Agence Démo Conseil');
    expect(within(f).getByRole('heading', { name: /Ses clients finaux/ })).toBeTruthy();
    cleanup();
    const g = await ouvrir('Société Démo Direct');
    expect(within(g).queryByRole('heading', { name: /Ses clients finaux/ })).toBeNull();
  });
});

describe('la page Clients au téléphone', () => {
  beforeEach(() => telephone(true));

  it('met sous la liste les mois et le partage, les paiements repliés sous leur montant', async () => {
    render(<Factures />);
    expect(await screen.findByRole('region', { name: 'Mois par mois' })).toBeTruthy();
    const pli = screen.getByRole('button', { name: /^Paiements/ });
    expect(texte(pli)).toContain('HT, à encaisser dès le 31 déc.9 000 €');
    expect(pli.getAttribute('aria-expanded')).toBe('false');
  });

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
