/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Outils } from '../screens/Outils';
import { Simulateur } from './Simulateur';

afterEach(cleanup);
beforeEach(() => {
  useFaits.setState({ faits: faitsVides() });
});

/*
 * LES SIMULATEURS : SAISIE D'UN CÔTÉ, RÉSULTAT DE L'AUTRE (lot 55).
 *
 * Le contre-exemple : la saisie en haut, le résultat plusieurs écrans plus bas
 * — on changeait un chiffre sans voir ce qu'il faisait. Le DOM ne dit pas la
 * mise en page (jsdom ne calcule pas les styles) ; il dit ce qui la rend
 * possible : un résultat nommé, séparé de la saisie, et un bandeau qui ne
 * s'affiche que s'il y a un chiffre à y lire.
 */
describe('gabarit des simulateurs', () => {
  it('sépare la saisie du résultat, nommé « Résultat »', () => {
    render(<Simulateur idTitre="t" titre="Un simulateur" saisie={<input aria-label="ca" />} resultat={<p>rien</p>} />);
    const resultat = screen.getByRole('complementary', { name: 'Résultat' });
    expect(resultat.contains(screen.getByLabelText('ca'))).toBe(false);
    expect(resultat.textContent).toContain('rien');
  });

  it('sans saisie, le résultat occupe seul la carte', () => {
    render(<Simulateur idTitre="t" titre="Un simulateur" saisie={null} resultat={<p>rien</p>} />);
    expect(screen.getByRole('complementary', { name: 'Résultat' })).toBeTruthy();
  });

  it('n’affiche aucun bandeau tant qu’il n’y a pas de résultat — jamais « 0 € » avant la saisie', () => {
    const { container } = render(<Outils annee={2026} />);
    expect(container.querySelectorAll('[data-bandeau-simulateur]').length).toBe(0);
  });

  it('porte l’impôt estimé en bandeau dès qu’un chiffre d’affaires est saisi, flouté comme tout montant', () => {
    const { container } = render(<Outils annee={2026} />);
    const champ = screen.getAllByRole('textbox').find((e) => e.getAttribute('aria-describedby') === 'aide-ca');
    expect(champ).toBeTruthy();
    fireEvent.change(champ as HTMLElement, { target: { value: '40000' } });
    const bandeau = container.querySelector('[data-bandeau-simulateur]');
    expect(bandeau).not.toBeNull();
    expect(bandeau?.getAttribute('aria-hidden')).toBe('true');
    const valeur = bandeau?.querySelector('[data-montant]');
    expect(valeur?.getAttribute('data-texte')).toMatch(/€/);
    // Le texte n'est pas dans l'arbre : un second exemplaire du montant ferait
    // trouver (et lire) deux fois le même chiffre.
    expect(valeur?.textContent).toBe('');
  });
});
