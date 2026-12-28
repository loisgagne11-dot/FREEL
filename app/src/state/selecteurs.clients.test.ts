import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import type { Client, Faits, Mission, Recette } from './schema';
import { faitsVides } from './schema';
import { caEncaisseAnnee } from './selecteurs';
import { vueClients } from './selecteurs.clients';

const LE_15 = le(2026, 12, 15);

const client = (nom: string, plus: Partial<Client> = {}): Client => ({
  id: `c-${nom}`, nom, adresse: '', siret: '', email: '', delaiPaiement: 'net_30', pays: 'FR', tvaIntracom: '', ...plus
});
const facture = (id: string, clientNom: string, montant: number, emise: string, payee: string | null,
  plus: Partial<Recette> = {}): Recette => ({
  id, clientNom, libelle: 'Prestation', montant: euros(montant), tvaCollectee: euros(0),
  emiseLe: dateISO(emise), encaisseeLe: payee === null ? null : dateISO(payee), modeReglement: 'virement', numero: `F-${id}`, ...plus
} as Recette);
const dossier = (clients: Client[], recettes: Recette[]): Faits => ({ ...faitsVides(), clients, recettes });

describe('vueClients — le jeu d’essai au 15 décembre 2026', () => {
  const vue = vueClients(chargerJeu(), 2026, LE_15);
  const [agence, direct] = vue.actifs;

  it('classe les clients du plus gros encaissé au plus petit, et leur somme est le chiffre d’affaires', () => {
    expect(vue.encaisse).toBe(72480);
    expect(vue.actifs.map((v) => [v.nom, v.encaisse, v.nombre])).toEqual([
      ['Agence Démo Conseil', 70080, 11], ['Société Démo Direct', 2400, 1]
    ]);
    expect(agence?.part).toBeCloseTo(0.9669, 3);
  });

  it('dit le même encaissé que tous les écrans, chaque année', () => {
    for (const annee of [2025, 2026]) {
      const v = vueClients(chargerJeu(), annee, LE_15);
      expect(v.encaisse).toBe(caEncaisseAnnee(chargerJeu(), annee));
      expect([...v.actifs, ...v.autres].reduce((t, x) => t + x.encaisse, 0) + v.avantFreel).toBeCloseTo(v.encaisse, 2);
    }
  });

  it('dit ce que chacun doit, HT et TTC, et quand il paierait à son habitude', () => {
    expect(agence).toMatchObject({ du: 7200, duTtc: 8640, enRetard: 0 });
    expect(agence?.dues[0]).toMatchObject({ probableLe: '2026-12-26', plusQueDHabitude: false });
    expect(agence?.dues[0]?.facture.echeanceLe).toBe('2026-12-31');
    expect(direct).toMatchObject({ du: 1800, duTtc: 2160 });
    expect(direct?.dues[0]?.probableLe).toBe('2027-01-06');
  });

  it('montre dans le graphe exactement les factures que la médiane mesure', () => {
    for (const v of vue.actifs) expect(v.paiements).toHaveLength(v.delai?.facturesMesurees ?? -1);
    expect(agence?.delai).toMatchObject({ delaiMedian: 26, delaiMaximum: 26, facturesMesurees: 19 });
    expect(direct?.delai).toMatchObject({ delaiMedian: 27, delaiMaximum: 31, facturesMesurees: 2 });
    expect(direct?.paiements.filter((p) => p.jours > p.prevus).map((p) => p.jours - p.prevus)).toEqual([1]);
  });

  it('porte la TVA restée à ta charge, sur le client qui n’en a pas payé', () => {
    expect(agence?.sansTva).toHaveLength(2);
    expect(agence?.tvaACharge).toBe(2000);
    expect(direct?.tvaACharge).toBe(0);
  });
});

describe('vueClients — ce que l’ancien onglet montrait et qui ne se perd pas', () => {
  it('garde un client présent sur des factures mais sans fiche, et celles sans nom', () => {
    const vue = vueClients(dossier([], [
      facture('a', 'Sans Fiche Démo', 900, '2026-11-20', null), facture('b', '', 100, '2026-11-20', null)
    ]), 2026, LE_15);
    expect(vue.actifs.map((v) => [v.cle, v.fiche, v.du])).toEqual([
      ['nom:Sans Fiche Démo', null, 900], ['nom:Client non renseigné', null, 100]
    ]);
  });

  // Les missions saisies avant le lot 106 n'ont laissé qu'un nom : sans cette
  // ligne, leur client restait introuvable jusqu'à sa première facture.
  it('garde un client présent sur une mission, sans fiche ni facture', () => {
    const mission = (id: string, clientNom: string, statut: Mission['statut']): Mission => ({
      id, clientId: null, clientNom, description: '', tjm: euros(500), debut: null, fin: null, statut, entites: []
    });
    const vue = vueClients({ ...dossier([client('Carnet Démo')], []), missions: [
      mission('m1', 'Mission Démo', 'active'), mission('m2', ' mission démo', 'terminee'),
      mission('m3', 'carnet démo', 'active'), mission('m4', '', 'active'), mission('m5', 'Perdu Démo', 'perdue')
    ] }, 2026, LE_15);
    expect(vue.actifs.map((v) => [v.cle, v.fiche === null, v.missions.length])).toEqual([
      ['c-Carnet Démo', false, 1], ['nom:Mission Démo', true, 2]
    ]);
  });

  it('signale une facture qui attend plus que d’habitude sans être échue', () => {
    const vue = vueClients(dossier([client('A')], [
      facture('p', 'A', 500, '2026-09-01', '2026-09-11'), facture('d', 'A', 800, '2026-11-25', null)
    ]), 2026, LE_15);
    expect(vue.actifs[0]?.dues[0]).toMatchObject({ depuis: 20, plusQueDHabitude: true, probableLe: null });
    expect(vue.actifs[0]?.enRetard).toBe(0);
  });

  it('juge le retard à l’échéance de la facture', () => {
    const vue = vueClients(dossier([client('A')], [facture('d', 'A', 800, '2026-11-01', null)]), 2026, LE_15);
    expect(vue.actifs[0]).toMatchObject({ enRetard: 800, joursDeRetard: 14 });
  });

  /* La déclaration européenne ne vise que l'Union : un client suisse n'a pas de
     numéro à fournir, et l'ancienne liste lui en réclamait un. */
  it('ne réclame un numéro de TVA qu’à un client d’un autre État de l’Union', () => {
    const vue = vueClients(dossier([
      client('Belge', { pays: 'BE' }), client('Suisse', { pays: 'CH' }), client('Français')
    ], []), 2026, LE_15);
    expect(vue.actifs.filter((v) => v.tvaIntracomManquante).map((v) => v.nom)).toEqual(['Belge']);
  });

  it('replie les clients sans rien dans l’année, sauf quand il ne resterait personne', () => {
    const faits = dossier([client('A'), client('B')], [
      facture('a', 'A', 500, '2026-03-01', '2026-03-20'), facture('b', 'B', 500, '2025-03-01', '2025-03-20')
    ]);
    const vue = vueClients(faits, 2026, LE_15);
    expect([vue.actifs.map((v) => v.nom), vue.autres.map((v) => v.nom)]).toEqual([['A'], ['B']]);
    expect(vueClients(faits, 2024, LE_15)).toMatchObject({ autres: [], encaisse: 0 });
  });

  // Émise en décembre, payée en janvier : elle est de l'année où l'argent arrive.
  it('range une facture à l’année de son paiement, et un remboursement à la sienne', () => {
    const faits = dossier([client('A')], [
      facture('a', 'A', 500, '2025-12-20', '2026-01-10'), facture('b', 'A', 300, '2025-11-02', '2025-12-01'),
      facture('av', 'A', -300, '2026-02-01', '2026-02-01', { annuleEcriture: 'b' })
    ]);
    expect(vueClients(faits, 2025, LE_15).actifs[0]).toMatchObject({ encaisse: 300, nombre: 0 });
    expect(vueClients(faits, 2026, LE_15).actifs[0]).toMatchObject({ encaisse: 200, nombre: 1 });
  });

  it('dit à part les totaux repris d’avant FREEL, sans en faire un client', () => {
    const vue = vueClients(dossier([client('A')], [
      facture('a', 'A', 500, '2026-03-01', '2026-03-20'),
      facture('rep', 'Encaissé avant FREEL', 1500, '2026-01-31', '2026-01-31', { reprise: true })
    ]), 2026, LE_15);
    expect(vue).toMatchObject({ encaisse: 2000, avantFreel: 1500 });
    expect(vue.actifs.map((v) => [v.nom, v.part])).toEqual([['A', 0.25]]);
  });

  it('ne compte ni brouillon, ni avoir, ni facture annulée', () => {
    const vue = vueClients(dossier([client('A')], [
      facture('f', 'A', 500, '2026-12-01', null),
      facture('av', 'A', -500, '2026-12-02', null, { annuleEcriture: 'f' }),
      facture('br', 'A', 700, '2026-12-02', null, { emiseLe: null })
    ]), 2026, LE_15);
    expect([...vue.actifs, ...vue.autres][0]).toMatchObject({ encaisse: 0, nombre: 0, du: 0, part: null });
  });
});
