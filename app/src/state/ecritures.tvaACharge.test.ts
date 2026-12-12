import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { type Faits, type Recette, faitsVides } from './schema';
import { useFaits } from './store';
import { defaireTvaACharge, fixerTvaACharge } from './ecritures.tvaACharge';

/* Valeurs fictives. 5 000 € par mois de janvier à septembre 2026 : le seuil
   majoré des services (41 250 €) est franchi en septembre. */
const r = (id: string, le: string, montant: number, o: Partial<Recette> = {}): Recette => ({
  id, clientNom: 'Client démo', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(le), encaisseeLe: dateISO(le), modeReglement: 'virement', numero: `F-${id}`, ...o
});
const avant: Faits = {
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01') },
  recettes: [
    ...Array.from({ length: 9 }, (_, i) => r(`m${i + 1}`, `2026-0${i + 1}-10`, 5000)),
    r('oct', '2026-10-05', 1200, { tvaCollectee: euros(0) }),
    r('ancienne', '2026-03-12', 800, { tvaCollectee: euros(0), moisFacture: '2026-03' as never })
  ]
};

describe('le geste « TVA à ta charge »', () => {
  beforeEach(() => useFaits.setState({ faits: avant }));

  it('se fixe sur une prestation d’après le passage, et se défait à l’identique', () => {
    expect(fixerTvaACharge('oct', dateISO('2026-10-20'))).toBeNull();
    expect(useFaits.getState().faits.recettes.find((x) => x.id === 'oct')?.tvaEnDedans)
      .toEqual({ taux: 0.2, le: '2026-10-20' });
    expect(defaireTvaACharge('oct')).toBeNull();
    expect(useFaits.getState().faits.recettes).toEqual(avant.recettes);
  });

  it('se refuse sur une prestation d’avant le passage, et deux fois de suite', () => {
    expect(fixerTvaACharge('ancienne')).toMatch(/ne doit pas de TVA à ta charge/u);
    expect(fixerTvaACharge('oct')).toBeNull();
    expect(fixerTvaACharge('oct')).toMatch(/ne doit pas de TVA à ta charge/u);
  });
});
