/** @vitest-environment jsdom */

import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Chiffre } from './Pilote.heros';
import { eur } from '../format';

describe('Chiffre du héros (lot 30)', () => {
  it('pose le « € » en petit, quelle que soit l’espace que eur() met avant lui', () => {
    const { container } = render(<Chiffre texte={eur(11996)} />);
    expect(container.querySelector('small')?.textContent).toBe('€');
  });
});
