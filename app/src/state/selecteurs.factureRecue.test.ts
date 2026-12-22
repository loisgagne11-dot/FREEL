import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import type { Faits, Recette } from './schema';
import { facturesRecuesDuMois } from './selecteurs.factureRecue';
import { etatPilote } from './selecteurs.pilote';

/* La planche `pilote-un-montant.html` : le jeu d'essai au 30 novembre 2026. */
const LE_30 = le(2026, 11, 30);
const novembre = faitsAu(chargerJeu(), LE_30);
const du = (f: Faits) => etatPilote(f, f.echeances, LE_30).provisionsParNature;
const seconde = (m: Partial<Recette> = {}): Recette => ({
  ...novembre.recettes.find((r) => r.id === 'rec-2026-010')!, id: 'seconde', numero: '2026-099',
  montant: euros(3_000), tvaCollectee: euros(600), encaisseeLe: dateISO('2026-11-28'), ...m
});
const avec = (...r: Recette[]): Faits => ({ ...novembre, recettes: [...novembre.recettes, ...r] });

describe('à toi sur la facture reçue', () => {
  it('retombe sur la planche : 8 640 € reçus, 4 322 € à toi, l’impôt au taux moyen de l’année', () => {
    const { factures, aToi, tauxImpot } = facturesRecuesDuMois(novembre, LE_30);
    expect(factures.map((f) => f.numero)).toEqual(['2026-010']);
    expect(factures[0]).toMatchObject({ recu: 8_640, tva: 1_440, urssaf: 1_858, impot: 1_020 });
    expect(aToi).toBe(4_322);
    expect(tauxImpot).toBeCloseTo(0.1416, 4);
  });

  // À l'euro, la soustraction refaite à la main tombe : au centime, elle donnait 4 323.
  it('les parts affichées font exactement le reçu', () => {
    for (const f of facturesRecuesDuMois(avec(seconde({ montant: euros(3_333.33), tvaCollectee: euros(666.67) })), LE_30).factures) {
      expect(f.tva + f.urssaf + (f.impot ?? 0) + (f.aToi ?? 0)).toBe(f.recu);
    }
  });

  it('deux factures du mois : la TVA et l’URSSAF sont celles du dû qu’elles font naître', () => {
    const f = avec(seconde());
    const { factures } = facturesRecuesDuMois(f, LE_30);
    expect(factures.map((x) => x.id)).toEqual(['rec-2026-010', 'seconde']);
    const sans = { ...f, recettes: f.recettes.filter((r) => !['rec-2026-010', 'seconde'].includes(r.id)) };
    const ajoute = du(f).urssaf + du(f).cfp + du(f).tva - du(sans).urssaf - du(sans).cfp - du(sans).tva;
    expect(factures.reduce((t, x) => t + x.tva + x.urssaf, 0)).toBeCloseTo(ajoute, -1);
  });

  /* La TVA des achats rendait la part trop haute : entre deux dus bornés à zéro,
     la facture ne portait plus que 1 340 € de ses 1 440 €. */
  it('la TVA d’une facture ne se mélange pas à celle des achats, même en crédit de TVA', () => {
    const achat = { ...novembre.depenses.find((d) => d.id === 'dep-logiciel')!, id: 'achat', montantTtc: euros(24_000), payeeLe: dateISO('2026-11-10') };
    const f: Faits = { ...novembre, depenses: [...novembre.depenses, achat] };
    expect(du(f).tva).toBe(0);
    expect(facturesRecuesDuMois(f, LE_30).factures[0]?.tva).toBe(1_440);
  });

  // Rien d'encaissé encore : l'assiette de l'année est vide, et le taux moyen valait zéro.
  it('la toute première facture attendue porte sa part d’impôt', () => {
    const f: Faits = { ...novembre, recettes: novembre.recettes.filter((r) => r.id === 'rec-2026-011')
      .map((r) => ({ ...r, montant: euros(40_000), tvaCollectee: euros(8_000), echeanceLe: dateISO('2027-01-15') })) };
    expect(facturesRecuesDuMois(f, LE_30).prochaine?.impot).toBeGreaterThan(0);
  });

  it('foyer incomplet : l’impôt, la part et le reste s’abstiennent, jamais zéro', () => {
    const r = facturesRecuesDuMois({ ...novembre, partsFiscales: null }, LE_30);
    expect(r.foyerIncomplet).not.toBeNull();
    expect(r.factures[0]).toMatchObject({ impot: null, aToi: null, tva: 1_440 });
    expect(r.aToi).toBeNull();
    expect(r.reste).toBeNull();
  });

  // Sous versement libératoire, l'impôt part avec les cotisations : 2,2 % du chiffre d'affaires.
  it('versement libératoire : l’impôt est celui que le dû porte', () => {
    const f: Faits = { ...novembre, entreprise: { ...novembre.entreprise, versementLiberatoire: true, historiqueVl: [] } };
    const r = facturesRecuesDuMois(f, LE_30);
    expect(r.factures[0]?.impot).toBe(Math.round(7_200 * 0.022));
    expect(r.tauxImpot).toBeNull();
  });
});

describe('encore versable', () => {
  it('retire la part de l’avoir, puis ce que tu t’es versé', () => {
    const { reste } = facturesRecuesDuMois(novembre, LE_30);
    // 1 800 € rendus, mais 901 seulement étaient à toi : le reste était TVA, cotisations et impôt.
    expect(reste).toMatchObject({ avoirs: 901, avoirLe: '2026-11-12', depenses: 0, verse: 3_000, aLaisser: 0, encoreVersable: 421 });
  });

  it('retire les dépenses payées dans le mois, à leur coût réel', () => {
    const f: Faits = {
      ...novembre,
      depenses: [...novembre.depenses, {
        ...novembre.depenses.find((d) => d.id === 'dep-train')!, id: 'd', categorie: 'Péage et parking' as const, montantTtc: euros(110), payeeLe: dateISO('2026-11-20'), justificatifId: 'j'
      }]
    };
    expect(facturesRecuesDuMois(f, LE_30).reste).toMatchObject({ depenses: 100, encoreVersable: 321 });
    expect(facturesRecuesDuMois(f, LE_30).aToi).toBe(4_322);
  });

  it('la part d’impôt d’un virement n’est pas versée « pour toi »', () => {
    const f: Faits = {
      ...novembre,
      mouvementsBancaires: novembre.mouvementsBancaires.map((m) => (m.id === 'mv-remuneration-2026-11'
        ? { ...m, impot: { montant: euros(600), exercice: 2026 } } : m)) as Faits['mouvementsBancaires']
    };
    expect(facturesRecuesDuMois(f, LE_30).reste).toMatchObject({ verse: 2_400, encoreVersable: 1_021 });
  });

  // 421 € te reviennent, mais le dû et la sécurité passent avant.
  it('ce que le compte doit garder a sa ligne, et la descente tombe juste', () => {
    const versable = etatPilote(novembre, novembre.echeances, LE_30).tresorerie.versable;
    const f: Faits = { ...novembre, reserve: euros(novembre.reserve + versable - 100) };
    const { reste } = facturesRecuesDuMois(f, LE_30);
    expect(reste).toMatchObject({ reste: 421, aLaisser: 321, encoreVersable: 100 });
  });

  it('versé plus que ta part : rien de plus à verser, et rien à laisser', () => {
    const f: Faits = {
      ...novembre,
      mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-1_000), nature: 'versementASoi', libelle: '' }]
    };
    expect(facturesRecuesDuMois(f, LE_30).reste).toMatchObject({ reste: -579, aLaisser: 0, encoreVersable: 0 });
  });
});

describe('avant la facture', () => {
  it('annonce la prochaine, et rien n’est encore versable', () => {
    const quinze = le(2026, 12, 15);
    const r = facturesRecuesDuMois(chargerJeu(), quinze);
    expect(r.factures).toEqual([]);
    expect(r.reste).toBeNull();
    expect(r.prochaine).toMatchObject({ numero: '2026-011', attendueLe: '2026-12-31', recu: 8_640, aToi: 4_322 });
  });

  it('un retard n’est pas « la prochaine »', () => {
    const f = faitsAu(chargerJeu(), LE_30);
    const enRetard: Faits = { ...f, recettes: f.recettes.map((r) => (r.id === 'rec-2026-010' ? { ...r, encaisseeLe: null, modeReglement: null } : r)) };
    expect(facturesRecuesDuMois(enRetard, le(2026, 12, 2)).prochaine?.numero).toBe('2026-011');
  });
});
