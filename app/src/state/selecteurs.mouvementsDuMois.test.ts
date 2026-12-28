import { describe, expect, it } from 'vitest';
import { type DateISO, euros } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import type { Faits } from './schema';
import { type SujetDuMois, arrondis, cascadeDuMois, mouvementsDuMois, mouvementsPrevus } from './selecteurs.mouvementsDuMois';
import { type MoisDuCompte, CLES_PARTS, SANS_SCENARIO, baseDeLaSuite, fluxDuMois, moisConnus, moisPrevus } from './selecteurs.moisParMois';

const maintenant = le(2026, 11, 30);
const jeu = chargerJeu();
/** 600 € du virement de novembre sont pour l'impôt. */
const faits: Faits = { ...jeu, mouvementsBancaires: jeu.mouvementsBancaires.map((x) => (
  x.id === 'mv-remuneration-2026-11' ? { ...x, impot: { montant: euros(600), exercice: 2026 } } : x)) };
const connus = (f: Faits) => moisConnus(f, 2026, maintenant).filter((m) => m !== null);
const lire = (f: Faits, m: string) => {
  const x = connus(f).find((y) => y.mois === m) as MoisDuCompte;
  const mouvements = mouvementsDuMois(f, x);
  return { m: x, mouvements, c: cascadeDuMois(x, mouvements), de: (s: SujetDuMois) => mouvements.find((y) => y.sujet === s) };
};
const provisions = (p: MoisDuCompte['provisions']): number => CLES_PARTS.reduce((s, c) => s + p[c], 0);

describe('les mouvements d’un mois connu', () => {
  it('leur somme est la différence des deux soldes, chaque mois, au centime', () => {
    let solde: number | null = null;
    for (const m of connus(faits)) {
      const balance = mouvementsDuMois(faits, m).reduce((s, x) => s + x.montant, 0);
      if (solde !== null) expect(balance).toBeCloseTo(m.solde - solde, 2);
      else if (m.veille === null) expect(balance).toBeCloseTo(m.solde, 2);
      solde = m.solde;
    }
  });

  it('novembre : ce qui rentre, puis de la plus grosse sortie à la plus petite', () => {
    const { mouvements } = lire(faits, '2026-11');
    expect(mouvements.map((x) => [x.sujet, Math.round(x.montant)])).toEqual([['rentrees', 6840], ['perso', -2400], ['charges', -750], ['verifier', -495]]);
  });

  /* Comptés « versés », ils gonflaient ce que tu gagnes de 600 € déjà dus. */
  it('ce qui est viré pour l’impôt est un impôt payé, pas un versement', () => {
    const { de } = lire(faits, '2026-11');
    expect(de('charges')?.lignes.map((l) => Math.round(l.montant))).toEqual([-600, -150]);
    expect(lire(jeu, '2026-11').de('perso')?.montant).toBeCloseTo(-3000, 2);
  });

  it('un avoir remboursé se lit dans les rentrées', () => {
    expect(lire(faits, '2026-11').de('rentrees')?.lignes.map((l) => l.montant)).toEqual([8640, -1800]);
  });

  /* Notée fin août, passée en banque le 2 septembre : elle sortait deux fois, ou se lisait « remboursée » en septembre. */
  it('une dépense passée en banque le mois suivant ne sort qu’une fois', () => {
    const d = jeu.depenses.find((x) => x.payeeLe !== null && x.payeeLe.startsWith('2026-07'));
    if (d === undefined) throw new Error('le jeu d’essai n’a plus de dépense en juillet');
    const f: Faits = {
      ...jeu,
      depenses: jeu.depenses.map((x) => (x.id === d.id ? { ...x, payeeLe: '2026-08-28' as DateISO } : x)),
      mouvementsBancaires: [
        ...jeu.mouvementsBancaires.filter((x) => x.rapprocheAvec !== d.id),
        { ...jeu.mouvementsBancaires[0] as Faits['mouvementsBancaires'][number], id: 'essai-tard', date: '2026-09-02' as DateISO, libelle: 'CARTE', montant: euros(-d.montantTtc), rapprocheAvec: d.id, sansContrepartie: null, ignoree: false }
      ]
    };
    const total = connus(f).flatMap((m) => mouvementsDuMois(f, m)).flatMap((x) => x.lignes).filter((l) => l.cle === d.id).reduce((s, l) => s + l.montant, 0);
    expect(total).toBeCloseTo(-d.montantTtc, 2);
  });

  /* Réglée en deux fois en septembre, elle ne compte plus par sa note d'août mais par ses deux lignes : sans l'annuler, elle sortait deux fois. */
  it('une dépense réglée en deux lignes le mois suivant ne sort qu’une fois', () => {
    const d = jeu.depenses.find((x) => x.payeeLe !== null && x.payeeLe.startsWith('2026-07'));
    if (d === undefined) throw new Error('le jeu d’essai n’a plus de dépense en juillet');
    const ligne = (id: string, date: string, part: number): Faits['mouvementsBancaires'][number] => ({
      ...jeu.mouvementsBancaires[0] as Faits['mouvementsBancaires'][number], id, date: date as DateISO, libelle: 'CARTE', montant: euros(-d.montantTtc * part), rapprocheAvec: d.id, sansContrepartie: null, ignoree: false
    });
    const f: Faits = {
      ...jeu,
      depenses: jeu.depenses.map((x) => (x.id === d.id ? { ...x, payeeLe: '2026-08-28' as DateISO } : x)),
      mouvementsBancaires: [...jeu.mouvementsBancaires.filter((x) => x.rapprocheAvec !== d.id), ligne('essai-un', '2026-09-02', 0.6), ligne('essai-deux', '2026-09-04', 0.4)]
    };
    const lignes = connus(f).flatMap((m) => mouvementsDuMois(f, m)).flatMap((x) => x.lignes);
    expect(lignes.filter((l) => l.cle === d.id).map((l) => l.montant)).toEqual([-d.montantTtc, d.montantTtc]);
    expect(lignes.filter((l) => l.cle.startsWith('essai-')).reduce((s, l) => s + l.montant, 0)).toBeCloseTo(-d.montantTtc, 2);
  });

  it('le premier mois suivi part du solde de départ, nommé', () => {
    const f: Faits = { ...jeu, soldeInitialAu: '2026-03-15' as DateISO, soldeInitial: euros(5000) };
    const { m, mouvements } = lire(f, '2026-03');
    expect(m.veille).toBeNull();
    expect(mouvements.find((x) => x.sujet === 'depart')?.montant).toBe(5000);
    expect(mouvements.reduce((s, x) => s + x.montant, 0)).toBeCloseTo(m.solde, 2);
  });
});

describe('la cascade', () => {
  const tenir = (m: MoisDuCompte, c: ReturnType<typeof cascadeDuMois>): void => {
    expect(c.mouvements.reduce((s, x) => s + x.montant, 0)).toBe(c.balance);
    expect(c.balance + c.provisions - c.aConfirmer).toBe(c.nette);
    expect(c.misDeCote - c.paye).toBe(-c.provisions);
    // Ce que la ligne retire est bien ce que les provisions ont pris : à l'euro et demi des arrondis près.
    if (m.veille !== null) expect(Math.abs(-c.provisions - (provisions(m.provisions) - provisions(m.veille.provisions)))).toBeLessThan(2.5);
  };

  it('l’écart des arrondis va au plus gros montant, la somme reste celle affichée', () => {
    expect(arrondis([10.4, -20.4, 5.4])).toEqual([10, -20, 5]);
    expect(arrondis([10.4, 20.4, 5.4])).toEqual([10, 21, 5]);
  });

  it('balance, provisions et trésorerie nette s’additionnent à l’euro affiché, mois connus et prévus', () => {
    for (const f of [jeu, faits]) for (const m of connus(f)) tenir(m, cascadeDuMois(m, mouvementsDuMois(f, m)));
    const base = baseDeLaSuite(faits, SANS_SCENARIO, maintenant);
    for (const m of moisPrevus(base, 3000)) tenir(m, cascadeDuMois(m, mouvementsPrevus(fluxDuMois(base, 3000, m.mois)!)));
  });

  /* 26 € de formation, sur deux cotisations prélevées le même jour : la balance de février perdait 26 € que le solde gardait. */
  it('la balance prévue est la différence des soldes prévus, formation comptée une fois', () => {
    const base = baseDeLaSuite(faits, SANS_SCENARIO, maintenant);
    let solde = base.depart.solde;
    for (const m of moisPrevus(base, 3000)) {
      const f = fluxDuMois(base, 3000, m.mois)!;
      expect(Math.abs(solde + f.totalEntre - f.totalSort - m.solde)).toBeLessThan(2);
      solde = m.solde;
    }
  });

  it('novembre : 3 541 € mis de côté, 750 € payés, et ce qu’il reste', () => {
    const { c } = lire(faits, '2026-11');
    expect(c).toMatchObject({ balance: 3195, paye: 750, aConfirmer: 0 });
    expect(c.nette + -c.provisions).toBe(3195);
    expect(Math.abs(c.misDeCote - 3541)).toBeLessThanOrEqual(1);
  });

  it('un mois qui paie l’URSSAF prend sur les provisions', () => {
    const { c } = lire(faits, '2026-07');
    expect(c.balance).toBeLessThan(0);
    expect(c.provisions).toBeGreaterThan(1900);
    expect(c.nette).toBeGreaterThan(0);
  });

  it('une rentrée sans réponse est dans la balance, jamais dans la trésorerie nette', () => {
    const f: Faits = { ...jeu, mouvementsBancaires: [...jeu.mouvementsBancaires,
      { ...jeu.mouvementsBancaires[0] as Faits['mouvementsBancaires'][number], id: 'essai-inconnu', date: '2026-11-20' as DateISO, libelle: 'VIREMENT', montant: euros(1234), rapprocheAvec: null, sansContrepartie: null, ignoree: false }] };
    const [avant, apres] = [lire(jeu, '2026-11').c, lire(f, '2026-11').c];
    expect(apres.balance - avant.balance).toBe(1234);
    expect(apres).toMatchObject({ aConfirmer: 1234, nette: avant.nette, provisions: avant.provisions });
  });
});
