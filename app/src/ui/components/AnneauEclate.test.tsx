/** @vitest-environment jsdom */

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AnneauEclate } from './AnneauEclate';

afterEach(() => { cleanup(); });

const part = (nom: string, montant: number) => ({ cle: nom, nom, montant, fond: 'var(--green)' });
const dessin = (...parts: ReturnType<typeof part>[]): HTMLElement => {
  render(<AnneauEclate taille={188} libelle="CA encaissé par client final" parts={parts} />);
  return screen.getByRole('img');
};

describe('l’anneau éclaté', () => {
  it('dessine une part par client et dit leurs montants à qui ne le voit pas', () => {
    const a = dessin(part('Client A', 7_500), part('Client B', 2_500));
    expect(a.querySelectorAll('path')).toHaveLength(2);
    expect(a.getAttribute('aria-label')).toMatch(/^CA encaissé par client final, HT : Client A 7\s500\s€, Client B 2\s500\s€$/u);
    expect(a.textContent).toMatch(/10\s000\s€/u);
  });

  /* Un arc de 360° finit où il commence : le seul client laissait un anneau vide. */
  it('dessine un cercle plein pour un seul client', () => {
    const a = dessin(part('Client A', 7_500));
    expect([a.querySelectorAll('circle').length, a.querySelectorAll('path').length]).toEqual([1, 0]);
  });

  it('garde l’avoir dans le total, sans lui dessiner d’arc', () => {
    const a = dessin(part('Client A', 5_000), part('Client B', 3_000), part('Client C', -1_000));
    expect(a.querySelectorAll('path')).toHaveLength(2);
    expect(a.textContent).toMatch(/7\s000\s€/u);
  });
});
