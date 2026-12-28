/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { type Client, type Faits, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Activite } from './Activite';
import { Factures } from './Factures';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-07-15T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

const client = (m: Partial<Client> = {}): Client => ({
  id: 'c1', nom: 'Dupont', adresse: '', siret: '', email: '',
  delaiPaiement: 'net_30', pays: '', tvaIntracom: '', ...m
});

const recette = (m: Partial<Recette> = {}): Recette => ({
  id: 'r1', clientNom: 'Dupont', libelle: 'Prestation', montant: euros(4000),
  emiseLe: dateISO('2026-07-10'), encaisseeLe: null, modeReglement: null,
  numero: '2026-001', ...m
});

function semer(modifications: Partial<Faits> = {}): void {
  useFaits.setState({ faits: { ...faitsVides(), ...modifications } });
}

/**
 * L'onglet Clients est chargé à la demande : on attend son arrivée avant
 * d'interroger le contenu, sinon la première assertion tombe sur le
 * « Chargement… » du Suspense.
 */
async function ouvrir(onglet: 'Clients' | 'Missions') {
  // Les clients ont quitté Activité pour l'écran Factures (lot 51) : ils
  // suivent la facture, dont leur fiche porte le délai et l'adresse.
  render(onglet === 'Clients' ? <Factures /> : <Activite />);
  const utilisateur = userEvent.setup();
  /* Le nom de l'onglet porte désormais son COMPTE — « Clients 4 » — parce que
     la pastille n'est pas masquée aux lecteurs d'écran : elle rejoint
     naturellement le nom, plutôt que d'être redite hors écran et maintenue
     deux fois. Le sélecteur s'ancre donc au début du libellé. */
  await utilisateur.click(screen.getByRole('tab', { name: new RegExp(`^${onglet}`) }));
  // Les deux onglets sont chargés à la demande : attendre leur arrivée.
  if (onglet === 'Clients') {
    await screen.findByText(/^Encaissé en|Aucun client enregistré/, { selector: 'button, p' });
    // La page ouvre sur l'année (lot 140) : la fiche du premier client se choisit.
    const premier = document.querySelector('[data-cle]');
    if (premier !== null) await utilisateur.click(premier);
  }
  else await screen.findByRole('region', { name: 'Tes missions' });
  return utilisateur;
}

describe('création d’un client', () => {
  it('enregistre un client depuis l’écran', async () => {
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter un client' }));
    await utilisateur.type(await screen.findByLabelText('Nom'), 'Nouveau Client');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter le client' }));

    expect(useFaits.getState().faits.clients[0]?.nom).toBe('Nouveau Client');
  });

  // Le nom est la clé de rattachement : deux homonymes rendraient indécidable
  // l'appartenance de chaque recette.
  it('refuse un homonyme en disant pourquoi', async () => {
    semer({ clients: [client()] });
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter un client' }));
    await utilisateur.type(await screen.findByLabelText('Nom'), 'Dupont');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter le client' }));

    expect(screen.getByRole('alert').textContent).toMatch(/déjà/i);
    expect(useFaits.getState().faits.clients).toHaveLength(1);
  });

  // Sans pays ni numéro de TVA, une prestation vendue dans l'Union reste
  // invisible à la DES.
  it('ne demande le numéro de TVA que pour un client hors de France', async () => {
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter un client' }));

    expect(screen.queryByLabelText(/N° de TVA intracommunautaire/)).toBeNull();
    await utilisateur.type(screen.getByLabelText(/Pays/), 'DE');
    expect(screen.getByLabelText(/N° de TVA intracommunautaire/)).toBeTruthy();
  });
});

describe('renommage d’un client', () => {
  // Le point le plus dangereux du modèle : le rattachement se fait par nom.
  it('propage le nouveau nom sur les missions et les recettes', async () => {
    semer({
      clients: [client()],
      missions: [{
        id: 'm1', clientId: 'c1', clientNom: 'Dupont', description: 'Mission',
        tjm: euros(400), debut: dateISO('2026-01-01'), fin: null, statut: 'active', entites: []
      }],
      recettes: [recette()]
    });
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));

    const champ = await screen.findByLabelText('Nom');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, 'Dupont SARL');
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer' }));

    const faits = useFaits.getState().faits;
    expect(faits.clients[0]?.nom).toBe('Dupont SARL');
    expect(faits.missions[0]?.clientNom).toBe('Dupont SARL');
    expect(faits.recettes[0]?.clientNom).toBe('Dupont SARL');
  });

  it('avertit avant d’enregistrer que le renommage se propagera', async () => {
    semer({ clients: [client()] });
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));

    const champ = await screen.findByLabelText('Nom');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, 'Autre nom');
    expect(screen.getByText(/rattache les missions et les recettes/)).toBeTruthy();
  });
});

describe('suppression d’un client', () => {
  // Les recettes resteraient au livre mais sortiraient des délais de paiement
  // et de la DES sans que rien ne le signale.
  it('refuse tant que des recettes sont rattachées, en les dénombrant', async () => {
    semer({ clients: [client()], recettes: [recette()] });
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer ce client' }));

    expect(screen.getByRole('alert').textContent).toMatch(/1 recette/);
    expect(useFaits.getState().faits.clients).toHaveLength(1);
  });

  it('supprime un client sans rattachement, une fois confirmé', async () => {
    semer({ clients: [client()] });
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer ce client' }));
    expect(useFaits.getState().faits.clients).toHaveLength(1);
    expect(screen.getByRole('group', { name: /quitte le carnet, avec ses coordonnées/ })).toBeTruthy();

    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer le client' }));
    expect(useFaits.getState().faits.clients).toHaveLength(0);
  });

  // Confirmer pour s'entendre dire non : le refus vient avant la confirmation.
  it('ne demande pas de confirmer une suppression que l’écriture refuserait', async () => {
    semer({ clients: [client()], recettes: [recette()] });
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer ce client' }));

    expect(screen.queryByRole('group', { name: /quitte le carnet/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Supprimer ce client' })).toBeTruthy();
  });
});

describe('carnet affiché', () => {
  it('montre le pays en clair, pas son code', async () => {
    semer({ clients: [client({ pays: 'DE', tvaIntracom: 'DE123' })] });
    await ouvrir('Clients');
    expect(screen.getByText('Allemagne')).toBeTruthy();
  });

  // Sans le numéro, la ligne de DES ne peut pas être déposée.
  it('signale un numéro de TVA manquant sur un client étranger', async () => {
    semer({ clients: [client({ pays: 'DE', tvaIntracom: '' })] });
    await ouvrir('Clients');
    expect(screen.getByText('N° de TVA manquant', { selector: 'strong' })).toBeTruthy();
  });

  it('ne réclame aucun numéro pour un client français', async () => {
    semer({ clients: [client({ pays: 'FR' })] });
    await ouvrir('Clients');
    expect(screen.queryByText('N° de TVA manquant')).toBeNull();
  });
});

describe('missions', () => {
  it('enregistre une mission avec son tarif journalier', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'ClientA');
    await utilisateur.type(screen.getByLabelText('Description'), 'Mission A');
    await utilisateur.clear(screen.getByLabelText(/Tarif journalier/));
    await utilisateur.type(screen.getByLabelText(/Tarif journalier/), '450');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    expect(useFaits.getState().faits.missions[0]).toMatchObject({
      clientNom: 'ClientA', description: 'Mission A', tjm: 450
    });
  });

  it('annonce la fiche du nouveau client, demande son pays, et la crée avec la mission', async () => {
    semer({ clients: [client()] });
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    const nom = await screen.findByLabelText('Client');
    expect(screen.queryByLabelText(/Pays de ce nouveau client/)).toBeNull();
    await utilisateur.type(nom, 'Client Nouveau');
    expect(screen.getByText(/Sa fiche sera créée avec la mission/)).toBeTruthy();
    await utilisateur.type(screen.getByLabelText(/Pays de ce nouveau client/), 'be');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    expect(useFaits.getState().faits.clients[1]).toMatchObject({ nom: 'Client Nouveau', pays: 'BE' });
  });

  it('ne demande pas de pays pour un client déjà au carnet', async () => {
    semer({ clients: [client()] });
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'dupont');
    expect(screen.queryByLabelText(/Pays de ce nouveau client/)).toBeNull();
  });

  // Perdre le nom couperait la mission de son chiffre d'affaires.
  it('rattache par identifiant quand le client est au carnet', async () => {
    semer({ clients: [client()] });
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'Dupont');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    expect(useFaits.getState().faits.missions[0]).toMatchObject({
      clientId: 'c1', clientNom: 'Dupont'
    });
  });

  // Une facture émise ne se retire pas du registre.
  it('refuse de supprimer une mission dont une recette relève de la période', async () => {
    semer({
      missions: [{
        id: 'm1', clientId: null, clientNom: 'Dupont', description: 'Mission',
        tjm: euros(400), debut: dateISO('2026-01-01'), fin: dateISO('2026-12-31'),
        statut: 'active', entites: []
      }],
      recettes: [recette()]
    });
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(within(screen.getByRole('region', { name: /^Fiche de/ })).getByRole('button', { name: 'Modifier' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer cette mission' }));

    expect(screen.getByRole('alert').textContent).toMatch(/registre|inexplicable/i);
    expect(useFaits.getState().faits.missions).toHaveLength(1);
  });

  /**
   * Le rythme et les journées corrigées au planning vivent dans la mission :
   * un clic les emportait, et le planning perdait ses jours.
   */
  it('supprime une mission sans recette rattachée, une fois confirmé', async () => {
    semer({
      missions: [{
        id: 'm1', clientId: null, clientNom: 'Dupont', description: 'Mission',
        tjm: euros(400), debut: null, fin: null, statut: 'active', entites: []
      }]
    });
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(within(screen.getByRole('region', { name: /^Fiche de/ })).getByRole('button', { name: 'Modifier' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer cette mission' }));
    expect(useFaits.getState().faits.missions).toHaveLength(1);
    const confirmation = screen.getByRole('group', { name: /quitte le carnet/ });
    expect(confirmation.textContent).toMatch(/pour Dupont.*son rythme et les journées corrigées/su);

    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer la mission' }));
    expect(useFaits.getState().faits.missions).toHaveLength(0);
  });

  it('permet de marquer une mission perdue', async () => {
    semer({
      missions: [{
        id: 'm1', clientId: null, clientNom: 'Dupont', description: 'Mission',
        tjm: euros(400), debut: null, fin: null, statut: 'active', entites: []
      }]
    });
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(within(screen.getByRole('region', { name: /^Fiche de/ })).getByRole('button', { name: 'Modifier' }));
    await utilisateur.selectOptions(screen.getByLabelText('Statut'), 'perdue');
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(useFaits.getState().faits.missions[0]?.statut).toBe('perdue');
  });
});

/**
 * LE FAIT QUI REMPLIT LE PLANNING N'ÉTAIT SAISISSABLE NULLE PART.
 *
 * L'enchaînement du métier est : rythme → planning rempli d'office →
 * ajustements → CRA. Le domaine le savait, le planning savait le lire, et
 * aucun écran ne permettait de déclarer le rythme. Une mission créée dans
 * l'application avait donc un planning vide, définitivement — seules les
 * missions reprises de l'ancienne version en avaient un.
 */
describe('rythme de travail', () => {
  async function nouvelleMission(utilisateur: ReturnType<typeof userEvent.setup>) {
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'ClientA');
    await utilisateur.type(screen.getByLabelText('Début'), '2026-01-01');
    await utilisateur.type(screen.getByLabelText('Fin'), '2026-12-31');
  }

  it('se déclare à la création, et se retrouve sur le client opérationnel', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur);

    const semaine = screen.getByRole('group', { name: 'Jours travaillés dans la semaine' });
    await utilisateur.click(within(semaine).getByRole('button', { name: /^Lun/ }));
    await utilisateur.click(within(semaine).getByRole('button', { name: /^Mar/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const entite = useFaits.getState().faits.missions[0]?.entites[0];
    expect(entite?.rythmes[0]?.parJour).toEqual({ lun: 1, mar: 1 });
  });

  // Un clic de plus donne la demi-journée, que l'ancienne application gère
  // depuis toujours et qu'une case à cocher ne saurait pas dire.
  it('fait le tour journée → demi-journée → rien', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur);
    const semaine = screen.getByRole('group', { name: 'Jours travaillés dans la semaine' });
    const vendredi = within(semaine).getByRole('button', { name: /^Ven/ });

    await utilisateur.click(vendredi);
    await utilisateur.click(vendredi);
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    expect(useFaits.getState().faits.missions[0]?.entites[0]?.rythmes[0]?.parJour)
      .toEqual({ ven: 0.5 });
  });

  /**
   * Le rythme se saisit avant que les dates soient forcément connues. Plutôt
   * qu'inventer une plage, on pose une borne remplacée à l'enregistrement par
   * les dates réelles — une plage inventée produirait des journées à des dates
   * que personne n'a choisies.
   */
  it('pose le rythme sur la plage réelle de la mission', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur);
    const semaine = screen.getByRole('group', { name: 'Jours travaillés dans la semaine' });
    await utilisateur.click(within(semaine).getByRole('button', { name: /^Lun/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const rythme = useFaits.getState().faits.missions[0]?.entites[0]?.rythmes[0];
    expect(rythme?.du).toBe('2026-01-01');
    expect(rythme?.au).toBe('2026-12-31');
  });

  /** Sans date de fin, le rythme gardait des bornes à l'an zéro : aucun jour au planning, sans un mot. */
  it('réclame la fin d’un rythme quand la mission n’en a pas, au lieu de l’enregistrer muet', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'ClientA');
    await utilisateur.type(screen.getByLabelText('Début'), '2026-01-01');
    const semaine = screen.getByRole('group', { name: 'Jours travaillés dans la semaine' });
    await utilisateur.click(within(semaine).getByRole('button', { name: /^Lun/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));
    expect(screen.getByRole('alert').textContent).toMatch(/jusqu’à quand court ce rythme/);
    expect(useFaits.getState().faits.missions).toHaveLength(0);

    await utilisateur.type(screen.getByLabelText('Fin de la période 1'), '2026-03-31');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));
    expect(useFaits.getState().faits.missions[0]?.fin).toBeNull();
    expect(useFaits.getState().faits.missions[0]?.entites[0]?.rythmes)
      .toMatchObject([{ du: '2026-01-01', au: '2026-03-31', parJour: { lun: 1 } }]);
  });

  /**
   * Le cas ordinaire ne montre pas le concept : un seul client opérationnel,
   * donc pas de nom ni de couleur à saisir. Le vocabulaire n'apparaît qu'au
   * moment où il veut dire quelque chose.
   */
  it('ne montre le vocabulaire qu’à partir du second client', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    expect(screen.queryByLabelText(/Nom du client final/)).toBeNull();

    await utilisateur.click(
      screen.getByRole('button', { name: 'Ajouter un client final' })
    );
    expect(screen.getAllByLabelText(/Nom du client final/)).toHaveLength(2);
  });

  it('enregistre deux clients opérationnels avec des rythmes distincts', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur);
    await utilisateur.click(
      screen.getByRole('button', { name: 'Ajouter un client final' })
    );

    const groupes = screen.getAllByRole('group', { name: 'Jours travaillés dans la semaine' });
    await utilisateur.click(within(groupes[0] as HTMLElement).getByRole('button', { name: /^Lun/ }));
    await utilisateur.click(within(groupes[1] as HTMLElement).getByRole('button', { name: /^Mer/ }));
    await utilisateur.type(
      screen.getAllByLabelText(/Nom du client final/)[1] as HTMLElement, 'Client final B'
    );
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const entites = useFaits.getState().faits.missions[0]?.entites ?? [];
    expect(entites).toHaveLength(2);
    expect(entites[0]?.rythmes[0]?.parJour).toEqual({ lun: 1 });
    expect(entites[1]?.rythmes[0]?.parJour).toEqual({ mer: 1 });
    expect(entites[1]?.nom).toBe('Client final B');
  });
});

/**
 * UN RYTHME CHANGE EN COURS DE MISSION, ET CE N'EST PAS UNE AUTRE MISSION.
 *
 * Passer de cinq jours par semaine à trois chez le même client opérationnel
 * arrive tout le temps : la mission se prolonge à temps partiel. Le contrat, le
 * CRA et la facturation ne changent pas — forcer à créer une seconde mission
 * couperait en deux l'historique d'un même engagement.
 *
 * Le modèle portait `rythmes[]` depuis le schéma 4, et `rythmePour` savait déjà
 * arbitrer entre deux plages. Seul le formulaire ne savait pas en écrire une
 * seconde : il réécrivait toujours la dernière.
 *
 * Le découpage est MENSUEL, comme le handoff de design : une ligne par mois de
 * la mission. Il n'y a alors aucune jonction à deviner, puisque les bornes sont
 * celles du calendrier.
 */
describe('changement de rythme en cours de mission', () => {
  async function nouvelleMission(
    utilisateur: ReturnType<typeof userEvent.setup>,
    fin = '2026-03-31'
  ) {
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'ClientA');
    await utilisateur.type(screen.getByLabelText('Début'), '2026-01-01');
    await utilisateur.type(screen.getByLabelText('Fin'), fin);
  }

  const decouper = (utilisateur: ReturnType<typeof userEvent.setup>) =>
    utilisateur.click(
      screen.getByRole('button', { name: 'Un mois par ligne' })
    );

  /** Le cas à une période ne montre pas le concept : ni dates ni TJM. */
  it('ne montre les dates de période qu’à partir de la seconde', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur);
    expect(screen.queryByLabelText(/Début de la période/)).toBeNull();

    await decouper(utilisateur);
    expect(screen.getAllByLabelText(/Début de la période/)).toHaveLength(3);
  });

  /**
   * Sans dates de mission, il n'y a pas de mois à découper. Proposer le
   * découpage quand même produirait des lignes sans bornes, c'est-à-dire le
   * défaut qu'il existe pour éviter.
   */
  it('ne propose pas le découpage tant que la mission n’est pas datée', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await screen.findByLabelText('Client');
    expect(
      screen.queryByRole('button', { name: 'Un mois par ligne' })
    ).toBeNull();
  });

  /**
   * Les bornes sont celles du calendrier, ramenées à celles de la mission aux
   * deux extrémités : un rythme qui déborderait remplirait le planning de
   * journées hors contrat.
   */
  it('découpe en un mois par ligne, sans déborder de la mission', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur, '2026-03-15');
    await decouper(utilisateur);
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const rythmes = useFaits.getState().faits.missions[0]?.entites[0]?.rythmes ?? [];
    expect(rythmes.map((r) => [r.du, r.au])).toEqual([
      ['2026-01-01', '2026-01-31'],
      ['2026-02-01', '2026-02-28'],
      ['2026-03-01', '2026-03-15']
    ]);
  });

  /**
   * Chaque mois hérite du rythme en cours : un changement part d'un rythme
   * connu qu'on amende. On ne touche ensuite que les lignes qui changent.
   */
  it('reporte la semaine type sur chaque mois, puis n’en modifie qu’un', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur, '2026-02-28');

    const premiere = screen.getByRole('group', { name: 'Jours travaillés dans la semaine' });
    for (const jour of [/^Lun/, /^Mar/, /^Mer/]) {
      await utilisateur.click(within(premiere).getByRole('button', { name: jour }));
    }
    await decouper(utilisateur);

    const groupes = screen.getAllByRole('group', { name: 'Jours travaillés dans la semaine' });
    expect(groupes).toHaveLength(2);
    // Février passe à mi-temps le mercredi. Le tour est 0 → 1 → ½ → rien :
    // partant du plein hérité, un seul clic donne la demi-journée.
    const fevrier = groupes[1] as HTMLElement;
    await utilisateur.click(within(fevrier).getByRole('button', { name: /^Mer/ }));

    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const rythmes = useFaits.getState().faits.missions[0]?.entites[0]?.rythmes ?? [];
    expect(rythmes[0]?.parJour).toEqual({ lun: 1, mar: 1, mer: 1 });
    expect(rythmes[1]?.parJour).toEqual({ lun: 1, mar: 1, mer: 0.5 });
  });

  /** Le TJM peut changer avec le rythme — l'ancienne application ne le savait pas. */
  it('accepte un TJM propre à un mois', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur, '2026-02-28');
    await decouper(utilisateur);

    const tjms = screen.getAllByLabelText('Tarif HT / jour');
    await utilisateur.type(tjms[1] as HTMLElement, '520');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const rythmes = useFaits.getState().faits.missions[0]?.entites[0]?.rythmes ?? [];
    expect(rythmes[0]?.tjm).toBeNull();
    expect(rythmes[1]?.tjm).toBe(520);
  });

  /**
   * Un changement qui tombe le 15 reste exprimable : le découpage mensuel est
   * ce qu'on PROPOSE, pas ce qu'on impose.
   */
  it('laisse déplacer une borne en cours de mois', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur, '2026-02-28');
    await decouper(utilisateur);

    const debuts = screen.getAllByLabelText(/Début de la période/);
    await utilisateur.clear(debuts[1] as HTMLElement);
    await utilisateur.type(debuts[1] as HTMLElement, '2026-01-16');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const rythmes = useFaits.getState().faits.missions[0]?.entites[0]?.rythmes ?? [];
    expect(rythmes[1]?.du).toBe('2026-01-16');
  });

  /** « Trois jours jusqu'en mars, un ensuite » : deux lignes, sans passer par le mois. */
  it('ajoute une période libre au lendemain de la précédente, au même rythme', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur, '2026-12-31');
    const semaine = screen.getByRole('group', { name: 'Jours travaillés dans la semaine' });
    await utilisateur.click(within(semaine).getByRole('button', { name: /^Lun/ }));
    await utilisateur.click(screen.getByRole('button', { name: '+ Ajouter une période' }));
    await utilisateur.type(screen.getByLabelText('Début de la période 2'), '2026-04-01');
    const deuxieme = screen.getAllByRole('group', { name: 'Jours travaillés dans la semaine' })[1] as HTMLElement;
    await utilisateur.click(within(deuxieme).getByRole('button', { name: /^Mar/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    expect(useFaits.getState().faits.missions[0]?.entites[0]?.rythmes).toMatchObject([
      { du: '2026-01-01', au: '2026-03-31', parJour: { lun: 1 } },
      { du: '2026-04-01', au: '2026-12-31', parJour: { lun: 1, mar: 1 } }
    ]);
  });

  it('retire un mois sans toucher aux autres', async () => {
    const utilisateur = await ouvrir('Missions');
    await nouvelleMission(utilisateur, '2026-02-28');
    const premiere = screen.getByRole('group', { name: 'Jours travaillés dans la semaine' });
    await utilisateur.click(within(premiere).getByRole('button', { name: /^Lun/ }));
    await decouper(utilisateur);

    const retirer = screen.getAllByRole('button', { name: /^Retirer la période/ });
    await utilisateur.click(retirer[retirer.length - 1] as HTMLElement);
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    const rythmes = useFaits.getState().faits.missions[0]?.entites[0]?.rythmes ?? [];
    expect(rythmes).toHaveLength(1);
    expect(rythmes[0]?.au).toBe('2026-01-31');
  });
});

/**
 * LES CONDITIONS DE PAIEMENT SE CHOISISSENT DANS UNE LISTE.
 *
 * Pas une saisie libre en jours : les conditions réelles sont un petit
 * ensemble de formules nommées, que les deux parties écrivent telles quelles
 * sur le contrat. Et surtout, un nombre de jours NE PEUT PAS exprimer « fin de
 * mois » — une facture du 12 juin à « 30 jours fin de mois » n'est pas due le
 * 12 juillet mais le 31.
 */
describe('conditions de paiement', () => {
  it('propose la liste sur une mission, avec « comme le client » par défaut', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    const liste = await screen.findByLabelText('Conditions de paiement');

    expect((liste as HTMLSelectElement).value).toBe('');
    expect(within(liste).getByRole('option', { name: 'Comme le client' })).toBeTruthy();
    expect(within(liste).getByRole('option', { name: '30 jours fin de mois' })).toBeTruthy();
    expect(within(liste).getByRole('option', { name: 'Fin de mois + 30 jours' })).toBeTruthy();
  });

  it('enregistre la formule choisie sur la mission', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'ClientA');
    await utilisateur.selectOptions(
      screen.getByLabelText('Conditions de paiement'), 'fdm_45'
    );
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));

    expect(useFaits.getState().faits.missions[0]?.delaiPaiement).toBe('fdm_45');
  });

  /**
   * On CONSTATE le dépassement, on ne le refuse pas : il arrive de signer ce
   * qu'on n'a pas choisi, et interdire de saisir ses conditions réelles
   * obligerait à mentir sur ses propres factures.
   */
  it('signale un délai hors des bornes légales, sans bloquer', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await utilisateur.type(await screen.findByLabelText('Client'), 'ClientA');
    await utilisateur.selectOptions(
      screen.getByLabelText('Conditions de paiement'), 'fdm_60'
    );

    expect(screen.getByText(/L441-10/)).toBeTruthy();

    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la mission' }));
    expect(useFaits.getState().faits.missions[0]?.delaiPaiement).toBe('fdm_60');
  });

  it('ne signale rien sur une formule qui tient dans la loi', async () => {
    const utilisateur = await ouvrir('Missions');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await screen.findByLabelText('Conditions de paiement');
    await utilisateur.selectOptions(
      screen.getByLabelText('Conditions de paiement'), 'fdm_45'
    );
    expect(screen.queryByText(/L441-10/)).toBeNull();
  });

  it('propose « 30 jours fin de mois » à un nouveau client', async () => {
    const utilisateur = await ouvrir('Clients');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter un client' }));
    const liste = await screen.findByLabelText('Conditions de paiement habituelles');
    expect((liste as HTMLSelectElement).value).toBe('fdm_30');
  });
});
