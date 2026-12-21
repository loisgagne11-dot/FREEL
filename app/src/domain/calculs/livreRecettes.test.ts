import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../types';
import {
  type EcritureRecette, type NatureEcart,
  ecrituresDuLivre, estAnnulation, numerosNonControles,
  totaliser, verifierConformite
} from './livreRecettes';
import { ecritureDAnnulation } from './ecritureRecette';

function ecriture(m: Partial<EcritureRecette> = {}): EcritureRecette {
  return {
    id: 'r1', clientNom: 'ClientA', libelle: 'Mission', montant: euros(4000),
    emiseLe: dateISO('2026-06-30'), encaisseeLe: dateISO('2026-07-15'),
    modeReglement: 'virement', numero: '2026-001', ...m
  };
}

const natures = (recettes: readonly EcritureRecette[]): readonly NatureEcart[] =>
  verifierConformite(recettes).map((e) => e.nature);

describe('mentions obligatoires', () => {
  it('ne relève rien sur une écriture complète', () => {
    expect(verifierConformite([ecriture()])).toEqual([]);
  });

  // L'ancienne application ne portait pas le mode de règlement : son registre
  // n'était donc pas conforme.
  it('exige le mode de règlement', () => {
    expect(natures([ecriture({ modeReglement: null })])).toContain('mode_reglement_manquant');
  });

  it('exige l’identité du client', () => {
    expect(natures([ecriture({ clientNom: '  ' })])).toContain('client_manquant');
  });

  it('exige la référence de la pièce', () => {
    expect(natures([ecriture({ numero: '' })])).toContain('numero_manquant');
  });

  // Une facture non encaissée n'entre pas encore au livre : lui réclamer un
  // mode de règlement serait un faux positif permanent.
  it('ne contrôle que les recettes encaissées', () => {
    expect(verifierConformite([
      ecriture({ encaisseeLe: null, modeReglement: null, clientNom: '' })
    ])).toEqual([]);
  });

  // La tolérance de globalisation vise le commerce de comptoir. Elle ne
  // dispense pas d'identité au-delà du seuil.
  it('tolère l’absence de client sur une recette globalisée sous le seuil', () => {
    const petite = ecriture({ clientNom: '', montant: euros(40), globalisee: true });
    expect(natures([petite])).not.toContain('client_manquant');
  });

  it('exige l’identité même globalisée au-dessus du seuil', () => {
    const grosse = ecriture({ clientNom: '', montant: euros(500), globalisee: true });
    expect(natures([grosse])).toContain('client_manquant');
  });
});

describe('numérotation', () => {
  // Un numéro absent, en contrôle, se lit comme une facture retirée du
  // registre.
  it('signale un trou dans la suite', () => {
    const ecarts = verifierConformite([
      ecriture({ id: 'a', numero: '2026-001' }),
      ecriture({ id: 'b', numero: '2026-003' })
    ]);
    expect(ecarts.map((e) => e.nature)).toContain('numero_manquant_dans_la_suite');
    expect(ecarts.find((e) => e.nature === 'numero_manquant_dans_la_suite')?.message)
      .toContain('2');
  });

  /*
   * UNE SEULE SUITE, QUEL QUE SOIT LE LOGICIEL (décision du propriétaire,
   * 5/12) : le contrôle des trous lit les mêmes numéros que le numéro suivant.
   * Une facture de Tiime absente du livre est une facture absente du registre.
   */
  it('compte dans la suite une facture numérotée par un autre logiciel', () => {
    expect(natures([
      ecriture({ id: 'a', numero: '2026-001' }),
      ecriture({ id: 'b', numero: '2026-003', emisePar: 'externe' })
    ])).toContain('numero_manquant_dans_la_suite');
  });

  /* Le doublon, lui, se contrôle sur tout le livre : une pièce, une écriture. */
  it('signale encore un numéro en double, d’où qu’il vienne', () => {
    expect(natures([
      ecriture({ id: 'a', numero: '2026-001' }),
      ecriture({ id: 'b', numero: '2026-001', emisePar: 'externe' })
    ])).toContain('numero_duplique');
  });

  it('ne signale rien sur une suite continue', () => {
    expect(natures([
      ecriture({ id: 'a', numero: '2026-001' }),
      ecriture({ id: 'b', numero: '2026-002' }),
      ecriture({ id: 'c', numero: '2026-003' })
    ])).toEqual([]);
  });

  it('traite chaque année séparément', () => {
    expect(natures([
      ecriture({ id: 'a', numero: '2025-004' }),
      ecriture({ id: 'b', numero: '2026-001' })
    ])).toEqual([]);
  });

  it('signale un numéro utilisé deux fois', () => {
    expect(natures([
      ecriture({ id: 'a', numero: '2026-001' }),
      ecriture({ id: 'b', numero: '2026-001' })
    ])).toContain('numero_duplique');
  });

  // Un numéro venu d'un logiciel antérieur n'est pas une erreur : le déclarer
  // fautif ferait crier au loup sur tout un historique repris.
  it('n’impose pas son format aux numéros d’une autre origine', () => {
    expect(natures([
      ecriture({ id: 'a', numero: 'FA-2026/17' }),
      ecriture({ id: 'b', numero: 'FA-2026/42' })
    ])).toEqual([]);
  });
});

/*
 * LE CONTRE-EXEMPLE. « 2026-001 » du 1er septembre, « 2026-002 » du 1er
 * juillet : ni trou ni doublon, donc aucun écart — alors que la suite doit
 * suivre l'ordre d'émission (BOI-TVA-DECLA-30-20-20-10, § 90).
 */
describe('la suite avance avec les dates', () => {
  const emise = (numero: string, le: string, m: Partial<EcritureRecette> = {}) =>
    ecriture({ id: `${numero}/${le}`, numero, emiseLe: dateISO(le), encaisseeLe: null, ...m });
  const inversions = (...l: EcritureRecette[]) =>
    verifierConformite(l).filter((e) => e.nature === 'suite_non_chronologique');

  it('nomme les deux factures d’un numéro émis avant le précédent', () => {
    const [ecart, ...reste] = inversions(
      emise('2026-001', '2026-09-01', { emisePar: 'externe' }), emise('2026-002', '2026-07-01', { emisePar: 'externe' })
    );
    expect(reste).toEqual([]);
    expect(ecart?.message).toMatch(/2026-002 est émise le 01\/07\/2026, avant 2026-001 \(01\/09\/2026\)/u);
  });

  it('une seule date fausse en tête ne fait qu’une alerte', () => {
    expect(inversions(
      emise('2026-001', '2026-09-01'), emise('2026-002', '2026-07-01'), emise('2026-003', '2026-08-01')
    )).toHaveLength(1);
  });

  it('deux factures du même jour se suivent', () => {
    expect(inversions(emise('2026-001', '2026-07-01'), emise('2026-002', '2026-07-01'))).toEqual([]);
  });

  it('ne compare pas deux séries entre elles', () => {
    expect(inversions(emise('2026-001', '2026-09-01'), emise('F-2026-0011', '2026-07-01'))).toEqual([]);
  });

  it('un mois facturé en retard n’est pas une inversion : c’est l’émission qui compte', () => {
    expect(inversions(
      emise('2026-08-31-000043', '2026-09-02'), emise('2026-07-31-000044', '2026-09-05')
    )).toEqual([]);
  });

  it('un compteur qui repart chaque mois n’accuse personne, sauf dans le mois', () => {
    const juillet = [emise('F-202607-001', '2026-07-01'), emise('F-202607-002', '2026-07-20')];
    expect(inversions(...juillet, emise('F-202608-001', '2026-08-01'))).toEqual([]);
    expect(inversions(...juillet, emise('F-202608-001', '2026-08-20'), emise('F-202608-002', '2026-08-01')))
      .toHaveLength(1);
  });

  it('s’abstient quand le livre reprend en cours d’année après une autre', () => {
    expect(inversions(emise('2025-040', '2025-12-01'), emise('2026-007', '2026-07-01'))).toEqual([]);
  });

  it('s’abstient quand le livre reprend au milieu d’un mois, compteur mensuel ou journalier', () => {
    expect(inversions(
      emise('F-202607-003', '2026-07-20'), emise('F-202608-001', '2026-08-01'), emise('F-202608-002', '2026-08-20')
    )).toEqual([]);
    expect(inversions(emise('2026-07-20-002', '2026-07-20'), emise('2026-08-01-001', '2026-08-01'))).toEqual([]);
  });

  it('ignore un brouillon numéroté, sans date d’émission', () => {
    expect(inversions(emise('2026-001', '2026-07-01'), { ...emise('2026-002', '2026-06-01'), emiseLe: null })).toEqual([]);
  });
});

describe('les numéros que le contrôle ne lit pas', () => {
  it('se comptent, sans devenir des écarts', () => {
    const livre = [
      ecriture({ id: 'a', numero: 'FA-2026/11' }), ecriture({ id: 'b', numero: 'FA-2026/13' }),
      ecriture({ id: 'c', numero: '2026-001' }), ecriture({ id: 'd', numero: '' })
    ];
    expect(numerosNonControles(livre)).toEqual(['FA-2026/11', 'FA-2026/13']);
    expect(natures(livre)).toEqual(['numero_manquant']);
  });
});

describe('chronologie', () => {
  // Le registre est trié à la lecture ; cette incohérence-là ne se voit pas
  // au tri.
  it('signale un encaissement antérieur à l’émission', () => {
    expect(natures([
      ecriture({ emiseLe: dateISO('2026-07-31'), encaisseeLe: dateISO('2026-07-15') })
    ])).toContain('ordre_non_chronologique');
  });

  it('accepte un encaissement le jour même de l’émission', () => {
    expect(natures([
      ecriture({ emiseLe: dateISO('2026-07-15'), encaisseeLe: dateISO('2026-07-15') })
    ])).toEqual([]);
  });

  it('rend les écritures dans l’ordre des encaissements', () => {
    const livre = ecrituresDuLivre([
      ecriture({ id: 'tard', numero: '2026-002', encaisseeLe: dateISO('2026-09-01') }),
      ecriture({ id: 'tot', numero: '2026-001', encaisseeLe: dateISO('2026-07-01') })
    ]);
    expect(livre.map((e) => e.id)).toEqual(['tot', 'tard']);
  });
});

describe('annulation par écriture inverse', () => {
  // Un registre qu'on peut réécrire ne prouve rien : c'est précisément ce
  // qu'un contrôle cherche à vérifier.
  it('produit une écriture de montant opposé qui pointe vers l’originale', () => {
    const origine = ecriture();
    const inverse = ecritureDAnnulation(origine, dateISO('2026-09-30'), 'r1-annul');
    expect(inverse.montant).toBe(-4000);
    expect(inverse.annuleEcriture).toBe('r1');
    expect(estAnnulation(inverse)).toBe(true);
  });

  // Antidater l'annulation ferait disparaître la recette de la période où
  // elle avait été déclarée.
  it('est datée du jour de la correction, pas de l’écriture annulée', () => {
    const inverse = ecritureDAnnulation(ecriture(), dateISO('2026-09-30'), 'r1-annul');
    expect(inverse.encaisseeLe).toBe('2026-09-30');
  });

  it('laisse les deux écritures visibles, de somme nulle', () => {
    const origine = ecriture();
    const inverse = ecritureDAnnulation(origine, dateISO('2026-09-30'), 'r1-annul');
    const total = totaliser([origine, inverse]);
    expect(total.ecritures).toBe(2);
    expect(total.total).toBe(0);
    expect(total.annulations).toBe(1);
  });

  it('ne réclame ni numéro ni client à une écriture d’annulation', () => {
    const origine = ecriture();
    const inverse = { ...ecritureDAnnulation(origine, dateISO('2026-09-30'), 'x'), clientNom: '' };
    expect(natures([origine, inverse])).toEqual([]);
  });

  // Un montant négatif inexpliqué dans le registre.
  it('signale une annulation dont l’origine est introuvable', () => {
    const orpheline = ecriture({
      id: 'seule', montant: euros(-100), annuleEcriture: 'disparue'
    });
    expect(natures([orpheline])).toContain('annulation_orpheline');
  });

  it('ne compte pas le numéro recopié par un avoir d’avant comme un doublon', () => {
    const origine = ecriture();
    const inverse = ecritureDAnnulation(origine, dateISO('2026-09-30'), 'r1-annul');
    expect(natures([origine, inverse])).not.toContain('numero_duplique');
  });

  /*
   * Lot 73 : l'avoir a son numéro, daté du jour. Il entre dans la suite — un
   * trou ne se crée pas sous lui, et un doublon avec lui se signale comme
   * avec n'importe quelle facture.
   */
  it('date l’avoir du jour et lui donne le numéro passé, dans la suite sans trou', () => {
    const origine = ecriture();
    const avoir = ecritureDAnnulation(origine, dateISO('2026-09-30'), 'r1-annul', '2026-002');
    expect(avoir).toMatchObject({ numero: '2026-002', emiseLe: '2026-09-30' });
    expect(natures([origine, avoir])).toEqual([]);
  });

  it('signale un avoir qui reprendrait le numéro d’une autre facture', () => {
    const origine = ecriture();
    const autre = ecriture({ id: 'r2', numero: '2026-002' });
    const avoir = ecritureDAnnulation(origine, dateISO('2026-09-30'), 'r1-annul', '2026-002');
    expect(natures([origine, autre, avoir])).toContain('numero_duplique');
  });
});

describe('total du livre', () => {
  it('ne compte que les recettes encaissées', () => {
    const total = totaliser([
      ecriture({ id: 'a', montant: euros(4000) }),
      ecriture({ id: 'b', montant: euros(2000), encaisseeLe: null })
    ]);
    expect(total.ecritures).toBe(1);
    expect(total.total).toBe(4000);
  });

  it('sur un livre vide, ne produit que des zéros', () => {
    expect(totaliser([])).toMatchObject({ ecritures: 0, total: 0, annulations: 0 });
  });
});
