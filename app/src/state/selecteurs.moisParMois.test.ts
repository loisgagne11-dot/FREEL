import { describe, expect, it } from 'vitest';
import { euros } from '../domain/types';
import type { DateISO, Mois } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import type { Faits } from './schema';
import { etatPilote } from './selecteurs.pilote';
import {
  type MoisDuCompte, SANS_SCENARIO, apresUnPas, baseDeLaSuite, jourApresJour, moisConnus, moisPrevus, compteDuMois, fluxDuMois, pointLePlusBas,
  premiereAnnee, relais
} from './selecteurs.moisParMois';

const maintenant = le(2026, 11, 30);
const suite = (faits: Faits, minimum = 3000, scenario = SANS_SCENARIO) => {
  const base = baseDeLaSuite(faits, scenario, maintenant);
  return { base, prevus: moisPrevus(base, minimum), jours: jourApresJour(base, minimum) };
};
const provisionne = (m: MoisDuCompte): number => m.provisions.impot + m.provisions.urssaf + m.provisions.tva + m.provisions.cfe;
const mois = (liste: readonly (MoisDuCompte | null)[], m: string): MoisDuCompte => {
  const x = liste.find((y) => y?.mois === m);
  if (x === undefined || x === null) throw new Error(`${m} absent`);
  return x;
};

describe('le passé, mois par mois', () => {
  const faits = chargerJeu();
  const connus = moisConnus(faits, 2026, maintenant);

  it('relit le solde et « à toi » à la fin de chaque mois', () => {
    expect(connus).toHaveLength(11);
    expect(mois(connus, '2026-01')).toMatchObject({ nature: 'reel', solde: 5993 });
    expect(mois(connus, '2026-01').aToi).toBeCloseTo(2107.81, 1);
    expect(mois(connus, '2026-10').solde).toBeCloseTo(31155.02, 1);
  });

  /* L'anneau et la barre du mois courant disaient 14 350 € et 13 964 € : deux calculs du même instant. */
  it('le mois courant est l’instant de l’anneau, pas une relecture', () => {
    const p = etatPilote(faits, faits.echeances, maintenant).tresorerie;
    const nov = mois(connus, '2026-11');
    expect(nov.nature).toBe('aujourdhui');
    expect(nov.aToi).toBe(p.dispo);
    expect(nov.solde).toBe(p.solde);
  });

  it('chaque barre est faite de ses deux parts, et « à toi » de ses quatre lignes', () => {
    for (const m of [...connus, ...suite(faits).prevus]) {
      if (m === null) continue;
      expect(m.aToi + provisionne(m)).toBeCloseTo(m.solde, -0.4);
      expect(m.avant + m.gagne - m.verse + m.ecart).toBeCloseTo(m.aToi, 2);
    }
  });

  it('l’écart se détaille charge par charge, et son détail retombe sur lui', () => {
    for (const m of connus) {
      if (m === null) continue;
      const { impot, urssaf, tva, cfe, autre } = m.ecarts;
      expect(impot + urssaf + tva + cfe + autre).toBeCloseTo(m.ecart, 6);
    }
    // La CFE estimée entre en novembre : elle quitte la trésorerie nette sans qu'un encaissement l'explique.
    expect(mois(connus, '2026-11').ecarts.cfe).toBeLessThan(-100);
  });

  /* Il se lisait deux fois : 600 € d'impôt « en moins », 600 € de frais « en plus ». */
  it('ce qui est viré pour l’impôt n’est ni un écart d’impôt, ni un frais', () => {
    const vire: Faits = { ...faits, mouvementsBancaires: faits.mouvementsBancaires.map((x) => (
      x.id === 'mv-remuneration-2026-11' ? { ...x, impot: { montant: euros(600), exercice: 2026 } } : x)) };
    const nov = mois(moisConnus(vire, 2026, maintenant), '2026-11');
    expect(nov.ecarts.autre).toBeCloseTo(mois(connus, '2026-11').ecarts.autre, 2);
    expect(Math.abs(nov.ecarts.impot)).toBeLessThan(300);
  });

  it('un mois d’avant le premier solde ne se dessine pas à zéro', () => {
    const f: Faits = { ...faits, soldeInitialAu: '2026-03-31' as DateISO };
    const lus = moisConnus(f, 2026, maintenant);
    expect(lus.slice(0, 3)).toEqual([null, null, null]);
    expect(lus[3]?.mois).toBe('2026-04');
    expect(premiereAnnee({ ...faits, soldeInitialAu: '2025-12-31' as DateISO }, maintenant)).toBe(2026);
  });
});

describe('la suite', () => {
  const faits = chargerJeu();

  it('retire le minimum souhaité, pas le versement tenable', () => {
    const a = suite(faits, 3000).prevus;
    const b = suite(faits, 4000).prevus;
    expect(mois(a, '2026-12').aToi).toBeCloseTo(14482, 0);
    /* 3 000 € déjà versés en novembre : à 4 000 €, il en reste 1 000 à partir, plus 1 000 de décembre. */
    expect(mois(b, '2026-12').aToi).toBeCloseTo(12482, 0);
    expect(mois(b, '2026-12')).toMatchObject({ verse: 5000, verseReporte: 1000 });
  });

  /* « Reste de novembre −5 321 € » : une ligne qui cachait une cotisation en retard et un versement. */
  it('ce qui entre moins ce qui sort est la balance du mois, reste du mois en cours ventilé', () => {
    const { base } = suite(faits, 4000);
    for (const m of ['2026-11', '2026-12', '2027-01'] as Mois[]) {
      const f = fluxDuMois(base, 4000, m)!;
      expect(f.totalEntre - f.totalSort).toBeCloseTo(compteDuMois(base, 4000, m)!.balance, 2);
    }
    const dec = fluxDuMois(base, 4000, '2026-12' as Mois)!;
    expect(dec).toMatchObject({ verse: 5000, verseAvant: 1000 });
    // La formation professionnelle part avec l'URSSAF : une ligne, comme sa provision.
    expect(dec.sorties.filter((s) => s.nature === 'cfp')).toHaveLength(0);
    expect(dec.sorties.find((s) => s.nature === 'urssaf')?.montant).toBeCloseTo(4598, 0);
  });

  it('s’arrête au 31 décembre de l’année suivante', () => {
    expect(suite(faits).prevus.map((m) => m.mois).at(-1)).toBe('2027-12');
  });

  it('l’échéance payée quitte la provision, pas « à toi »', () => {
    const dec = mois(suite(faits).prevus, '2026-12');
    expect(dec.regle.cfe).toBe(214);
    expect(dec.provisions.cfe).toBe(0);
  });

  /* Le premier mois porte aussi ce qui restait de novembre : sans lui, la
     balance de décembre ne disait pas ce que le compte gagne ou perd. */
  it('la balance de chaque mois retombe sur la différence des soldes', () => {
    const { base, prevus } = suite(faits);
    let solde = base.depart.solde;
    for (const m of prevus) {
      const c = compteDuMois(base, 3000, m.mois);
      expect(c?.solde).toBeCloseTo(m.solde, 2);
      expect(c?.aToi).toBeCloseTo(m.aToi, 2);
      expect(solde + (c?.balance ?? 0)).toBeCloseTo(m.solde, -0.4);
      solde = m.solde;
    }
  });

  it('trouve le creux que la fin de mois cache : la veille du paiement', () => {
    const { jours } = suite(faits);
    const bas = pointLePlusBas(jours, '2026-11-30' as DateISO, '2026-12-31' as DateISO);
    expect(bas).toMatchObject({ le: '2026-12-27', avantUnPaiement: true });
    expect(bas?.aToi).toBeCloseTo(10159.53, 1);
    /* Et le soir du 31, le jour après jour retombe sur la barre du mois. */
    const fin = jours.filter((j) => j.le <= '2026-12-31').at(-1);
    expect(fin?.aToi).toBeCloseTo(mois(suite(faits).prevus, '2026-12').aToi, 0);
  });

  it('compte les mois pour retrouver une mission, et dit quand il n’y en a pas', () => {
    const { base, prevus } = suite(faits);
    expect(base.finDesMissions).toBe('2027-06');
    expect(relais(base, prevus, 3000)).toEqual({ cas: 'compte', mois: 8, jusque: '2028-03', approche: true });
    const cher = suite(faits, 9000);
    expect(relais(cher.base, cher.prevus, 9000)).toEqual({ cas: 'depasse' });
  });

  /* Le délai du client compte : payé à 60 jours, il faut commencer un mois plus tôt qu'à 30. */
  it('un client qui paie plus tard laisse moins de temps', () => {
    const lent: Faits = {
      ...faits, missions: faits.missions.map((m) => (m.statut === 'active' ? { ...m, delaiPaiement: 'net_60' as const } : m))
    };
    const a = suite(faits);
    const ra = relais(a.base, a.prevus, 3000);
    const rb = relais({ ...a.base, faits: lent }, a.prevus, 3000);
    expect(ra.cas === 'compte' && rb.cas === 'compte' && rb.mois < ra.mois).toBe(true);
  });

  it('une mission arrêtée plus tôt ne rapporte plus après', () => {
    const coupe = suite(faits, 3000, { prospects: [], arrets: { 'mis-agence': '2026-12-31' as DateISO } });
    expect(coupe.base.finDesMissions).toBe('2026-12' as Mois);
    expect(mois(coupe.prevus, '2027-06').aToi).toBeLessThan(mois(suite(faits).prevus, '2027-06').aToi - 10000);
  });

  it('un prospect ne compte que si on le coche, et sa part se dit', () => {
    const agence = faits.missions.find((m) => m.id === 'mis-agence');
    if (agence === undefined) throw new Error('mission absente');
    const avec: Faits = { ...faits, missions: [...faits.missions, { ...agence, id: 'mis-px', statut: 'prospect', clientNom: 'Société Exemple' }] };
    expect(mois(suite(avec).prevus, '2027-06').aToi).toBeCloseTo(mois(suite(faits).prevus, '2027-06').aToi, 0);
    const coche = mois(suite(avec, 3000, { prospects: ['mis-px'], arrets: {} }).prevus, '2027-06');
    expect(coche.nonSigne).toBeGreaterThan(5000);
    expect(coche.aToi - coche.nonSigne).toBeCloseTo(mois(suite(faits).prevus, '2027-06').aToi, 0);
  });
});

it('les pas de réglage tombent sur des multiples de 500, jamais sous zéro', () => {
  expect([apresUnPas(3200, 1), apresUnPas(3200, -1), apresUnPas(3000, 1), apresUnPas(0, -1)]).toEqual([3500, 3000, 3500, 0].map(euros));
});
