import { describe, expect, it } from 'vitest';
import { type Faits, faitsVides } from './schema';
import { ecartAvecLaBanque } from './selecteurs.reglages';
import { dateISO, euros } from '../domain/types';

const ANCRE = dateISO('2026-03-01');
const ligne = (id: string, date: string, montant: number, extra = {}) => ({
  id, date: dateISO(date), libelle: 'LIGNE FACTICE', montant: euros(montant),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...extra
});
const base = (extra: Partial<Faits>): Faits => ({
  ...faitsVides(), soldeInitial: euros(5000), soldeInitialAu: ANCRE, ...extra
});

describe('écart avec la banque', () => {
  it('s’abstient sans relevé, sans date de solde, ou avec une ligne datée d’avant le solde', () => {
    expect(ecartAvecLaBanque(base({}))).toBeNull();
    expect(ecartAvecLaBanque(base({ soldeInitialAu: null, mouvementsBancaires: [ligne('a', '2026-04-02', -10)] }))).toBeNull();
    expect(ecartAvecLaBanque(base({ mouvementsBancaires: [ligne('a', '2026-02-20', -10)] }))).toBeNull();
  });

  it('une ligne à traiter fait apparaître l’écart exact', () => {
    const e = ecartAvecLaBanque(base({ mouvementsBancaires: [ligne('a', '2026-04-02', -40)] }))!;
    expect([e.banque, e.faits, e.ecart]).toEqual([4960, 5000, -40]);
  });

  it('rapprochée à une saisie du compte : zéro écart', () => {
    const saisie = { id: 's', date: dateISO('2026-04-01'), montant: euros(-40), nature: 'frais' as const, libelle: '' };
    const e = ecartAvecLaBanque(base({
      mouvementsDuCompte: [saisie], mouvementsBancaires: [ligne('a', '2026-04-02', -40, { rapprocheAvec: 's' })]
    }))!;
    expect(e.ecart).toBe(0);
  });

  it('une saisie postérieure au dernier import n’est pas un écart fantôme', () => {
    const saisie = { id: 's', date: dateISO('2026-05-20'), montant: euros(-40), nature: 'frais' as const, libelle: '' };
    const e = ecartAvecLaBanque(base({ mouvementsDuCompte: [saisie], mouvementsBancaires: [ligne('a', '2026-04-02', -10, { sansContrepartie: 'autre' })] }))!;
    expect(e.ecart).toBe(0);
  });
});
