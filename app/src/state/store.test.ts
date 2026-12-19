import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { totaliser } from '../domain/calculs/livreRecettes';
import { CLE_STOCKAGE, VERSION_SCHEMA, faitsVides, type Recette } from './schema';
import { stockageMemoire } from '../infra/migration';
import { useFaits } from './store';
import { ajouterRecette, annulerRecette, encaisserRecette, supprimerBrouillon } from './ecritures.recettes';
import { ajouterMission, ajouterPeriodeUrssaf, modifierMission, poserPlageDeConges } from './ecritures.activite';
/* Les écritures du carnet et du relevé ont quitté le magasin pour ne plus
   peser sur le premier rendu : elles s'importent, mais restent les mêmes
   écritures, avec les mêmes gardes et le même état. */
import {
  ajouterClient, modifierClient, supprimerClient, supprimerMission
} from './ecritures.carnet';

/**
 * Espionne `completerFaits` (`schema.migrations.ts`) SANS changer son
 * comportement : `importOriginal` garde la vraie fonction, `vi.fn` autour
 * compte seulement les appels. Sans ce filet, la garantie de ce lot —
 * « un dossier déjà à jour ne charge jamais le module de migrations » —
 * ne serait vérifiée qu'à l'œil, dans le poids du paquet d'entrée.
 */
vi.mock('./schema.migrations', async (importOriginal) => {
  const reel = await importOriginal<typeof import('./schema.migrations')>();
  return { ...reel, completerFaits: vi.fn(reel.completerFaits) };
});

/**
 * Le magasin est un singleton : chaque test repart de faits vierges et d'un
 * stockage nul, faute de quoi une écriture d'un test fuirait dans le suivant.
 */
beforeEach(() => {
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

const recettes = (): readonly Recette[] => useFaits.getState().faits.recettes;

function ajouter(m: Partial<Omit<Recette, 'id'>> = {}): string {
  return ajouterRecette({
    clientNom: 'ClientA', libelle: 'Mission', montant: euros(4000),
    emiseLe: dateISO('2026-06-30'), encaisseeLe: null, modeReglement: null, ...m
  });
}

describe('numérotation', () => {
  // La continuité de la numérotation est une exigence du registre, pas une
  // commodité d'affichage : elle est attribuée par le magasin, jamais par un
  // écran.
  it('attribue un numéro continu par année', () => {
    ajouter();
    ajouter();
    expect(recettes().map((r) => r.numero)).toEqual(['2026-001', '2026-002']);
  });

  it('respecte un numéro fourni, venu d’un autre logiciel', () => {
    ajouter({ numero: 'FA-2026/17' } as Partial<Omit<Recette, 'id'>>);
    expect(recettes()[0]?.numero).toBe('FA-2026/17');
  });

  // Un brouillon n'a jamais circulé : réserver son numéro créait un trou s'il
  // était abandonné, et rompait la chronologie s'il était émis plus tard
  // (lot 29). Le numéro naît à l'émission.
  it('ne numérote pas un brouillon : le numéro naît à l’émission', () => {
    const brouillon = ajouter({ emiseLe: null });
    ajouter();
    supprimerBrouillon(brouillon);
    ajouter();
    expect(recettes().map((r) => r.numero)).toEqual(['2026-001', '2026-002']);
  });
});

describe('encaissement', () => {
  // Deux mentions obligatoires du livre des recettes, que l'ancienne
  // application ne portait ni l'une ni l'autre.
  it('exige ensemble la date et le mode de règlement', () => {
    const id = ajouter();
    expect(encaisserRecette(id, dateISO('2026-07-15'), 'virement'))
      .toBeNull();
    expect(recettes()[0]).toMatchObject({
      encaisseeLe: '2026-07-15', modeReglement: 'virement'
    });
  });

  // Réencaisser reviendrait à modifier une écriture déjà portée au registre.
  it('refuse de réencaisser, en renvoyant vers l’annulation', () => {
    const id = ajouter();
    encaisserRecette(id, dateISO('2026-07-15'), 'virement');
    const refus = encaisserRecette(id, dateISO('2026-08-01'), 'cheque');
    expect(refus).toMatch(/annule-la|ajout seul/i);
    expect(recettes()[0]?.encaisseeLe).toBe('2026-07-15');
  });

  it('signale une recette introuvable', () => {
    expect(encaisserRecette('fantome', dateISO('2026-07-15'), 'carte'))
      .toMatch(/introuvable/i);
  });

  // Le rapprochement bancaire peut proposer une facture annulée pour un
  // virement du même montant : l'encaisser porterait au livre un chiffre
  // d'affaires que l'avoir a déjà effacé.
  it('refuse d’encaisser une facture annulée, comme son avoir', () => {
    const id = ajouter({ encaisseeLe: null, modeReglement: null });
    annulerRecette(id, dateISO('2026-07-01'));
    expect(encaisserRecette(id, dateISO('2026-07-15'), 'virement')).toMatch(/annulée par un avoir/);
    expect(encaisserRecette(`${id}-annulation`, dateISO('2026-07-15'), 'virement'))
      .toMatch(/annulée par un avoir/);
    expect(recettes().every((r) => r.encaisseeLe === null)).toBe(true);
  });
});

describe('ajout seul', () => {
  // Un registre qu'on peut réécrire ne prouve rien : c'est précisément ce
  // qu'un contrôle cherche à vérifier.
  it('refuse de supprimer une recette encaissée', () => {
    const id = ajouter();
    encaisserRecette(id, dateISO('2026-07-15'), 'virement');
    const refus = supprimerBrouillon(id);
    expect(refus).toMatch(/numérotation|avoir/i);
    expect(recettes()).toHaveLength(1);
  });

  // Le critère est l'émission, pas l'encaissement : un numéro sorti de chez
  // l'utilisateur ne peut plus disparaître.
  it('refuse de supprimer une facture émise, même impayée', () => {
    const id = ajouter({ emiseLe: dateISO('2026-06-30') });
    expect(supprimerBrouillon(id)).toMatch(/émise/i);
    expect(recettes()).toHaveLength(1);
  });

  it('supprime un brouillon jamais émis', () => {
    const id = ajouter({ emiseLe: null });
    expect(supprimerBrouillon(id)).toBeNull();
    expect(recettes()).toHaveLength(0);
  });

  // Facture contestée avant paiement : l'avoir neutralise le reste à rentrer
  // sans inscrire au registre un encaissement qui n'a pas eu lieu.
  it('annule une facture émise et impayée sans écriture au livre', () => {
    const id = ajouter({ emiseLe: dateISO('2026-06-30') });
    expect(annulerRecette(id, dateISO('2026-09-30'))).toBeNull();
    expect(recettes()).toHaveLength(2);
    expect(recettes()[1]?.encaisseeLe).toBeNull();
    expect(totaliser(recettes()).ecritures).toBe(0);
  });

  it('annule par une écriture inverse, sans rien effacer', () => {
    const id = ajouter();
    encaisserRecette(id, dateISO('2026-07-15'), 'virement');
    expect(annulerRecette(id, dateISO('2026-09-30'))).toBeNull();

    expect(recettes()).toHaveLength(2);
    const total = totaliser(recettes());
    expect(total.total).toBe(0);
    expect(total.annulations).toBe(1);
  });

  // Antidater l'annulation ferait disparaître la recette de la période où
  // elle avait été déclarée.
  it('date l’annulation du jour de la correction', () => {
    const id = ajouter();
    encaisserRecette(id, dateISO('2026-07-15'), 'virement');
    annulerRecette(id, dateISO('2026-09-30'));
    expect(recettes()[1]?.encaisseeLe).toBe('2026-09-30');
  });

  it('refuse d’annuler deux fois la même écriture', () => {
    const id = ajouter();
    encaisserRecette(id, dateISO('2026-07-15'), 'virement');
    annulerRecette(id, dateISO('2026-09-30'));
    expect(annulerRecette(id, dateISO('2026-10-01')))
      .toMatch(/déjà été annulée/i);
    expect(recettes()).toHaveLength(2);
  });

  it('refuse d’annuler un brouillon jamais émis', () => {
    const id = ajouter({ emiseLe: null });
    expect(annulerRecette(id)).toMatch(/brouillon|se supprime/i);
  });
});

/*
 * Lot 73 : l'avoir est une facture rectificative. Il recopiait le numéro et
 * la date de la facture annulée — au jeu d'essai, deux documents 2026-013 du
 * 5 août. Il prend désormais le numéro suivant de la suite, à la date du jour,
 * et la facture d'après continue après lui.
 */
describe('l’avoir a son numéro', () => {
  it('prend le numéro suivant de la suite, daté du jour de l’avoir', () => {
    const id = ajouter();
    ajouter();
    expect(annulerRecette(id, dateISO('2026-09-30'))).toBeNull();
    const avoir = recettes().find((r) => r.annuleEcriture === id);
    expect(avoir).toMatchObject({ numero: '2026-003', emiseLe: '2026-09-30', annuleEcriture: id });
  });

  it('occupe son numéro : la facture suivante ne le reprend pas', () => {
    const id = ajouter();
    annulerRecette(id, dateISO('2026-09-30'));
    ajouter({ emiseLe: dateISO('2026-10-31') });
    expect(recettes().map((r) => r.numero)).toEqual(['2026-001', '2026-002', '2026-003']);
  });

  /* Une facture émise dans un autre logiciel s'annule là-bas : ce logiciel
     numérote l'avoir, FREEL n'inscrit qu'un renvoi à la facture annulée. */
  it('recopie le renvoi pour l’avoir d’une facture d’un autre logiciel', () => {
    const id = ajouter({ numero: 'TI-2026-12', emisePar: 'externe' });
    expect(annulerRecette(id, dateISO('2026-09-30'))).toBeNull();
    expect(recettes().find((r) => r.annuleEcriture === id)).toMatchObject({ numero: 'TI-2026-12', emiseLe: '2026-06-30' });
  });
});

describe('barème saisi', () => {
  const periode = (du: string, bnc: number) => ({
    du: du as never,
    au: null,
    taux: { BNC: bnc as never, BIC_vente: 0.123 as never, BIC_service: 0.212 as never },
    source: 'avis d’appel',
    verifieLe: dateISO('2027-01-20')
  });

  it('remplace une saisie antérieure au même début de période', () => {
    ajouterPeriodeUrssaf(periode('2027-01', 0.272));
    ajouterPeriodeUrssaf(periode('2027-01', 0.275));

    const ajoutees = useFaits.getState().faits.periodesUrssafAjoutees;
    expect(ajoutees).toHaveLength(1);
    expect(ajoutees[0]?.taux.BNC).toBeCloseTo(0.275, 10);
  });

  it('rend le motif du refus sans rien enregistrer', () => {
    const refus = ajouterPeriodeUrssaf(periode('2024-03', 0.3));
    expect(refus).not.toBeNull();
    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(0);
  });
});

describe('congés', () => {
  /**
   * Poser puis retirer, d'un même geste dans les deux sens : corriger une
   * erreur de saisie doit coûter le même clic que la faire.
   *
   * Le test passait par `basculerConge`, retirée avec la carte qui était son
   * seul appelant. Ce qu'il tient n'a pas changé — seul le chemin a changé,
   * et il n'en reste qu'un.
   */
  it('pose et retire une date d’un même geste', () => {
    poserPlageDeConges([dateISO('2026-07-27')], true);
    expect(useFaits.getState().faits.conges).toEqual([
      { date: '2026-07-27', quotite: 1 }
    ]);
    poserPlageDeConges([dateISO('2026-07-27')], false);
    expect(useFaits.getState().faits.conges).toEqual([]);
  });

  it('ne duplique pas une date déjà posée, et garde l’ordre', () => {
    poserPlageDeConges([dateISO('2026-07-28'), dateISO('2026-07-27')], true);
    poserPlageDeConges([dateISO('2026-07-27')], true);
    expect(useFaits.getState().faits.conges.map((c) => c.date))
      .toEqual(['2026-07-27', '2026-07-28']);
  });

  /**
   * La demi-journée existe parce que l'ancienne application la gère depuis
   * longtemps, et qu'un solde de congés qui compte 0,5 pour 1 est faux.
   */
  it('pose une demi-journée quand on le demande', () => {
    poserPlageDeConges([dateISO('2026-07-27')], true, 0.5);
    expect(useFaits.getState().faits.conges).toEqual([
      { date: '2026-07-27', quotite: 0.5 }
    ]);
  });

  // Reposer la même date avec une autre quotité corrige, sans dupliquer.
  it('remplace la quotité d’une date déjà posée', () => {
    poserPlageDeConges([dateISO('2026-07-27')], true, 1);
    poserPlageDeConges([dateISO('2026-07-27')], true, 0.5);
    expect(useFaits.getState().faits.conges).toEqual([
      { date: '2026-07-27', quotite: 0.5 }
    ]);
  });
});

describe('carnet — clients', () => {
  const saisieClient = (nom: string) => ({
    nom, adresse: '', siret: '', email: '', delaiPaiement: 'net_30' as const,
    pays: '', tvaIntracom: ''
  });

  const clients = () => useFaits.getState().faits.clients;

  it('ajoute un client', () => {
    expect(ajouterClient(saisieClient('Dupont'))).toBeNull();
    expect(clients()).toHaveLength(1);
    expect(clients()[0]?.nom).toBe('Dupont');
  });

  // Le nom EST la clé de rattachement : deux homonymes rendraient indécidable
  // l'appartenance de chaque recette.
  it('refuse un homonyme, sans rien enregistrer', () => {
    ajouterClient(saisieClient('Dupont'));
    const refus = ajouterClient(saisieClient('dupont'));
    expect(refus).toMatch(/déjà/i);
    expect(clients()).toHaveLength(1);
  });

  it('refuse un nom vide', () => {
    expect(ajouterClient(saisieClient('  '))).toMatch(/obligatoire/i);
  });

  // Sans propagation, les recettes resteraient attachées à un nom que plus
  // aucun client ne porte.
  it('propage un renommage sur les missions et les recettes', () => {
    ajouterClient(saisieClient('Dupont'));
    const idClient = clients()[0]?.id as string;
    ajouterMission({
      clientId: null, clientNom: 'Dupont', description: 'Mission',
      tjm: euros(400), debut: dateISO('2026-01-01'), fin: null, statut: 'active', entites: []
    });
    ajouter({ clientNom: 'Dupont' });

    expect(modifierClient(idClient, { nom: 'Dupont SARL' })).toBeNull();

    const faits = useFaits.getState().faits;
    expect(faits.clients[0]?.nom).toBe('Dupont SARL');
    expect(faits.missions[0]?.clientNom).toBe('Dupont SARL');
    expect(faits.recettes[0]?.clientNom).toBe('Dupont SARL');
  });

  /**
   * Le payeur d'une plage est un NOM (schéma 24). Sans propagation, renommer
   * le client direct laisserait la plage payée par un nom que plus personne ne
   * porte : le brouillon du mois partirait à un client absent du carnet.
   */
  it('renomme aussi le payeur des plages de rythme', () => {
    ajouterClient(saisieClient('Client direct fictif'));
    const idClient = clients()[0]?.id as string;
    const plage = (facturerA: string | null) => ({
      du: dateISO('2026-01-01'), au: dateISO('2026-12-31'), parJour: { lun: 1 }, tjm: null, facturerA
    });
    ajouterMission({
      clientId: null, clientNom: 'Agence fictive', description: 'Mission via agence',
      tjm: euros(400), debut: dateISO('2026-01-01'), fin: null, statut: 'active',
      facturation: 'par_client',
      entites: [{
        id: 'co-1', nom: 'Client final', couleur: '', adresse: '', contact: '', email: '',
        telephone: '', ajustements: {}, rythmes: [plage('Client direct fictif'), plage(null)]
      }]
    });

    modifierClient(idClient, { nom: 'Client direct renommé' });

    const mission = useFaits.getState().faits.missions[0];
    expect(mission?.entites[0]?.rythmes.map((r) => r.facturerA))
      .toEqual(['Client direct renommé', null]);
    // Le payeur de la mission, lui, n'avait rien à voir avec ce client.
    expect(mission?.clientNom).toBe('Agence fictive');
  });

  // Corriger la casse est un renommage : sans propagation, l'ancienne casse
  // subsisterait dans les recettes.
  it('propage aussi une simple correction de casse', () => {
    ajouterClient(saisieClient('dupont'));
    const idClient = clients()[0]?.id as string;
    ajouter({ clientNom: 'dupont' });
    modifierClient(idClient, { nom: 'Dupont' });
    expect(useFaits.getState().faits.recettes[0]?.clientNom).toBe('Dupont');
  });

  it('modifie un champ sans toucher aux rattachements', () => {
    ajouterClient(saisieClient('Dupont'));
    const idClient = clients()[0]?.id as string;
    ajouter({ clientNom: 'Dupont' });
    modifierClient(idClient, { pays: 'DE', tvaIntracom: 'DE123' });

    expect(clients()[0]).toMatchObject({ nom: 'Dupont', pays: 'DE' });
    expect(useFaits.getState().faits.recettes[0]?.clientNom).toBe('Dupont');
  });

  // Les recettes resteraient au livre mais sortiraient des délais de paiement
  // et de la DES sans que rien ne le signale.
  it('refuse de supprimer un client qui porte des recettes', () => {
    ajouterClient(saisieClient('Dupont'));
    const idClient = clients()[0]?.id as string;
    ajouter({ clientNom: 'Dupont' });

    expect(supprimerClient(idClient)).toMatch(/rattachées/i);
    expect(clients()).toHaveLength(1);
  });

  it('supprime un client sans rattachement', () => {
    ajouterClient(saisieClient('Seul'));
    expect(supprimerClient(clients()[0]?.id as string)).toBeNull();
    expect(clients()).toHaveLength(0);
  });
});

describe('carnet — missions', () => {
  const missions = () => useFaits.getState().faits.missions;

  const saisieMission = (clientNom: string) => ({
    clientId: null, clientNom, description: 'Mission',
    tjm: euros(400), debut: dateISO('2026-01-01'), fin: dateISO('2026-12-31'),
    statut: 'active' as const, entites: []
  });

  // Perdre le nom couperait la mission de son chiffre d'affaires, que le nom
  // seul rattache.
  it('rattache la mission au client par identifiant, sans perdre le nom', () => {
    ajouterClient({
      nom: 'Dupont', adresse: '', siret: '', email: '',
      delaiPaiement: 'net_30' as const, pays: '', tvaIntracom: ''
    });
    const idClient = useFaits.getState().faits.clients[0]?.id;
    ajouterMission(saisieMission('Dupont'));

    expect(missions()[0]).toMatchObject({ clientId: idClient, clientNom: 'Dupont' });
  });

  it('accepte une mission pour un client hors carnet, sans identifiant', () => {
    ajouterMission(saisieMission('Inconnu'));
    expect(missions()[0]).toMatchObject({ clientId: null, clientNom: 'Inconnu' });
  });

  // Une facture émise ne se retire pas du registre : supprimer la mission qui
  // la justifie rendrait sa présence inexplicable.
  it('refuse de supprimer une mission dont une recette relève de la période', () => {
    ajouterMission(saisieMission('Dupont'));
    ajouter({ clientNom: 'Dupont', emiseLe: dateISO('2026-06-30') });

    expect(supprimerMission(missions()[0]?.id as string))
      .toMatch(/registre|inexplicable/i);
    expect(missions()).toHaveLength(1);
  });

  it('supprime une mission dont aucune recette ne relève', () => {
    ajouterMission(saisieMission('Dupont'));
    expect(supprimerMission(missions()[0]?.id as string)).toBeNull();
    expect(missions()).toHaveLength(0);
  });

  it('modifie une mission', () => {
    ajouterMission(saisieMission('Dupont'));
    modifierMission(missions()[0]?.id as string, { statut: 'terminee', entites: [] });
    expect(missions()[0]?.statut).toBe('terminee');
  });
});

/**
 * « COMPRIS » EFFACE CE QUI RESTAIT À DIRE DE LA PART GARDÉE (décision 24).
 *
 * Le bandeau de la Trésorerie n'a pas d'action à lui : il passe par la seule
 * écriture du profil. S'il cessait de poser `null`, le bandeau reviendrait à
 * chaque ouverture — et une phrase qu'on ne peut pas faire taire cesse d'être
 * lue.
 */
describe('la part gardée retirée', () => {
  it('se dit jusqu’à ce que « Compris » pose `null`', () => {
    useFaits.getState().modifierEntreprise({ partGardeeRetiree: 10 });
    expect(useFaits.getState().faits.entreprise.partGardeeRetiree).toBe(10);
    useFaits.getState().modifierEntreprise({ partGardeeRetiree: null });
    expect(useFaits.getState().faits.entreprise.partGardeeRetiree).toBeNull();
  });
});

/**
 * LE CHARGEMENT NE SOLLICITE `schema.migrations.ts` QUE LORSQU'IL LE FAUT.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE CE BLOC PROUVE, ET POURQUOI CE N'EST PAS UN DÉTAIL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les fonctions de migration (`congesDuSchema1`, `missionsDuSchema1`, etc.)
 * ne servent qu'au passage d'un schéma à l'autre — jamais à un compte déjà à
 * `VERSION_SCHEMA`, c'est-à-dire la quasi-totalité des ouvertures. Le budget
 * du paquet d'entrée (`npm run verifier:budget`) constate qu'elles n'y sont
 * plus, mais ne dit rien sur QUAND elles sont chargées à l'exécution : un
 * code qui les importerait dynamiquement à CHAQUE ouverture, y compris pour
 * un dossier courant, respecterait le budget tout en ratant l'objectif —
 * chaque utilisateur télécharge quand même le module, juste un peu plus tard.
 * Seul un test qui compte les appels réels de `completerFaits` le vérifie.
 */
describe('chargement : le module de migrations n’est sollicité qu’au besoin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('un dossier déjà à la version courante se charge sans que le module de migrations soit sollicité', async () => {
    const { completerFaits } = await import('./schema.migrations');
    const stockage = stockageMemoire({
      [CLE_STOCKAGE]: JSON.stringify({ ...faitsVides(), version: VERSION_SCHEMA })
    });

    useFaits.getState().initialiser(stockage);

    // Chemin SYNCHRONE : le résultat est déjà là, sans le moindre tour de
    // boucle d'événements — la preuve la plus directe qu'aucun `import()`
    // n'a été attendu pour en arriver là.
    expect(useFaits.getState().chargement.phase).toBe('pret');
    expect(completerFaits).not.toHaveBeenCalled();

    // Un `import()` déjà déclenché ailleurs pourrait résoudre entre-temps :
    // on laisse passer un tour de microtâches et on revérifie, pour ne pas
    // se contenter d'une preuve qui ne regarderait qu'un instant t.
    await Promise.resolve();
    expect(completerFaits).not.toHaveBeenCalled();
  });

  it('un dossier à une version antérieure se migre toujours correctement', async () => {
    const { completerFaits } = await import('./schema.migrations');
    // Schéma 1 : les congés sont de simples chaînes. S'ils ressortent
    // convertis en `{ date, quotite }`, c'est que la conversion réelle a
    // tourné — pas seulement qu'un module a été chargé sans rien faire.
    const stockage = stockageMemoire({
      [CLE_STOCKAGE]: JSON.stringify({ version: 1, conges: ['2026-08-10'] })
    });
    // Le `beforeEach` global de ce fichier laisse `chargement` sur
    // `sans-persistance` (stockage nul). On repart de l'état d'un VRAI
    // démarrage à froid, sinon l'assertion qui suit ne prouverait rien.
    useFaits.setState({ chargement: { phase: 'initial' } });

    useFaits.getState().initialiser(stockage);

    // Le module est chargé À LA DEMANDE : l'écran reste en phase « initial »
    // le temps du chargement, plutôt que de montrer un état vide qu'on
    // remplacerait une seconde plus tard.
    expect(useFaits.getState().chargement.phase).toBe('initial');

    await vi.waitFor(() => {
      expect(useFaits.getState().chargement.phase).toBe('pret');
    });

    expect(completerFaits).toHaveBeenCalledTimes(1);
    expect(useFaits.getState().faits.conges).toEqual([{ date: '2026-08-10', quotite: 1 }]);
  });
});
