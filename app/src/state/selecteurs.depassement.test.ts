import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import type { Faits, Recette } from './schema';
import { depassementDuSeuil } from './selecteurs.depassement';
import { plafondDeLAnnee } from './selecteurs.tresorerie';

/* La planche `pilote-un-montant.html`, « si la prévision dépasse ». */
const LE_30 = le(2026, 11, 30);
const novembre = faitsAu(chargerJeu(), LE_30);
const attendue = (numero: string, montant: number, echeanceLe: string): Recette => ({
  ...novembre.recettes.find((r) => r.id === 'rec-2026-011')!, id: numero, numero, montant: euros(montant), echeanceLe: dateISO(echeanceLe)
});
const lire = (f: Faits) => {
  const p = plafondDeLAnnee(f, LE_30);
  if (p.statut === 'refuse') throw new Error(p.motif);
  return depassementDuSeuil(f, p.valeur, LE_30);
};
const avec = (...r: Recette[]): Faits => ({ ...novembre, recettes: [...novembre.recettes, ...r] });

describe('ce qui fait dépasser le seuil de chiffre d’affaires', () => {
  it('rien sous le seuil', () => expect(lire(novembre)).toBeNull());

  it('nomme la dernière facture attendue, et ce que donne la prévision sans elle', () => {
    const d = lire(avec(attendue('2026-012', 6_320, '2026-12-31')));
    expect(d).toMatchObject({ montant: 2_400, en: '2026-12', journees: 0, projeteSans: 79_680 });
    expect(d?.factures.map((f) => f.recette.numero)).toEqual(['2026-012']);
  });

  // Une seule ne suffit pas : les deux dernières sont listées, dans l'ordre des paiements.
  it('en nomme autant qu’il en faut pour repasser sous le seuil', () => {
    const d = lire(avec(attendue('2026-012', 5_000, '2026-12-10'), attendue('2026-013', 1_000, '2026-12-31'), attendue('2026-011b', 100, '2026-12-05')));
    expect(d?.factures.map((f) => f.recette.numero)).toEqual(['2026-011', '2026-013']);
    expect(d?.projeteSans).toBeLessThanOrEqual(83_600);
  });

  // Rien n'est encore parti chez le client : c'est le plus simple à décaler.
  it('retire les journées à facturer d’abord, et ne nomme aucune facture si elles suffisent', () => {
    const f = avec(attendue('2026-012', 3_000, '2026-12-31'));
    const p = plafondDeLAnnee(f, LE_30);
    if (p.statut === 'refuse') throw new Error(p.motif);
    const d = depassementDuSeuil(f, { ...p.valeur, attenduPlanning: euros(4_000), projete: euros(p.valeur.projete + 4_000) }, LE_30);
    expect(d).toMatchObject({ montant: 3_080, journees: 4_000, factures: [], projeteSans: 82_680 });
  });

  // Attendue en janvier, elle compte pour 2027 : c'est tout l'intérêt de décaler.
  it('une facture payée en janvier ne fait pas dépasser 2026', () => {
    expect(lire(avec(attendue('2026-012', 6_320, '2027-01-05')))).toBeNull();
  });

  it('un dépassement déjà encaissé ne se décale pas', () => {
    expect(lire(avec({ ...attendue('x', 20_000, '2026-11-20'), encaisseeLe: dateISO('2026-11-20') }))).toBeNull();
  });
});
