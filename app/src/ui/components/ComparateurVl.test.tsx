/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { type Faits, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { ComparateurVl } from './ComparateurVl';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-08-13T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

const encaissee = (montant: number): Recette => ({
  id: 'r1', clientNom: 'Client', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO('2026-03-01'), encaisseeLe: dateISO('2026-03-15'),
  modeReglement: 'virement', numero: '2026-001'
});

function semer(modifications: Partial<Faits> = {}): void {
  useFaits.setState({ faits: { ...faitsVides(), ...modifications } });
}

/**
 * L'option s'exerce au plus tard le 30 septembre pour s'appliquer à l'année suivante.
 * Passée cette date, le choix vaut douze mois — c'est la seule décision du
 * projet qui périme, et l'écran doit le dire sans qu'on ait à chercher.
 */
it('annonce la date limite sans qu’on ait à la chercher', () => {
  render(<ComparateurVl />);
  expect(screen.getByText(/au plus tard/).textContent).toBe('au plus tard le 30 septembre 2026');
  expect(screen.getByText(/au plus tard/).closest('p')?.textContent).toMatch(/^Tu peux demander l’option pour 2027/u);
});

/* « Avant le 30 septembre de cette année », lu en décembre, désignait une date
   passée et une année que Réglages dit déjà fermée (lot 80). */
it('passé le 30 septembre, dit l’année suivante fermée et donne la prochaine date', () => {
  vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
  render(<ComparateurVl />);
  const note = (screen.getByText(/au plus tard/).closest('p')?.textContent ?? '').replace(/\u00a0/gu, ' ');
  expect(note).toMatch(/^Pour 2027, c’est fermé depuis le 30 septembre\. Tu peux demander l’option pour 2028, au plus tard le 30 septembre 2027/u);
  // Sous le champ du CA : « l'année prochaine » y contredisait le bandeau.
  useFaits.setState({ faits: { ...faitsVides(), recettes: [encaissee(38000)] } });
  cleanup();
  render(<ComparateurVl />);
  expect(document.body.textContent?.replace(/\u00a0/gu, ' ')).toMatch(/La décision porte sur 2028 :/u);
});

describe('point de départ', () => {
  it('préremplit avec le chiffre d’affaires réellement encaissé', () => {
    semer({ recettes: [encaissee(38000)] });
    render(<ComparateurVl />);
    expect(screen.getByLabelText<HTMLInputElement>(/Chiffre d’affaires annuel/).value)
      .toBe('38000');
  });

  // La décision porte sur l'année PROCHAINE : le chiffre réel est un point de
  // départ, pas une contrainte.
  it('laisse ajuster le montant', async () => {
    semer({ recettes: [encaissee(38000)] });
    render(<ComparateurVl />);
    const champ = screen.getByLabelText(/Chiffre d’affaires annuel/);
    await userEvent.setup().clear(champ);
    await userEvent.setup().type(champ, '50000');
    expect(screen.getByLabelText<HTMLInputElement>(/Chiffre d’affaires annuel/).value)
      .toBe('50000');
  });

  it('n’affiche aucun résultat tant que rien n’est saisi', () => {
    semer();
    render(<ComparateurVl />);
    expect(screen.getByText(/Saisis un chiffre d’affaires/)).toBeTruthy();
  });
});

/**
 * Les champs du foyer partaient de « 1 part, 0 € » quoi qu'on ait saisi en
 * Réglages : le comparateur comparait par défaut un foyer qui n'était pas le
 * sien.
 */
describe('foyer', () => {
  it('reprend les parts, les autres revenus et la situation saisis en Réglages', () => {
    semer({
      recettes: [encaissee(38000)],
      partsFiscales: 2.5, autresRevenusFoyer: euros(24000), impositionCommune: true
    });
    render(<ComparateurVl />);
    expect(screen.getByLabelText<HTMLInputElement>(/Parts du foyer/).value).toBe('2,5');
    expect(screen.getByLabelText<HTMLInputElement>(/Autres revenus imposables/).value).toBe('24000');
    expect(screen.getByLabelText<HTMLSelectElement>(/Situation du foyer/).value).toBe('commune');
  });

  it('dit quand la situation, non renseignée, change le montant au barème', () => {
    // 6 000 € imposables, deux parts, 46 000 € d'autres revenus.
    semer({
      recettes: [encaissee(Math.round(6000 / 0.66))],
      partsFiscales: 2, autresRevenusFoyer: euros(46000)
    });
    render(<ComparateurVl />);
    expect(screen.getByText(/Ta situation change le montant au barème/)).toBeTruthy();
  });
});

describe('comparaison', () => {
  /**
   * On croit volontiers que le versement libératoire est « pour les gros
   * revenus ». C'est l'inverse en bas de l'échelle : il se paie dès le premier
   * euro, quand le barème ne réclame encore rien.
   */
  it('désigne le barème sur un petit chiffre d’affaires', async () => {
    semer({ recettes: [encaissee(15000)] });
    render(<ComparateurVl />);
    expect(screen.getByText(/Le barème te coûterait/)).toBeTruthy();
  });

  it('désigne le versement libératoire sur un chiffre d’affaires moyen', () => {
    semer({ recettes: [encaissee(40000)] });
    render(<ComparateurVl />);
    expect(screen.getByText(/Le versement libératoire te coûterait/)).toBeTruthy();
  });

  /**
   * LE CHAMP QUI CHANGE TOUT. Comparer sans les autres revenus du foyer
   * reviendrait à calculer l'impôt comme si l'activité était le seul revenu du
   * ménage — et à conclure presque toujours en faveur du barème.
   */
  it('change de verdict quand le foyer a d’autres revenus', async () => {
    semer({ recettes: [encaissee(20000)] });
    render(<ComparateurVl />);
    expect(screen.getByText(/Le barème te coûterait/)).toBeTruthy();

    const autres = screen.getByLabelText(/Autres revenus imposables/);
    const utilisateur = userEvent.setup();
    await utilisateur.clear(autres);
    await utilisateur.type(autres, '60000');

    expect(screen.getByText(/Le versement libératoire te coûterait/)).toBeTruthy();
  });
});

/*
 * LE PLAFOND DE REVENU FISCAL DE RÉFÉRENCE, SOUS LE COMPARATIF.
 *
 * Sans lui, le comparatif conseillait le versement libératoire à un foyer qui
 * n'y a pas droit — l'arithmétique sans la condition d'accès. Le plafond se
 * lit sur le barème de l'impôt : celui des revenus de Y−2, Y étant l'année où
 * l'option vaudrait. Une année dont le barème manque se tait, motif dit.
 */
describe('plafond du versement libératoire', () => {
  const note = (): string => screen.getByText(/revenu fiscal de référence de|n’est pas dans l’application/).textContent ?? '';

  it('annonce le plafond de l’an prochain, lu sur le barème des revenus de deux ans plus tôt', () => {
    semer();
    render(<ComparateurVl />);
    expect(note()).toMatch(/ouvert en 2027 .*référence de 2025 ne dépasse pas 29\u00a0579\u00a0€ \(1 part\) — il figure en première page de ton avis d’impôt 2026\./);
  });

  it('le multiplie par les parts du foyer, arrondi à l’euro inférieur', () => {
    semer({ partsFiscales: 2.5 });
    render(<ComparateurVl />);
    expect(note()).toMatch(/73\u00a0947\u00a0€ \(2,5 parts\)/);
  });

  // L'année de création, l'option vaut dès le début si elle est demandée avant
  // la fin du troisième mois qui suit : c'est le revenu de 2024 qui compte.
  it('annonce le plafond de l’année en cours dans les premiers mois d’activité', () => {
    semer({ entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2026-06-01') } });
    render(<ComparateurVl />);
    expect(note()).toMatch(/ouvert en 2026 .*référence de 2024 ne dépasse pas 29\u00a0315\u00a0€/);
  });

  it('se tait quand le barème de l’année manque, et dit pourquoi', () => {
    vi.setSystemTime(new Date('2027-08-13T09:00:00Z'));
    semer();
    render(<ComparateurVl />);
    expect(note()).toMatch(/revenus 2026 n’est pas dans l’application/);
    expect(note()).not.toMatch(/€/);
  });
});

/**
 * Cacher les limites ferait passer le résultat pour un verdict. L'éligibilité
 * en particulier n'est PAS vérifiée : le plafond est dit, mais le revenu fiscal
 * de référence du foyer est sur son avis, que l'application ne lit pas.
 */
describe('ce que le calcul ne dit pas', () => {
  it('avertit que l’éligibilité n’est pas vérifiée', () => {
    semer({ recettes: [encaissee(40000)] });
    render(<ComparateurVl />);
    expect(screen.getByText(/L’éligibilité n’est pas vérifiée/)).toBeTruthy();
  });

  // Les deux écarts jouent en sens CONTRAIRE : le dire change la lecture d'un
  // résultat serré.
  it('donne le sens de chaque simplification', () => {
    semer({ recettes: [encaissee(40000)] });
    render(<ComparateurVl />);
    const limites = screen.getByText(/Ce que ce calcul ne dit pas/).parentElement as HTMLElement;
    expect(limites.textContent).toMatch(/sous-estimé/);
    // La décote est appliquée : elle ne figure plus parmi les limites.
    expect(limites.textContent).not.toMatch(/décote/i);
  });
});
