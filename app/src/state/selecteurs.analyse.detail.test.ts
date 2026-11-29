import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mois } from '../domain/types';
import { completerFaitsCourants } from './schema';
import { beneficeNetDeLAnnee } from './selecteurs.analyse';
import { cfeDeLAnnee, cotisationsMoisParMois, depensesParPoste, detailImpot } from './selecteurs.analyse.detail';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { valeurPubliee } from '../test/resolution';

/*
 * Le détail de chaque part : « au clic sur un composant, je vois tous les
 * détails qui le composent » (décision 27). Un détail qui ne retombe pas sur
 * sa part ferait chercher l'erreur dans ses propres comptes.
 */

const JUIN = new Date(2026, 5, 10, 12);
const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);
const DECEMBRE = le(2026, 12, 15);
const ESSAI = faitsAu(chargerJeu(), DECEMBRE);

describe('les cotisations, mois par mois', () => {
  /*
   * Chaque mois au taux légal de SON mois : le jeu d'essai sort de l'ACRE au
   * 31 mars — janvier à mars à 12,8 %, avril à 25,6 %. Un taux unique pour
   * l'année ferait tomber ce test.
   */
  it('appliquent à chaque mois son taux, la fin de l’ACRE comprise — jeu d’essai : mars, puis avril', () => {
    const c = cotisationsMoisParMois(ESSAI, 2026, DECEMBRE);
    const taux = (m: string) => c.lignes.find((l) => l.mois === m && l.nature === 'constate')?.taux;
    expect([taux('2026-03'), taux('2026-04')]).toEqual([0.128, 0.256]);
    expect(c.finAcre).toBe('2026-03');
  });

  /* Le détail retombe sur sa part : la somme des mois constatés est la part « cotisations ». */
  it('retombent sur la part du bénéfice, à l’euro', () => {
    for (const [faits, quand] of [[DEMO, JUIN], [ESSAI, DECEMBRE]] as const) {
      const c = cotisationsMoisParMois(faits, 2026, quand);
      const b = valeurPubliee(beneficeNetDeLAnnee(faits, 2026, quand));
      expect(c.totalConstate).toBeCloseTo(b.composition.cotisations, 2);
    }
  });

  /*
   * L'année en cours dit aussi les mois à venir, au taux de chacun : c'est là
   * que la fin de l'ACRE se voit avant de coûter. Démonstration : juin porte
   * encore la facture en retard (1 200 €), juillet 11 650 €, août 6 520 € ;
   * octobre passe à 25,6 %.
   */
  it('montrent les mois à venir à leur taux — démonstration : juillet à 12,8 %, octobre à 25,6 %', () => {
    const c = cotisationsMoisParMois(DEMO, 2026, JUIN);
    const attendus = c.lignes.filter((l) => l.nature === 'attendu');
    expect(attendus.map((l) => [l.mois, l.encaisse])).toEqual([
      ['2026-06', 1_200], ['2026-07', 11_650], ['2026-08', 6_520], ['2026-09', 0],
      ['2026-10', 0], ['2026-11', 0], ['2026-12', 0]
    ]);
    expect(attendus.find((l) => l.mois === '2026-10')?.taux).toBe(0.256);
    expect(Math.round(c.lignes.find((l) => l.mois === '2026-07')?.cotisations ?? 0)).toBe(1_491);
    expect(c.finAcre).toBe('2026-09');
  });

  /* Une année close ne prévoit rien. */
  it('ne prévoient rien pour une année close', () => {
    expect(cotisationsMoisParMois(DEMO, 2025, JUIN).lignes.every((l) => l.nature === 'constate')).toBe(true);
  });
});

describe('l’impôt, par méthode', () => {
  /*
   * Versement libératoire d'un côté, barème au taux de l'année de l'autre : la
   * somme est la part « impôt », à l'euro. La démonstration est toute sous
   * l'option (500 €), le jeu d'essai tout au barème (10 265 €).
   */
  it('retombe sur la part du bénéfice, quelle que soit la méthode', () => {
    for (const [faits, quand] of [[DEMO, JUIN], [ESSAI, DECEMBRE]] as const) {
      const d = detailImpot(faits, 2026, quand);
      const b = valeurPubliee(beneficeNetDeLAnnee(faits, 2026, quand));
      const bareme = d.bareme === null || d.bareme.taux.statut === 'refuse' ? 0 : d.bareme.assiette * d.bareme.taux.valeur;
      expect((d.liberatoire?.montant ?? 0) + bareme).toBeCloseTo(b.composition.impot ?? 0, 2);
    }
    expect(detailImpot(DEMO, 2026, JUIN).bareme).toBeNull();
    expect(detailImpot(ESSAI, 2026, DECEMBRE).liberatoire).toBeNull();
  });
});

describe('la CFE de l’année', () => {
  /*
   * « 0 € » sans avis se lit de deux façons : exonérée (l'année de création)
   * ou pas encore arrivée. Les confondre ferait croire qu'une CFE à venir
   * n'existe pas — la démonstration, créée en octobre 2025, en doit une en
   * 2026, base réduite de moitié.
   */
  it('distingue l’exonération de l’avis pas encore arrivé', () => {
    const creation = cfeDeLAnnee(DEMO, 2025);
    expect([creation.regime.type, creation.due]).toEqual(['exonere-creation', false]);
    const suivante = cfeDeLAnnee(DEMO, 2026);
    expect([suivante.regime.type, suivante.due, suivante.avis.length]).toEqual(['base-reduite-moitie', true, 0]);
    expect(suivante.paiementLe).toBe('2026-12-15');
    expect(cfeDeLAnnee(ESSAI, 2026).avis.map((a) => a.montant)).toEqual([214]);
  });
});

describe('les dépenses, par poste', () => {
  /*
   * Le même libellé chez le même fournisseur : trois loyers de coworking se
   * lisent en une ligne. L'abonnement Adobe, acheté hors de France par un
   * franchisé, coûte la TVA qu'il doit : 172,76 € et non 143,96 €.
   */
  it('regroupent par libellé et fournisseur, au coût réel — démonstration : 792 € de coworking', () => {
    const p = depensesParPoste(DEMO, mois('2026-01'), mois('2026-06'));
    expect(p.map((x) => [x.libelle, Math.round(x.total)])).toEqual([
      ['Coworking', 792], ['Abonnement Adobe', 173], ['Déplacement client', 89],
      ['Nouveau clavier', 62], ['Assurance RC Pro', 38], ['Hébergement', 36]
    ]);
    const coworking = p[0];
    expect([coworking?.nombre, coworking?.unitaire, coworking?.chaqueMoisDepuis]).toEqual([3, 264, '2026-04']);
    expect(p.find((x) => x.libelle === 'Abonnement Adobe')?.tvaDueComprise).toBe(true);
    expect(p.find((x) => x.libelle === 'Nouveau clavier')?.sansJustificatif).toBe(1);
  });

  /* La somme des postes est la part « dépenses » du bénéfice : une seule règle de coût. */
  it('retombent sur la part du bénéfice, à l’euro', () => {
    for (const [faits, quand] of [[DEMO, JUIN], [ESSAI, DECEMBRE]] as const) {
      const b = valeurPubliee(beneficeNetDeLAnnee(faits, 2026, quand));
      const p = depensesParPoste(faits, b.du, b.au);
      expect(p.reduce((t, x) => t + x.total, 0)).toBeCloseTo(b.composition.depenses, 2);
    }
  });
});
