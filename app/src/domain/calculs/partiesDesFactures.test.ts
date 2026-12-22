import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../types';
import type { RecetteSuivie, StatutFacture } from './facturier';
import { suivre } from './facturier';
import {
  type FactureRangee, SANS_MISSION, bilanDe, choixDuFiltre, dansLaListe, impayeesAilleurs, partieDe, retenue
} from './partiesDesFactures';
import type { Periode } from './periode';

const LE = dateISO('2026-12-15');

const recette = (p: Partial<RecetteSuivie> & { readonly id: string }): RecetteSuivie => ({
  numero: p.id, clientNom: 'Client Démo', libelle: 'Prestation', montant: euros(1000), tvaCollectee: euros(0),
  emiseLe: dateISO('2026-12-01'), encaisseeLe: null, modeReglement: null, annuleEcriture: null,
  ...p
} as RecetteSuivie);

const RIEN = { tvaDue: null, ecart: null };

function ranger(
  recettes: readonly RecetteSuivie[], de: Readonly<Record<string, Partial<FactureRangee>>> = {}
): readonly FactureRangee[] {
  return suivre(recettes, () => dateISO('2026-12-31'), LE).map((facture) => {
    const plus = de[facture.recette.id] ?? {};
    const souci = { ...RIEN, ...plus };
    return { facture, missions: [], mois: mois('2026-12'), ...souci, partie: partieDe(facture, souci) };
  });
}

const ecart = (montant: number) => ({
  facture: euros(1000 + montant), planning: euros(1000), montant: euros(montant), enJours: null, lignes: 1
}) as unknown as NonNullable<FactureRangee['ecart']>;

const an = (a: number): Periode => ({ du: dateISO(`${a}-01-01`), au: dateISO(`${a}-12-31`), libelle: String(a) }) as Periode;

describe('la partie d’une facture', () => {
  const f = (statut: StatutFacture) => ({ statut }) as Parameters<typeof partieDe>[0];

  it.each([
    ['en_retard', 'souci'], ['emise', 'attente'], ['envoyee', 'attente'], ['encaissee', 'regle'],
    ['brouillon', 'brouillon'], ['annulee', 'annulee'], ['annulation', 'annulee']
  ] as const)('%s va dans « %s »', (statut, attendue) => {
    expect(partieDe(f(statut), RIEN)).toBe(attendue);
  });

  /** Payée ne veut pas dire sans souci : dans « réglé », personne n'y retournerait. */
  it('garde en souci une facture payée sans TVA, ou d’un autre montant que le planning', () => {
    expect(partieDe(f('encaissee'), { ...RIEN, tvaDue: euros(200) })).toBe('souci');
    expect(partieDe(f('encaissee'), { ...RIEN, ecart: ecart(-500) })).toBe('souci');
    expect(partieDe(f('encaissee'), { ...RIEN, ecart: ecart(0) })).toBe('regle');
  });
});

describe('le bilan', () => {
  const jeu = ranger([
    recette({ id: 'retard', montant: euros(1200), echeanceLe: dateISO('2026-11-30') }),
    recette({ id: 'attendue', montant: euros(3000), envoyeeLe: LE }),
    recette({ id: 'sansTva', montant: euros(6000), encaisseeLe: dateISO('2026-12-10') }),
    recette({ id: 'payee', montant: euros(5000), encaisseeLe: dateISO('2026-12-11') }),
    recette({ id: 'brouillon', montant: euros(999), emiseLe: null }),
    recette({ id: 'annulee', montant: euros(1500) }),
    recette({ id: 'avoir', montant: euros(-1500), annuleEcriture: 'annulee' })
  ], { sansTva: { tvaDue: euros(1000) } });

  it('trois parties font le facturé, brouillon et annulée hors du total', () => {
    const b = bilanDe(jeu);
    expect(b.groupes.souci.total + b.groupes.attente.total + b.groupes.regle.total).toBe(b.facture);
    expect(b.facture).toBe(15_200);
    expect(b.nombre).toBe(4);
    expect(b.groupes.brouillon.total).toBe(999);
    // Une facture et son avoir font zéro : la partie dit ce qui a été annulé.
    expect(b.groupes.annulee.total).toBe(1500);
  });

  it('compte payée une facture en souci dont l’argent est arrivé', () => {
    const b = bilanDe(jeu);
    expect(b.paye).toBe(11_000);
    expect(b.taux).toBeCloseTo(11_000 / 15_200);
    expect(b.enRetard).toEqual({ nombre: 1, total: 1200 });
    expect(b.tvaDue).toEqual({ nombre: 1, total: 1000 });
  });

  /* Une TVA prise à ta charge sort du hors-taxes : la partie suit la rangée. */
  it('compte au hors-taxes une facture dont la TVA est à ta charge', () => {
    const b = bilanDe(ranger([recette({
      id: 'dedans', montant: euros(1200), encaisseeLe: LE, tvaEnDedans: { taux: 0.2, le: LE }
    } as Partial<RecetteSuivie> & { id: string })]));
    expect(b.facture).toBe(1000);
  });

  it('met le plus long retard en tête des soucis, et la prochaine rentrée en tête de l’attente', () => {
    const b = bilanDe(ranger([
      recette({ id: 'peu', echeanceLe: dateISO('2026-12-10') }),
      recette({ id: 'long', echeanceLe: dateISO('2026-10-10') }),
      recette({ id: 'tard', echeanceLe: dateISO('2027-01-31') }),
      recette({ id: 'bientot', echeanceLe: dateISO('2026-12-20') })
    ]));
    expect(b.groupes.souci.factures.map((x) => x.facture.recette.id)).toEqual(['long', 'peu']);
    expect(b.groupes.attente.factures.map((x) => x.facture.recette.id)).toEqual(['bientot', 'tard']);
  });
});

describe('la période', () => {
  const jeu = ranger([
    recette({ id: 'cette-annee', emiseLe: dateISO('2026-12-01') }),
    recette({ id: 'vieille', emiseLe: dateISO('2025-12-01'), echeanceLe: dateISO('2025-12-31'), montant: euros(700) }),
    recette({ id: 'vieille-payee', emiseLe: dateISO('2025-11-01'), encaisseeLe: dateISO('2025-12-01') }),
    recette({ id: 'brouillon', emiseLe: null })
  ]);

  it('garde le brouillon, qui n’a pas de date, quelle que soit la période', () => {
    expect(jeu.filter((x) => dansLaListe(x, an(2024))).map((x) => x.facture.recette.id)).toEqual(['brouillon']);
  });

  /** Le 2 janvier, l'impayé de décembre sortirait de l'écran avec l'année d'avant. */
  it('compte les impayées des autres périodes, et elles seules', () => {
    expect(impayeesAilleurs(jeu, an(2026))).toEqual({ nombre: 1, total: 700 });
    expect(impayeesAilleurs(jeu, an(2025))).toEqual({ nombre: 1, total: 1000 });
  });
});

describe('le filtre', () => {
  const jeu = ranger([
    recette({ id: 'a1', clientNom: 'Agence Démo', montant: euros(1000) }),
    recette({ id: 'a2', clientNom: ' agence démo ', montant: euros(4000) }),
    recette({ id: 'b', clientNom: 'Boutique Démo', montant: euros(9000) }),
    recette({ id: 'c', clientNom: 'Agence Démo', montant: euros(8000), annuleEcriture: null, emiseLe: null })
  ], { a1: { missions: ['m1', 'm2'] }, a2: { missions: ['m1'] } });

  it('range les clients et leurs missions du plus grand montant au plus petit', () => {
    const choix = choixDuFiltre(jeu);
    expect(choix.map((c) => [c.nom, c.montant])).toEqual([['Boutique Démo', 9000], ['Agence Démo', 5000]]);
    // Une facture pour deux missions compte dans les deux ; le brouillon, pour rien.
    expect(choix[1]?.missions).toEqual([
      { id: 'm1', montant: 5000 }, { id: 'm2', montant: 1000 }, { id: SANS_MISSION, montant: 0 }
    ]);
    expect(choix[0]?.missions).toEqual([{ id: SANS_MISSION, montant: 9000 }]);
  });

  it('retient par client, par mission, ou sans mission', () => {
    const cle = choixDuFiltre(jeu)[1]?.cle ?? '';
    const ids = (client: string | null, mission: string | null) =>
      jeu.filter((x) => retenue(x, { client, mission })).map((x) => x.facture.recette.id);
    expect(ids(cle, null).sort()).toEqual(['a1', 'a2', 'c']);
    expect(ids(null, 'm2')).toEqual(['a1']);
    expect(ids(null, SANS_MISSION).sort()).toEqual(['b', 'c']);
    expect(ids(cle, SANS_MISSION)).toEqual(['c']);
  });
});
