import { describe, expect, it } from 'vitest';
import { type SaisiesDuProjet, capitalEmpruntable, financer, mensualiteDuPret } from './financement';

/* Le projet inventé de la planche `synthese-une-page.html`. */
const PROJET: SaisiesDuProjet = {
  prix: 270_000, notairePourcent: 8, travaux: 10_000, garantie: 4_000, apport: 35_000,
  dureeAnnees: 25, tauxPourcent: 4.2, aDeux: true, autreRevenu: 2583, creditsEnCours: 120
};

describe('le financement', () => {
  it('rembourse un capital à annuité constante, et M × n à taux nul', () => {
    // 1 000 € par mois, 3,5 % l'an, 25 ans : 199 754 € à l'euro près (tables d'amortissement usuelles).
    expect(capitalEmpruntable(1000, 3.5, 25)).toBeCloseTo(199_754, -1);
    expect(capitalEmpruntable(1000, 0, 25)).toBe(300_000);
    expect(mensualiteDuPret(capitalEmpruntable(1000, 3.5, 25), 3.5, 25)).toBeCloseTo(1000, 1);
  });

  it('part du prix, ajoute les frais, retire l’apport', () => {
    const p = financer(3302.65, 0.35, PROJET).projet;
    expect(p).toMatchObject({ notaire: 21_600, coutTotal: 305_600, pret: 270_600 });
    expect(p?.mensualite).toBeCloseTo(1458, 0);
  });

  /* Les crédits en cours comptent : sans eux, le dossier annonçait 25 % à une banque qui en lira 27. */
  it('compte les crédits en cours dans l’endettement et dans la capacité', () => {
    const f = financer(3302.65, 0.35, PROJET);
    expect(f.projet?.endettement).toBeCloseTo((1458.4 + 120) / 5885.65, 3);
    expect(f.mensualitePossible).toBeCloseTo(f.mensualiteMax - 120, 2);
  });

  it('ignore l’autre revenu quand on emprunte seul', () => {
    expect(financer(3000, 0.35, { ...PROJET, aDeux: false }).revenu).toBe(3000);
  });

  it('dit la capacité sans prix, et ne rend jamais de montant négatif', () => {
    const f = financer(1000, 0.35, { ...PROJET, prix: null, aDeux: false, creditsEnCours: 900 });
    expect(f).toMatchObject({ projet: null, mensualitePossible: 0, capacite: 0 });
  });
});
