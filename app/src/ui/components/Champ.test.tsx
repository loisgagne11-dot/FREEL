// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Champ } from './Champ';

afterEach(cleanup);

const LONGUE = 'Le montant que tu gardes sur le compte quoi qu’il arrive, retiré du disponible avant tout versement.';

/*
 * Le propriétaire (21/12) : « trop de texte affiché non ? ». Un formulaire
 * portait un paragraphe par champ, et on n'y trouvait plus les champs.
 */
describe('l’aide d’un champ', () => {
  it('se replie derrière un « i » au-delà de 70 caractères, et s’ouvre au clic', async () => {
    render(<Champ id="c" libelle="Trésorerie de sécurité" aide={LONGUE}><input id="c" aria-describedby="c-aide" /></Champ>);
    const bouton = screen.getByRole('button', { name: 'Explication : Trésorerie de sécurité' });
    expect(bouton.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText(LONGUE).closest('[role="note"]')).not.toBeNull();
    await userEvent.setup().click(bouton);
    expect(bouton.getAttribute('aria-expanded')).toBe('true');
  });

  it('reste sous le champ quand elle est courte', () => {
    render(<Champ id="c" libelle="BIC" aide="Facultatif pour un virement SEPA."><input id="c" /></Champ>);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Facultatif pour un virement SEPA.')).toBeTruthy();
  });

  it('garde l’état visible quand l’aide se replie', () => {
    render(<Champ id="c" libelle="Solde" aide={LONGUE} etat="Le modifier décale tout le solde."><input id="c" /></Champ>);
    expect(screen.getByText('Le modifier décale tout le solde.').closest('[role="note"]')).toBeNull();
  });

  // Dans le `label`, le clic sur le « i » aurait aussi donné le focus au champ.
  it('laisse le « i » hors de l’étiquette, et le champ garde sa description', () => {
    render(<Champ id="c" libelle="Solde" aide={LONGUE}><input id="c" aria-describedby="c-aide" /></Champ>);
    expect(screen.getByRole('button').closest('label')).toBeNull();
    expect(document.getElementById('c-aide')?.textContent).toBe(LONGUE);
  });
});
