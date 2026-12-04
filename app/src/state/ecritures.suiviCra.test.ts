import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, mois } from '../domain/types';
import { statutCra, suiviDe } from '../domain/calculs/suiviCra';
import { faitsVides } from './schema';
import { useFaits } from './store';
import { daterEtapeCra } from './ecritures.activite';

const JUIN = mois('2026-06');
const suivis = () => useFaits.getState().faits.suiviCra;

beforeEach(() => { useFaits.setState({ faits: faitsVides() }); });

/**
 * On écrit des DATES ; le statut se lit. Défaire une étape doit redescendre le
 * statut sans qu'aucun second geste ne soit nécessaire.
 */
describe('suivi d’un compte rendu', () => {
  it('dater l’envoi puis la validation fait avancer le statut dérivé', () => {
    daterEtapeCra(JUIN, 'Client Alpha', 'envoyeLe', dateISO('2026-07-01'));
    expect(statutCra(suiviDe(suivis(), JUIN, 'Client Alpha'))).toBe('envoye');
    daterEtapeCra(JUIN, 'Client Alpha', 'valideLe', dateISO('2026-07-03'));
    expect(statutCra(suiviDe(suivis(), JUIN, 'Client Alpha'))).toBe('valide');
  });

  it('défaire la validation redescend à « envoyé »', () => {
    daterEtapeCra(JUIN, 'Client Alpha', 'envoyeLe', dateISO('2026-07-01'));
    daterEtapeCra(JUIN, 'Client Alpha', 'valideLe', dateISO('2026-07-03'));
    daterEtapeCra(JUIN, 'Client Alpha', 'valideLe', null);
    expect(statutCra(suiviDe(suivis(), JUIN, 'Client Alpha'))).toBe('envoye');
  });

  it('un suivi sans aucune date est retiré, pas gardé vide', () => {
    daterEtapeCra(JUIN, 'Client Alpha', 'envoyeLe', dateISO('2026-07-01'));
    daterEtapeCra(JUIN, 'Client Alpha', 'envoyeLe', null);
    expect(suivis()).toEqual([]);
  });

  it('ne touche pas au suivi d’un autre destinataire', () => {
    daterEtapeCra(JUIN, 'Client Alpha', 'envoyeLe', dateISO('2026-07-01'));
    daterEtapeCra(JUIN, 'Client Bêta', 'envoyeLe', dateISO('2026-07-02'));
    daterEtapeCra(JUIN, 'Client Alpha', 'envoyeLe', null);
    expect(suivis().map((s) => s.destinataire)).toEqual(['Client Bêta']);
  });
});
