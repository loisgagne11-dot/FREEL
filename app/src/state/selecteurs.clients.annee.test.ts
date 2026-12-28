import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import { type Recette, faitsVides } from './schema';
import { caEncaisseAnnee } from './selecteurs';
import { anneeDesClients } from './selecteurs.clients.annee';
import { vueClients } from './selecteurs.clients';

const LE_15 = le(2026, 12, 15);
const facture = (id: string, montant: number, emise: string, payee: string | null, plus: Partial<Recette> = {}): Recette => ({
  id, clientNom: 'A', libelle: '', montant: euros(montant), tvaCollectee: euros(0), emiseLe: dateISO(emise),
  encaisseeLe: payee === null ? null : dateISO(payee), modeReglement: 'virement', numero: `F-${id}`, ...plus
} as Recette);
const avec = (...recettes: Recette[]) => ({ ...faitsVides(), recettes });

describe('anneeDesClients', () => {
  it('fait la somme de ses mois et celle de l’Analyse, et doit ce que doivent les clients', () => {
    for (const annee of [2025, 2026]) {
      const a = anneeDesClients(chargerJeu(), annee, LE_15);
      const v = vueClients(chargerJeu(), annee, LE_15);
      expect(a.mois.reduce((t, m) => t + m.encaisse, 0)).toBeCloseTo(caEncaisseAnnee(chargerJeu(), annee), 2);
      expect(a.nombre).toBe([...v.actifs, ...v.autres].reduce((t, x) => t + x.nombre, 0));
      expect(a.aEncaisser).toBe([...v.actifs, ...v.autres].reduce((t, x) => t + x.du, 0));
    }
  });

  it('divise par les mois entiers depuis le début de l’activité, sans le mois en cours', () => {
    const a = anneeDesClients(avec(facture('a', 900, '2026-09-01', '2026-10-02'), facture('b', 5000, '2026-11-01', '2026-12-10')), 2026, LE_15);
    expect(a.moyenne).toEqual({ montant: 450, du: '2026-10', au: '2026-11' });
    expect(anneeDesClients(avec(facture('b', 5000, '2026-11-01', '2026-12-10')), 2026, LE_15).moyenne).toBeNull();
  });

  it('attend une facture en retard ce mois-ci, pas au mois passé de son échéance', () => {
    const a = anneeDesClients(avec(facture('d', 800, '2026-08-01', null)), 2026, LE_15);
    expect(a.mois.filter((m) => m.attendu > 0).map((m) => [m.mois, m.attendu])).toEqual([['2026-12', 800]]);
    expect(a.attendus[0]?.dans).toBeLessThan(0);
    expect(a.enRetard).toBe(800);
  });

  it('dit ce qui a été remboursé dans le mois, et ne le compte pas comme un paiement reçu', () => {
    const a = anneeDesClients(avec(
      facture('a', 700, '2026-05-01', '2026-06-02'), facture('av', -700, '2026-06-20', '2026-06-20', { annuleEcriture: 'a' })
    ), 2026, LE_15);
    expect(a.mois[5]).toMatchObject({ encaisse: 0, rembourse: 700 });
    expect(a.recus.map((p) => p.recette.id)).toEqual(['a']);
  });
});
