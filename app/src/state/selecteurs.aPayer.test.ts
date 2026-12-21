import { fluxDuMois } from './selecteurs.flux';
import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import type { Echeance } from '../domain/calculs/provisions';
import { faitsVides } from './schema';
import { etatPilote } from './selecteurs.pilote';
import { echeancesAPayer } from './selecteurs.flux';

/*
 * Les échéances à payer : une seule liste, lue par la colonne Sorties du flux
 * et par le panneau qui pointe un paiement. Le 10 juin 2026. Valeurs fictives.
 */
const AUJOURDHUI = dateISO('2026-06-10');

const ech = (id: string, le: string, montant = 500, payeeLe: string | null = null): Echeance => ({
  id, nature: 'urssaf', montant: euros(montant), echeanceLe: dateISO(le),
  payeeLe: payeeLe === null ? null : dateISO(payeeLe), montantPaye: null
});

describe('les échéances à payer', () => {
  it('met les retards en tête, garde le mois, et met le reste à part', () => {
    const { maintenant, plusTard } = echeancesAPayer([
      ech('juillet', '2026-07-05'),
      ech('juin', '2026-06-30'),
      ech('mai', '2026-05-05'),
      ech('payee', '2026-06-05', 500, '2026-06-05'),
      ech('aujourdhui', '2026-06-10')
    ], AUJOURDHUI);

    expect(maintenant.map((e) => e.id)).toEqual(['mai', 'aujourdhui', 'juin']);
    // Le jour même, une échéance n'est pas encore en retard.
    expect(maintenant.map((e) => e.enRetard)).toEqual([true, false, false]);
    expect(plusTard.map((e) => e.id)).toEqual(['juillet']);
  });
});

/**
 * Un appel de mai resté impayé disparaissait de la colonne Sorties le 1ᵉʳ juin,
 * alors que le total — tiré des provisions — le comptait toujours.
 */
describe('la colonne Sorties du flux', () => {
  it('garde l’échéance du mois dernier restée impayée, en retard', () => {
    const echeances = [ech('mai', '2026-05-05', 800), ech('juin-payee', '2026-06-05', 300, '2026-06-04')];
    const f = { ...faitsVides(), echeances };
    const flux = fluxDuMois(f, mois('2026-06'), etatPilote(f), echeances, AUJOURDHUI);

    expect(flux.sorties.lignes.map((l) => [l.id, l.regle, l.enRetard ?? false]))
      .toEqual([['juin-payee', true, false], ['mai', false, true]]);
  });
});

/**
 * La tête de la colonne disait « Dû · 20 945 € » en décembre, dont 20 731 € qui
 * ne tombent qu'en 2027 : elle ne compte que ce qui est à payer d'ici la fin du
 * mois (lot 79). Une échéance de juillet DÉJÀ SAISIE est le cas qui tue le
 * raccourci « dû − à provisionner » : le constaté n'a pas de borne de date.
 */
describe('la tête de la colonne du flux', () => {
  it('ne compte que le mois, retards compris, et met le reste du dû plus tard', () => {
    const echeances = [
      ech('mai', '2026-05-05', 800),
      ech('juin', '2026-06-20', 200),
      ech('juin-payee', '2026-06-05', 300, '2026-06-04'),
      ech('juillet', '2026-07-05', 1000)
    ];
    const f = { ...faitsVides(), echeances };
    const etat = etatPilote(f);
    const flux = fluxDuMois(f, mois('2026-06'), etat, echeances, AUJOURDHUI);

    expect(flux.sorties.aPayerCeMois).toBe(1000);
    expect(flux.sorties.payeCeMois).toBe(300);
    expect(flux.sorties.echeancesPlusTard).toBe(1000);
  });

  // « À payer plus tard » est la somme de ses lignes : l'échéance de juillet
  // déjà saisie ET les charges des encaissements non déclarés.
  it('fait du « plus tard » la somme des échéances suivantes et de ce qui n’est pas appelé', () => {
    const echeances = [ech('juin', '2026-06-20', 200), ech('juillet', '2026-07-05', 1000)];
    const f = {
      ...faitsVides(), echeances,
      recettes: [{
        id: 'r', clientNom: 'Client démo', libelle: 'Prestation', montant: euros(9000),
        emiseLe: dateISO('2026-06-01'), encaisseeLe: dateISO('2026-06-03'),
        modeReglement: 'virement' as const, numero: '2026-001', echeanceLe: dateISO('2026-07-01')
      }]
    };
    const flux = fluxDuMois(f, mois('2026-06'), etatPilote(f), echeances, AUJOURDHUI);

    expect(flux.sorties.aProvisionner).toBeGreaterThan(0);
    expect(flux.sorties.aPayerPlusTard).toBe(1000 + flux.sorties.aProvisionner);
  });
});
