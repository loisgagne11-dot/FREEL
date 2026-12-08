import { describe, expect, it } from 'vitest';
import { chargerJeu, faitsAu, le } from '../../test/jeu-d-essai';
import { relirePdf, titreDuPdf } from '../../test/lirePdf';
import { periodeCourante } from '../../state/selecteurs.periode';
import { mois } from '../../domain/types';
import { rapportDeSynthese } from '../../state/selecteurs.rapport';
import { modeleDuRapport } from './modeleRapport';
import { fichierDuRapport } from './rapport';

const JUIN = le(2026, 6, 10);
const ESSAI = faitsAu(chargerJeu(), JUIN);

describe('le rapport de synthèse en PDF (lot 66)', () => {
  const p = periodeCourante('exercice', JUIN);
  const modele = modeleDuRapport(ESSAI, rapportDeSynthese(ESSAI, p, JUIN));
  const { nom, octets } = fichierDuRapport(ESSAI, p, JUIN);
  const relu = relirePdf(octets);
  const textes = relu.pages.flat().map((t) => t.texte);
  // L'espace fine des milliers s'écrit en espace ordinaire (WinAnsi n'a pas l'autre).
  const lu = (s: string): string => s.replace(/\u202F/gu, ' ');

  // Le fichier ne décide d'aucun mot : chaque libellé et chaque valeur du
  // modèle s'y retrouvent, à la lettre — un « ? » à la place d'un ≈ aussi.
  it('écrit chaque ligne du modèle, sans caractère perdu', () => {
    for (const b of modele.blocs) {
      expect(textes).toContain(b.titre);
      for (const l of b.lignes) expect(textes.join('\n')).toContain(lu(l.valeur));
    }
    expect(textes.join('')).not.toMatch(/[?�]/u);
  });

  it('se nomme et se titre d’après la période', () => {
    expect(nom).toBe('Rapport-de-synthese_2026.pdf');
    expect(titreDuPdf(relu)).toContain('Rapport de synthèse');
  });

  it('porte les ajouts de la décision 31', () => {
    const obligations = modele.blocs.find((b) => b.titre === 'Tes obligations');
    expect(obligations?.lignes.map((l) => l.libelle)).toEqual([
      'En retard', 'Reste à sortir — URSSAF, CFP, TVA, impôt, CFE', 'Tu peux te verser'
    ]);
    expect(modele.blocs[0]?.lignes.at(-1)?.libelle).toMatch(/^Balance/u);
  });

  // La règle du héros de l'Analyse : le bénéfice reste nu, et seul un
  // trimestre ou un mois en hypothèse dit que l'impôt et la CFE y sont répartis.
  it('marque le bénéfice comme l’écran, ni plus ni moins', () => {
    const benefice = (pas: 'exercice' | 'trimestre') => modeleDuRapport(ESSAI, rapportDeSynthese(ESSAI, periodeCourante(pas, JUIN), JUIN))
      .blocs[0]?.lignes.find((l) => l.libelle.startsWith('Bénéfice net'));
    expect(benefice('exercice')?.valeur).not.toMatch(/≈/u);
    expect(benefice('exercice')?.notes ?? []).toEqual([]);
    expect(benefice('trimestre')?.notes?.[0]).toMatch(/^◇ Réparti/u);
  });

  // L'avis face au plafond (planche du tour 2) : le projeté de l'année, sur
  // une année ouverte ; une année close n'a plus rien à projeter.
  it('donne le projeté face au plafond, sur l’année en cours seulement', () => {
    const plafond = (p: ReturnType<typeof periodeCourante>) => modeleDuRapport(ESSAI, rapportDeSynthese(ESSAI, p, JUIN))
      .blocs.at(-1)?.lignes.find((l) => l.libelle.startsWith('Plafond'))?.notes ?? [];
    expect(plafond(periodeCourante('exercice', JUIN)).some((n) => /projetés sur l’année/u.test(n))).toBe(true);
    expect(plafond({ pas: 'exercice', debut: mois('2025-01') }).some((n) => /projetés/u.test(n))).toBe(false);
  });
});
