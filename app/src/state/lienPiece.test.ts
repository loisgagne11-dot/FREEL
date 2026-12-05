import { describe, expect, it } from 'vitest';
import { completerFaits, motifRefusExterieur } from './schema.migrations';
import { VERSION_SCHEMA, faitsVides, motifRefusFaits } from './schema';

const avec = (lienPiece: unknown, cle: 'recettes' | 'depenses') =>
  motifRefusExterieur({ ...faitsVides(), [cle]: [{ id: 'x', lienPiece }] });

describe('lien vers une facture rangée ailleurs — ce qui vient d’ailleurs', () => {
  it('refuse un lien qui exécuterait du code, sur une facture comme sur une dépense', () => {
    expect(avec('javascript:alert(1)', 'recettes')).toContain('Le lien');
    expect(avec('javascript:alert(1)', 'depenses')).toContain('Le lien');
    expect(avec(42, 'recettes')).not.toBeNull();
  });

  it('accepte un lien https, un lien absent et un lien nul', () => {
    expect(avec('https://1drv.ms/b/s!Abc', 'recettes')).toBeNull();
    expect(avec(null, 'recettes')).toBeNull();
    expect(avec(undefined, 'depenses')).toBeNull();
  });

  it('une version antérieure refuse un dossier du schéma 33 au lieu d’effacer les liens', () => {
    expect(motifRefusFaits({ ...faitsVides(), version: VERSION_SCHEMA + 1 })).not.toBeNull();
    expect(VERSION_SCHEMA).toBeGreaterThanOrEqual(33);
  });

  it('un dossier du schéma 32 se charge sans lien', () => {
    const f = completerFaits({ version: 32, depenses: [] });
    expect(f.version).toBe(VERSION_SCHEMA);
  });
});
