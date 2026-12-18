import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import type { Echeance } from '../domain/calculs/provisions';
import { type Faits, faitsVides } from './schema';
import { etatPilote } from './selecteurs.pilote';
import { cfeAuDouzieme } from './selecteurs.cfe';

const avis = (id: string, le: string, montant: number): Echeance => ({
  id, nature: 'cfe', montant: euros(montant), echeanceLe: dateISO(le), payeeLe: null, montantPaye: null
});
const faits = (echeances: readonly Echeance[], debut = '2023-03-01'): Faits => ({
  ...faitsVides(), entreprise: { ...faitsVides().entreprise, debutActivite: dateISO(debut), versementLiberatoire: true },
  echeances
});
const le = (m: number, j = 10) => new Date(2026, m - 1, j, 12);
const avisPaye = { ...avis('c25', '2025-12-15', 600), payeeLe: dateISO('2025-12-15') };

describe('la CFE au douzième du dernier avis', () => {
  it('au mois m, m/12 de l’avis de l’an passé', () => {
    expect(cfeAuDouzieme(faits([avisPaye]), le(3))?.montant).toBe(150);
    expect(cfeAuDouzieme(faits([avisPaye]), le(6))?.montant).toBe(300);
  });

  /* Au 15 décembre, l'échéance : 100 % est de côté. */
  it('au 15 décembre, tout l’avis est de côté', () => {
    const c = cfeAuDouzieme(faits([avisPaye]), le(12, 15));
    expect(c?.montant).toBe(600);
    expect(c?.le).toBe('2026-12-15');
  });

  /* L'avis de l'année saisi est au volet 1 : le garder ici le compterait deux fois. */
  it('tombe à zéro une fois l’avis de l’année saisi : pas de double compte', () => {
    const f = faits([avisPaye, avis('c26', '2026-12-15', 640)]);
    expect(cfeAuDouzieme(f, le(11))).toBeNull();
    expect(etatPilote(f, f.echeances, le(11)).provisionsParNature.cfe).toBe(640);
  });

  it('entre dans le dû, nature CFE', () => {
    const f = faits([avisPaye]);
    expect(etatPilote(f, f.echeances, le(6)).provisionsParNature.cfe).toBe(300);
  });

  it('rien l’année de création, rien sans avis de référence', () => {
    expect(cfeAuDouzieme(faits([], '2026-02-01'), le(6))).toBeNull();
    expect(cfeAuDouzieme(faits([]), le(6))).toBeNull();
  });
});
