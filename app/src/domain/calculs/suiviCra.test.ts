import { describe, expect, it } from 'vitest';
import type { DateISO, Mois } from '../types';
import { statutCra, suiviDe, type SuiviCra } from './suiviCra';

const base: SuiviCra = {
  mois: '2026-06' as Mois, destinataire: 'Studio Test',
  envoyeLe: null, valideLe: null, archiveLe: null
};
const d = (s: string) => s as DateISO;

describe('statutCra — dérivé des dates, jamais stocké', () => {
  it('sans suivi ou sans date : à envoyer', () => {
    expect(statutCra(undefined)).toBe('a_envoyer');
    expect(statutCra(base)).toBe('a_envoyer');
  });
  it('lit la dernière étape datée', () => {
    expect(statutCra({ ...base, envoyeLe: d('2026-07-01') })).toBe('envoye');
    expect(statutCra({ ...base, envoyeLe: d('2026-07-01'), valideLe: d('2026-07-03') })).toBe('valide');
    expect(statutCra({ ...base, valideLe: d('2026-07-03'), archiveLe: d('2026-07-10') })).toBe('archive');
  });
  it('un CRA validé sans date d’envoi ne retombe pas à « à envoyer »', () => {
    expect(statutCra({ ...base, valideLe: d('2026-07-03') })).toBe('valide');
  });
  it('retrouve le suivi par mois ET destinataire', () => {
    const s = [base, { ...base, destinataire: 'Autre' }];
    expect(suiviDe(s, '2026-06' as Mois, 'Autre')?.destinataire).toBe('Autre');
    expect(suiviDe(s, '2026-07' as Mois, 'Autre')).toBeUndefined();
  });
});
