import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { euros } from '../types';
import { baseVotee, type FichierCfe } from './communeCfe';
import { prefixeCodePostal, trouverCommuneCfe } from './communeCfe.recherche';

const lire = (p: string): FichierCfe =>
  JSON.parse(readFileSync(new URL(`../../../public/cfe/${p}.json`, import.meta.url), 'utf8')) as FichierCfe;

/** Deux communes sous un code postal, une homonyme ailleurs. */
const F: FichierCfe = {
  taux: 2025, bases: 2026, grilles: [[500, 1000, 2000, 3000, 4000, 5000], [0, 421, 421, 2464, 2464, 2464]],
  communes: [['Saint-Exemple', '99100', 20, 0], ['Bourg-Fictif', '99100', 25, -1], ['Ville-Témoin', '99200 99201', 30, 1], ['Bourg-Fictif', '99300', 40, 0]]
};

describe('la commune du siège', () => {
  it('se reconnaît sans accents, tirets ni abréviations', () => {
    expect(trouverCommuneCfe(F, '99100', 'ST EXEMPLE')?.taux).toBe(20);
  });

  it('ne prend pas l’homonyme d’un autre code postal', () => {
    expect(trouverCommuneCfe(F, '99300', 'Bourg-Fictif')?.taux).toBe(40);
    expect(trouverCommuneCfe(F, '99100', 'Bourg Fictif')?.taux).toBe(25);
  });

  it('suit le code postal quand il n’a qu’une commune, et le nom sous un cedex', () => {
    expect(trouverCommuneCfe(F, '99201', 'Témoin 11e')?.nom).toBe('Ville-Témoin');
    expect(trouverCommuneCfe(F, '99209', 'Ville-Témoin Cedex 9')?.taux).toBe(30);
  });

  it('s’abstient quand deux communes conviennent, ou aucune', () => {
    expect(trouverCommuneCfe(F, '99309', 'Bourg-Fictif')).toBeNull();
    expect(trouverCommuneCfe(F, '99100', 'Ailleurs')).toBeNull();
  });

  it('lit le fichier de son département, trois chiffres outre-mer', () => {
    expect([prefixeCodePostal('33 000'), prefixeCodePostal('97400'), prefixeCodePostal('7500')]).toEqual(['33', '974', null]);
  });
});

describe('la base votée', () => {
  const saint = trouverCommuneCfe(F, '99100', 'Saint-Exemple');
  const temoin = trouverCommuneCfe(F, '99200', 'Ville-Témoin');
  const bourg = trouverCommuneCfe(F, '99100', 'Bourg-Fictif');
  if (saint === null || temoin === null || bourg === null) throw new Error('commune introuvable');

  it('suit la tranche du chiffre d’affaires de référence', () => {
    expect(baseVotee(saint, 2026, euros(10000))).toBe(500);
    expect(baseVotee(saint, 2026, euros(36800))).toBe(2000);
  });

  it('est relevée de 1,7 % en 2027, et se tait au-delà', () => {
    expect(baseVotee(saint, 2027, euros(36800))).toBe(2034);
    expect(baseVotee(saint, 2028, euros(36800))).toBeNull();
    expect(baseVotee(saint, 2025, euros(36800))).toBeNull();
  });

  it('se dit absente quand rien n’est publié, tranche ou commune', () => {
    expect(baseVotee(temoin, 2026, euros(8000))).toBeNull();
    expect(baseVotee(bourg, 2026, euros(36800))).toBeNull();
  });
});

describe('les fichiers publiés', () => {
  it('retrouvent Paris : 17,83 % et la base de 421 €', () => {
    const paris = trouverCommuneCfe(lire('75'), '75011', 'Paris 11e');
    expect([paris?.taux, paris && baseVotee(paris, 2026, euros(20000))]).toEqual([17.83, 421]);
  });

  /* Un taux en fraction, ou une base hors barème, donnerait une CFE cent fois
     fausse sans qu'aucun écran ne bronche. Quelques très petites
     communes ont vraiment 3 % ou 157 % : c'est le taux du milieu qui est tenu. */
  it('portent des taux en pour cent et des grilles de six montants', () => {
    const noms = readdirSync(new URL('../../../public/cfe/', import.meta.url));
    expect(noms.length).toBe(100);
    for (const n of noms) {
      const f = lire(n.replace('.json', ''));
      const taux = f.communes.map((c) => c[2]).sort((a, b) => a - b);
      const milieu = taux[Math.floor(taux.length / 2)] ?? 0;
      expect(milieu > 14 && milieu < 45, `${n} : ${milieu}`).toBe(true);
      expect(f.communes.every(([, cp, , r]) => cp !== '' && r < f.grilles.length)).toBe(true);
      expect(f.grilles.every((g) => g.length === 6 && g.every((b) => b === 0 || (b >= 200 && b < 8000)))).toBe(true);
    }
  });
});
