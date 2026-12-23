import { describe, expect, it } from 'vitest';
import type { DateISO, Mois } from '../types';
import { TOUT_LE_MOIS, recoitChaqueMois, statutCra, suiviDe, type SuiviCra } from './suiviCra';

const base: SuiviCra = {
  mois: '2026-06' as Mois, clientFacture: 'Agence Test', destinataire: 'Studio Test',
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
    expect(suiviDe(s, '2026-06' as Mois, { clientFacture: 'Agence Test', destinataire: 'Autre' })?.destinataire).toBe('Autre');
    expect(suiviDe(s, '2026-07' as Mois, { clientFacture: 'Agence Test', destinataire: 'Autre' })).toBeUndefined();
  });
  /* Chez Studio Test par deux agences : l'envoi de l'une ne vaut pas pour l'autre. */
  it('le même client final par une autre agence a son propre suivi', () => {
    expect(suiviDe([base], '2026-06' as Mois, { clientFacture: 'Autre agence', destinataire: 'Studio Test' })).toBeUndefined();
  });
});

describe('qui reçoit un compte rendu chaque mois', () => {
  const final = { clientFacture: 'Agence Test', destinataire: 'Studio Test' };
  const reuni = { clientFacture: 'Agence Test', destinataire: '' };
  it('sans choix : chaque client final, et aucun document réuni', () => {
    expect(recoitChaqueMois([], final)).toBe(true);
    expect(recoitChaqueMois([], reuni)).toBe(false);
    expect(recoitChaqueMois([], TOUT_LE_MOIS)).toBe(false);
  });
  it('un choix enregistré l’emporte, dans les deux sens', () => {
    const envois = [{ ...final, chaqueMois: false }, { ...reuni, chaqueMois: true }];
    expect(recoitChaqueMois(envois, final)).toBe(false);
    expect(recoitChaqueMois(envois, reuni)).toBe(true);
  });
});
