import { beforeEach, describe, expect, it } from 'vitest';
import { faitsVides } from './schema';
import { useFaits } from './store';
import { ajouterDepense, attacherJustificatif, definirLienDepense, modifierDepense } from './ecritures.achats';
import {
  ajouterRecette, attacherJustificatifRecette, consignerRelance, definirLienRecette, encaisserRecette, marquerEnvoyee
} from './ecritures.recettes';
import { dateISO, euros, ratio } from '../domain/types';

const LIEN = 'https://exemple.test/facture-demo';

beforeEach(() => { useFaits.setState({ faits: faitsVides() }); });

/**
 * Le lien est un fait ordinaire : toute écriture qui réécrit la ligne doit le
 * garder. Une écriture qui reconstruirait l'objet champ par champ l'effacerait
 * en silence, et l'écran redirait « Aucun lien » sans rien d'anormal.
 */
describe('le lien vers la facture survit aux autres écritures', () => {
  it('d’une dépense : correction, pièce attachée puis détachée', () => {
    const id = ajouterDepense({
      libelle: 'Achat démo', fournisseur: 'Fournisseur démo', provenance: 'france',
      montantTtc: euros(60), tauxTva: ratio(0.2), payeeLe: dateISO('2026-06-07'),
      justificatifId: null, rapprochement: 'en_attente'
    });
    definirLienDepense(id, LIEN);
    modifierDepense(id, { libelle: 'Achat démo corrigé', montantTtc: euros(70) });
    attacherJustificatif(id, 'piece-1');
    attacherJustificatif(id, null);
    const d = useFaits.getState().faits.depenses.find((x) => x.id === id);
    expect(d?.lienPiece).toBe(LIEN);
    expect(d?.libelle).toBe('Achat démo corrigé');
  });

  it('d’une facture : envoi, relance, encaissement, pièce attachée', () => {
    const id = ajouterRecette({
      clientNom: 'Client démo', libelle: 'Prestation', montant: euros(1000),
      emiseLe: dateISO('2026-05-01'), encaisseeLe: null, modeReglement: null
    });
    definirLienRecette(id, LIEN);
    marquerEnvoyee(id, dateISO('2026-05-02'));
    consignerRelance(id, dateISO('2026-06-01'));
    attacherJustificatifRecette(id, 'piece-2');
    encaisserRecette(id, dateISO('2026-06-05'), 'virement');
    const r = useFaits.getState().faits.recettes.find((x) => x.id === id);
    expect(r?.lienPiece).toBe(LIEN);
  });

  it('se retire avec null, et ne touche pas aux autres lignes', () => {
    const a = ajouterRecette({ clientNom: 'A', libelle: 'l', montant: euros(1), emiseLe: dateISO('2026-05-01'), encaisseeLe: null, modeReglement: null });
    const b = ajouterRecette({ clientNom: 'B', libelle: 'l', montant: euros(1), emiseLe: dateISO('2026-05-01'), encaisseeLe: null, modeReglement: null });
    definirLienRecette(a, LIEN);
    definirLienRecette(b, LIEN);
    definirLienRecette(a, null);
    const f = useFaits.getState().faits.recettes;
    expect(f.find((x) => x.id === a)?.lienPiece).toBeNull();
    expect(f.find((x) => x.id === b)?.lienPiece).toBe(LIEN);
  });
});
