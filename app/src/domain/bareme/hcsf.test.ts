import { describe, expect, it } from 'vitest';
import { mois } from '../types';
import { PERIODES_HCSF, dureeMaxHcsf, tauxEffortHcsf, verifierIntegriteHcsf } from './hcsf';

describe('le barème du HCSF', () => {
  it('reste une hypothèse tant que la décision n’est pas relue : taux et durée', () => {
    expect(tauxEffortHcsf(mois('2026-12'))).toMatchObject({ statut: 'hypothese', valeur: 0.35 });
    expect(dureeMaxHcsf(mois('2026-12'))).toMatchObject({ statut: 'hypothese', valeur: 25 });
  });

  it('refuse avant la décision : une année passée ne s’extrapole pas', () => {
    expect(dureeMaxHcsf(mois('2021-12')).statut).toBe('refuse');
    expect(tauxEffortHcsf(mois('2021-12')).statut).toBe('refuse');
  });

  it('signale une durée qui n’est pas un nombre entier d’années', () => {
    expect(verifierIntegriteHcsf()).toEqual([]);
    const [periode] = PERIODES_HCSF;
    if (periode === undefined) throw new Error('table vide');
    expect(verifierIntegriteHcsf([{ ...periode, dureeMaxAnnees: 25.5 }])).toEqual(['2022-01 : durée 25.5 ans invalide']);
  });
});
