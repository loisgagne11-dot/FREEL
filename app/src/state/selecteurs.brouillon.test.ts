import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from './schema';
import { brouillonEnregistrePour, brouillonsDeFacture } from './selecteurs.brouillon';

/** Du lundi au vendredi, à 500 € la journée, chez un seul client. */
const mission = (du: string, au: string): Mission => ({
  id: 'm1', clientId: null, clientNom: 'Client France', description: 'Mission A',
  tjm: euros(500), debut: dateISO(du), fin: dateISO(au), statut: 'active',
  entites: [{
    id: 'm1-co', nom: 'Client France', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{ du: dateISO(du), au: dateISO(au), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500) }],
    ajustements: {}
  }]
});

const faits = (du = '2026-06-01', au = '2026-12-31'): Faits =>
  ({ ...faitsVides(), missions: [mission(du, au)] });

describe('le montant d’un mois est celui du planning', () => {
  /* « La facture correspondra toujours aux jours du planning » (22/11) : le
     montant proposé à l'enregistrement EST le brouillon, au centime. */
  it('juillet 2026 : vingt-deux journées à 500 €, le 14 juillet chômé', () => {
    const [b] = brouillonsDeFacture(faits(), mois('2026-07'));
    // Vingt-trois jours de semaine, moins le 14 juillet, férié.
    expect(b?.jours).toBe(22);
    expect(b?.total).toBe(11_000);
  });
});

describe('le brouillon déjà enregistré pour un client', () => {
  const pour = (encaisseeLe: Recette['encaisseeLe']) => brouillonEnregistrePour({
    recettes: [{ id: 'r', clientNom: 'Démo Conseil', emiseLe: null, encaisseeLe, montant: euros(7200), libelle: 'Mission' } as Recette]
  }, mois('2026-12'), 'Démo Conseil');

  /** « Reprendre » la rouvrait en rédaction alors que son argent est au livre. */
  it('n’est pas une facture payée à qui il manque sa date d’émission', () => {
    expect(pour(null)?.id).toBe('r');
    expect(pour(dateISO('2026-11-26'))).toBeNull();
  });
});
