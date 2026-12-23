import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../types';
import { importerMouvements, type MouvementBancaire } from './banque';
import { compteDeDepense, comptesDesRapprochements, libelleCompteValide, libelleDuCompte } from './comptes';

const ligne = (date: string, libelle: string, montant: number) =>
  ({ date: dateISO(date), libelle, montant: euros(montant) });

const mouvementSansCompte = (m: Partial<MouvementBancaire> = {}): MouvementBancaire => ({
  id: 'x', date: dateISO('2026-07-15'), libelle: 'PRLV DEMO', montant: euros(-9.99),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...m
});

describe('importer un relevé sur un compte', () => {
  it('réimporter, après la migration, un relevé déjà importé ne crée aucun doublon — et rattache l’existant', () => {
    // Un relevé importé avant le schéma 32 : aucune opération ne porte de compte.
    const avant = importerMouvements([], [ligne('2026-07-15', 'VIR CLIENT A', 4000), ligne('2026-07-16', 'PRLV DEMO', -9.99)]);
    expect(avant.mouvements.every((m) => (m.compteId ?? null) === null)).toBe(true);

    const apres = importerMouvements(avant.mouvements, [
      ligne('2026-07-15', 'VIR CLIENT A', 4000), ligne('2026-07-16', 'PRLV DEMO', -9.99)
    ], 'cpt-pro');
    expect(apres.mouvements).toHaveLength(2);
    expect(apres.ajoutes).toBe(0);
    expect(apres.deja).toBe(2);
    expect(apres.rattaches).toBe(2);
    expect(apres.mouvements.every((m) => m.compteId === 'cpt-pro')).toBe(true);
  });

  it('le même prélèvement du même jour sur deux comptes reste deux opérations', () => {
    const pro = importerMouvements([], [ligne('2026-07-15', 'PRLV DEMO', -9.99)], 'cpt-pro');
    const perso = importerMouvements(pro.mouvements, [ligne('2026-07-15', 'PRLV DEMO', -9.99)], 'cpt-perso');
    expect(perso.ajoutes).toBe(1);
    expect(perso.mouvements).toHaveLength(2);
    expect(new Set(perso.mouvements.map((m) => m.id)).size).toBe(2);
    // Le solde de chaque compte compte sa ligne.
    expect(perso.mouvements.filter((m) => m.compteId === 'cpt-perso')).toHaveLength(1);
  });

  it('une opération sans compte n’avale pas la ligne d’un second compte une fois rattachée au premier', () => {
    const sans = importerMouvements([], [ligne('2026-07-15', 'PRLV DEMO', -9.99)]);
    const surPro = importerMouvements(sans.mouvements, [ligne('2026-07-15', 'PRLV DEMO', -9.99)], 'cpt-pro');
    expect(surPro.rattaches).toBe(1);
    const surPerso = importerMouvements(surPro.mouvements, [ligne('2026-07-15', 'PRLV DEMO', -9.99)], 'cpt-perso');
    expect(surPerso.ajoutes).toBe(1);
  });

  it('importer sans choisir de compte un relevé déjà rattaché ne crée rien', () => {
    const surPro = importerMouvements([], [ligne('2026-07-15', 'PRLV DEMO', -9.99)], 'cpt-pro');
    const encore = importerMouvements(surPro.mouvements, [ligne('2026-07-15', 'PRLV DEMO', -9.99)]);
    expect(encore.ajoutes).toBe(0);
    expect(encore.mouvements[0]?.compteId).toBe('cpt-pro');
  });

  it('le rattachement garde le rapprochement et le motif déjà posés', () => {
    const rapproche = mouvementSansCompte({ rapprocheAvec: 'dep-1' });
    const r = importerMouvements([rapproche], [ligne('2026-07-15', 'PRLV DEMO', -9.99)], 'cpt-pro');
    expect(r.mouvements[0]).toMatchObject({ rapprocheAvec: 'dep-1', compteId: 'cpt-pro' });
  });

  /*
   * Changé délibérément au lot 40 quater. Ce test voulait qu'une ligne répétée
   * dans un relevé n'en fasse qu'une : or une banque n'écrit pas deux fois la
   * même opération, deux lignes identiques sont deux paiements (deux cafés le
   * même jour), et le solde en manquait un. Le réimport, lui, n'ajoute rien :
   * voir « opérations identiques le même jour » dans `banque.test.ts`.
   */
  it('une même ligne répétée dans le fichier fait deux opérations, sur le compte choisi', () => {
    const r = importerMouvements([], [ligne('2026-07-15', 'PRLV DEMO', -9.99), ligne('2026-07-15', 'PRLV DEMO', -9.99)], 'cpt-pro');
    expect(r.ajoutes).toBe(2);
    expect(r.deja).toBe(0);
    expect(r.mouvements.every((m) => m.compteId === 'cpt-pro')).toBe(true);
  });
});

describe('le compte d’une dépense', () => {
  const de = (id: string, declare: string | null | undefined, mouvements: Parameters<typeof comptesDesRapprochements>[0]) =>
    compteDeDepense(id, declare, comptesDesRapprochements(mouvements, []));

  it('le mouvement rapproché l’emporte sur ce que la dépense déclare', () => {
    expect(de('dep-1', 'cpt-perso', [{ rapprocheAvec: 'dep-1', compteId: 'cpt-pro' }])).toBe('cpt-pro');
  });

  it('un mouvement sans compte ne dit rien : la dépense garde le sien', () => {
    expect(de('dep-1', 'cpt-perso', [{ rapprocheAvec: 'dep-1', compteId: null }])).toBe('cpt-perso');
    expect(de('dep-1', 'cpt-perso', [{ rapprocheAvec: 'dep-2', compteId: 'cpt-pro' }])).toBe('cpt-perso');
  });

  it('sans aucune source, le compte est « non précisé »', () => {
    expect(de('dep-1', undefined, [])).toBeNull();
  });
});

describe('libellés de compte', () => {
  const comptes = [{ id: 'a', libelle: 'Compte pro' }];

  it('retrouve le libellé par identifiant, et rien pour un orphelin', () => {
    expect(libelleDuCompte(comptes, 'a')).toBe('Compte pro');
    expect(libelleDuCompte(comptes, 'inconnu')).toBeNull();
    expect(libelleDuCompte(comptes, null)).toBeNull();
  });

  it('refuse un nom vide, trop long ou déjà pris (casse et espaces ignorés)', () => {
    expect(libelleCompteValide('   ', comptes)).toHaveProperty('motif');
    expect(libelleCompteValide('x'.repeat(41), comptes)).toHaveProperty('motif');
    expect(libelleCompteValide('compte  PRO', comptes)).toHaveProperty('motif');
    expect(libelleCompteValide('  Provisions  ', comptes)).toEqual({ libelle: 'Provisions' });
  });
});
