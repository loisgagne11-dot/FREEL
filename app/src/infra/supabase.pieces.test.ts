import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TAILLE_MAX_OCTETS, TYPES_ACCEPTES } from './justificatifs';

/**
 * Le SQL du stockage des pièces n'est pas encore actif : ce test tient ce qui
 * doit rester vrai avant qu'il le soit. Un seau qui accepterait un type que
 * l'application refuse (ou l'inverse) ferait échouer des envois sans que rien
 * ne dise pourquoi ; un seau public ou une règle de modification romprait
 * l'adressage par le contenu.
 */
const sql = readFileSync(new URL('../../../docs/supabase.pieces.sql', import.meta.url), 'utf8');
const code = sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');

describe('stockage des pièces (SQL préparé)', () => {
  it('le seau est privé', () => {
    expect(code).toMatch(/'freel-pieces', 'freel-pieces', false,/);
    expect(code).toContain('set public = false');
  });

  it('la taille et les types du seau sont ceux que l’application accepte', () => {
    expect(code).toContain(String(TAILLE_MAX_OCTETS));
    for (const t of TYPES_ACCEPTES) expect(code).toContain(`'${t}'`);
  });

  it('lecture, dépôt, suppression — jamais de modification', () => {
    expect(code).toMatch(/for select/);
    expect(code).toMatch(/for insert/);
    expect(code).toMatch(/for delete/);
    expect(code).not.toMatch(/for update|for all/);
  });

  it('chaque règle est réservée à l’utilisateur connecté, dans son propre dossier', () => {
    const regles = code.split('create policy').slice(1);
    expect(regles).toHaveLength(3);
    for (const r of regles) {
      expect(r).toContain('to authenticated');
      expect(r).toContain("bucket_id = 'freel-pieces'");
      expect(r).toContain('(storage.foldername(name))[1] = ((select auth.uid())::text)');
    }
  });

  it('ne touche pas à la sécurité par ligne de storage.objects (refusée sur la plupart des projets)', () => {
    expect(code).not.toMatch(/alter table storage\.objects/);
  });
});
