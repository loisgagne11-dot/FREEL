import { beforeEach, describe, expect, it } from 'vitest';
import { faitsVides } from './schema';
import { enregistrerPaiementsPasses } from './ecritures.echeances';
import { useFaits } from './store';
import { validerPaiement } from '../domain/calculs/paiement';
import { dateISO, euros } from '../domain/types';

const AUJOURDHUI = '2026-06-10';
const ech = (id: string, echeanceLe: string, extra = {}) => ({
  id, nature: 'urssaf' as const, echeanceLe: dateISO(echeanceLe), montant: euros(500),
  payeeLe: null, montantPaye: null, periode: null, ...extra
});

describe('validerPaiement : les règles du formulaire, une seule fois', () => {
  it('refuse une date absente, future, et un montant nul', () => {
    expect(validerPaiement('', '10', euros(10), AUJOURDHUI).ok).toBe(false);
    expect(validerPaiement('2026-06-11', '10', euros(10), AUJOURDHUI).ok).toBe(false);
    expect(validerPaiement('2026-06-10', '0', euros(10), AUJOURDHUI).ok).toBe(false);
  });
  it('garde l’écart seulement quand il existe', () => {
    expect(validerPaiement('2026-06-10', '10', euros(10), AUJOURDHUI)).toMatchObject({ ok: true, montantPaye: null });
    expect(validerPaiement('2026-06-10', '12,5', euros(10), AUJOURDHUI)).toMatchObject({ ok: true, montantPaye: 12.5 });
  });
});

describe('enregistrerPaiementsPasses : tout ou rien', () => {
  beforeEach(() => {
    useFaits.setState({ faits: { ...faitsVides(), echeances: [
      ech('a', '2026-04-05'), ech('b', '2026-05-05'), ech('c', '2026-07-05'), ech('d', '2026-03-05', { payeeLe: dateISO('2026-03-06') })
    ] } });
  });

  it('pointe toutes les lignes à leur date d’échéance, en une écriture', () => {
    const r = enregistrerPaiementsPasses([
      { id: 'a', date: '2026-04-05', montant: null }, { id: 'b', date: '2026-05-05', montant: null }
    ], AUJOURDHUI);
    expect(r).toEqual({ ok: true, nombre: 2 });
    const e = useFaits.getState().faits.echeances;
    expect(e.find((x) => x.id === 'a')!.payeeLe).toBe('2026-04-05');
    expect(e.find((x) => x.id === 'b')!.payeeLe).toBe('2026-05-05');
  });

  it('une ligne invalide au milieu : aucune échéance n’est modifiée', () => {
    const avant = useFaits.getState().faits.echeances;
    const r = enregistrerPaiementsPasses([
      { id: 'a', date: '2026-04-05', montant: null },
      { id: 'c', date: '2026-07-05', montant: null }, // à venir : refusée
      { id: 'b', date: '2026-05-05', montant: null }
    ], AUJOURDHUI);
    expect(r).toMatchObject({ ok: false, id: 'c' });
    expect(useFaits.getState().faits.echeances).toEqual(avant);
  });

  it('une échéance déjà payée n’est pas réécrite', () => {
    const r = enregistrerPaiementsPasses([{ id: 'd', date: '2026-03-10', montant: null }], AUJOURDHUI);
    expect(r).toMatchObject({ ok: false, id: 'd' });
    expect(useFaits.getState().faits.echeances.find((x) => x.id === 'd')!.payeeLe).toBe('2026-03-06');
  });
});
