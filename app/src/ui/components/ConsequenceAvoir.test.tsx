/** @vitest-environment jsdom */

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import { ConsequenceAvoir } from './ConsequenceAvoir';

afterEach(cleanup);

/* Lot 69 bis : l'avoir d'une facture dont la TVA est à ta charge reprend le
   reçu ET sa TVA. Dire « 1 200 € » seul laissait croire que le chiffre
   d'affaires baissait de 1 200 € ; il baisse de 1 000. Valeurs fictives. */
describe('la conséquence d’un avoir', () => {
  it('dit le hors-taxes et la TVA à ta charge qu’il reprend', () => {
    const { container } = render(<ConsequenceAvoir aujourdhui={dateISO('2026-11-02')} recette={{
      montant: euros(1200), tvaCollectee: euros(0), clientNom: 'Client démo', numero: 'F-1',
      encaisseeLe: dateISO('2026-10-05'), tvaEnDedans: { taux: 0.2, le: dateISO('2026-10-20') }
    }} />);
    expect((container.textContent ?? '').replace(/\s/gu, ' ')).toMatch(/1 000 € HT, dont 200 € de TVA à ta charge/u);
  });
});
