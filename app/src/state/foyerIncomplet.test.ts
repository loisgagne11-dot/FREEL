import { describe, expect, it } from 'vitest';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { etatPilote } from './selecteurs.pilote';
import { tresorerieDouzeMois } from './selecteurs.tresorerie';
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

/* Le tenable est nul à la source (`projeterDisponible`) : la case du Pilote, le
   flux et « dans un an » le lisent tous. Sans le drapeau, ils montreraient un
   versement calculé sans l'impôt. */
describe('le versement tenable d’un foyer incomplet', () => {
  it('est nul, et rien n’est « pour toi » dans la projection', () => {
    const D = le(2026, 12, 15);
    const f = { ...faitsAu(chargerJeu(), D), creditsImpot: null };
    const t = tresorerieDouzeMois(f, D);
    expect(t.versementTenable).toBe(0);
    expect(t.dansUnAn?.avecVersement).toBe(t.dansUnAn?.sansVersement);
    expect(t.mois.filter((m) => m.nature === 'prevu').every((m) => m.pourToi === 0)).toBe(true);
  });
});
