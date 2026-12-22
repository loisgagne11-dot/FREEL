import { describe, expect, it } from 'vitest';
import { type Mois, dateISO, euros } from '../../domain/types';
import type { Etape, EtatEtape, Obligation } from '../../domain/calculs/obligations';
import { posDe, roadmap } from './Obligations.roadmap.lecture';

const AUJ = dateISO('2026-12-15');
const VUE = { debut: posDe('2026-07-01'), nombre: 12, pixelsParMois: 84 };

const etape = (etat: EtatEtape, limite: string, p: Partial<Etape> = {}): Etape => ({
  limite: { statut: 'publie', valeur: dateISO(limite), source: 'essai', verifieLe: dateISO(limite) },
  mois: limite.slice(0, 7) as Mois, ouverture: dateISO(`${limite.slice(0, 7)}-01`), faiteLe: null, etat, avance: null, ...p
});
const de = (n: number): Obligation['montant'] => ({ statut: 'publie', valeur: euros(n), source: 'essai', verifieLe: AUJ });
const obligation = (id: string, p: Partial<Obligation>): Obligation => ({
  id, nature: 'urssaf', dossier: 'urssaf', libelle: id, detail: '', periode: id, montant: null, saisies: [], ...p
});
const acompte = (le: string, montant = 150): Obligation => obligation(`a-${le}`, {
  nature: 'impot', dossier: 'impot', libelle: 'Impôt sur le revenu', periode: le.slice(0, 7), montant: de(montant),
  paiement: etape('fait', le, { faiteLe: dateISO(le) })
});
const solde = (le: string): Obligation => obligation(`s-${le}`, {
  nature: 'impot', dossier: 'impot', libelle: 'Impôt sur le revenu, solde 2025', periode: '2025', montant: de(160),
  paiement: etape(le <= AUJ ? 'fait' : 'a_venir', le, { faiteLe: le <= AUJ ? dateISO(le) : null })
});

describe('la roadmap', () => {
  // La longueur d'une barre est une durée vraie : c'est elle qui dit l'urgence.
  it('un retard : la période pour déclarer, puis le retard jusqu’à aujourd’hui', () => {
    const t3 = obligation('urssaf-2026-T3', { periode: '2026-T3', montant: de(4597.56), declaration: etape('en_retard', '2026-10-31') });
    const [e] = roadmap([t3], AUJ, VUE)[0]?.elements ?? [];
    expect(e?.traces).toEqual([
      { de: posDe('2026-10-01'), a: posDe('2026-10-31'), sorte: 'fenetre' },
      { de: posDe('2026-10-31'), a: posDe('2026-12-15'), sorte: 'retard' }
    ]);
    expect(e?.sous).toBe('T3, le 31, 45 jours de retard');
  });

  // Posée au dernier jour du mois, elle aurait inventé une date.
  it('un jour pas encore publié : le mois entier, la forme au milieu, et les mots', () => {
    const t1 = obligation('ca3-2027-T1', {
      nature: 'tva', dossier: 'tva', periode: '2027-T1',
      declaration: etape('a_venir', '2027-04-30', { limite: { statut: 'refuse', motif: 'nom manquant' } })
    });
    const [e] = roadmap([t1], AUJ, VUE)[0]?.elements ?? [];
    expect([e?.de, e?.a, e?.jalons[0]?.pos]).toEqual([posDe('2027-04-01'), posDe('2027-05-01'), posDe('2027-04-01') + 0.5]);
    expect([e?.titre, e?.sous]).toEqual(['T1', 'jour à venir']);
  });

  /* Le montant d'un acompte ne bouge pas jusqu'en août : la ligne s'arrêtait en
     décembre, comme si l'impôt cessait. */
  it('réunit les acomptes et les prolonge jusqu’en août, sans les rendre ouvrables', () => {
    const liste = ['2026-09-15', '2026-10-15', '2026-11-16', '2026-12-15'].map((d) => acompte(d));
    const [e] = roadmap(liste, AUJ, VUE)[0]?.elements ?? [];
    expect(e?.titre.replace(/\u00a0|\u202f/gu, ' ')).toBe('150 € par mois');
    const ouvrables = e?.jalons.filter((j) => j.obligation !== null) ?? [];
    expect(ouvrables).toHaveLength(4);
    expect(e?.jalons.filter((j) => j.obligation === null).map((j) => j.le)).toEqual([
      '2027-01-15', '2027-02-15', '2027-03-15', '2027-04-15', '2027-05-18', '2027-06-15'
    ]);
    // Rien après août : le montant de septembre n'est pas connu.
    const [large] = roadmap(liste, AUJ, { ...VUE, nombre: 24 })[0]?.elements ?? [];
    expect(large?.jalons.at(-1)?.le).toBe('2027-08-16');
  });

  // Une série arrêtée au printemps : on ne sait pas pourquoi, on ne la continue pas.
  it('ne prolonge pas une série arrêtée, ni un acompte seul', () => {
    const arretee = ['2026-07-15', '2026-08-17'].map((d) => acompte(d));
    expect(roadmap(arretee, AUJ, VUE)[0]?.elements[0]?.jalons).toHaveLength(2);
    expect(roadmap([acompte('2026-12-15')], AUJ, VUE)[0]?.elements[0]?.jalons).toHaveLength(1);
  });

  // Un montant refixé en septembre ouvre une autre série.
  it('sépare deux séries de montants différents', () => {
    const e = roadmap([acompte('2026-07-15', 100), acompte('2026-08-17', 100), acompte('2026-09-15'), acompte('2026-10-15')], AUJ, VUE)[0]?.elements;
    expect(e?.map((x) => x.titre.replace(/\u00a0|\u202f/gu, ' '))).toEqual(['100 € par mois', '150 € par mois']);
  });

  it('pose le solde sous les acomptes, jamais dessus', () => {
    const liste = [
      ...['2026-09-15', '2026-10-15', '2026-11-16', '2026-12-15'].map((d) => acompte(d)),
      ...['2026-09-25', '2026-10-26', '2026-11-25', '2026-12-28'].map(solde)
    ];
    const r = roadmap(liste, AUJ, VUE)[0];
    expect(r?.rangs).toBe(2);
    const s = r?.elements.find((e) => e.cle === 'solde-2025');
    expect([s?.rang, s?.titre.replace(/\u00a0|\u202f/gu, ' '), s?.sous]).toEqual([1, '4 fois 160 €', 'solde 2025']);
  });

  // Une étiquette qui sort à droite serait coupée par la carte.
  it('ramène dans la vue l’étiquette d’une démarche du dernier mois', () => {
    const cfe = obligation('cfe-paiement-2027', { nature: 'cfe', dossier: 'cfe', periode: '2027', montant: de(214), paiement: etape('a_venir', '2027-06-29') });
    const [e] = roadmap([cfe], AUJ, VUE)[0]?.elements ?? [];
    expect((e?.etiquette ?? 0) < (e?.de ?? 0)).toBe(true);
  });

  // « ≈14 € » se lisait « ≈1|4 € » sous le trait.
  it('passe l’étiquette d’une démarche à venir de l’autre côté d’aujourd’hui', () => {
    const tva = obligation('ca3-2026-12', {
      nature: 'tva', dossier: 'tva', periode: '2026-12', montant: de(14),
      declaration: etape('a_faire', '2026-12-31', { ouverture: dateISO('2026-12-10') })
    });
    const [e] = roadmap([tva], AUJ, VUE)[0]?.elements ?? [];
    expect([e?.de, e?.etiquette]).toEqual([posDe('2026-12-10'), posDe(AUJ)]);
  });
});
