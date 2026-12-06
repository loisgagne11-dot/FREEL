import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois, ratio } from '../domain/types';
import type { Echeance } from '../domain/calculs/provisions';
import { faitsVides, type Depense, type Faits } from './schema';
import { prerempliDuComparateurReel } from './selecteurs.comparateurReel';

const depense = (id: string, ttc: number, le: string | null, justificatif = true): Depense => ({
  id, libelle: 'Achat', fournisseur: 'Fournisseur', provenance: 'france', montantTtc: euros(ttc),
  tauxTva: ratio(0.2), payeeLe: le === null ? null : dateISO(le), justificatifId: justificatif ? 'p' : null,
  rapprochement: 'en_attente', compteId: null
});

const faits = (m: Partial<Faits> = {}, entreprise: Partial<Faits['entreprise']> = {}): Faits => ({
  ...faitsVides(), ...m,
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2023-03-01'), ...entreprise }
});

const le = new Date(2026, 11, 6, 12);

describe('le préremplissage du comparateur micro / réel', () => {
  it('compte les achats PAYÉS dans l’année, au TTC en franchise', () => {
    const f = faits({ depenses: [depense('a', 1200, '2026-03-10'), depense('b', 300, '2025-12-31'), depense('c', 50, null)] });
    const p = prerempliDuComparateurReel(f, 2026, le);
    expect(p.frais).toBe(1200);
    expect(p.nombreDAchats).toBe(1);
  });

  /* 1 200 € TTC dont 200 € de TVA récupérée ne coûtent que 1 000 €. */
  it('déduit la TVA récupérée quand l’activité y est assujettie', () => {
    const f = faits({ depenses: [depense('a', 1200, '2026-03-10')] }, { tvaDepuis: mois('2024-01') });
    expect(prerempliDuComparateurReel(f, 2026, le).frais).toBe(1000);
  });

  it('compte les achats de plus de 500 € HT, peut-être à amortir', () => {
    const f = faits({ depenses: [depense('a', 1200, '2026-03-10'), depense('b', 590, '2026-04-10'), depense('c', 610, '2026-05-10')] });
    // 1 200 TTC = 1 000 HT ; 590 TTC = 491,67 HT ; 610 TTC = 508,33 HT.
    expect(prerempliDuComparateurReel(f, 2026, le).achatsAuDelaDe500).toBe(2);
  });

  it('reprend l’avis de CFE de l’année, au montant payé s’il diffère ; rien sans avis', () => {
    const avis: Echeance = { id: 'c', nature: 'cfe', montant: euros(600), echeanceLe: dateISO('2026-12-15'), payeeLe: dateISO('2026-12-10'), montantPaye: euros(580) };
    expect(prerempliDuComparateurReel(faits({ echeances: [avis] }), 2026, le).cfe).toBe(580);
    expect(prerempliDuComparateurReel(faits(), 2026, le).cfe).toBeNull();
  });

  it('dit ce qui manque au foyer, et ne prend pas une année d’avant le début pour une année sous le plafond', () => {
    const p = prerempliDuComparateurReel(faits({}, { debutActivite: dateISO('2025-05-01') }), 2026, le);
    expect(p.contexte.foyerManquant.length).toBeGreaterThan(0);
    expect(p.contexte.recettesN1).toBe(0);
    expect(p.contexte.recettesN2).toBeNull();
  });

  it('voit l’ACRE d’un seul mois de l’année', () => {
    const p = prerempliDuComparateurReel(faits({}, { acre: true, debutActivite: dateISO('2025-11-01') }), 2026, le);
    expect(p.contexte.sousAcre).toBe(true);
    expect(prerempliDuComparateurReel(faits({}, { acre: true, debutActivite: dateISO('2023-03-01') }), 2026, le).contexte.sousAcre).toBe(false);
  });
});
