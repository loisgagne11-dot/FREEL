import { describe, expect, it } from 'vitest';
import { dateISO, mois } from '../types';
import { emiseParFreel, moisDuNumeroDeReprise, moisFactureDe, numeroDejaPris, seCorrigeIci } from './emission';

describe('la provenance d’une facture', () => {
  /* Toute facture d'avant le schéma 29 a été produite par FREEL. Lire
     l'absence comme « ailleurs » retirerait « Revoir la facture » à tout
     l'historique — le chemin qu'on prend quand un client redemande sa facture. */
  it('une facture sans provenance dite est de FREEL', () => {
    expect(emiseParFreel({})).toBe(true);
    expect(emiseParFreel({ emisePar: 'freel' })).toBe(true);
    expect(emiseParFreel({ emisePar: 'externe' })).toBe(false);
  });
});

describe('le mois qu’une facture couvre', () => {
  /*
   * La facture d'août émise le 2 septembre : lue à sa date d'émission, elle
   * couvrirait septembre, et août resterait « à enregistrer » alors qu'il est
   * facturé — pendant que septembre, lui, sortirait de la liste sans l'être.
   */
  it('le mois dit l’emporte sur celui de l’émission', () => {
    expect(moisFactureDe({ moisFacture: mois('2026-08'), emiseLe: dateISO('2026-09-02') })).toBe('2026-08');
  });

  it('faute de mois dit, celui de l’émission — la règle d’avant', () => {
    expect(moisFactureDe({ moisFacture: null, emiseLe: dateISO('2026-09-02') })).toBe('2026-09');
    expect(moisFactureDe({ emiseLe: dateISO('2026-09-02') })).toBe('2026-09');
  });

  /* Un brouillon n'est pas émis : il ne facture aucun mois, même s'il en dit un. */
  it('un brouillon ne couvre aucun mois', () => {
    expect(moisFactureDe({ moisFacture: mois('2026-08'), emiseLe: null })).toBeNull();
  });

  /*
   * LA REPRISE DATÉE DE SON ENVOI. L'ancienne version numérotait au dernier
   * jour du mois facturé ; reprise avant le schéma 29, la facture de novembre
   * envoyée le 2 décembre couvrait décembre, et novembre paraissait à
   * facturer — d'où des mois enregistrés deux fois depuis l'autre logiciel.
   */
  it('une reprise sans mois dit couvre le mois que porte son numéro, pas celui de son envoi', () => {
    expect(moisFactureDe({ moisFacture: null, numero: '2025-11-30-000007', emiseLe: dateISO('2025-12-02') }))
      .toBe('2025-11');
    // Le mois dit l'emporte encore : il a été posé par quelqu'un qui savait.
    expect(moisFactureDe({ moisFacture: mois('2025-10'), numero: '2025-11-30-000007', emiseLe: dateISO('2025-12-02') }))
      .toBe('2025-10');
  });

  /* Deviner un mois dans « F-2026-08 » ou « 2026-008 » serait l'inventer : seule la
     forme de l'ancienne version, une date et six chiffres de rang, se lit. */
  it('ne lit aucun mois dans un numéro d’une autre forme', () => {
    expect(moisDuNumeroDeReprise('2025-11-30-000007')).toBe('2025-11');
    expect(moisDuNumeroDeReprise(' 2025-05-31-000001 ')).toBe('2025-05');
    for (const n of ['2026-008', 'F-2026-08', '2025-13-30-000007', '2025-11-30-0007', '2025-11-30']) {
      expect(moisDuNumeroDeReprise(n)).toBeNull();
    }
    expect(moisFactureDe({ numero: '2026-008', emiseLe: dateISO('2026-09-02') })).toBe('2026-09');
  });
});

describe('ce qui se corrige ici', () => {
  /*
   * Un numéro de la suite de FREEL ne se change pas : il est imprimé sur un
   * document reçu, et `prochainNumero` le redonnerait à la facture suivante le
   * jour où l'on revient à FREEL — deux documents sous un même numéro.
   */
  it('une facture numérotée dans la suite de FREEL ne se corrige pas, une reprise ou une recopie si', () => {
    expect(seCorrigeIci({ numero: '2026-008' })).toBe(false);
    expect(seCorrigeIci({ numero: '2026-008', emisePar: 'freel' })).toBe(false);
    expect(seCorrigeIci({ numero: '2025-11-30-000007', emisePar: 'freel' })).toBe(true);
    expect(seCorrigeIci({ numero: 'F-2026-0042', emisePar: 'externe' })).toBe(true);
    // Recopiée d'un logiciel qui numérote comme FREEL : c'est son document, pas celui de FREEL.
    expect(seCorrigeIci({ numero: '2026-008', emisePar: 'externe' })).toBe(true);
  });
});

describe('un numéro de facture déjà pris', () => {
  const livre = [
    { id: 'r-12', numero: 'F-2026-0012' },
    { id: 'r-1', numero: '2026-001' },
    { id: 'r-13', numero: 'F-2026-0013' },
    // Un avoir d'avant le lot 73 : il recopie le numéro de la facture annulée.
    { id: 'r-13-annulation', numero: 'F-2026-0013', annuleEcriture: 'r-13' }
  ];

  /* Deux écritures pour une même pièce : un chiffre d'affaires compté deux fois. */
  it('se reconnaît sans la casse ni les blancs', () => {
    expect(numeroDejaPris('F-2026-0012', livre)).toBe(true);
    expect(numeroDejaPris('  f-2026-0012 ', livre)).toBe(true);
    expect(numeroDejaPris('F-2026-0014', livre)).toBe(false);
  });

  it('ne compte pas pour un second porteur le numéro recopié par un avoir d’avant, ni un numéro vide', () => {
    // Pris par la facture elle-même, pas par l'avoir qui la cite.
    expect(numeroDejaPris('F-2026-0013', livre)).toBe(true);
    expect(numeroDejaPris('   ', [{ numero: '' }])).toBe(false);
  });

  /* Dans le doute — la facture annulée n'est plus au livre —, le numéro se réserve. */
  it('réserve le numéro d’un avoir dont la facture a disparu', () => {
    expect(numeroDejaPris('F-2026-0013', livre.filter((r) => r.id !== 'r-13'))).toBe(true);
  });

  /*
   * Lot 73 : l'avoir a son numéro dans la suite, et il le PREND. L'écarter
   * laissait une facture reprendre le numéro de l'avoir.
   */
  it('compte le numéro propre d’un avoir', () => {
    const avecAvoir = [...livre.slice(0, 3), { id: 'r-13-annulation', numero: 'F-2026-0014', annuleEcriture: 'r-13' }];
    expect(numeroDejaPris('F-2026-0014', avecAvoir)).toBe(true);
  });
});
