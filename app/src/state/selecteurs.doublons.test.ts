import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros, ratio } from '../domain/types';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { ecarterDoublons, retablirDepenses, supprimerDoublons } from './ecritures.doublons';
import { type Depense, faitsVides } from './schema';
import { doublonsDeDepenses, enTrop } from './selecteurs.doublons';
import { ecrireFaits, useFaits } from './store';

const depense = (id: string, plus: Partial<Depense> = {}): Depense => ({
  id, libelle: 'Assurance Démo', fournisseur: 'Assurance Démo', provenance: 'france', montantTtc: euros(42), tauxTva: ratio(0),
  payeeLe: dateISO('2026-02-14'), justificatifId: null, rapprochement: 'en_attente', ...plus
});
const debit: MouvementBancaire = {
  id: 'mv', date: dateISO('2026-02-15'), libelle: 'PRLV ASSURANCE DEMO', montant: euros(-42), rapprocheAvec: 'b', sansContrepartie: null, ignoree: false
};
const poser = (depenses: readonly Depense[], mouvementsBancaires: readonly MouvementBancaire[] = []): void =>
  ecrireFaits({ ...faitsVides(), depenses, mouvementsBancaires });
const lire = () => doublonsDeDepenses(useFaits.getState().faits);
const ids = (): readonly string[] => useFaits.getState().faits.depenses.map((d) => d.id);

describe('les dépenses en double', () => {
  beforeEach(() => poser(['a', 'b', 'c'].map((id) => depense(id))));

  it('même jour, même montant, même nom à l’accent près ; un autre jour n’en est pas un', () => {
    poser([depense('a'), depense('b', { libelle: 'ASSURANCE DEMO ' }), depense('c', { payeeLe: dateISO('2026-03-14') }), depense('d', { payeeLe: null }), depense('e', { payeeLe: null })]);
    expect(lire()).toHaveLength(1);
    expect(lire()[0]?.supprimables.map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('en garder une, puis annuler, rend exactement les mêmes', () => {
    const cle = lire()[0]?.cle ?? '';
    expect(enTrop(lire()[0]!)).toBe(84);
    const retirees = supprimerDoublons(cle, true);
    expect(ids()).toEqual(['a']);
    retablirDepenses(retirees);
    retablirDepenses(retirees);
    expect(ids()).toEqual(['a', 'b', 'c']);
  });

  it('une dépense reliée au relevé, ou avec sa facture, n’est jamais supprimée', () => {
    poser([depense('a'), depense('b'), depense('c', { justificatifId: 'j1' }), depense('d')], [debit]);
    const s = lire()[0];
    expect(s).toMatchObject({ prouvees: 2 });
    supprimerDoublons(s?.cle ?? '', true);
    expect(ids()).toEqual(['b', 'c']);
    expect(lire()).toEqual([]);
  });

  it('« ce ne sont pas des doublons » se retient', () => {
    ecarterDoublons(lire()[0]?.cle ?? '');
    expect(lire()).toEqual([]);
    expect(ids()).toHaveLength(3);
  });
});
