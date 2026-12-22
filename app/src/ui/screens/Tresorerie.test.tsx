/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { etatPilote } from '../../state/selecteurs.pilote';
import { jeuAu, le } from '../../test/jeu-d-essai';
import { appliquerConfidentialite } from '../confidentialite';
import { eur } from '../format';
import { questionsDuReleve } from '../questionsDuReleve';
import { Tresorerie } from './Tresorerie';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  window.location.hash = '#/tresorerie';
});

const LONG = { timeout: 8000 };
/** Le jeu d'essai au soir du 30 novembre 2026, la date de la planche. */
function auJeuDEssai(): void {
  vi.setSystemTime(le(2026, 11, 30));
  const f = jeuAu(dateISO('2026-11-30'));
  useFaits.setState({ faits: { ...f, entreprise: { ...f.entreprise, partGardeeRetiree: null } } });
}
const texte = (e: Element | null): string => (e?.textContent ?? '').replace(/\s+/gu, ' ');

/**
 * TRÉSORERIE (lot 90, décision 46) : LE COMPTE À L'INSTANT, PUIS MOIS PAR MOIS.
 */
describe('l’écran Trésorerie', () => {
  it('ouvre sur le compte et ses mois, sans redire le Pilote ni Obligations', async () => {
    render(<Tresorerie />);
    expect(screen.getByRole('heading', { level: 1, name: 'Ton compte, et la suite.' })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Sur ton compte' }, LONG)).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Mois par mois' }, LONG)).toBeTruthy();
    expect(screen.queryByText(/Ce qui est dû|Le flux du mois|Tes seuils/u)).toBeNull();
  });

  it('l’ancienne vue Année mène à l’Analyse', async () => {
    window.location.hash = '#/tresorerie/annee';
    render(<Tresorerie />);
    await waitFor(() => expect(window.location.hash).toBe('#/activite/analyse'));
    expect(useFaits.getState().faits).toEqual(faitsVides());
  });

  it('sans relevé, le dit et offre de l’importer', async () => {
    render(<Tresorerie />);
    const compte = await screen.findByRole('region', { name: 'Sur ton compte' }, LONG);
    expect(within(compte).getByText(/Aucun relevé importé/u)).toBeTruthy();
    await userEvent.click(within(compte).getByRole('button', { name: 'Importer un relevé' }));
    expect(await screen.findByRole('dialog', { name: 'Relevé bancaire' })).toBeTruthy();
  });

  /* L'action rapide « Importer un relevé » et le pointage d'un versement y
     mènent : le relevé doit s'ouvrir, puis l'adresse redevenir celle de
     l'écran — fermer puis recharger ne doit pas le rouvrir. */
  it('ouvre le relevé sur `#/tresorerie/releve`, puis rend l’adresse de l’écran', async () => {
    window.location.hash = '#/tresorerie/releve';
    render(<Tresorerie />);
    expect(await screen.findByRole('dialog', { name: 'Relevé bancaire' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: /Importer un relevé/ })).toBeTruthy();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/tresorerie'));
  });

});

describe('le compte, à l’instant', () => {
  beforeEach(auJeuDEssai);

  it('l’anneau : « à toi » et les provisions, de la plus grande à la plus petite', async () => {
    render(<Tresorerie />);
    const parts = within(await screen.findByRole('list', { name: 'À qui est l’argent du compte' }, LONG)).getAllByRole('button').map(texte);
    expect(parts.map((x) => /^(À toi|Impôt|URSSAF|TVA|CFE)/u.exec(x)?.[0])).toEqual(['À toi', 'Impôt', 'URSSAF', 'TVA', 'CFE']);
    expect(parts[2]).toMatch(/en retard/u);
    // Les parts font cent : un anneau à 99 % se lit comme une erreur.
    expect(parts.reduce((t, x) => t + Number(/(\d+) %/u.exec(x)?.[1]), 0)).toBe(100);
  });

  /* « Toujours classés du plus grand au plus petit, partout » : « à toi » n'est pas premier par principe. */
  it('« à toi » passe après une provision plus grosse', async () => {
    useFaits.setState((e) => ({ faits: { ...e.faits, mouvementsDuCompte: [...e.faits.mouvementsDuCompte,
      { id: 'mc-1', date: dateISO('2026-11-29'), montant: euros(-12_000), nature: 'versementASoi' as const, libelle: '' }] } }));
    render(<Tresorerie />);
    const parts = within(await screen.findByRole('list', { name: 'À qui est l’argent du compte' }, LONG)).getAllByRole('button').map(texte);
    expect(parts.map((x) => /^(À toi|Impôt|URSSAF|TVA|CFE)/u.exec(x)?.[0])).toEqual(['Impôt', 'URSSAF', 'TVA', 'À toi', 'CFE']);
  });

  it('le graphe ne dit aucun montant à voix haute en mode discret', async () => {
    appliquerConfidentialite(true);
    render(<Tresorerie />);
    expect((await screen.findByRole('img', { name: /à la fin de chaque mois/u }, LONG)).getAttribute('aria-label')).not.toMatch(/€/u);
    appliquerConfidentialite(false);
  });

  /* Le « Répondre » du Pilote ouvrait le relevé entier : l'import d'abord, les questions dessous. */
  it('ouvre les questions seules sur `#/tresorerie/questions`, puis rend l’adresse de l’écran', async () => {
    window.location.hash = '#/tresorerie/questions';
    render(<Tresorerie />);
    const d = await screen.findByRole('dialog', { name: 'Ton relevé' }, LONG);
    expect(within(d).getAllByRole('button', { name: 'Autre chose' })).toHaveLength(questionsDuReleve(useFaits.getState().faits).length);
    expect(screen.queryByRole('dialog', { name: 'Relevé bancaire' })).toBeNull();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/tresorerie'));
  });

  it('les questions du relevé sont celles du Pilote, et se tranchent ici', async () => {
    render(<Tresorerie />);
    const compte = await screen.findByRole('region', { name: 'Sur ton compte' }, LONG);
    const n = questionsDuReleve(useFaits.getState().faits).length;
    expect(n).toBeGreaterThan(0);
    expect(texte(compte)).toContain(`${n} question`);
    await userEvent.click(within(compte).getByRole('button', { name: /Assurance RC Pro/u }));
    expect(questionsDuReleve(useFaits.getState().faits)).toHaveLength(n - 1);
    expect(texte(compte)).toMatch(new RegExp(`${n - 1} question`, 'u'));
  });

  it('au clic sur le solde : la soustraction, jusqu’à ce que tu peux te verser', async () => {
    render(<Tresorerie />);
    await userEvent.click(await screen.findByRole('button', { name: /à qui est cet argent/u }, LONG));
    const d = await screen.findByRole('dialog', { name: 'À qui est cet argent' }, LONG);
    expect(texte(d)).toMatch(/Impôt.*URSSAF.*TVA.*CFE.*À toi.*Trésorerie de sécurité.*Tu peux te verser/u);
    expect(within(d).getByRole('button', { name: 'Me verser' })).toBeTruthy();
  });

  it('au clic sur la CFE : son avis, et « Marquer payée » qui l’écrit', async () => {
    render(<Tresorerie />);
    await userEvent.click(within(await screen.findByRole('list', { name: 'À qui est l’argent du compte' }, LONG)).getByRole('button', { name: /^CFE/u }));
    const d = await screen.findByRole('dialog', { name: 'CFE provisionnée' }, LONG);
    await userEvent.click(within(d).getByRole('button', { name: 'Marquer payée' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Confirmer le paiement' }));
    expect(useFaits.getState().faits.echeances.find((e) => e.nature === 'cfe' && e.echeanceLe === '2026-12-15')?.payeeLe).toBe('2026-11-30');
  });

  it('tous les mouvements, par année, le plus récent d’abord', async () => {
    render(<Tresorerie />);
    await userEvent.click(await screen.findByRole('button', { name: 'Tous les mouvements' }, LONG));
    const d = await screen.findByRole('dialog', { name: 'Tous les mouvements' }, LONG);
    expect(within(d).getAllByRole('heading', { level: 3 })[0]?.textContent).toBe('Novembre');
    expect(within(d).getByRole('link', { name: /corriger une ligne/u }).getAttribute('href')).toBe('#/tresorerie/releve');
  });
});

describe('mois par mois', () => {
  beforeEach(auJeuDEssai);
  const carte = async () => screen.findByRole('region', { name: 'Mois par mois' }, LONG);

  it('le mois courant est l’anneau : même « à toi », au même instant', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const { dispo } = etatPilote(useFaits.getState().faits).tresorerie;
    expect(texte(c)).toContain(`aujourd’hui, 30 novembre ${eur(dispo).replace(/\s+/gu, ' ')}`);
    expect(c.querySelectorAll('[data-nature="prevu"] [data-prevu]').length).toBeGreaterThan(0);
    expect(c.querySelectorAll('[data-nature="reel"] [data-prevu]')).toHaveLength(0);
  });

  it('les flèches changent de mois et de partie', async () => {
    render(<Tresorerie />);
    const c = await carte();
    within(c).getByRole('img', { name: /à la fin de chaque mois/u }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(texte(c)).toMatch(/À toi ?fin décembre 2026 · prévu/u);
    await userEvent.keyboard('{ArrowUp}');
    expect(texte(c)).toMatch(/Provisions ?fin décembre 2026 · prévu.*à payer ce mois-ci/u);
    await userEvent.keyboard('{ArrowRight}');
    expect(texte(c)).toMatch(/fin décembre 2026/u);
  });

  it('une année sans données ne s’ouvre pas, la suivante est toute prévue', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const [avant, apres] = [within(c).getByRole('button', { name: 'Année précédente' }), within(c).getByRole('button', { name: 'Année suivante' })];
    expect((avant as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(apres);
    expect(c.querySelectorAll('[data-nature="prevu"]')).toHaveLength(12);
    expect((apres as HTMLButtonElement).disabled).toBe(true);
  });

  it('le minimum et la sécurité sont ceux des Réglages', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const { besoinMensuel, reserve } = useFaits.getState().faits;
    await userEvent.click(within(c).getByRole('button', { name: 'Minimum souhaité : 500 euros de plus' }));
    await userEvent.click(within(c).getByRole('button', { name: 'Trésorerie de sécurité : 500 euros de moins' }));
    expect(useFaits.getState().faits.besoinMensuel).toBe(besoinMensuel + 500);
    expect(useFaits.getState().faits.reserve).toBe(reserve - 500);
  });

  it('au-delà de ce que les missions rapportent, le dit', async () => {
    useFaits.setState((e) => ({ faits: { ...e.faits, besoinMensuel: euros(9_000) } }));
    render(<Tresorerie />);
    expect(texte(await carte())).toMatch(/Ce montant dépasse ce que tes missions rapportent/u);
  });

  it('« Et si ? » raccourcit une mission sans rien enregistrer', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const avant = useFaits.getState().faits;
    await userEvent.click(within(c).getByText('Et si ?', { exact: false }));
    await userEvent.click(within(c).getByRole('button', { name: 'Finir un mois plus tôt' }));
    expect(texte(c)).toMatch(/jusqu’en mai 2027/u);
    expect(useFaits.getState().faits).toBe(avant);
  });

  it('un mois à venir : la balance retombe sur la différence des deux soldes', async () => {
    render(<Tresorerie />);
    await userEvent.click(within(await carte()).getByRole('button', { name: /Point le plus bas/u }));
    const d = await screen.findByRole('dialog', { name: 'Décembre 2026' }, LONG);
    expect(texte(d)).toMatch(/Reste de novembre.*Balance du mois.*Solde en fin de mois.*jour après jour/u);
    expect(within(d).getByRole('button', { name: 'Pointer' })).toBeTruthy();
    expect(within(d).getAllByRole('button', { name: 'Payer' }).length).toBeGreaterThan(0);
  });
});

/**
 * DÉCISION 24 : LA PART GARDÉE SE FOND DANS LA RÉSERVE, ET L'ÉCRAN LE DIT UNE FOIS.
 *
 * Si le bandeau ne s'affichait pas, « à te verser » monterait de 10 % sans un
 * mot chez qui gardait une marge ; s'il ne se taisait pas après « Compris », on
 * cesserait de lire les bandeaux de cet écran.
 */
describe('la part gardée retirée', () => {
  const avecPart = (partGardeeRetiree: number | null) => useFaits.setState({
    faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, partGardeeRetiree } }
  });

  it('dit le pourcentage d’avant, et renvoie à la réserve', () => {
    avecPart(10);
    render(<Tresorerie />);
    const bandeau = screen.getByRole('status', { name: 'Part gardée retirée' });
    expect(bandeau.textContent).toMatch(/Tu gardais 10\s%\sde chaque versement/u);
    expect(bandeau.textContent).toMatch(/un seul «\s?à te verser\s?» désormais/u);
    expect(within(bandeau).getByRole('link', { name: 'Relever ma trésorerie de sécurité' }).getAttribute('href'))
      .toBe('#/reglages/reserve');
  });

  it('se tait après « Compris », pour toujours', async () => {
    avecPart(10);
    render(<Tresorerie />);
    await userEvent.click(screen.getByRole('button', { name: 'Compris' }));
    expect(useFaits.getState().faits.entreprise.partGardeeRetiree).toBeNull();
    expect(screen.queryByRole('status', { name: 'Part gardée retirée' })).toBeNull();
  });

  it('ne dit rien à qui ne gardait rien', () => {
    avecPart(null);
    render(<Tresorerie />);
    expect(screen.queryByRole('status', { name: 'Part gardée retirée' })).toBeNull();
  });
});
