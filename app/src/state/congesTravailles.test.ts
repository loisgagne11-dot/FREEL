import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { type Faits, faitsVides } from './schema';
import { annulerChangements } from './pinceau';
import { garderLeConge, garderLeTravail, joursContredits } from './congesTravailles';
import { congesTravailles } from './selecteurs.activite';

const D = dateISO;
/** Lundi à vendredi pleins ; le jeudi 11 juin corrigé en journée chez le client. */
const faits = (pose: number, correction: number): Faits => ({
  ...faitsVides(),
  missions: [{
    id: 'm1', clientId: null, clientNom: 'Client de démo', description: 'Mission',
    tjm: euros(500), debut: D('2026-01-01'), fin: D('2026-12-31'), statut: 'active' as const,
    entites: [{
      id: 'm1-co1', nom: 'Client de démo', couleur: '', adresse: '', contact: '', email: '', telephone: '',
      rythmes: [{ du: D('2026-01-01'), au: D('2026-12-31'), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500) }],
      ajustements: { '2026-06-11': { quotite: correction } }
    }]
  }],
  conges: [{ date: D('2026-06-11'), quotite: pose }]
} as Faits);

describe('trancher un congé travaillé (décision 35)', () => {
  it('« Garder le travail » retire le congé d’une journée entièrement travaillée', () => {
    const t = garderLeTravail(faits(1, 1), D('2026-06-11'));
    expect(t.faits.conges).toEqual([]);
    expect(congesTravailles(t.faits)).toEqual([]);
  });

  it('« Garder le travail » laisse la demi-journée libre en congé', () => {
    const t = garderLeTravail(faits(1, 0.5), D('2026-06-11'));
    expect(t.faits.conges).toEqual([{ date: '2026-06-11', quotite: 0.5 }]);
    expect(congesTravailles(t.faits)).toEqual([]);
  });

  it('« Garder le congé » retire la correction du jour, et le rythme ne revient pas', () => {
    const t = garderLeConge(faits(1, 1), D('2026-06-11'));
    expect(t.faits.missions[0]?.entites[0]?.ajustements).toEqual({});
    expect(t.faits.conges).toEqual([{ date: '2026-06-11', quotite: 1 }]);
    expect(congesTravailles(t.faits)).toEqual([]);
  });

  it('« Annuler » rétablit le conflit tel qu’il était', () => {
    const avant = faits(1, 1);
    const t = garderLeConge(avant, D('2026-06-11'));
    expect(congesTravailles(annulerChangements(t.faits, t.changements).faits)).toHaveLength(1);
  });

  it('un jour sans conflit n’est pas touché', () => {
    const f = faits(0.5, 0.5);
    expect(garderLeConge(f, D('2026-06-11')).faits).toBe(f);
  });
});

describe('poser une plage sur des jours travaillés (décision 35, panneau 4)', () => {
  const sansConge = (correction: number): Faits => ({ ...faits(0, correction), conges: [] });

  it('nomme le jour où une journée corrigée contredirait le congé', () => {
    expect(joursContredits(sansConge(1), [D('2026-06-10'), D('2026-06-11')], 1)).toEqual(['2026-06-11']);
  });
  it('une demi-journée de congé sur une demi-journée travaillée ne contredit rien', () => {
    expect(joursContredits(sansConge(0.5), [D('2026-06-11')], 0.5)).toEqual([]);
  });
  it('le rythme seul ne contredit rien : il s’arrête sur le congé', () => {
    expect(joursContredits(sansConge(0), [D('2026-06-11')], 1)).toEqual([]);
  });
});
