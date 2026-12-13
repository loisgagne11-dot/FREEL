import { describe, expect, it } from 'vitest';
import { formuler } from './aTraiter.libelles';
import { type EntreeATraiter, sujetsATraiter as aTraiter } from './aTraiter';

const entree = (congesTravailles: NonNullable<EntreeATraiter['congesTravailles']>): EntreeATraiter => ({
  aujourdhui: '2026-06-15' as EntreeATraiter['aujourdhui'],
  typeActivite: 'BNC',
  recettes: [],
  periodesUrssaf: [],
  echeancesReglementaires: [],
  congesTravailles
});

describe('« À faire » : un congé travaillé (décision 35)', () => {
  it('nomme le jour et le client, et propose de trancher', () => {
    const sujet = aTraiter(entree([{ date: '2026-06-11' as never, client: 'Studio Exemple' }]))
      .find((s) => s.id === 'conge-travaille');
    expect(sujet).toBeDefined();
    const f = formuler(sujet!);
    expect(f.intitule).toBe('Jeudi 11 juin : congé ou travail ?');
    expect(f.contexte).toBe('posé en congé, corrigé en journée chez Studio Exemple');
    expect(f.action).toBe('Trancher');
  });

  it('plusieurs jours : une seule ligne', () => {
    const sujets = aTraiter(entree([
      { date: '2026-06-11' as never, client: 'A' }, { date: '2026-06-18' as never, client: 'A' }
    ])).filter((s) => s.id === 'conge-travaille');
    expect(sujets).toHaveLength(1);
    expect(formuler(sujets[0]!).intitule).toBe('2 jours : congé ou travail ?');
  });

  it('sans conflit, rien', () => {
    expect(aTraiter(entree([])).some((s) => s.id === 'conge-travaille')).toBe(false);
  });
});
