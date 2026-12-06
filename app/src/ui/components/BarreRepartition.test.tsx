/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { BarreRepartition } from './BarreRepartition';

afterEach(cleanup);

/*
 * IMPÔT ET TVA SE CONFONDENT EN PROTANOPIE (lot 54, tranché le 6/12) : la
 * barre nommée les écrit sous leur segment. Une part trop étroite pour son
 * nom n'en porte aucun — un « URS » tronqué se lirait moins bien que rien.
 */
describe('BarreRepartition nommée', () => {
  const parts = [
    { cle: 'impot', montant: 400, teinte: 'impot' as const, court: 'Impôt' },
    { cle: 'tva', montant: 500, teinte: 'tva' as const, court: 'TVA' },
    { cle: 'cfe', montant: 40, teinte: 'cfe' as const, court: 'CFE' }
  ];

  it('écrit le nom des parts assez larges sous leur segment, dans l’ordre de la barre', () => {
    render(<BarreRepartition libelle="Ce qui est dû" parts={parts} nommee />);
    expect(screen.getByTestId('noms-de-la-barre').textContent).toBe('ImpôtTVA');
  });

  it('ne nomme pas une part trop étroite pour son nom : 4 % de CFE reste sans nom', () => {
    render(<BarreRepartition libelle="Ce qui est dû" parts={parts} nommee />);
    expect(screen.queryByText('CFE')).toBeNull();
  });

  it('ne nomme rien sans `nommee` : les autres barres ne changent pas', () => {
    render(<BarreRepartition libelle="Ce qui est dû" parts={parts} />);
    expect(screen.queryByTestId('noms-de-la-barre')).toBeNull();
  });
});
