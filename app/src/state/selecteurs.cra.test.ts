import { describe, expect, it } from 'vitest';
import { mois } from '../domain/types';
import { TOUT_LE_MOIS } from '../domain/calculs/suiviCra';
import { deuxAgences } from '../test/deuxAgences';
import { brouillonsDeFacture } from './selecteurs.brouillon';
import { adresseDuDestinataire, documentChoisi, documentsDuMois, partsDuDocument } from './selecteurs.cra';

const JUIN = mois('2026-06');
const reuni = { clientFacture: 'Agence Démo', destinataire: '' };
const studio = { clientFacture: 'Agence Démo', destinataire: 'Studio Exemple' };

describe('les comptes rendus possibles d’un mois', () => {
  it('réunit chaque agence, puis ses clients finaux, du plus occupé au moins occupé', () => {
    expect(documentsDuMois(deuxAgences(), JUIN).map((d) => [d.genre, d.nom, d.clientFacture, d.jours, d.chaqueMois])).toEqual([
      ['reuni', 'Agence Démo', 'Agence Démo', 14, false],
      ['final', 'Client Final Démo', 'Agence Démo', 10, true],
      ['final', 'Studio Exemple', 'Agence Démo', 4, true],
      ['reuni', 'Régie Démo', 'Régie Démo', 4, false],
      ['final', 'Studio Exemple', 'Régie Démo', 4, true],
      ['direct', 'Société Démo', 'Société Démo', 4, true]
    ]);
  });

  it('retient le choix d’envoi enregistré', () => {
    const f = deuxAgences({ envoisCra: [{ ...reuni, chaqueMois: true }, { ...studio, chaqueMois: false }] });
    expect(documentsDuMois(f, JUIN).filter((d) => d.chaqueMois).map((d) => `${d.nom}/${d.clientFacture}`)).toEqual([
      'Agence Démo/Agence Démo', 'Client Final Démo/Agence Démo', 'Studio Exemple/Régie Démo', 'Société Démo/Société Démo'
    ]);
  });

  it('ouvre, sans choix, le premier document envoyé chaque mois', () => {
    const documents = documentsDuMois(deuxAgences(), JUIN);
    expect(documentChoisi(documents, null)).toMatchObject({ clientFacture: 'Agence Démo', destinataire: 'Client Final Démo' });
    expect(documentChoisi(documents, { clientFacture: 'Parti', destinataire: 'Parti' })).toMatchObject({ destinataire: 'Client Final Démo' });
    expect(documentChoisi(documents, reuni)).toMatchObject({ genre: 'reuni' });
    expect(documentChoisi([], reuni)).toBeNull();
  });
});

describe('ce que porte un compte rendu', () => {
  const noms = (d: typeof reuni): readonly (readonly [string, string, number])[] =>
    partsDuDocument(deuxAgences(), JUIN, d).map((p) => [p.clientFacture, p.destinataire, p.synthese.total]);

  it('réuni pour une agence : ses clients finaux, et aucun étranger', () => {
    expect(noms(reuni)).toEqual([['Agence Démo', 'Client Final Démo', 10], ['Agence Démo', 'Studio Exemple', 4]]);
  });

  /* Les deux agences donnaient un seul document de huit jours, à signer par
     quelqu'un qui n'en avait commandé que quatre. */
  it('le même client final par deux agences : deux documents, chacun ses jours', () => {
    expect(noms(studio)).toEqual([['Agence Démo', 'Studio Exemple', 4]]);
    expect(noms({ clientFacture: 'Régie Démo', destinataire: 'Studio Exemple' })).toEqual([['Régie Démo', 'Studio Exemple', 4]]);
  });

  /* Studio Exemple n'est vu que le jeudi : lui écrire « du lundi au vendredi »
     dirait que ses autres jours sont vendus ailleurs. */
  it('date chaque semaine des seuls jours du client, sous le même numéro', () => {
    const [part] = partsDuDocument(deuxAgences(), JUIN, studio);
    expect(part?.synthese.semaines.slice(0, 2).map((s) => [s.rang, s.premierJour, s.dernierJour])).toEqual([
      [1, '2026-06-04', '2026-06-04'], [2, '2026-06-11', '2026-06-11']
    ]);
  });

  it('tout le mois garde les deux agences séparées', () => {
    expect(noms(TOUT_LE_MOIS)).toHaveLength(4);
  });

  it('porte les jours que la facture de l’agence compte, une ligne par client final', () => {
    const facture = brouillonsDeFacture(deuxAgences(), JUIN).find((b) => b.clientNom === 'Agence Démo');
    expect(facture?.lignes.map((l) => [l.libelle, l.jours])).toEqual([
      ['Conseil m-final — Client Final Démo', 10], ['Conseil m-studio — Studio Exemple', 4]
    ]);
    expect(facture?.lignes.reduce((t, l) => t + l.jours, 0)).toBe(partsDuDocument(deuxAgences(), JUIN, reuni).reduce((t, p) => t + p.synthese.total, 0));
  });
});

describe('l’adresse d’envoi', () => {
  const client = (nom: string, email: string) => ({ id: nom, nom, adresse: '', siret: '', email, delaiPaiement: 'net_30' as const, pays: 'FR', tvaIntracom: '', lieuParDefaut: null });
  it('réuni, il part à l’agence ; pour un client final, à lui d’abord', () => {
    const base = deuxAgences({ clients: [client('Agence Démo', 'agence@exemple.test')] });
    const f = { ...base, missions: base.missions.map((m) => (m.id !== 'm-studio' ? m : { ...m, entites: m.entites.map((e) => ({ ...e, email: 'studio@exemple.test' })) })) };
    expect(adresseDuDestinataire(f, reuni)).toBe('agence@exemple.test');
    expect(adresseDuDestinataire(f, studio)).toBe('studio@exemple.test');
    expect(adresseDuDestinataire(f, { clientFacture: 'Agence Démo', destinataire: 'Client Final Démo' })).toBe('agence@exemple.test');
    // L'adresse connue par une agence ne sert pas à l'autre.
    expect(adresseDuDestinataire(f, { clientFacture: 'Régie Démo', destinataire: 'Studio Exemple' })).toBe('');
  });
});
