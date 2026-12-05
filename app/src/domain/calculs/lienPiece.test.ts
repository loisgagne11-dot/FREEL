import { describe, expect, it } from 'vitest';
import { lienDe, lirePieceEnLigne } from './lienPiece';

describe('lien vers une pièce rangée ailleurs', () => {
  it('accepte un lien de partage OneDrive et donne l’hôte réel', () => {
    const r = lirePieceEnLigne('  https://1drv.ms/b/s!Abc123  ');
    expect(r).toEqual({ statut: 'ok', lien: 'https://1drv.ms/b/s!Abc123', hote: '1drv.ms' });
  });

  it.each([
    ['javascript:alert(1)'],
    ['data:text/html,<script>alert(1)</script>'],
    ['http://onedrive.live.com/x'],
    ['https://onedrive.live.com@autre.example/x'],
    ['https://utilisateur:secret@exemple.test/x'],
    ['https://localhost/x'],
    ['https://exemple.test/a b'],
    ['https://exemple.test/\tx'],
    ['ftp://exemple.test/x'],
    ['pas une adresse'],
    ['']
  ])('refuse %s', (saisie) => {
    expect(lirePieceEnLigne(saisie).statut).toBe('refuse');
  });

  it('refuse une adresse démesurée', () => {
    expect(lirePieceEnLigne(`https://exemple.test/${'a'.repeat(2100)}`).statut).toBe('refuse');
  });

  it('un lien absent se lit « aucun », sans confondre undefined et null', () => {
    expect(lienDe({})).toBeNull();
    expect(lienDe({ lienPiece: null })).toBeNull();
    expect(lienDe({ lienPiece: 'https://1drv.ms/x' })).toBe('https://1drv.ms/x');
  });
});
