import { describe, expect, it } from 'vitest';
import { FOYER_SANS_ALLEGEMENT } from '../test/foyer';
import { dateISO, euros } from '../domain/types';
import type { Echeance } from '../domain/calculs/provisions';
import { type Faits, faitsVides } from './schema';
import { provisionIrDe, soldeImpotPrecedentDe } from './selecteurs.pilote';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { impotAProvisionnerDe, repartitionImpotDe, soldeImpotPrevuDe } from './selecteurs.impotCalendrier';

/* Un foyer d'une part, sans autre revenu. Valeurs fictives. */
const recette = (id: string, montant: number, le: string) => ({
  id, clientNom: 'Client démo', libelle: 'Mission', montant: euros(montant),
  emiseLe: dateISO(le), encaisseeLe: dateISO(le), modeReglement: 'virement' as const, numero: id
});

function foyer(modifications: Partial<Faits> = {}): Faits {
  return {
    ...faitsVides(),
    recettes: [recette('r1', 40000, '2025-06-10'), recette('r2', 20000, '2026-03-10'), recette('r3', 30000, '2026-07-10')],
    ...FOYER_SANS_ALLEGEMENT, partsFiscales: 1,
    autresRevenusFoyer: euros(0),
    versementPerDeductible: euros(0),
    ...modifications
  };
}

const impot = (id: string, montant: number, le: string, p: Partial<Echeance> = {}): Echeance => ({
  id, nature: 'impot', montant: euros(montant), echeanceLe: dateISO(le), payeeLe: null, montantPaye: null, ...p
});

const juin = new Date('2026-06-10T10:00:00');
const octobre = new Date('2026-10-20T10:00:00');

describe('le solde de l’an passé, placé à ses dates', () => {
  it('découpe l’estimation que la provision garde déjà, aux dates publiées', () => {
    const s = soldeImpotPrecedentDe(foyer(), juin);
    if (s === null || s.statut === 'refuse') throw new Error('solde attendu');
    const prevus = soldeImpotPrevuDe(foyer(), juin);
    expect(prevus.map((p) => p.date)).toEqual(['2026-09-25', '2026-10-26', '2026-11-25', '2026-12-28']);
    // La frise place le montant de la provision, elle n'en invente pas un autre.
    expect(Math.round(prevus.reduce((t, p) => t + p.montant, 0) * 100))
      .toBe(Math.round(s.valeur.resteAProvisionner * 100));
  });

  it('disparaît dès que l’avis est saisi', () => {
    const f = foyer({ echeances: [impot('s', 1200, '2026-09-25', { exercice: 2025 })] });
    expect(soldeImpotPrevuDe(f, juin)).toEqual([]);
  });

  it('n’existe pas sous le versement libératoire', () => {
    const f = foyer({ entreprise: { ...faitsVides().entreprise, versementLiberatoire: true } });
    expect(soldeImpotPrevuDe(f, juin)).toEqual([]);
  });
});

describe('la provision de l’année, mois par mois', () => {
  const acomptes = [
    impot('a9', 350, '2026-09-15', { payeeLe: dateISO('2026-09-15'), montantPaye: euros(350) }),
    impot('a10', 350, '2026-10-15', { payeeLe: dateISO('2026-10-15'), montantPaye: euros(350) }),
    impot('a11', 350, '2026-11-15'),
    impot('a12', 350, '2026-12-15'),
    // Le solde de 2025 se prélève les mêmes mois ; il ne règle pas 2026.
    impot('s9', 600, '2026-09-25', { exercice: 2025, payeeLe: dateISO('2026-09-25'), montantPaye: euros(600) })
  ];

  it('va de janvier au mois courant, sur les encaissements de l’année seulement', () => {
    const r = repartitionImpotDe(foyer({ echeances: acomptes }), octobre);
    expect(r?.lignes.map((l) => l.mois)).toHaveLength(10);
    expect(r?.lignes.filter((l) => l.encaisse > 0).map((l) => l.mois)).toEqual(['2026-03', '2026-07']);
    expect(r?.lignes.map((l) => l.preleve).filter((x) => x > 0)).toEqual([350, 350]);
  });

  // Une seule règle : ce qu'il faut garder à la fin du mois courant est la
  // provision du jour, plus les acomptes appelés que le volet 1 porte déjà.
  it('retombe sur la provision du jour, acomptes appelés compris', () => {
    const f = foyer({ echeances: acomptes });
    const r = repartitionImpotDe(f, octobre);
    const p = provisionIrDe(f, octobre);
    if (r === null || p === null || p.statut === 'refuse') throw new Error('provision attendue');
    // Novembre et décembre sont programmés, pas appelés : la provision les couvre.
    expect(r.appelesNonPreleves).toBe(0);
    expect(r.lignes.at(-1)?.aGarder).toBeCloseTo(p.valeur.resteAProvisionner + r.appelesNonPreleves, 2);
  });

  it('se tait quand la provision ne se calcule pas', () => {
    expect(repartitionImpotDe(foyer({ partsFiscales: null }), octobre)).toBeNull();
  });
});

/* La planche `pilote-un-montant.html` : 600 € d'impôt compris dans le virement du 27 novembre. */
describe('« impôt à provisionner », au Pilote', () => {
  const LE_30 = le(2026, 11, 30);
  const jeu = faitsAu(chargerJeu(), LE_30);
  const avecVirement: Faits = {
    ...jeu,
    mouvementsBancaires: jeu.mouvementsBancaires.map((m) => (m.id === 'mv-remuneration-2026-11'
      ? { ...m, impot: { montant: euros(600), exercice: 2026 } } : m)) as Faits['mouvementsBancaires']
  };

  it('retombe sur la planche : depuis janvier, puis dont novembre', () => {
    const i = impotAProvisionnerDe(avecVirement, LE_30);
    expect(i).toMatchObject({ annee: 2026, encaisse: 72_480 });
    expect([i?.impot, i?.reste].map((x) => Math.round(x ?? 0))).toEqual([10_265, 9_215]);
    expect(Math.round(i?.mois.impot ?? 0)).toBe(807);
  });

  // La note disait « les 0 € comprennent 600 € d'acomptes pas encore prélevés ».
  it('l’acompte qu’un virement finance n’est plus « appelé, pas encore prélevé »', () => {
    const appele = { ...jeu.echeances.find((e) => e.id === 'ech-impot-acompte-11')!, id: 'appele', payeeLe: null, montantPaye: null, echeanceLe: dateISO('2026-11-28') };
    const avant = repartitionImpotDe({ ...jeu, echeances: [...jeu.echeances, appele] }, LE_30)?.appelesNonPreleves ?? 0;
    expect(avant).toBeGreaterThan(0);
    expect(repartitionImpotDe({ ...avecVirement, echeances: [...jeu.echeances, appele] }, LE_30)?.appelesNonPreleves).toBe(0);
  });

  // Un virement et l'acompte qu'il finance : une seule sortie d'argent.
  it('un virement pour l’impôt compte comme prélevé, et l’acompte qu’il finance ne compte pas deux fois', () => {
    const paye = { ...jeu.echeances.find((e) => e.id === 'ech-impot-acompte-11')!, id: 'perso', payeeLe: dateISO('2026-11-28'), echeanceLe: dateISO('2026-11-28') };
    const i = impotAProvisionnerDe({ ...avecVirement, echeances: [...avecVirement.echeances, paye] }, LE_30);
    const sansLui = impotAProvisionnerDe(avecVirement, LE_30);
    expect(i?.preleve).toBe(sansLui?.preleve);
  });

  it('garde le même reste que le dû du compte', () => {
    const p = provisionIrDe(avecVirement, LE_30);
    if (p === null || p.statut === 'refuse') throw new Error('provision attendue');
    expect(impotAProvisionnerDe(avecVirement, LE_30)?.reste).toBeCloseTo(p.valeur.resteAProvisionner, 2);
  });

  it('rien à provisionner à part sous versement libératoire', () => {
    expect(impotAProvisionnerDe({ ...jeu, entreprise: { ...jeu.entreprise, versementLiberatoire: true, historiqueVl: [] } }, LE_30)).toBeNull();
  });
});
