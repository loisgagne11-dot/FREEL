/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Obligations } from './Obligations';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  // 15 octobre 2026 : régime simplifié, la déclaration est la CA12 de l'année.
  vi.setSystemTime(new Date('2026-10-15T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
});

function semer(m: Partial<Faits> = {}): void {
  useFaits.setState({
    faits: {
      ...faitsVides(),
      entreprise: { ...faitsVides().entreprise, tvaDepuis: dateISO('2025-01-01') },
      ...m
    } as Faits
  });
}

const recette = (
  id: string, encaisseeLe: string | null, montant: number, tva: number | null
) => ({
  id, clientNom: 'Client', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO('2026-06-01'),
  encaisseeLe: encaisseeLe === null ? null : dateISO(encaisseeLe),
  modeReglement: 'virement' as const, numero: id,
  tvaCollectee: tva === null ? null : euros(tva)
});

/**
 * Le panneau des lignes s'ouvre depuis les registres — et son module arrive à
 * la demande. On attend donc son arrivée avant d'interroger le contenu.
 */
async function ouvrirDossier(): Promise<HTMLElement> {
  render(<Obligations />);
  await userEvent.setup().click(screen.getByRole('button', { name: /^Registres, en cas de contrôle/u }));
  await userEvent.setup().click(screen.getByRole('button', { name: /^Déclaration de TVA/u }));
  const periode = await screen.findByLabelText('Période déclarée');
  return periode.closest('div[class]')?.parentElement as HTMLElement;
}

/** La ligne d'une case, par son numéro et un bout de libellé. */
function ligne(panneau: HTMLElement, cases: string, libelle: RegExp = /./u): string {
  const l = [...panneau.querySelectorAll('li')].find((li) =>
    li.firstElementChild?.textContent === cases && libelle.test(li.textContent ?? ''));
  return l?.textContent ?? '';
}

/**
 * « JE DOIS DÉCLARER MA TVA. AU CLIC, J'AI TOUTES LES INFORMATIONS POUR
 * REMPLIR MA DÉCLARATION. » Une ligne par case du formulaire (lot 68).
 */
describe('les lignes de la déclaration de TVA', () => {
  /* Le panneau ouvrait le trimestre écoulé, d'un pas de trois mois, devant
     une CA12 annuelle : un quart de l'année, sans que rien le dise. */
  it('s’ouvre sur la CA12 de l’année au régime simplifié, et recule d’une année', async () => {
    semer();
    const d = within(await ouvrirDossier());
    expect(d.getByLabelText('Période déclarée').textContent).toBe('CA12 2026');
    await userEvent.setup().click(d.getByRole('button', { name: 'Année précédente' }));
    expect(d.getByLabelText('Période déclarée').textContent).toBe('CA12 2025');
  });

  it('passe de la CA12 2026 au premier trimestre 2027, puis avance d’un trimestre', async () => {
    semer();
    const d = within(await ouvrirDossier());
    const u = userEvent.setup();
    await u.click(d.getByRole('button', { name: 'Année suivante' }));
    expect(d.getByLabelText('Période déclarée').textContent).toBe('T1 2027');
    await u.click(d.getByRole('button', { name: 'Trimestre suivant' }));
    expect(d.getByLabelText('Période déclarée').textContent).toBe('T2 2027');
  });

  it('ouvre en 2027 le trimestre écoulé, et en février la CA12 de 2026', async () => {
    vi.setSystemTime(new Date('2027-05-10T09:00:00Z'));
    semer();
    expect(within(await ouvrirDossier()).getByLabelText('Période déclarée').textContent).toBe('T1 2027');
    cleanup();
    vi.setSystemTime(new Date('2027-02-10T09:00:00Z'));
    semer();
    expect(within(await ouvrirDossier()).getByLabelText('Période déclarée').textContent).toBe('CA12 2026');
  });

  /* LE PIÈGE QUI FAIT DÉCLARER FAUX : la TVA des services est exigible à
     l'ENCAISSEMENT. Une facture de 2026 réglée en 2027 relève de 2027. */
  it('reporte en 5A la base et la taxe encaissées dans l’année, pièces dépliables', async () => {
    semer({ recettes: [recette('2026-014', '2026-08-10', 5000, 1000), recette('avant', '2025-12-20', 9000, 1800)] });
    const panneau = await ouvrirDossier();
    expect(ligne(panneau, '5A', /base/u)).toMatch(/5\s000/u);
    expect(ligne(panneau, '5A', /taxe due/u)).toMatch(/1\s000/u);
    expect(ligne(panneau, '5A', /base/u)).not.toMatch(/14\s000/u);
    expect(within(panneau).getByText(/2026-014 · Client/u)).toBeTruthy();
  });

  /* Lot 73 : l'avoir a son numéro. La pièce dit lequel, et quelle facture il
     annule ; celui d'avant, qui recopiait le numéro, reste « Avoir sur … ». */
  it('nomme l’avoir par son numéro et la facture qu’il annule', async () => {
    const facture = recette('2026-013', '2026-08-10', 5000, 1000);
    const avoir = { ...recette('2026-014', '2026-09-30', -5000, -1000), annuleEcriture: '2026-013' };
    const ancien = { ...recette('2026-013', '2026-09-30', -5000, -1000), id: 'ancien', annuleEcriture: '2026-013' };
    semer({ recettes: [facture, avoir, ancien] });
    const panneau = await ouvrirDossier();
    expect(within(panneau).getByText(/Avoir 2026-014 sur 2026-013 · Client/u)).toBeTruthy();
    expect(within(panneau).getByText(/^Avoir sur 2026-013 · Client/u)).toBeTruthy();
  });

  /* CE QU'ON NE SAIT PAS NE VAUT PAS ZÉRO (lot 67) : tout ce qui découle de
     la TVA brute se tait. */
  it('se tait sur 16 à 56 quand un encaissement n’a pas de TVA connue', async () => {
    semer({ recettes: [recette('connu', '2026-08-10', 5000, 1000), recette('inconnu', '2026-09-01', 3000, null)] });
    const panneau = await ouvrirDossier();
    expect(within(panneau).getByText(/Tout ce qui en découle affiche ◇/u)).toBeTruthy();
    expect(ligne(panneau, '16 · 19')).toMatch(/◇/u);
    expect(ligne(panneau, '33 · 54 · 56')).toMatch(/◇/u);
    // La pièce mène au geste qui la règle (lot 69 bis).
    expect(within(panneau).getAllByRole('link', { name: 'Payer la TVA moi-même →' })).toHaveLength(1);
  });

  /* « Ne jamais indiquer de sommes négatives » : un crédit n'est pas un 28 négatif. */
  it('annonce un crédit plutôt qu’une case 28 négative', async () => {
    semer({
      recettes: [recette('r', '2026-08-10', 500, 100)],
      depenses: [{
        id: 'd1', libelle: 'Matériel', fournisseur: 'Fournisseur',
        provenance: 'france' as const, montantTtc: euros(3300),
        tauxTva: 0.2 as never, payeeLe: dateISO('2026-08-05'),
        justificatifId: 'j1', rapprochement: 'aucun' as never
      }] as Faits['depenses']
    });
    const panneau = await ouvrirDossier();
    expect(ligne(panneau, '28')).toMatch(/Crédit de TVA de 450/u);
    expect(ligne(panneau, '28')).not.toMatch(/[−-]\s*450/u);
  });

  const achat = (id: string, montant: number, provenance: 'ue' | 'hors_ue') => ({
    id, libelle: 'Hébergement', fournisseur: 'Fournisseur d’essai',
    provenance, montantTtc: euros(montant), tauxTva: 0.2 as never,
    payeeLe: dateISO('2026-08-05'), justificatifId: null, rapprochement: 'aucun' as never
  });

  /* Notice 3310-CA3 2026, ligne A3 : tout service acheté à un prestataire
     non établi en France, « articles 259-1° et 283-2 » — Union ou non.
     L'application laissait les achats hors Union « à confirmer ». */
  // 120 € et 240 € sont facturés hors taxe : base 360 €, taxe 72 €. Les lire
  // comme des TTC donnait 300 € et 60 € (lot 95).
  it('met en AC les services achetés dans l’Union et hors Union, et les reprend en 20', async () => {
    semer({ depenses: [achat('ue1', 120, 'ue'), achat('us1', 240, 'hors_ue')] as Faits['depenses'] });
    const panneau = await ouvrirDossier();
    expect(ligne(panneau, 'AC', /base/u)).toMatch(/360/u);
    expect(ligne(panneau, 'AC', /— taxe/u)).toMatch(/72/u);
    expect(ligne(panneau, 'AC', /base/u)).toMatch(/non établi en France/u);
    expect(panneau.textContent).not.toMatch(/à confirmer|intracommunautaires/u);
    expect(ligne(panneau, '20')).toMatch(/72/u);
  });

  /* Un franchisé toute l'année ne dépose pas de CA12 : des zéros case par
     case se liraient comme une déclaration néant à faire. */
  it('dit au franchisé de toute l’année qu’il n’a pas de CA12, sans cases à zéro', async () => {
    useFaits.setState({ faits: { ...faitsVides(), depenses: [achat('ue1', 100, 'ue')] as Faits['depenses'] } as Faits });
    const panneau = await ouvrirDossier();
    expect(within(panneau).getByText(/aucune CA12 à déposer pour 2026/u)).toBeTruthy();
    expect(ligne(panneau, '5A')).toBe('');
  });
});

/**
 * Depuis un dossier, le panneau s'ouvre sur la période de L'OBLIGATION, pas
 * sur celle qu'on déclare aujourd'hui. Ouvert depuis la CA12 de 2025 en
 * octobre 2026, il montrait la CA12 de 2026 — le défaut que nomme la planche
 * (légende B), sous une autre forme.
 */
describe('le panneau ouvert depuis un dossier', () => {
  const avec2025 = () => semer({ recettes: [recette('a', '2025-03-10', 10_000, 2000)] });

  it('montre la CA12 du dossier ouvert, pas celle de l’année en cours', async () => {
    avec2025();
    window.location.hash = '#/obligations/ca12-2025';
    render(<Obligations />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Les lignes de la déclaration' }));
    expect((await screen.findByLabelText('Période déclarée')).textContent).toBe('CA12 2025');
    // Lot 30 (maquette `declarer`) : le volet dit pour quand, pas seulement quoi.
    expect(screen.getByText(/à déposer avant le 5 mai 2026/)).toBeTruthy();
  });

  it('montre la CA12 de l’an passé depuis l’acompte', async () => {
    avec2025();
    window.location.hash = '#/obligations/tva-acompte-2026-12';
    render(<Obligations />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Voir la CA12 2025' }));
    expect((await screen.findByLabelText('Période déclarée')).textContent).toBe('CA12 2025');
  });
});

/**
 * PAR TAUX, COMME LE FORMULAIRE LE DEMANDE. Une facture émise avec ses lignes
 * se ventile seule ; une plus ancienne qui mêlait deux taux est « à répartir »,
 * jamais répartie au hasard.
 */
describe('la TVA collectée par taux', () => {
  const mixte = {
    ...recette('2026-010', '2026-08-10', 1000, 150),
    lignes: [
      { designation: 'Conseil', quantite: 5, prixUnitaireHt: euros(100), tauxTva: 0.2 },
      { designation: 'Formation', quantite: 1, prixUnitaireHt: euros(500), tauxTva: 0.1 }
    ]
  };

  it('ventile les lignes conservées : 20 % en 5A, l’autre taux à part', async () => {
    semer({ recettes: [mixte] as unknown as Faits['recettes'] });
    const panneau = await ouvrirDossier();
    expect(ligne(panneau, '5A', /base/u)).toMatch(/500/u);
    expect(ligne(panneau, '5A', /taxe due/u)).toMatch(/100/u);
    expect(within(panneau).getByText(/Taux 10 %/u)).toBeTruthy();
  });

  it('refuse la base quand une facture mêle des taux sans détail', async () => {
    semer({ recettes: [mixte, recette('2025-014', '2026-09-02', 1000, 150)] as unknown as Faits['recettes'] });
    const panneau = await ouvrirDossier();
    expect(ligne(panneau, '5A', /base/u)).toMatch(/mêle plusieurs taux sans détail conservé \(2025-014\)/u);
  });
});
