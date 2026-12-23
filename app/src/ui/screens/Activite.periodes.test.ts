import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../../domain/types';
import type { Rythme } from '../../domain/calculs/planning';
import type { ClientOperationnel } from '../../state/schema';
import {
  BORNE_A_POSER, bornesMontrees, manqueDesPeriodes, parMois, periodeSuivante, poserLesBornes, rendreLesBornes
} from './Activite.periodes';

const debut = dateISO('2026-01-01');
const juin = dateISO('2026-06-30');
const plage = (du: string | null, au: string | null, jours = 1): Rythme => ({
  du: du === null ? BORNE_A_POSER : dateISO(du), au: au === null ? BORNE_A_POSER : dateISO(au),
  parJour: jours === 0 ? {} : { lun: 1 }, tjm: null
});
const chez = (...rythmes: readonly Rythme[]): readonly ClientOperationnel[] => [{
  id: 'c', nom: 'Studio Fictif', couleur: '', adresse: '', contact: '', email: '', telephone: '', rythmes, ajustements: {}
}];
const bornes = (e: readonly ClientOperationnel[]) => e[0]?.rythmes.map((r) => [r.du, r.au]);

describe('les bornes d’une période', () => {
  it('se posent de proche en proche, les extrêmes sur la mission', () => {
    expect(bornes(poserLesBornes(chez(plage(null, null), plage('2026-04-01', null)), debut, juin)))
      .toEqual([['2026-01-01', '2026-03-31'], ['2026-04-01', '2026-06-30']]);
  });

  /* Repousser la fin de juin à septembre laissait le rythme s'arrêter en juin :
     la mission était prolongée, son planning non. */
  it('suivent la mission qu’on prolonge', () => {
    const ouvert = rendreLesBornes(chez(plage('2026-01-01', '2026-06-30')), debut, juin);
    expect(bornes(poserLesBornes(ouvert, debut, dateISO('2026-09-30')))).toEqual([['2026-01-01', '2026-09-30']]);
    expect(bornes(poserLesBornes(ouvert, dateISO('2026-02-01'), juin))).toEqual([['2026-02-01', '2026-06-30']]);
  });

  it('restent celles qu’on a choisies quand elles ne sont pas celles de la mission', () => {
    const ouvert = rendreLesBornes(chez(plage('2026-02-01', '2026-05-13')), debut, juin);
    expect(bornes(poserLesBornes(ouvert, debut, dateISO('2026-09-30')))).toEqual([['2026-02-01', '2026-05-13']]);
  });

  /* Montrer le début de la mission ferait croire que les deux couvrent tout. */
  it('ne montrent pas une date qui reste à dire', () => {
    const r = [plage(null, null), plage(null, null)];
    const poses = poserLesBornes(chez(...r), debut, juin)[0]?.rythmes ?? [];
    expect(bornesMontrees(r, poses, 0)).toEqual({ du: '2026-01-01', au: '' });
    expect(bornesMontrees(r, poses, 1)).toEqual({ du: '', au: '2026-06-30' });
  });
});

describe('ce qui manque à une période', () => {
  it('se dit quand elle ne poserait aucun jour', () => {
    expect(manqueDesPeriodes(chez(plage(null, null)), debut, null, true)).toMatch(/jusqu’à quand court ce rythme/);
    expect(manqueDesPeriodes(chez(plage(null, null)), null, juin, true)).toMatch(/quand commence ce rythme/);
    expect(manqueDesPeriodes(chez(plage(null, null), plage(null, null)), debut, juin, true)).toMatch(/quand commence la période 2/);
    expect(manqueDesPeriodes(chez(plage('2026-05-01', '2026-04-01')), debut, juin, true)).toMatch(/finit avant d’avoir commencé/);
  });

  it('ne bloque ni une mission complète, ni un prospect, ni un rythme vide', () => {
    expect(manqueDesPeriodes(chez(plage(null, null)), debut, juin, true)).toBeNull();
    expect(manqueDesPeriodes(chez(plage(null, null)), debut, null, false)).toBeNull();
    expect(manqueDesPeriodes(chez(plage(null, null, 0)), debut, null, true)).toBeNull();
  });
});

describe('une période de plus', () => {
  it('commence au lendemain de la précédente, au même rythme et au même tarif', () => {
    const avant = { ...plage('2026-01-01', '2026-03-31'), tjm: euros(540) };
    expect(periodeSuivante([avant], juin)).toEqual({ ...avant, du: '2026-04-01', au: BORNE_A_POSER });
  });

  it('laisse son début à dire quand la précédente va jusqu’au bout', () => {
    expect(periodeSuivante([plage('2026-01-01', '2026-06-30')], juin).du).toBe(BORNE_A_POSER);
  });

  it('découpe au mois sans perdre le payeur', () => {
    const r = parMois({ ...plage('2026-01-10', null), facturerA: 'Agence Fictive' }, debut, dateISO('2026-02-28'));
    expect(r.map((x) => [x.du, x.au, x.facturerA])).toEqual([
      ['2026-01-10', '2026-01-31', 'Agence Fictive'], ['2026-02-01', '2026-02-28', 'Agence Fictive']
    ]);
  });
});
