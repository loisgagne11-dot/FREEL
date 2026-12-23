// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UnEtatALaFois, type EtatDeListe } from './UnEtatALaFois';

type Id = 'souci' | 'attente' | 'fait';
const etat = (id: Id, titre: string, reste: Partial<EtatDeListe<Id>> = {}): EtatDeListe<Id> =>
  ({ id, titre, montant: '10 €', contenu: <p>lignes de {titre}</p>, ...reste });
const TROIS = [etat('souci', 'Un souci', { alerte: 'en retard' }), etat('attente', 'Tu attends'), etat('fait', 'C’est réglé')];

const montres = (): (string | null)[] => screen.getAllByRole('tabpanel').map((p) => p.getAttribute('aria-label'));
const bouton = (nom: RegExp): HTMLElement => screen.getByRole('tab', { name: nom });

describe('un état à la fois', () => {
  it('montre la première liste, et une seule ; les totaux des autres restent lisibles', () => {
    render(<UnEtatALaFois libelle="Factures" etats={TROIS} />);
    expect(montres()).toEqual(['Un souci']);
    expect(screen.queryByText('lignes de Tu attends')).toBeNull();
    for (const b of screen.getAllByRole('tab')) expect(b.textContent).toContain('10 €');
    // Le souci se lit en mots, pas à la seule couleur.
    expect(bouton(/Un souci/).textContent).toContain('en retard');
  });

  it('change de liste au toucher et aux flèches', () => {
    render(<UnEtatALaFois libelle="Factures" etats={TROIS} />);
    fireEvent.click(bouton(/Tu attends/));
    expect(montres()).toEqual(['Tu attends']);
    fireEvent.keyDown(bouton(/Tu attends/), { key: 'ArrowRight' });
    expect(montres()).toEqual(['C’est réglé']);
  });

  // Encaisser la dernière facture en souci vide son état : sans repli, l'écran n'aurait plus montré aucune liste.
  it('revient au premier état quand celui qu’on lisait se vide', () => {
    const { rerender } = render(<UnEtatALaFois libelle="Factures" etats={TROIS} depart="attente" />);
    expect(montres()).toEqual(['Tu attends']);
    rerender(<UnEtatALaFois libelle="Factures" etats={TROIS.filter((e) => e.id !== 'attente')} depart="attente" />);
    expect(montres()).toEqual(['Un souci']);
  });

  it('garde montées, pour le papier et la saisie, les listes qu’on ne regarde pas', () => {
    function Saisie() {
      const [v, setV] = useState('');
      return <input aria-label="Prix" value={v} onChange={(e) => setV(e.target.value)} />;
    }
    render(<UnEtatALaFois libelle="Projet" garder etats={[etat('souci', 'Coût', { contenu: <Saisie /> }), etat('fait', 'Foyer')]} />);
    fireEvent.change(screen.getByLabelText('Prix'), { target: { value: '12' } });
    fireEvent.click(bouton(/Foyer/));
    expect(montres()).toEqual(['Foyer']);
    fireEvent.click(bouton(/Coût/));
    expect((screen.getByLabelText('Prix') as HTMLInputElement).value).toBe('12');
  });
});
