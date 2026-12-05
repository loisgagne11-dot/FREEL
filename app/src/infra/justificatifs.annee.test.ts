import { describe, expect, it } from 'vitest';
import { anneesDesFaits, compteDeLAnnee } from './justificatifs.annee';

const faits = {
  depenses: [{ id: 'd1', payeeLe: '2026-03-14', justificatifId: 'p1' }, { id: 'd2', payeeLe: '2025-12-02', justificatifId: null }],
  recettes: [{ id: 'r1', emiseLe: '2026-02-10', encaisseeLe: null, justificatifId: 'p3' }]
};

describe('l’année d’un fait', () => {
  it('liste les années des faits datés, de la plus récente à la plus ancienne', () => {
    expect(anneesDesFaits(faits)).toEqual([2026, 2025]);
  });

  // Le décompte affiché avant de créer l'archive doit être celui de l'archive.
  it('ne compte que les pièces que le fait désigne encore', () => {
    const metas = [
      { id: 'p1', fait: { nature: 'depense' as const, id: 'd1' } },
      { id: 'p-remplacee', fait: { nature: 'depense' as const, id: 'd1' } },
      { id: 'p3', fait: { nature: 'recette' as const, id: 'r1' } },
      { id: 'p-sans-fait', fait: { nature: 'depense' as const, id: 'disparue' } }
    ];
    expect(compteDeLAnnee(faits, metas, 2026)).toEqual({ recettes: 1, depenses: 1, pieces: 2 });
  });
});
