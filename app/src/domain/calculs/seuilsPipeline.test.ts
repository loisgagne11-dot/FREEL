import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../types';
import { HORS_DE_PORTEE, franchissementParLePipeline, joursAPoserSousLeSeuil, joursFacturablesAvantSeuil } from './seuilsPipeline';

const attendu = (m: string, montant: number) => ({ mois: mois(m), montant: euros(montant) });

/**
 * LES SEUILS FRANCHIS PAR CE QUI EST ÉMIS ET SIGNÉ (lot 49).
 *
 * Le rythme de l'encaissé prolongé ignore la mission signée qui démarre en
 * septembre ; ce calcul-ci n'ignore qu'elle seule — ce qui n'est pas signé.
 */
describe('le franchissement par le pipeline', () => {
  it('tombe le mois où l’encaissé plus l’attendu atteint le seuil', () => {
    const f = franchissementParLePipeline(euros(30_000), euros(37_500),
      [attendu('2026-07', 4_000), attendu('2026-08', 4_000), attendu('2026-09', 4_000)]);
    expect(f).toEqual({ statut: 'prevu', mois: '2026-08' });
  });

  it('dit « non atteint » quand l’attendu de l’année n’y suffit pas', () => {
    expect(franchissementParLePipeline(euros(10_000), euros(37_500), [attendu('2026-12', 5_000)]))
      .toEqual({ statut: 'non_atteint' });
  });

  it('dit « déjà dépassé » sans rien prévoir', () => {
    expect(franchissementParLePipeline(euros(40_000), euros(37_500), [])).toEqual({ statut: 'depasse' });
  });
});

describe('les jours facturables avant le seuil', () => {
  const calcul = (tjms: readonly number[], dejaCompte = 22_720) => joursFacturablesAvantSeuil({
    seuil: euros(37_500), dejaCompte: euros(dejaCompte), tjms: tjms.map((t) => euros(t)),
    mois: mois('2026-06'), aujourdhui: dateISO('2026-06-10')
  });

  /*
   * La planche dit « ◇ encore 28 jours facturables » pour 22 720 € sur
   * 37 500 € à 520 € : 28,4 jours, et le vingt-neuvième franchit. Arrondir
   * au plus proche annoncerait un jour de trop.
   */
  it('divise le reste par le tarif moyen des missions signées, à l’inférieur', () => {
    const j = calcul([520]);
    expect(j.statut).toBe('hypothese');
    expect(j.statut !== 'refuse' && j.valeur).toBe(28);
    const deux = calcul([500, 540]);
    expect(deux.statut !== 'refuse' && deux.valeur).toBe(28);
    // 29,56 jours à 500 € : vingt-neuf, pas trente.
    const cinqCents = calcul([500]);
    expect(cinqCents.statut !== 'refuse' && cinqCents.valeur).toBe(29);
  });

  /*
   * Lot 78 : le TJM moyen pondéré par les jours au planning l'emporte sur la
   * moyenne simple des tarifs signés. 480 € et 600 € font 540 € en moyenne
   * simple ; si la mission à 600 € ne porte que quelques jours, le planning dit
   * 484 €, et 14 780 € de reste font 30 jours, pas 27.
   */
  it('compte au TJM pondéré par le planning quand il existe, et le dit', () => {
    const base = {
      seuil: euros(37_500), dejaCompte: euros(22_720), tjms: [euros(480), euros(600)],
      mois: mois('2026-06'), aujourdhui: dateISO('2026-06-10')
    };
    const pondere = joursFacturablesAvantSeuil({ ...base, tarifPondere: 484 });
    expect(pondere.statut !== 'refuse' && pondere.valeur).toBe(30);
    expect(pondere.statut !== 'refuse' && pondere.source).toMatch(/pondéré par tes jours au planning, 484 €/u);
    const sansPlanning = joursFacturablesAvantSeuil({ ...base, tarifPondere: null });
    expect(sansPlanning.statut !== 'refuse' && sansPlanning.valeur).toBe(27);
    expect(sansPlanning.statut !== 'refuse' && sansPlanning.source).toMatch(/missions signées/u);
  });

  /* Un tarif nul n'est pas un tarif : diviser par lui annoncerait l'infini. */
  it('s’abstient, avec son motif, sans mission signée qui porte un tarif', () => {
    const j = calcul([0]);
    expect(j.statut).toBe('refuse');
    expect(j.statut === 'refuse' && j.motif).toMatch(/tarif journalier/);
  });

  it('ne compte pas en négatif un seuil déjà franchi', () => {
    const j = calcul([520], 40_000);
    expect(j.statut !== 'refuse' && j.valeur).toBe(0);
  });
});

describe('les jours à poser pour repasser sous le seuil', () => {
  const calcul = (dejaCompte: number) => joursAPoserSousLeSeuil({
    seuil: euros(83_600), dejaCompte: euros(dejaCompte), tjms: [euros(495)],
    mois: mois('2026-06'), aujourdhui: dateISO('2026-06-10')
  });

  /*
   * 3 300 € de trop à 495 € : 6,7 jours — il en faut sept, le sixième laisse
   * encore 330 € au-dessus. Arrondir à l'inférieur, comme les jours encore
   * facturables, ferait dépasser d'un jour.
   */
  it('arrondit au-dessus : le dernier jour posé doit suffire', () => {
    const j = calcul(86_900);
    expect(j.statut !== 'refuse' && j.valeur).toBe(7);
  });

  it('vaut zéro sous le seuil', () => {
    const j = calcul(42_090);
    expect(j.statut !== 'refuse' && j.valeur).toBe(0);
  });

  /*
   * Le cas du 29/11 : l'année passe le plafond de 3 720 € par des factures
   * déjà envoyées, et rien du planning à venir n'est payé avant janvier. « Pose
   * 8 jours » promettait un effet que ces jours n'ont pas.
   */
  it('refuse de compter des jours quand le dépassement vient de factures déjà envoyées', () => {
    const j = joursAPoserSousLeSeuil({
      seuil: euros(83_600), dejaCompte: euros(87_320), tjms: [euros(495)],
      mois: mois('2026-11'), aujourdhui: dateISO('2026-11-29'), amovible: euros(0)
    });
    expect(j.statut).toBe('refuse');
    expect(j.statut === 'refuse' && j.motif).toBe(HORS_DE_PORTEE);
  });

  it('compte les jours quand le planning à venir payé dans l’année peut retirer le dépassement', () => {
    const j = joursAPoserSousLeSeuil({
      seuil: euros(83_600), dejaCompte: euros(86_900), tjms: [euros(495)],
      mois: mois('2026-06'), aujourdhui: dateISO('2026-06-10'), amovible: euros(13_360)
    });
    expect(j.statut !== 'refuse' && j.valeur).toBe(7);
  });
});
