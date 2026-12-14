import { describe, expect, it } from 'vitest';
import { seuilsTvaPourAnnee } from '../domain/bareme/tva';
import { type Mois, dateISO } from '../domain/types';
import { type Faits, faitsVides } from './schema';
import { etatProjection, passageATvaPrevu } from './selecteurs.argent';
import { valeurPubliee } from '../test/resolution';

/**
 * LIGNE 283 — UN FRANCHISSEMENT QUE SEUL LE PLANNING ANNONCE.
 *
 * Le planning qui faisait passer le seuil en août laissait ses factures de
 * septembre sans TVA dans la projection, et la Trésorerie ignorait la première
 * déclaration à payer. La règle est celle des seuils réels (`tvaDueDepuis`),
 * appliquée aux encaissements attendus : rien n'est réécrit ici.
 */
const faits: Faits = {
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01'), typeActivite: 'BNC' }
};
const seuils = valeurPubliee(seuilsTvaPourAnnee(2026, 'BNC', dateISO('2025-01-01')));
const parMois = (montants: Readonly<Record<string, number>>): ReadonlyMap<Mois, number> =>
  new Map(Object.entries(montants) as [Mois, number][]);

describe('le passage à la TVA prévu par la projection', () => {
  it('rien de prévu sous le seuil de base', () => {
    expect(passageATvaPrevu(faits, new Map(), parMois({ '2026-07': seuils.franchise - 1 }))).toBeNull();
  });

  it('au mois où les attendus passent le seuil majoré', () => {
    const planning = parMois({ '2026-07': seuils.majore - 100, '2026-09': 200 });
    expect(passageATvaPrevu(faits, new Map(), planning)).toBe('2026-09');
  });

  it('au 1er janvier suivant, quand seul le seuil de base est passé', () => {
    const planning = parMois({ '2026-07': seuils.franchise + 1 });
    expect(passageATvaPrevu(faits, new Map(), planning)).toBe('2027-01');
  });

  it('rien quand la TVA s’applique déjà, plus tôt', () => {
    const optant: Faits = { ...faits, entreprise: { ...faits.entreprise, tvaDepuis: '2026-03' as Mois } };
    expect(passageATvaPrevu(optant, new Map(), parMois({ '2026-07': seuils.majore + 1 }))).toBeNull();
  });
});

/**
 * De bout en bout : la TVA qu'apporte un passage prévu entre au solde ET en
 * repart dans la fenêtre — le calendrier des déclarations vient des mêmes
 * faits hypothétiques. Sans lui, elle restait au solde, trop haut d'autant.
 */
describe('la projection d’un passage prévu', () => {
  const JUIN = new Date('2026-06-10T09:00:00Z');
  const avecPlanning: Faits = {
    ...faits,
    missions: [{
      id: 'm', clientId: null, clientNom: 'Client fictif', description: 'Mission', tjm: 700 as never,
      debut: dateISO('2026-06-01'), fin: null, statut: 'active',
      entites: [{
        id: 'e', nom: 'Client fictif', couleur: '', adresse: '', contact: '', email: '', telephone: '',
        rythmes: [{ du: dateISO('2026-06-01'), au: dateISO('2027-06-30'), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: null }],
        ajustements: {}
      }]
    }]
  };

  it('porte la TVA après le passage, et la reverse dans la fenêtre', () => {
    const e = etatProjection(avecPlanning, JUIN);
    expect(e.passageTvaPrevu).not.toBeNull();
    const entree = e.projection.mois.reduce((t, m) => t + m.tva, 0);
    const reversee = e.sorties.flat().filter((x) => x.nature === 'tva' && x.le < '9999').reduce((t, x) => t + x.montant, 0);
    expect(entree).toBeGreaterThan(0);
    expect(reversee).toBeGreaterThan(0);
    expect(e.sorties.flat().some((x) => x.nature === 'tva' && x.le.startsWith('9999'))).toBe(false);
  });
});
