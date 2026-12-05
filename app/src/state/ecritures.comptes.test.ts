import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros, ratio } from '../domain/types';
import { faitsVides, type Depense } from './schema';
import { useFaits } from './store';
import { renommerCompte, retirerCompte } from './ecritures.achats';
import { usageDuCompte } from '../domain/calculs/comptes';

const depense = (id: string, compteId: string | null): Depense => ({
  id, libelle: 'Abonnement', fournisseur: 'Fournisseur', provenance: 'france', montantTtc: euros(10),
  tauxTva: ratio(0.2), payeeLe: dateISO('2026-09-10'), justificatifId: null, rapprochement: 'en_attente', compteId
});
const mouvement = (id: string, compteId: string | null) => ({
  id, date: dateISO('2026-09-10'), libelle: 'CB', montant: euros(-10),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId
});

beforeEach(() => {
  useFaits.setState({
    faits: {
      ...faitsVides(),
      comptes: [{ id: 'cpt-a', libelle: 'Compte pro démo' }, { id: 'cpt-b', libelle: 'Compte perso démo' }],
      depenses: [depense('d1', 'cpt-a'), depense('d2', 'cpt-b')],
      mouvementsBancaires: [mouvement('m1', 'cpt-a'), mouvement('m2', 'cpt-b'), mouvement('m3', null)]
    }
  });
});

describe('renommer un compte', () => {
  it('ne touche aucune opération : elles portent l’identifiant', () => {
    expect(renommerCompte('cpt-a', 'Pro')).toEqual({ ok: true });
    const f = useFaits.getState().faits;
    expect(f.comptes[0]?.libelle).toBe('Pro');
    expect(f.mouvementsBancaires[0]?.compteId).toBe('cpt-a');
    expect(f.depenses[0]?.compteId).toBe('cpt-a');
  });

  it('ne se prend pas pour un doublon de lui-même (changement de casse)', () => {
    expect(renommerCompte('cpt-a', 'compte PRO démo')).toEqual({ ok: true });
  });

  it('refuse le nom d’un autre compte', () => {
    expect(renommerCompte('cpt-a', 'compte perso démo')).toEqual({ motif: 'Un compte porte déjà ce nom.' });
  });
});

describe('retirer un compte', () => {
  it('détache ses opérations et dépenses sans en supprimer aucune, et ne touche pas les autres', () => {
    expect(usageDuCompte(useFaits.getState().faits, 'cpt-a')).toEqual({ operations: 1, depenses: 1 });
    retirerCompte('cpt-a');
    const f = useFaits.getState().faits;
    expect(f.comptes.map((c) => c.id)).toEqual(['cpt-b']);
    expect(f.mouvementsBancaires.map((m) => m.compteId ?? null)).toEqual([null, 'cpt-b', null]);
    expect(f.depenses.map((d) => d.compteId ?? null)).toEqual([null, 'cpt-b']);
  });

  it('une dépense déclarée sur B mais rapprochée sur A quitte A pour « non précisé », pas pour B', () => {
    const f = useFaits.getState().faits;
    useFaits.setState({ faits: {
      ...f,
      depenses: [depense('d9', 'cpt-b')],
      mouvementsBancaires: [{ ...mouvement('m9', 'cpt-a'), rapprocheAvec: 'd9' }]
    } });
    expect(usageDuCompte(useFaits.getState().faits, 'cpt-a')).toEqual({ operations: 1, depenses: 1 });
    expect(usageDuCompte(useFaits.getState().faits, 'cpt-b')).toEqual({ operations: 0, depenses: 0 });
    retirerCompte('cpt-a');
    expect(useFaits.getState().faits.depenses[0]?.compteId ?? null).toBeNull();
  });

  it('un compte inconnu n’écrit rien', () => {
    const avant = useFaits.getState().faits;
    retirerCompte('cpt-zzz');
    expect(useFaits.getState().faits).toBe(avant);
  });
});
