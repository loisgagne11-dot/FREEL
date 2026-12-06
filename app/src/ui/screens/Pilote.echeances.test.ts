import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { DateISO } from '../../domain/types';
import { completerFaits } from '../../state/schema.migrations';
import { obligationsEntre } from '../../state/selecteurs.obligations';
import { tresorerieDouzeMois } from '../../state/selecteurs.tresorerie';
import { eur } from '../format';
import { aDeclarerAPayer, dateDe, montantLisible, pastilleDe } from './Obligations.lecture';

/** Le jeu réel, tel qu'il est servi — ancré au 10 juin 2026. */
const demo = completerFaits(JSON.parse(
  readFileSync(new URL('../../../public/jeu-de-demonstration.json', import.meta.url), 'utf8')
));
const lignes = (j: string) =>
  aDeclarerAPayer(obligationsEntre(demo, '1970-01-01' as DateISO, '2027-12-31' as DateISO, j as DateISO));
const sansEspaces = (s: string) => s.replace(/\s/gu, ' ');

/*
 * « À DÉCLARER, À PAYER » : LA LISTE D'OBLIGATIONS, PAS LE DÛ PAR NATURE.
 *
 * La case lisait « URSSAF et formation 1 684,80 € » le 10 juin : ni « ≈ »
 * alors que le deuxième trimestre courait encore, ni « déclarable le 1ᵉʳ
 * juillet ». La maquette (`pilote-telephone.html`) dit les deux.
 */
describe('la case « À déclarer, à payer » du Pilote, sur la démonstration', () => {
  it('au 10 juin, l’URSSAF du trimestre en cours est estimée et déclarable le 1ᵉʳ juillet', () => {
    const l = lignes('2026-06-10');
    const urssaf = l.find((o) => o.nature === 'urssaf');
    expect(urssaf).toBeDefined();
    if (urssaf === undefined) return;
    expect(sansEspaces(montantLisible(urssaf, eur))).toBe(sansEspaces(`≈ ${eur(1969.92)}`));
    expect(pastilleDe(urssaf, '2026-06-10' as DateISO).libelle).toBe('Déclarable le 1ᵉʳ juillet');
    // La TVA de l'achat de mai, elle, est à déclarer en juin.
    expect(l.map((o) => pastilleDe(o, '2026-06-10' as DateISO).libelle)).toContain('À déclarer');
  });

  it('le trimestre clos, le montant n’est plus estimé : il reste à déclarer', () => {
    const urssaf = lignes('2026-07-05').find((o) => o.nature === 'urssaf');
    expect(urssaf?.montant?.statut).toBe('publie');
    if (urssaf === undefined) return;
    expect(montantLisible(urssaf, eur)).not.toMatch(/≈/u);
    expect(pastilleDe(urssaf, '2026-07-05' as DateISO).libelle).toBe('À déclarer');
  });

  it('écarte les pièces, les formalités et ce qui n’est pas suivi ; trois lignes au plus, la plus proche d’abord', () => {
    const l = lignes('2026-06-10');
    expect(l.length).toBeLessThanOrEqual(3);
    expect(l.some((o) => o.dossier === 'piece' || o.dossier === 'formalite')).toBe(false);
    expect(l.map((o) => o.libelle)).not.toContain('Déclaration initiale de CFE (1447-C)');
    const dates = l.map(dateDe);
    expect(dates).toEqual([...dates].sort());
    // Les trois plus proches : rien d'ouvert et de suivi ne tombe avant la dernière retenue.
    const toutes = aDeclarerAPayer(obligationsEntre(demo, '1970-01-01' as DateISO, '2027-12-31' as DateISO, '2026-06-10' as DateISO), 99);
    expect(l.map((o) => o.id)).toEqual(toutes.slice(0, 3).map((o) => o.id));
  });

  /*
   * Une source par notion (invariant 4) : la ligne d'obligation et le dû
   * qu'affiche la Trésorerie doivent tomber d'accord. L'URSSAF du trimestre
   * porte l'impôt prélevé avec elle (versement libératoire).
   */
  it('le montant de l’obligation est celui du dû de la Trésorerie', () => {
    const t = tresorerieDouzeMois(demo, new Date('2026-06-10T09:00:00Z'));
    const du = (c: string) => t.du.find((x) => x.cle === c)?.montant ?? 0;
    const ouvertes = obligationsEntre(demo, '1970-01-01' as DateISO, '2027-12-31' as DateISO, '2026-06-10' as DateISO)
      .filter((o) => o.montant !== null && o.montant.statut !== 'refuse' && o.paiement?.etat !== 'fait');
    const total = (n: string) => ouvertes.filter((o) => o.nature === n)
      .reduce((s, o) => s + (o.montant?.statut === 'refuse' ? 0 : o.montant?.valeur ?? 0), 0);
    expect(total('urssaf')).toBeCloseTo(du('urssaf') + du('impot'), 2);
    expect(total('tva')).toBeCloseTo(du('tva'), 2);
  });
});
