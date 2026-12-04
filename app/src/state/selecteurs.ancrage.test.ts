import { describe, expect, it } from 'vitest';
import { apercuAncrage } from './selecteurs.reglages';
import { solde } from './selecteurs';
import { faitsVides, type Faits } from './schema';
import { useFaits } from './store';
import { dateISO, euros } from '../domain/types';
import type { Depense } from '../domain/calculs/depenses';

const AUJOURDHUI = dateISO('2026-06-10');

function depense(payeeLe: string | null, montantTtc: number): Depense {
  return {
    id: `d-${payeeLe}-${montantTtc}`, libelle: 'Matériel factice', fournisseur: 'Fournisseur factice',
    montantTtc: euros(montantTtc), payeeLe: payeeLe === null ? null : dateISO(payeeLe)
  } as unknown as Depense;
}

describe('apercuAncrage — le choix montré avant d’être écrit', () => {
  it('donne le même solde que celui qui s’affichera une fois confirmé (source unique)', () => {
    const faits: Faits = {
      ...faitsVides(), soldeInitial: euros(5000),
      depenses: [depense('2026-05-01', 200), depense('2026-03-01', 999)]
    };
    const apercu = apercuAncrage(faits, euros(5000), dateISO('2026-04-01'), AUJOURDHUI);
    // Seule la dépense postérieure à l'ancre sort ; celle de mars est déjà dans les 5 000 €.
    expect(apercu.derive).toBe(4800);
    expect(solde({ ...faits, soldeInitialAu: dateISO('2026-04-01') })).toBe(apercu.derive);
  });

  it('ne touche à rien : l’aperçu n’écrit pas', () => {
    const faits: Faits = { ...faitsVides(), soldeInitial: euros(5000) };
    apercuAncrage(faits, euros(5000), dateISO('2026-04-01'), AUJOURDHUI);
    expect(faits.soldeInitialAu).toBeNull();
  });

  it('compte les dépenses sans date de paiement, cause d’un solde trop haut', () => {
    const faits: Faits = { ...faitsVides(), depenses: [depense(null, 50), depense(null, 70), depense('2026-05-01', 10)] };
    expect(apercuAncrage(faits, euros(0), dateISO('2026-04-01'), AUJOURDHUI).depensesSansDatePaiement).toBe(2);
  });
});

describe('ancrerSolde — une seule écriture', () => {
  it('pose montant et date ensemble, jamais l’un sans l’autre', () => {
    useFaits.setState({ faits: faitsVides() });
    const vus: Array<[number, string | null]> = [];
    const arret = useFaits.subscribe((e) => vus.push([e.faits.soldeInitial, e.faits.soldeInitialAu]));
    useFaits.getState().ancrerSolde(euros(1234), dateISO('2026-04-01'));
    arret();
    expect(vus).toEqual([[1234, '2026-04-01']]);
  });
});
