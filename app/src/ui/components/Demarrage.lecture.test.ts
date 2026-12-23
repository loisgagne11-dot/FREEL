import { describe, expect, it } from 'vitest';
import { type Mois, dateISO, euros } from '../../domain/types';
import { apercuDeLaMission, debutDesJours, finDesJours, moisDejaFinis, montantLu, semaineDe } from './Demarrage.lecture';

const LE = dateISO('2026-12-23');

describe('les réponses du démarrage', () => {
  it.each([['400', 400], ['1 250,50 €', 1250.5], ['0', 0], ['', null], ['-5', null], ['12a', null], ['Infinity', null]])(
    '« %s » se lit %s', (s, n) => expect(montantLu(s)).toBe(n));

  it('trois jours et demi vont du lundi au jeudi midi', () => {
    expect(semaineDe(3.5)).toEqual({ lun: 1, mar: 1, mer: 1, jeu: 0.5 });
    expect(semaineDe(5)).toEqual({ lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 });
  });

  /* Le chiffre de la planche : janvier 2027 compte 20 jours, le 1ᵉʳ est férié. */
  it('« Ce que ça donne » compte les jours ouvrés du mois prochain', () => {
    const rythme = { du: dateISO('2026-11-02'), au: dateISO('2027-04-30'), parJour: semaineDe(5), tjm: null };
    expect(apercuDeLaMission({ rythme, tarif: euros(400), delai: 'net_30' }, LE))
      .toEqual({ mois: '2027-01', jours: 20, aFacturer: 8000, payeVers: '2027-03-02' });
    // Finie en novembre : on montre novembre, pas un janvier vide.
    expect(apercuDeLaMission({ rythme: { ...rythme, au: dateISO('2026-11-30') }, tarif: euros(400), delai: 'net_30' }, LE).mois).toBe('2026-11');
  });

  it('sans date de fin, pose trois mois d’avance', () => {
    expect(finDesJours(dateISO('2026-11-02'), null, LE)).toBe('2027-03-31');
    expect(finDesJours(dateISO('2027-02-01'), null, LE)).toBe('2027-05-31');
    expect(finDesJours(dateISO('2026-11-02'), dateISO('2026-12-31'), LE)).toBe('2026-12-31');
  });

  it('ne suit pas les mois facturés ailleurs', () => {
    expect(moisDejaFinis(dateISO('2026-10-15'), LE)).toEqual(['2026-10', '2026-11']);
    expect(moisDejaFinis(dateISO('2026-12-01'), LE)).toEqual([]);
    expect(debutDesJours(dateISO('2026-10-15'), '2026-11' as Mois)).toBe('2026-12-01');
    expect(debutDesJours(dateISO('2026-10-15'), null)).toBe('2026-10-15');
  });
});
