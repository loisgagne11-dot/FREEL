import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { type Faits, type Recette, faitsVides } from './schema';
import { aTraiter } from './selecteurs.aTraiter';

/* Valeurs et noms fictifs. */
const LE_10 = new Date('2026-06-10T09:00:00');
const recette = (m: Partial<Recette>): Recette => ({
  id: 'r', clientNom: 'Atelier Beta', libelle: 'Prestation', montant: euros(1000), tvaCollectee: euros(200),
  emiseLe: dateISO('2026-04-12'), encaisseeLe: null, modeReglement: null, numero: 'F-1', echeanceLe: dateISO('2026-05-12'), ...m
});
const retards = (...recettes: Recette[]) => {
  const f: Faits = { ...faitsVides(), recettes };
  return aTraiter(f, LE_10).find((s) => s.id === 'factures-en-retard');
};

describe('les factures en retard, dans « À faire »', () => {
  // Le hors-taxes faisait relancer le client pour 200 € de moins que son dû.
  it('réclame ce que le client doit, TVA comprise', () => {
    expect(retards(recette({}))?.donnees['total']).toBe(1200);
  });

  // Une facture annulée n'attend plus d'argent, et son avoir non plus : le Pilote relançait les deux.
  it('laisse de côté une facture annulée et son avoir', () => {
    const s = retards(recette({}), recette({ id: 'x', numero: 'F-2', montant: euros(2000) }),
      recette({ id: 'av', numero: 'A-1', montant: euros(-2000), tvaCollectee: euros(-400), annuleEcriture: 'x' }));
    expect(s).toMatchObject({ nombre: 1, donnees: { total: 1200 } });
  });
});
