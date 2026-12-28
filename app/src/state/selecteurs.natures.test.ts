import { describe, expect, it } from 'vitest';
import { type Mois, dateISO, euros } from '../domain/types';
import { chargerJeu } from '../test/jeu-d-essai';
import { caEncaisseEntre } from './selecteurs';
import { tresorerieDeLAnnee } from './selecteurs.tresorerie';
import { balanceCumulee, fluxParExercice, fluxParNature } from './selecteurs.natures';

const LE_15_DECEMBRE = new Date('2026-12-15T10:00:00Z');
const jeu = chargerJeu();
const annee = tresorerieDeLAnnee(jeu, 2026, LE_15_DECEMBRE);
const flux = fluxParNature(annee);

describe('ce qui entre et ce qui sort, par nature', () => {
  /* Une nature oubliée (la CFE, la part d'impôt d'un virement) manquerait à la
     pile de barres sans manquer à la balance : personne ne le verrait. */
  it('les cinq natures font toutes les sorties, chaque mois', () => {
    for (const f of flux) {
      for (const n of [f.arrive, f.attendu]) {
        if (n === null) continue;
        // À l’euro : la projection arrondit ses charges au total, pas ligne à ligne.
        expect(Math.abs(n.urssaf + n.tva + n.impot + n.achats + n.versement - n.sorties)).toBeLessThan(1);
      }
    }
  });

  it('un mois clos a pour balance ses entrées moins ses sorties, versement compris', () => {
    const nov = flux[10];
    const m = annee[10];
    expect(nov?.balance).toBeCloseTo((m?.entrees ?? 0) - (m?.sorties ?? 0), 2);
    expect(nov?.arrive?.versement).toBeGreaterThan(0);
  });

  it('la part d’impôt d’un virement va à l’impôt, pas à ton versement', () => {
    const avec = {
      ...jeu,
      mouvementsBancaires: [...jeu.mouvementsBancaires, {
        id: 'essai-impot', date: dateISO('2026-11-20'), libelle: 'VIR DEMO', montant: euros(-1_000),
        rapprocheAvec: null, sansContrepartie: 'remuneration' as const, ignoree: false,
        impot: { montant: euros(400), exercice: 2026 }
      }]
    };
    const nov = fluxParNature(tresorerieDeLAnnee(avec, 2026, LE_15_DECEMBRE))[10]?.arrive;
    const avant = flux[10]?.arrive;
    expect((nov?.impot ?? 0) - (avant?.impot ?? 0)).toBeCloseTo(400, 2);
    expect((nov?.versement ?? 0) - (avant?.versement ?? 0)).toBeCloseTo(600, 2);
  });

  /* 76 224 € entrés TTC se lisaient comme le chiffre d'affaires (28/12) : la
     TVA retirée des entrées doit rendre LE CA encaissé, au centime. */
  it('les entrées sans leur TVA sont le chiffre d’affaires encaissé', () => {
    const clos = flux.slice(0, 11).flatMap((f) => (f.arrive === null ? [] : [f.arrive]));
    const tva = clos.reduce((t, n) => t + n.tvaRecue, 0);
    expect(tva).toBeGreaterThan(0);
    expect(clos.reduce((t, n) => t + n.entrees, 0) - tva).toBeCloseTo(caEncaisseEntre(jeu, '2026-01', '2026-11'), 2);
  });

  it('une ligne à classer se dit à côté, sans entrer dans la balance', () => {
    const avec = {
      ...jeu,
      mouvementsBancaires: [...jeu.mouvementsBancaires, {
        id: 'essai-classer', date: dateISO('2026-11-21'), libelle: 'PRLV DEMO', montant: euros(-47),
        rapprocheAvec: null, sansContrepartie: null, ignoree: false
      }]
    };
    const nov = fluxParNature(tresorerieDeLAnnee(avec, 2026, LE_15_DECEMBRE))[10];
    expect(nov?.aClasser.montant).toBe((flux[10]?.aClasser.montant ?? 0) + 47);
    expect(nov?.balance).toBe(flux[10]?.balance);
  });
});

describe('la balance cumulée', () => {
  it('additionne les mois, et s’arrête où rien n’est encore arrivé', () => {
    const juin = fluxParNature(tresorerieDeLAnnee(jeu, 2026, new Date('2026-06-15T10:00:00Z')));
    const c = balanceCumulee(juin);
    expect(c[2]).toBeCloseTo((juin[0]?.balance ?? 0) + (juin[1]?.balance ?? 0) + (juin[2]?.balance ?? 0), 2);
    expect(c[11]).toBeNull();
  });

  it('un exercice est la somme de ses mois', () => {
    const [an] = fluxParExercice(flux);
    expect(an?.mois).toBe('2026-01' as Mois);
    expect(an?.balance).toBeCloseTo(flux.reduce((t, f) => t + (f.balance ?? 0), 0), 1);
  });
});
