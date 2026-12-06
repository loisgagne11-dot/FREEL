import { describe, expect, it } from 'vitest';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { etatPilote } from './selecteurs';
import { aTraiter } from './selecteurs.aTraiter';

/*
 * Lot fiscal, décision du propriétaire (6/12) : au barème, un foyer incomplet
 * fait s'abstenir « Tu peux te verser ». Il comptait l'impôt pour zéro — sur
 * le jeu d'essai, 17 415 € au lieu de 7 750 €.
 */
describe('le foyer fiscal incomplet au barème', () => {
  const D = le(2026, 12, 15);
  const complet = faitsAu(chargerJeu(), D);

  it('complet : rien ne manque, rien ne s’abstient', () => {
    expect(etatPilote(complet, complet.echeances, D).foyerIncomplet).toBeNull();
  });

  it('un champ vide : le versable s’abstient et « À faire » le nomme', () => {
    const f = { ...complet, creditsImpot: null };
    expect(etatPilote(f, f.echeances, D).foyerIncomplet).toEqual(['crédits d’impôt']);
    const sujet = aTraiter(f, D).find((s) => s.id === 'foyer-fiscal-incomplet');
    expect(sujet?.donnees['manquants']).toBe('crédits d’impôt');
  });

  it('sous le versement libératoire, rien n’est réclamé', () => {
    const f = { ...complet, entreprise: { ...complet.entreprise, versementLiberatoire: true }, partsFiscales: null };
    expect(etatPilote(f, f.echeances, D).foyerIncomplet).toBeNull();
  });
});
