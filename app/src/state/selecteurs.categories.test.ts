import { describe, expect, it } from 'vitest';
import { periodeCourante } from '../domain/calculs/periode';
import type { DepenseRecurrente } from '../domain/calculs/depenses.prevues';
import { dateISO, euros, ratio } from '../domain/types';
import { type Depense, type Faits, faitsVides } from './schema';
import { pageAchats } from './selecteurs.achats.page';
import { achatsQuiReviennent, lecteurDeCategories } from './selecteurs.categories';

/* Lot 136 : la catégorie d'un achat, dite ou devinée, et ce qui revient. */

const LE_15 = new Date(2026, 11, 15, 12);
const achat = (id: string, fournisseur: string, libelle: string, le: string, ttc = 30, plus: Partial<Depense> = {}): Depense => ({
  id, fournisseur, libelle, provenance: 'france', montantTtc: euros(ttc), tauxTva: ratio(0.2), payeeLe: dateISO(le),
  justificatifId: null, rapprochement: 'sans_banque', ...plus
});
const RC: DepenseRecurrente = {
  id: 'r', libelle: 'RC Pro', fournisseur: 'Assureur Demo', montantTtc: euros(310), variable: false, rythme: 'an', depuis: dateISO('2026-03-14'),
  jusquAu: null, categorie: 'Assurance RC Pro', tauxTva: ratio(0), provenance: 'france', cle: null
};
const avec = (depenses: readonly Depense[], plus: Partial<Faits> = {}): Faits => ({ ...faitsVides(), depenses: [...depenses], ...plus });
const page = (f: Faits, g: 'annee' | 'tout' = 'annee') => pageAchats(f, periodeCourante(g, LE_15), undefined, LE_15);

describe('la catégorie d’un achat', () => {
  it.each([
    ['Bistrot Demo', 'Repas', 'Bistrot'], ['Hébergeur Demo', 'Hébergement', 'Hébergeur'], ['MUTUELLE DEMO', 'Mutuelle', 'MUTUELLE'],
    ['Uber Eats', 'Repas', 'uber eats'], ['Uber', 'Billet de transport', 'Uber'], ['Adobe Creative Cloud', 'Logiciels', 'Adobe']
  ])('« %s » se range en %s, et le mot est cité tel qu’il est écrit', (nom, categorie, mot) => {
    const d = achat('a', nom, '', '2026-12-01');
    expect(lecteurDeCategories(avec([d]))(d)).toEqual({ categorie, pourquoi: { de: 'mot', mot } });
  });

  it('« assurance » ne dit pas laquelle : on ne choisit pas', () => {
    const d = achat('a', 'Assurance Demo', '', '2026-12-01');
    expect(lecteurDeCategories(avec([d]))(d)).toEqual({ categorie: null, pourquoi: { de: 'doute' } });
  });

  it('ta dernière réponse chez ce marchand l’emporte sur le mot, et sur une plus ancienne', () => {
    const d = achat('a', 'Cafe Demo', '', '2026-12-01');
    const f = avec([d, achat('b', 'CAFE DEMO', '', '2026-11-02', 9, { categorie: 'Matériel' }), achat('c', 'Cafe Demo', '', '2026-01-02', 9, { categorie: 'Repas' })]);
    expect(lecteurDeCategories(f)(d)).toEqual({ categorie: 'Matériel', pourquoi: { de: 'achat', le: '2026-11-02' } });
  });

  it('« Déplacement », qui attend une réponse, ne se recopie pas', () => {
    const d = achat('a', 'Voyage Demo', '', '2026-12-01');
    expect(lecteurDeCategories(avec([d, achat('b', 'Voyage Demo', '', '2026-11-02', 9, { categorie: 'Déplacement' })]))(d).categorie).toBeNull();
  });
});

describe('ce qui revient', () => {
  it('réunit ce qui est suivi et ce que deux mois voisins montrent, sauf un restaurant', () => {
    const f = avec([
      achat('rc', 'Assureur Demo', 'RC Pro', '2026-03-14', 310), achat('n', 'Editeur Demo', '', '2026-11-10', 42), achat('d', 'Editeur Demo', '', '2026-12-10', 42),
      achat('m1', 'Bistrot Demo', '', '2026-11-03', 15), achat('m2', 'Bistrot Demo', '', '2026-12-03', 15)
    ], { depensesRecurrentes: [RC] });
    expect([...achatsQuiReviennent(f, lecteurDeCategories(f))].sort()).toEqual(['d', 'n', 'rc']);
    const p = page(f);
    expect(p.recurrentTtc).toBe(394);
    expect(p.reviennent.map((r) => [r.nom, r.rythme, r.parAn, r.prochaine, r.suivie?.id ?? null]))
      .toEqual([['Editeur Demo', 'mois', 504, '2027-01-10', null], ['RC Pro', 'an', 310, '2027-03-14', 'r']]);
  });

  it('dit depuis quand le prix a changé, et se tait quand rien ne se compare', () => {
    const f = avec([
      ...[9, 10].map((m) => achat(`v${m}`, 'Editeur Demo', '', `2026-${String(m).padStart(2, '0')}-10`, 36)),
      achat('n', 'Editeur Demo', '', '2026-11-10', 42), achat('d', 'Editeur Demo', '', '2026-12-10', 42), achat('rc', 'Assureur Demo', 'RC Pro', '2026-03-14', 310)
    ], { depensesRecurrentes: [RC] });
    const [editeur, rc] = page(f).reviennent;
    expect(editeur?.changement).toEqual({ ecart: 6, depuis: '2026-11-10' });
    expect([rc?.changement, rc?.comparable]).toEqual([null, false]);
  });

  it('un abonnement qu’on ne voit plus, ou qu’on a arrêté, n’est plus compté', () => {
    const vieux = [achat('a', 'Ancien Demo', '', '2026-08-10'), achat('b', 'Ancien Demo', '', '2026-09-10')];
    expect(page(avec(vieux)).reviennent).toEqual([]);
    const arrete = { ...RC, fournisseur: 'Outil Demo', libelle: 'Outil', montantTtc: euros(30), rythme: 'mois' as const, jusquAu: dateISO('2026-12-12') };
    const f = avec([achat('a', 'Outil Demo', '', '2026-11-10'), achat('b', 'Outil Demo', '', '2026-12-10')], { depensesRecurrentes: [arrete] });
    expect(page(f).reviennent).toEqual([]);
  });

  it('deux abonnements chez le même fournisseur se comptent chacun, une fois', () => {
    const f = avec(['2026-11', '2026-12'].flatMap((m) => [achat(`${m}a`, 'Editeur Demo', '', `${m}-05`, 10), achat(`${m}b`, 'Editeur Demo', '', `${m}-20`.replace('12-20', '12-08'), 42)]));
    expect(page(f).reviennent.map((r) => r.montant)).toEqual([42, 10]);
  });
});

describe('le graphe et les catégories', () => {
  const f = avec([
    achat('p', 'Boutique Demo', 'Ordinateur', '2026-10-08', 900), achat('a', 'Editeur Demo', 'Logiciel', '2026-11-10', 42),
    achat('b', 'Editeur Demo', 'Logiciel', '2026-12-10', 42), achat('x', 'Boutique Demo', 'Ordinateur', '2025-12-31', 500)
  ]);

  it('les parts retombent sur le total de la période, au centime', () => {
    const p = page(f);
    expect(p.postes).toEqual([{ categorie: 'Matériel', montant: 900, revient: 0 }, { categorie: 'Logiciels', montant: 84, revient: 84 }]);
    expect(p.postes.reduce((s, x) => s + x.montant, 0)).toBe(p.resume.totalTtc);
    expect(p.graphe('tous').mois.reduce((s, m) => s + m.revient + m.ponctuel, 0)).toBe(p.resume.totalTtc);
  });

  it('la moyenne part du premier achat noté, et ne compte aucun mois à venir', () => {
    expect(page(f).graphe('Logiciels').moyenne).toBe(42);
    expect(page(f).graphe('tous').moyenne).toBe(82);
    // Le 15 novembre, décembre n'a pas commencé : 942 € sur onze mois, pas sur douze.
    const le15nov = new Date(2026, 10, 15, 12);
    expect(pageAchats(f, periodeCourante('annee', le15nov), undefined, le15nov).graphe('tous').moyenne).toBeCloseTo(942 / 11, 6);
    // « Tout » montre les douze derniers mois, janvier à décembre ici.
    expect(page(f, 'tout').graphe('tous').mois.map((m) => m.mois)).toHaveLength(12);
    expect(page(f, 'tout').graphe('tous').mois[0]?.mois).toBe('2026-01');
  });
});
