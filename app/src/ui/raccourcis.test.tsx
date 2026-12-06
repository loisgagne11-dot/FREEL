/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CLE_STOCKAGE_RACCOURCIS, lignesDAide, lireFrappe, type Frappe } from './raccourcis';
import { EVENEMENT_RACCOURCI } from './raccourcis.evenement';
import { useRaccourcis } from './useRaccourcis';

/** Une frappe telle qu'un clavier AZERTY la produit : `?` et `/` avec Maj. */
const frappe = (key: string, p: Partial<Frappe> = {}): Frappe => ({
  key, ctrlKey: false, metaKey: false, altKey: false,
  isComposing: false, repeat: false, defaultPrevented: false, target: document.body, ...p
});

describe('lireFrappe', () => {
  it('lit « ? » et « / » tels qu’AZERTY les donne (avec Maj) sans les confondre', () => {
    expect(lireFrappe(frappe('?'), false, false).action).toEqual({ type: 'aide' });
    expect(lireFrappe(frappe('/'), false, false).action).toEqual({ type: 'chercher' });
  });

  it('mène à un écran par « g » puis sa lettre', () => {
    const g = lireFrappe(frappe('g'), false, false);
    expect(g).toEqual({ action: null, attendDestination: true });
    expect(lireFrappe(frappe('f'), true, false).action).toEqual({ type: 'aller', ecran: 'factures' });
    expect(lireFrappe(frappe('c'), true, false).action).toEqual({ type: 'aller', ecran: 'achats' });
    // Une lettre sans destination oublie le préfixe.
    expect(lireFrappe(frappe('z'), true, false)).toEqual({ action: null, attendDestination: false });
  });

  it('ignore une lettre tapée dans un champ', () => {
    const champ = document.createElement('input');
    document.body.appendChild(champ);
    expect(lireFrappe(frappe('n', { target: champ }), false, false).action).toBeNull();
    const zone = document.createElement('div');
    zone.setAttribute('contenteditable', 'true');
    expect(lireFrappe(frappe('n', { target: zone }), false, false).action).toBeNull();
    champ.remove();
  });

  it('ignore Ctrl, ⌘, Alt — AltGr arrive sous Windows comme Ctrl + Alt', () => {
    expect(lireFrappe(frappe('n', { ctrlKey: true, altKey: true }), false, false).action).toBeNull();
    expect(lireFrappe(frappe('n', { metaKey: true }), false, false).action).toBeNull();
  });

  it('laisse la main à un dialogue ouvert ou à un menu', () => {
    expect(lireFrappe(frappe('n'), false, true).action).toBeNull();
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    const entree = document.createElement('a');
    menu.appendChild(entree);
    expect(lireFrappe(frappe('g', { target: entree }), false, false).attendDestination).toBe(false);
  });

  it('ignore la répétition, la composition et une touche déjà traitée', () => {
    expect(lireFrappe(frappe('n', { repeat: true }), false, false).action).toBeNull();
    expect(lireFrappe(frappe('n', { isComposing: true }), false, false).action).toBeNull();
    expect(lireFrappe(frappe('n', { defaultPrevented: true }), false, false).action).toBeNull();
  });
});

describe('lignesDAide', () => {
  it('nomme une destination par écran du rail, sans la rédaction de facture', () => {
    const lignes = lignesDAide(false).find((g) => g.titre === 'Aller à')?.lignes ?? [];
    expect(lignes).toHaveLength(8);
    expect(lignes.every((l) => l.touches[0]?.[0] === 'g')).toBe(true);
    expect(lignes.some((l) => l.libelle === 'Facture')).toBe(false);
    expect(new Set(lignes.map((l) => l.touches[0]?.[1])).size).toBe(8);
  });
});

function Hote() {
  const { Aide, fermerAide } = useRaccourcis();
  return (
    <>
      <input aria-label="Libellé" />
      {Aide !== null && <Aide onFermer={fermerAide} />}
    </>
  );
}

/** Le téléphone tel que `useTelephone` le lit ; jsdom n'a pas de `matchMedia`. */
function simulerTelephone(): void {
  window.matchMedia = ((requete: string) => ({
    matches: requete.includes('max-width'), media: requete,
    addEventListener: () => undefined, removeEventListener: () => undefined
  })) as unknown as typeof window.matchMedia;
}

/** L'écouteur arrive par un import dynamique : on attend qu'il soit posé. */
async function monter() {
  const rendu = render(<Hote />);
  await import('./raccourcis.ecoute');
  await new Promise((r) => setTimeout(r, 0));
  return rendu;
}

describe('useRaccourcis', () => {
  beforeEach(() => { window.location.hash = '#/pilote'; localStorage.clear(); });
  afterEach(cleanup);

  it('« g » puis « f » ouvre Factures', async () => {
    await monter();
    fireEvent.keyDown(document.body, { key: 'g' });
    fireEvent.keyDown(document.body, { key: 'f' });
    expect(window.location.hash).toBe('#/factures');
  });

  it('« g » puis « f » tapés dans un champ ne quittent pas l’écran', async () => {
    const { getByLabelText } = await monter();
    const champ = getByLabelText('Libellé');
    fireEvent.keyDown(champ, { key: 'g' });
    fireEvent.keyDown(champ, { key: 'f' });
    expect(window.location.hash).toBe('#/pilote');
  });

  it('« n » demande le menu Nouveau par un événement', async () => {
    const recu = vi.fn();
    window.addEventListener(EVENEMENT_RACCOURCI, recu);
    await monter();
    fireEvent.keyDown(document.body, { key: 'n' });
    expect((recu.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ type: 'nouveau' });
    window.removeEventListener(EVENEMENT_RACCOURCI, recu);
  });

  it('se tait quand on les a coupés dans Réglages', async () => {
    localStorage.setItem(CLE_STOCKAGE_RACCOURCIS, 'coupes');
    await monter();
    fireEvent.keyDown(document.body, { key: 'g' });
    fireEvent.keyDown(document.body, { key: 'f' });
    expect(window.location.hash).toBe('#/pilote');
  });

  it('« ? » ouvre l’aide, qui nomme chaque écran du rail et se referme', async () => {
    await monter();
    fireEvent.keyDown(document.body, { key: '?' });
    const aide = await screen.findByRole('dialog', { name: 'Raccourcis clavier' });
    expect(aide.textContent).toContain('Trésorerie');
    expect(aide.textContent).toContain('Réglages › Affichage');
    // Le bouton, pas Échap : l'écouteur d'Échap de `Sheet` est posé dans un
    // effet, qu'une machine lente (la CI) n'a pas encore exécuté quand la
    // frappe arrive. Échap est testé par `Sheet.test.tsx`.
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le panneau' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('au téléphone, aucun raccourci : « g » puis « f » ne quittent pas l’écran', async () => {
    const avant = window.matchMedia;
    simulerTelephone();
    try {
      await monter();
      fireEvent.keyDown(document.body, { key: 'g' });
      fireEvent.keyDown(document.body, { key: 'f' });
      expect(window.location.hash).toBe('#/pilote');
    } finally {
      window.matchMedia = avant;
    }
  });

  it('oublie « g » après le délai', async () => {
    await monter();
    vi.useFakeTimers();
    fireEvent.keyDown(document.body, { key: 'g' });
    vi.advanceTimersByTime(2000);
    fireEvent.keyDown(document.body, { key: 'f' });
    expect(window.location.hash).toBe('#/pilote');
    vi.useRealTimers();
  });
});
