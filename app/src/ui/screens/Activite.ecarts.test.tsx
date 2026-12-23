// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFaits } from '../../state/store';
import { compteAvecEcarts, ligne } from '../../test/ecarts';
import { reglerLargeur } from '../../test/largeur';
import type { Faits } from '../../state/schema';
import { faitsVides } from '../../state/schema';
import { aTraiter } from '../../state/selecteurs.aTraiter';
import { dateISO } from '../../domain/types';
import { PageEcarts } from './Activite.ecarts';
import { AFaire } from './Pilote.decisions';

const poser = (faits: Faits): void => { useFaits.setState({ faits }); };
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 10) });
  localStorage.clear();
  reglerLargeur(1440);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const texte = (e: HTMLElement): string => (e.textContent ?? '').replace(/\u00a0/gu, ' ');

describe('la page « Prévu et payé »', () => {
  it('ouvre sur l’alerte visée, et change de charge', async () => {
    poser(compteAvecEcarts());
    const { container } = render(<PageEcarts cible="ecarts-urssaf-2026" />);
    expect(texte(container)).toContain('774 €payés en trop, sans doute');
    expect(screen.getByRole('row', { name: /Juillet/u }).textContent).toMatch(/774\s€ de trop/u);
    expect(screen.getByRole('button', { name: /Les 7 autres mois/u })).toBeTruthy();
    await userEvent.click(screen.getByRole('tab', { name: 'Impôt 2025' }));
    expect(texte(container)).toContain('3 684 €prélevés en trop, sans doute');
    expect(texte(container)).toContain('4 910 € après le prélèvement du 28 décembre');
    expect(screen.getByRole('link', { name: 'Préparer la réclamation' }).getAttribute('href')).toBe('#/obligations/revenus-2026');
  });

  it('« Demander le remboursement » montre le message avant de le copier', async () => {
    poser(compteAvecEcarts());
    render(<PageEcarts cible="ecarts-urssaf-2026" />);
    await userEvent.click(screen.getByRole('button', { name: 'Demander le remboursement' }));
    expect(screen.getByText(/Je pense avoir payé/u)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copier le message' })).toBeTruthy();
  });

  it('« C’est normal » éteint l’alerte, et se défait', async () => {
    poser(compteAvecEcarts());
    const { container } = render(<PageEcarts cible="ecarts-urssaf-2026" />);
    await userEvent.click(screen.getByRole('button', { name: 'C’est normal' }));
    expect(useFaits.getState().faits.ecartsNormaux).toEqual([{ cle: 'urssaf-2026-07', montant: 774 }]);
    expect(texte(container)).not.toContain('payés en trop');
    await userEvent.click(screen.getByRole('button', { name: 'Juillet' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remettre l’alerte' }));
    expect(useFaits.getState().faits.ecartsNormaux).toEqual([]);
  });

  it('au téléphone, le détail d’un mois s’ouvre au toucher', async () => {
    reglerLargeur(390);
    poser(compteAvecEcarts());
    render(<PageEcarts cible="ecarts-urssaf-2026" />);
    expect(screen.queryByRole('button', { name: 'Demander le remboursement' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Juillet/u }));
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Demander le remboursement' })).toBeTruthy();
  });

  it('sans rien à comparer, dit ce qu’il faut', () => {
    poser(faitsVides());
    render(<PageEcarts cible="ecarts" />);
    expect(screen.getByText(/Rien à comparer pour l’instant/u)).toBeTruthy();
  });

  it('sans avis recopié, demande de le recopier', () => {
    poser(compteAvecEcarts({ avisImpot: [] }));
    render(<PageEcarts cible="ecarts-impot-2025" />);
    expect(screen.getAllByRole('link', { name: 'Recopier mon avis' }).length).toBeGreaterThan(0);
  });
});

describe('le Pilote', () => {
  const monter = (f: Faits) => {
    poser(f);
    return render(<AFaire sujets={aTraiter(f)} aujourdhui={dateISO('2026-12-23')} onOuvrir={() => undefined} />);
  };
  it('met les erreurs probables en tête, chacune vers ses courbes, seuls les montants marqués', () => {
    const { container } = monter(compteAvecEcarts());
    expect(container.querySelector('h3')?.textContent).toContain('Erreurs probables');
    const liens = screen.getAllByRole('link', { name: /Voir/u }).map((a) => a.getAttribute('href'));
    expect(liens.slice(0, 2)).toEqual(['#/activite/ecarts-impot-2025', '#/activite/ecarts-urssaf-2026']);
    const titre = screen.getByText(/URSSAF, juillet/u);
    expect(titre.closest('[data-montant]')).toBeNull();
    expect(titre.querySelector('[data-montant]')?.textContent).toBe('774\u00a0€');
  });

  it('ne dit rien quand tout est juste', () => {
    monter(compteAvecEcarts({ avisImpot: [], mouvementsBancaires: [ligne('a', '2026-10-02', -1548)], echeances: compteAvecEcarts().echeances.filter((e) => e.nature === 'urssaf') }));
    expect(screen.queryByText(/Erreurs probables/u)).toBeNull();
  });
});
