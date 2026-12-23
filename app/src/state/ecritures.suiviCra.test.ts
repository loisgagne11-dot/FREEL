import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, mois } from '../domain/types';
import { statutCra, suiviDe } from '../domain/calculs/suiviCra';
import { faitsVides } from './schema';
import { useFaits } from './store';
import { daterEtapeCra, modifierMission, noterSemaineCra, reglerEnvoiCra } from './ecritures.activite';
import { deuxAgences } from '../test/deuxAgences';

const JUIN = mois('2026-06');
const ALPHA = { clientFacture: 'Client Alpha', destinataire: 'Client Alpha' };
const BETA = { clientFacture: 'Client Bêta', destinataire: 'Client Bêta' };
const suivis = () => useFaits.getState().faits.suiviCra;

beforeEach(() => { useFaits.setState({ faits: faitsVides() }); });

/**
 * On écrit des DATES ; le statut se lit. Défaire une étape doit redescendre le
 * statut sans qu'aucun second geste ne soit nécessaire.
 */
describe('suivi d’un compte rendu', () => {
  it('dater l’envoi puis la validation fait avancer le statut dérivé', () => {
    daterEtapeCra(JUIN, ALPHA, 'envoyeLe', dateISO('2026-07-01'));
    expect(statutCra(suiviDe(suivis(), JUIN, ALPHA))).toBe('envoye');
    daterEtapeCra(JUIN, ALPHA, 'valideLe', dateISO('2026-07-03'));
    expect(statutCra(suiviDe(suivis(), JUIN, ALPHA))).toBe('valide');
  });

  it('défaire la validation redescend à « envoyé »', () => {
    daterEtapeCra(JUIN, ALPHA, 'envoyeLe', dateISO('2026-07-01'));
    daterEtapeCra(JUIN, ALPHA, 'valideLe', dateISO('2026-07-03'));
    daterEtapeCra(JUIN, ALPHA, 'valideLe', null);
    expect(statutCra(suiviDe(suivis(), JUIN, ALPHA))).toBe('envoye');
  });

  it('un suivi sans aucune date est retiré, pas gardé vide', () => {
    daterEtapeCra(JUIN, ALPHA, 'envoyeLe', dateISO('2026-07-01'));
    daterEtapeCra(JUIN, ALPHA, 'envoyeLe', null);
    expect(suivis()).toEqual([]);
  });

  it('ne touche pas au suivi d’un autre destinataire', () => {
    daterEtapeCra(JUIN, ALPHA, 'envoyeLe', dateISO('2026-07-01'));
    daterEtapeCra(JUIN, BETA, 'envoyeLe', dateISO('2026-07-02'));
    daterEtapeCra(JUIN, ALPHA, 'envoyeLe', null);
    expect(suivis().map((s) => s.destinataire)).toEqual(['Client Bêta']);
  });
});

describe('qui reçoit un compte rendu', () => {
  it('garde un seul choix par destinataire, et n’écrit rien quand il ne change pas', () => {
    const reuni = { clientFacture: 'Agence Démo', destinataire: '' };
    reglerEnvoiCra(ALPHA, true); // déjà vrai par défaut
    expect(useFaits.getState().faits.envoisCra).toEqual([]);
    reglerEnvoiCra(reuni, true);
    reglerEnvoiCra(reuni, false);
    reglerEnvoiCra(ALPHA, false);
    expect(useFaits.getState().faits.envoisCra).toEqual([{ ...reuni, chaqueMois: false }, { ...ALPHA, chaqueMois: false }]);
  });

  /* Corriger une faute dans le nom du client final redemandait d'envoyer un
     compte rendu déjà signé, et perdait ses phrases. */
  it('suit le nom corrigé d’un client final, et laisse les autres', () => {
    const faits = deuxAgences();
    useFaits.setState({ faits });
    const studio = { clientFacture: 'Agence Démo', destinataire: 'Studio Exemple' };
    const ailleurs = { clientFacture: 'Régie Démo', destinataire: 'Studio Exemple' };
    noterSemaineCra(dateISO('2026-06-01'), studio, 'Entretiens');
    noterSemaineCra(dateISO('2026-06-01'), ailleurs, 'Audit');
    daterEtapeCra(JUIN, studio, 'envoyeLe', dateISO('2026-07-01'));
    reglerEnvoiCra(studio, false);
    const m = faits.missions.find((x) => x.id === 'm-studio');
    if (m === undefined) throw new Error('mission');
    modifierMission(m.id, { ...m, entites: m.entites.map((e) => ({ ...e, nom: 'Studio Corrigé' })) });
    const f = useFaits.getState().faits;
    expect(f.notesCra.map((n) => [n.clientFacture, n.destinataire, n.texte]).sort()).toEqual([
      ['Agence Démo', 'Studio Corrigé', 'Entretiens'], ['Régie Démo', 'Studio Exemple', 'Audit']
    ]);
    expect(f.suiviCra.map((x) => x.destinataire)).toEqual(['Studio Corrigé']);
    expect(f.envoisCra.map((x) => x.destinataire)).toEqual(['Studio Corrigé']);
  });
});
