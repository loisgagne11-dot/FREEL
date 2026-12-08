import { describe, expect, it } from 'vitest';
import { chargerJeu, faitsAu, le } from '../../test/jeu-d-essai';
import { relirePdf, titreDuPdf } from '../../test/lirePdf';
import { periodeCourante } from '../../state/selecteurs.periode';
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
});
