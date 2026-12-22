import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import type { Faits, Recette } from './schema';
import { facturesRecuesDuMois } from './selecteurs.factureRecue';
import { etatPilote } from './selecteurs.pilote';

/* La planche `mouvements.html`, 3 : le jeu d'essai au 30 novembre 2026. */
const LE_30 = le(2026, 11, 30);
const novembre = faitsAu(chargerJeu(), LE_30);
const du = (f: Faits): number => etatPilote(f, f.echeances, LE_30).tresorerie.provisions;
const seconde = (m: Partial<Recette> = {}): Recette => ({
  ...novembre.recettes.find((r) => r.id === 'rec-2026-010')!, id: 'seconde', numero: '2026-099',
  montant: euros(3_000), tvaCollectee: euros(600), encaisseeLe: dateISO('2026-11-28'), ...m
});
const avec = (...r: Recette[]): Faits => ({ ...novembre, recettes: [...novembre.recettes, ...r] });

describe('à toi sur la facture reçue', () => {
  it('retombe sur la planche : 8 640 € reçus, 3 957 € à toi', () => {
    const { factures, aToi } = facturesRecuesDuMois(novembre, LE_30);
    expect(factures.map((f) => f.numero)).toEqual(['2026-010']);
    expect(factures[0]).toMatchObject({ recu: 8_640, tva: 1_440, urssaf: 1_857.6, impot: 1_385.28 });
    expect(aToi).toBe(3_957.12);
  });

  // L'avoir de novembre baisse le dû du mois ; ce n'est pas une facture reçue.
  it('un avoir n’a pas de ligne', () => {
    expect(novembre.recettes.some((r) => r.annuleEcriture != null && r.encaisseeLe?.startsWith('2026-11'))).toBe(true);
    expect(facturesRecuesDuMois(novembre, LE_30).factures).toHaveLength(1);
  });

  it('deux factures du mois : la somme des parts est celle du dû qu’elles font naître', () => {
    const f = avec(seconde());
    const { factures, aToi } = facturesRecuesDuMois(f, LE_30);
    expect(factures.map((x) => x.id)).toEqual(['rec-2026-010', 'seconde']);
    const sans = { ...f, recettes: f.recettes.filter((r) => !['rec-2026-010', 'seconde'].includes(r.id)) };
    expect(aToi).toBeCloseTo(8_640 + 3_600 - (du(f) - du(sans)), 1);
  });

  it('la première reçue ne change pas quand la seconde arrive', () => {
    const seule = facturesRecuesDuMois(novembre, LE_30).factures[0]?.aToi;
    expect(facturesRecuesDuMois(avec(seconde()), LE_30).factures[0]?.aToi).toBe(seule);
  });

  // « Ne correspond pas à la balance du mois » : ni dépense, ni versement.
  it('ni une dépense ni un versement à soi ne changent la part', () => {
    const f: Faits = {
      ...novembre,
      depenses: [...novembre.depenses, { ...novembre.depenses[0]!, id: 'd', montantTtc: euros(500), payeeLe: dateISO('2026-11-20') }],
      mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-11-29'), montant: euros(-9_000), nature: 'versementASoi', libelle: '' }]
    };
    const r = facturesRecuesDuMois(f, LE_30);
    expect(r.aToi).toBe(3_957.12);
    expect(r.disponible).toBeLessThan(facturesRecuesDuMois(novembre, LE_30).disponible - 9_000);
  });

  it('un compte à découvert de son dû laisse la part entière', () => {
    expect(facturesRecuesDuMois({ ...novembre, soldeInitial: euros(-40_000) }, LE_30).aToi).toBe(3_957.12);
  });

  it('foyer incomplet : l’impôt et la part s’abstiennent, jamais zéro', () => {
    const r = facturesRecuesDuMois({ ...novembre, partsFiscales: null }, LE_30);
    expect(r.foyerIncomplet).not.toBeNull();
    expect(r.factures[0]).toMatchObject({ impot: null, aToi: null, tva: 1_440 });
    expect(r.aToi).toBeNull();
  });

  it('sans facture ce mois-ci, rien n’est repris du mois d’avant', () => {
    expect(facturesRecuesDuMois(chargerJeu(), le(2026, 12, 15)).factures).toEqual([]);
  });
});
