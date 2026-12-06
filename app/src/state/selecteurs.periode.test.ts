import { describe, expect, it } from 'vitest';
import { dateISO, mois } from '../domain/types';
import { faitsVides } from './schema';
import { bornesDeLaPeriode, decalerPeriode, memePeriodeAnPasse, periodeCourante, periodeDuMois } from './selecteurs.periode';

const LE_10_JUIN = new Date('2026-06-10T12:00:00');
const faits = (debut: string) => ({ ...faitsVides(), entreprise: { ...faitsVides().entreprise, debutActivite: dateISO(debut) } });

describe('la période de l’Analyse', () => {
  it('chaque pas trouve sa période autour du mois courant', () => {
    expect(periodeCourante('exercice', LE_10_JUIN)).toEqual({ pas: 'exercice', debut: '2026-01' });
    expect(periodeCourante('trimestre', LE_10_JUIN)).toEqual({ pas: 'trimestre', debut: '2026-04' });
    expect(periodeCourante('mois', LE_10_JUIN)).toEqual({ pas: 'mois', debut: '2026-06' });
    expect(periodeDuMois('trimestre', mois('2026-12')).debut).toBe('2026-10');
  });

  it('se décale d’un pas, et l’an passé est la même période', () => {
    expect(decalerPeriode({ pas: 'trimestre', debut: mois('2026-01') }, -1).debut).toBe('2025-10');
    expect(decalerPeriode({ pas: 'mois', debut: mois('2026-01') }, 1).debut).toBe('2026-02');
    expect(memePeriodeAnPasse({ pas: 'mois', debut: mois('2026-06') })?.debut).toBe('2025-06');
    expect(memePeriodeAnPasse({ pas: 'creation', debut: mois('2026-01') })).toBeNull();
  });

  /* Un mois d'avant l'activité compté pour zéro ferait baisser la moyenne ;
     un mois à venir n'a rien d'encaissé. */
  it('borne au premier mois connu et au mois courant', () => {
    const f = faits('2025-10-01');
    expect(bornesDeLaPeriode(f, { pas: 'exercice', debut: mois('2025-01') }, LE_10_JUIN)).toEqual({ du: '2025-10', au: '2025-12' });
    expect(bornesDeLaPeriode(f, { pas: 'exercice', debut: mois('2026-01') }, LE_10_JUIN)).toEqual({ du: '2026-01', au: '2026-06' });
    expect(bornesDeLaPeriode(f, { pas: 'creation', debut: mois('2026-01') }, LE_10_JUIN)).toEqual({ du: '2025-10', au: '2026-06' });
    expect(bornesDeLaPeriode(f, { pas: 'trimestre', debut: mois('2026-07') }, LE_10_JUIN)).toBeNull();
    expect(bornesDeLaPeriode(f, { pas: 'mois', debut: mois('2025-09') }, LE_10_JUIN)).toBeNull();
  });
});
