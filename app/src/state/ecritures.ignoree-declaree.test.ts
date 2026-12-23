import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { faitsVides } from './schema';
import { useFaits } from './store';
import { marquerSansContrepartie, rapprocherMouvement } from './ecritures.achats';
import { classerSansEcriture } from './ecritures.classement';
import { reprendreLesLignes } from './ecritures.rangement';
import { annulerDeclaration, declarerPeriode } from './ecritures.echeances';

const mvt: MouvementBancaire = {
  id: 'm1', date: dateISO('2026-05-02'), libelle: 'VIR DEMO', montant: euros(-500),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false
};

beforeEach(() => {
  useFaits.setState({ faits: { ...faitsVides(), mouvementsBancaires: [mvt] } });
});

const premier = (): MouvementBancaire => useFaits.getState().faits.mouvementsBancaires[0] as MouvementBancaire;

/**
 * Les trois états d'une ligne du relevé sont exclusifs. Une ligne à la fois
 * « ignorée » et « sans contrepartie » serait comptée par une règle et
 * écartée par l'autre : le solde dépendrait de l'ordre des tests.
 */
describe('relevé — ignorer une opération', () => {
  it('ignorer efface un pointage antérieur', () => {
    marquerSansContrepartie('m1', 'autre');
    classerSansEcriture('m1', 'ignorer');
    expect(premier()).toMatchObject({ ignoree: true, sansContrepartie: null, rapprocheAvec: null });
  });

  it('pointer ou rapprocher annule l’ignorance', () => {
    classerSansEcriture('m1', 'ignorer');
    marquerSansContrepartie('m1', 'remuneration');
    expect(premier()).toMatchObject({ ignoree: false, sansContrepartie: 'remuneration' });
    classerSansEcriture('m1', 'ignorer');
    rapprocherMouvement('m1', 'dep-1');
    expect(premier()).toMatchObject({ ignoree: false, rapprocheAvec: 'dep-1' });
  });

  it('se défait : la ligne revient dans la file', () => {
    classerSansEcriture('m1', 'ignorer');
    reprendreLesLignes(['m1']);
    expect(premier()).toMatchObject({ ignoree: false, sansContrepartie: null, rapprocheAvec: null });
  });
});

/** Un trimestre se déclare d'un geste : trois mois, une date. */
describe('déclaration — datée, d’un geste par période', () => {
  const T2 = ['2026-04', '2026-05', '2026-06'].map(mois);

  it('pose la même date sur les mois de la période', () => {
    declarerPeriode('urssaf', T2, dateISO('2026-07-28'));
    expect(useFaits.getState().faits.periodesDeclarees).toEqual(
      T2.map((periode) => ({ nature: 'urssaf', periode, declareeLe: '2026-07-28' })));
  });

  it('redéclarer remplace la date au lieu de doubler les mois', () => {
    declarerPeriode('urssaf', T2, null);
    declarerPeriode('urssaf', T2, dateISO('2026-08-02'));
    const d = useFaits.getState().faits.periodesDeclarees;
    expect(d).toHaveLength(3);
    expect(d.every((p) => p.declareeLe === '2026-08-02')).toBe(true);
  });

  it('annuler retire la période entière, et elle seule', () => {
    declarerPeriode('urssaf', [mois('2026-03')], dateISO('2026-04-20'));
    declarerPeriode('urssaf', T2, dateISO('2026-07-28'));
    annulerDeclaration('urssaf', T2);
    expect(useFaits.getState().faits.periodesDeclarees.map((p) => p.periode)).toEqual(['2026-03']);
  });

  /**
   * La DES de mai et la déclaration URSSAF de mai sont deux faits. Annuler
   * l'une en effaçant l'autre remettrait une DES déposée en retard — 750 €
   * annoncés —, ou ferait remonter dans le dû des cotisations déclarées.
   */
  it('ne touche que la nature visée : annuler l’URSSAF de mai laisse la DES de mai', () => {
    declarerPeriode('des', [mois('2026-05')], dateISO('2026-06-10'));
    declarerPeriode('urssaf', T2, dateISO('2026-07-28'));
    annulerDeclaration('urssaf', T2);
    expect(useFaits.getState().faits.periodesDeclarees)
      .toEqual([{ nature: 'des', periode: '2026-05', declareeLe: '2026-06-10' }]);
    declarerPeriode('urssaf', T2, dateISO('2026-07-28'));
    annulerDeclaration('des', [mois('2026-05')]);
    expect(useFaits.getState().faits.periodesDeclarees.map((p) => p.nature))
      .toEqual(['urssaf', 'urssaf', 'urssaf']);
  });
});
