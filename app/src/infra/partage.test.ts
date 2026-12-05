import { describe, expect, it, vi } from 'vitest';
import { partagerFichier, peutPartagerFichier } from './partage';

const photo = new File(['x'], 'ticket.jpg', { type: 'image/jpeg' });

describe('partage d’une photo par le menu du système', () => {
  it('sans API de partage, le fichier n’est pas partageable', async () => {
    expect(peutPartagerFichier(photo, {})).toBe(false);
    expect(await partagerFichier(photo, {})).toBe('indisponible');
  });

  it('un navigateur qui refuse ce fichier : indisponible, sans appeler le menu', async () => {
    const share = vi.fn();
    expect(await partagerFichier(photo, { canShare: () => false, share })).toBe('indisponible');
    expect(share).not.toHaveBeenCalled();
  });

  it('menu validé : partagé', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await partagerFichier(photo, { canShare: () => true, share })).toBe('partage');
    expect(share).toHaveBeenCalledWith({ files: [photo] });
  });

  it('menu fermé : annulé, ce n’est pas une panne', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('fermé', 'AbortError'));
    expect(await partagerFichier(photo, { canShare: () => true, share })).toBe('annule');
  });

  it('toute autre erreur : indisponible', async () => {
    const share = vi.fn().mockRejectedValue(new Error('panne'));
    expect(await partagerFichier(photo, { canShare: () => true, share })).toBe('indisponible');
  });
});
