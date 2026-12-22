import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from './schema';
import { etatDesFactures } from './selecteurs.factures';

const LE_13_AOUT = new Date('2026-08-13T09:00:00Z');

const mission = (id: string, description: string): Mission => ({
  id, clientId: null, clientNom: 'Client Démo', description, tjm: euros(500),
  debut: dateISO('2026-01-01'), fin: dateISO('2026-12-31'), statut: 'active',
  entites: [{
    id: `${id}-co`, nom: 'Client Démo', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{
      du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
      parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500)
    }],
    ajustements: {}
  }]
});

// Juillet : vingt-deux journées, le 14 est férié.
const recette = (p: Partial<Recette> & { readonly id: string }): Recette => ({
  clientNom: 'Client Démo', libelle: 'Prestation', montant: euros(11_000), tvaCollectee: euros(0),
  emiseLe: dateISO('2026-07-31'), encaisseeLe: null, modeReglement: null, numero: p.id,
  moisFacture: mois('2026-07'), ...p
});

const faits = (recettes: readonly Recette[], p: Partial<Faits> = {}): Faits =>
  ({ ...faitsVides(), missions: [mission('m1', 'Audit'), mission('m2', 'Conseil')], recettes, ...p });

const de = (f: Faits, id: string) =>
  etatDesFactures(f, LE_13_AOUT).factures.find((x) => x.facture.recette.id === id);

describe('les missions d’une facture', () => {
  it('sont celles qu’elle dit, avant celles que son client et son mois désignent', () => {
    // Deux missions du même client le même mois : la déduction les donne toutes deux.
    expect(de(faits([recette({ id: 'f' })]), 'f')?.missions).toEqual(['m1', 'm2']);
    expect(de(faits([recette({ id: 'f', missionIds: ['m2'] })]), 'f')?.missions).toEqual(['m2']);
  });

  it('ignorent une mission supprimée depuis, et l’avoir suit sa facture', () => {
    expect(de(faits([recette({ id: 'f', missionIds: ['partie'] })]), 'f')?.missions).toEqual(['m1', 'm2']);
    const avecAvoir = faits([
      recette({ id: 'f', missionIds: ['m2'] }),
      recette({ id: 'a', montant: euros(-11_000), annuleEcriture: 'f', moisFacture: null })
    ]);
    expect(de(avecAvoir, 'a')?.missions).toEqual(['m2']);
  });

  it('sont vides quand aucune ne la reconnaît', () => {
    expect(de(faits([recette({ id: 'f', clientNom: 'Inconnu Démo' })]), 'f')?.missions).toEqual([]);
  });
});

describe('ce qui fait un souci', () => {
  const seule = [mission('m1', 'Audit')];
  const externe = { missions: seule, entreprise: { ...faitsVides().entreprise, emissionFactures: 'externe' as const } };

  /* Avec FREEL, la carte « À facturer » dit l'écart au mois qu'elle couvre : le
     redire ici rougirait une facture que rien, dans la liste, ne corrige. */
  it('est l’écart avec le planning, avec un autre logiciel seulement', () => {
    const f = [recette({ id: 'f', montant: euros(11_500), encaisseeLe: dateISO('2026-08-05'), emisePar: 'externe' })];
    expect(de(faits(f, externe), 'f')).toMatchObject({ partie: 'souci', ecart: { montant: 500 } });
    expect(de(faits(f, { missions: seule }), 'f')).toMatchObject({ partie: 'regle', ecart: null });
  });

  it('est la TVA à ta charge d’une facture payée sans TVA, après le passage', () => {
    const f = [recette({ id: 'f', montant: euros(1200), encaisseeLe: dateISO('2026-08-05') })];
    const tva = { missions: seule, entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-07') } };
    expect(de(faits(f, tva), 'f')).toMatchObject({ partie: 'souci', tvaDue: 200 });
    // Pas encore payée, il n'y a rien à fixer : elle attend.
    expect(de(faits([recette({ id: 'f', montant: euros(1200) })], tva), 'f')?.tvaDue).toBeNull();
  });
});
