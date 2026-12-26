import { describe, expect, it } from 'vitest';
import { type Mois, euros } from '../domain/types';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { candidatsPour } from '../domain/calculs/banque';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import { type Faits, faitsVides } from '../state/schema';
import { completerFaits } from '../state/schema.migrations';
import { motifRefusExterieur } from '../state/schema.exterieur';
import { solde, virementsImpotDe } from '../state/selecteurs';
import { remunerationDuMois } from '../state/selecteurs.flux';
import { ecrituresRapprochables } from '../state/selecteurs.rapprochement';
import { versementsDuMois } from '../state/selecteurs.remuneration';
import { moisConstate } from '../state/selecteurs.tresorerie';
import { acomptesARattacher, baisseDuDu } from '../state/selecteurs.virement';
import { chargerJeu, le } from '../test/jeu-d-essai';

/**
 * UN VIREMENT PERSO QUI COMPREND DE L'IMPÔT (décision 41, planche
 * `mouvements.html`, 2) : 3 000 € le 27 novembre, dont 600 pour l'impôt 2026.
 */
const NOVEMBRE = '2026-11' as Mois;
const LE_15 = le(2026, 12, 15);
const jeu = chargerJeu();
const avecPart = (montant: number, exercice = 2026, faits: Faits = jeu): Faits => ({
  ...faits,
  mouvementsBancaires: faits.mouvementsBancaires.map((m) =>
    (m.id === 'mv-remuneration-2026-11' ? { ...m, impot: { montant: euros(montant), exercice } } : m))
});

describe('la part d’impôt d’un virement', () => {
  it('2 400 € pour toi, 600 € d’impôt : partout la même coupe', () => {
    const f = avecPart(600);
    expect(remunerationDuMois(f, NOVEMBRE)).toBe(2_400);
    expect(versementsDuMois(f, NOVEMBRE).map((v) => [v.montant, v.impot?.montant])).toEqual([[2_400, 600]]);
    expect(virementsImpotDe(f, 2026)).toBe(600);
    expect(moisConstate(f, NOVEMBRE).arrive?.impotMisDeCote).toBe(600);
    expect(moisConstate(f, NOVEMBRE).pourToi).toBe(2_400);
  });

  it('les deux parts font toujours le virement', () => {
    for (const part of [0.01, 600, 2_999.99, 3_000]) {
      const m = avecPart(part).mouvementsBancaires.find((x) => x.id === 'mv-remuneration-2026-11')!;
      const { pourToi, impot } = partsDuVirement(m);
      expect(pourToi + impot, String(part)).toBeCloseTo(3_000, 6);
    }
  });

  it('se range à l’année qu’elle règle, pas à celle du virement', () => {
    const f = avecPart(600, 2025);
    expect(virementsImpotDe(f, 2025)).toBe(600);
    expect(virementsImpotDe(f, 2026)).toBe(0);
  });

  // « Ton dû baisse d'autant » (planche) était faux : les acomptes de l'année
  // comptent déjà. Trois sont au relevé pro ; ici, ils se règlent du perso.
  it('le dû ne baisse que de ce que les acomptes n’ont pas déjà payé', () => {
    const perso: Faits = { ...jeu, mouvementsBancaires: jeu.mouvementsBancaires.filter((m) => !m.id.startsWith('mv-ech-impot-acompte-')) };
    const part = (montant: number) => ({ montant: euros(montant), exercice: 2026 });
    expect(baisseDuDu(perso, 'mv-remuneration-2026-11', part(600), LE_15)).toBe(0);
    expect(baisseDuDu(perso, 'mv-remuneration-2026-11', part(1_000), LE_15)).toBe(400);
  });

  // Au 15 décembre, 600 € viré ne baissent le dû que de 450 : l'acompte de
  // décembre attend au relevé. Accuser « tes acomptes déjà payés » était faux.
  it('nomme le prélèvement qui attend, et plus rien une fois rattaché', () => {
    const f = avecPart(600);
    // Les deux lignes sont au relevé : dire à quoi sert le virement ne bouge pas le solde.
    expect(solde(f)).toBeCloseTo(solde(jeu), 2);
    expect(baisseDuDu(jeu, 'mv-remuneration-2026-11', { montant: euros(600), exercice: 2026 }, LE_15)).toBe(450);
    expect(acomptesARattacher(jeu, 2026)).toBe(150);
    expect(acomptesARattacher(jeu, 2025)).toBe(0);
    const rattache: Faits = {
      ...jeu, mouvementsBancaires: jeu.mouvementsBancaires.map((m) => (m.id === 'mv-ech-impot-acompte-12' ? { ...m, rapprocheAvec: 'ech-impot-acompte-12' } : m))
    };
    expect(acomptesARattacher(rattache, 2026)).toBe(0);
    expect(baisseDuDu(rattache, 'mv-remuneration-2026-11', { montant: euros(600), exercice: 2026 }, LE_15)).toBe(600);
  });

  /* L'acompte de décembre est payé, et sa ligne attend au relevé pro. Une part
     d'impôt en novembre le rangeait côté perso : sa ligne perdait son
     candidat, et 150 € partis revenaient au solde. */
  it('l’acompte prélevé sur le compte pro garde son candidat, et le solde redevient exact une fois rattaché', () => {
    const f = avecPart(600);
    const ligne = f.mouvementsBancaires.find((m) => m.id === 'mv-ech-impot-acompte-12')!;
    expect(candidatsPour(ligne, ecrituresRapprochables(f)).map((e) => e.id)).toEqual(['ech-impot-acompte-12']);
    const rattache: Faits = {
      ...f, mouvementsBancaires: f.mouvementsBancaires.map((m) => (m === ligne ? { ...m, rapprocheAvec: 'ech-impot-acompte-12' } : m))
    };
    expect(solde(rattache)).toBeCloseTo(solde(jeu), 2);
  });
});

describe('schéma 39', () => {
  const ancien = (m: Partial<Record<keyof MouvementBancaire, unknown>>) => ({
    id: 'a', date: '2026-01-10', libelle: 'VIR', montant: -500, rapprocheAvec: null, sansContrepartie: 'impot', ignoree: false, ...m
  });

  it('un ancien « mis de côté pour l’impôt » ne change ni le versé, ni l’impôt, ni le solde', () => {
    const f = completerFaits({ ...faitsVides(), version: 38, soldeInitial: 1_000, soldeInitialAu: '2025-12-31', mouvementsBancaires: [ancien({}), ancien({ id: 'b', sansContrepartie: 'remuneration', montant: -300 })] });
    expect(virementsImpotDe(f, 2026)).toBe(500);
    expect(remunerationDuMois(f, '2026-01' as Mois)).toBe(300);
    expect(solde(f)).toBe(200);
  });

  it.each([
    ['plus grande que le virement', { montant: 501, exercice: 2026 }],
    ['négative', { montant: -1, exercice: 2026 }],
    ['d’une année sans rapport', { montant: 10, exercice: 2020 }],
    ['qui n’est pas un nombre', { montant: 'x', exercice: 2026 }]
  ])('un fichier refuse une part %s', (_nom, impot) => {
    const fichier = { ...faitsVides(), mouvementsBancaires: [ancien({ sansContrepartie: 'remuneration', impot })] };
    expect(motifRefusExterieur(fichier)).toMatch(/part d’impôt de l’opération n° 1/);
  });

  it('un fichier refuse une part sur une ligne qui n’est pas un versement, et accepte une part juste', () => {
    const avec = (sansContrepartie: string) => motifRefusExterieur({
      ...faitsVides(), mouvementsBancaires: [ancien({ sansContrepartie, impot: { montant: 100, exercice: 2025 } })]
    });
    expect(avec('autre')).toMatch(/part d’impôt/);
    expect(avec('remuneration')).toBeNull();
  });
});
