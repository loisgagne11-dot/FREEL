/** @vitest-environment jsdom */

import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Chiffre, Heros } from './Pilote.heros';
import { eur } from '../format';
import { euros } from '../../domain/types';

describe('Chiffre du héros (lot 30)', () => {
  it('pose le « € » en petit, quelle que soit l’espace que eur() met avant lui', () => {
    const { container } = render(<Chiffre texte={eur(11996)} />);
    expect(container.querySelector('small')?.textContent).toBe('€');
  });
});

describe('le héros tant que la provision d’impôt est en route (lot 70)', () => {
  /* La provision d'impôt est chargée à la demande pour tenir le budget de
     l'entrée. Si le héros affichait un montant pendant ce temps — zéro, ou un
     versable calculé sans l'impôt —, l'écran inviterait à se verser l'impôt de
     l'année le temps d'un aller-retour réseau. */
  it('ne montre aucun montant, et garde la place du chiffre et du geste', () => {
    const { container } = render(
      <Heros etat={null} besoinMensuel={euros(2000)} onComposition={() => undefined}
        chiffre={<p>chiffre</p>} verser={<p>verser</p>} releveDu={null} aujourdhui={'2026-12-15' as never} />
    );
    expect(container.textContent).not.toMatch(/€/u);
    expect(container.textContent).toContain('chiffre');
    expect(container.textContent).toContain('verser');
    expect(container.querySelector('section')?.getAttribute('aria-busy')).toBe('true');
    // Sans la phrase, une case vide se lit comme « rien à te verser ».
    expect(container.textContent).toContain('Calcul en cours…');
  });
});
