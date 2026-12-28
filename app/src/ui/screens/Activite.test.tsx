/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Factures } from './Factures';
import { Activite } from './Activite';

afterEach(() => { cleanup(); vi.useRealTimers(); });

/**
 * L'écran s'ouvre sur le mois courant, lu à l'horloge. On la fixe pour que les
 * assertions portent sur un mois connu — juillet 2026 : 23 jours de semaine,
 * dont le 14 férié, soit 22 jours ouvrables.
 */
function figerHorloge(): void {
  // `shouldAdvanceTime` laisse le temps s'écouler malgré l'horloge figée :
  // sans lui, les délais internes de `userEvent` n'arrivent jamais à terme et
  // chaque interaction expire.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-07-15T09:00:00Z'));
}

function semer(modifications: Partial<Faits> = {}): void {
  useFaits.setState({ faits: { ...faitsVides(), ...modifications } });
}

/**
 * L'onglet Analyse, désigné par l'adresse : depuis le lot 51, la dépendance
 * client, la prévision du mois, le rapport par mission et le tarif journalier
 * y vivent, et non plus sous la grille du planning. L'adresse est posée AVANT
 * le premier rendu — l'écran lit son onglet à l'initialisation —, et l'appel
 * rend des options vides : `render(<Activite />, analyse())` se lit comme
 * l'onglet qu'on ouvre.
 */
function analyse() {
  window.location.hash = '#/activite/analyse/journees';
  return {};
}

/** Une carte de l'Analyse, derrière sa ligne de « Tes journées » : on ouvre la
 *  ligne, la carte est dans le volet. Les requêtes portent sur elle, pas sur l'écran. */
async function carteDuVolet(ligne: RegExp, titre: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: ligne }, { timeout: 3000 }));
  const v = await screen.findByRole('dialog', undefined, { timeout: 3000 });
  return (await within(v).findByRole('heading', { name: titre, level: 2 }, { timeout: 3000 })).closest('section') as HTMLElement;
}
const CLIENTS = /^Détail des clients/u;

beforeEach(() => {
  figerHorloge(); semer();
  // L'onglet suit l'adresse : un test qui en change ne doit pas ouvrir le
  // suivant sur un autre onglet que le plan de charge.
  window.location.hash = '';
});

const mission = (m: Partial<Faits['missions'][number]> = {}) => ({
  id: 'mis-1', clientId: null, clientNom: 'ClientA', description: 'Mission A',
  tjm: euros(400), debut: dateISO('2026-01-05'), fin: null,
  statut: 'active' as const, entites: [entite()], ...m
});

/**
 * Un client opérationnel. Depuis le schéma 4, c'est LUI qui porte le rythme et
 * les ajustements : une mission peut en avoir plusieurs, chacun avec le sien.
 */
const entite = (e: Partial<Faits['missions'][number]['entites'][number]> = {}) => ({
  id: 'mis-1-co1', nom: 'ClientA', couleur: '', adresse: '', contact: '',
  email: '', telephone: '', rythmes: [], ajustements: {}, ...e
});

const recette = (m: Partial<Faits['recettes'][number]> = {}) => ({
  id: 'rec-1', clientNom: 'ClientA', libelle: 'Facture', montant: euros(4000),
  emiseLe: dateISO('2026-07-10'), encaisseeLe: null,
  modeReglement: null, numero: '2026-001', ...m
});

describe('missions', () => {
  it('montre ce que chaque mission a facturé et encaissé', async () => {
    semer({
      missions: [mission()],
      recettes: [
        recette({ id: 'r1', montant: euros(4000), encaisseeLe: dateISO('2026-07-20') }),
        recette({ id: 'r2', montant: euros(2000), encaisseeLe: null })
      ]
    });
    render(<Activite />);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('tab', { name: /^Missions/ }));
    await screen.findByRole('region', { name: 'Tes missions' });

    // La fiche porte ce que le tableau du carnet tassait en colonnes (lot 110).
    const fiche = screen.getByRole('region', { name: 'Fiche de Mission A' });
    // Les montants sont marqués pour le mode confidentialité, donc portés par
    // leur propre élément : on interroge le texte de la cellule entière plutôt
    // qu'un nœud unique.
    const cellule = (libelle: string) => [...fiche.querySelectorAll('dt')]
      .find((t) => t.textContent?.startsWith(libelle))?.nextElementSibling?.textContent ?? '';
    expect(cellule('Facturé')).toMatch(/6\s000\s€ HT/u);
    expect(cellule('Encaissé')).toMatch(/4\s000\s€ HT/u);
    expect(cellule('Encaissé')).toMatch(/reste\s*2\s000/u);
  });

  it('signale un TJM absent au lieu d’en supposer un', async () => {
    semer({ missions: [mission({ tjm: euros(0) })] });
    render(<Activite />);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('tab', { name: /^Missions/ }));
    expect(within(await screen.findByRole('region', { name: /^Fiche de/ })).getByText('à renseigner')).toBeTruthy();
  });
});

/* Les clients et leurs délais vivent sous Factures depuis le lot 51 : le délai
   réel d'un client est une question de facturation. */
describe('délais de paiement', () => {
  it('affiche le délai médian et l’encours par client', async () => {
    semer({
      recettes: [
        recette({ id: 'r1', emiseLe: dateISO('2026-01-01'), encaisseeLe: dateISO('2026-02-01') }),
        recette({ id: 'r2', emiseLe: dateISO('2026-03-01'), encaisseeLe: dateISO('2026-04-01') }),
        recette({ id: 'r3', montant: euros(5000), emiseLe: dateISO('2026-04-01'), encaisseeLe: null })
      ]
    });
    render(<Factures />);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('tab', { name: /^Clients/ }));
    // L'onglet est chargé à la demande, et ouvre sur l'année (lot 141) : la fiche se choisit.
    await utilisateur.click(await screen.findByRole('button', { name: /en retard de/ }));
    await screen.findByRole('heading', { name: /Ses paiements/ });

    expect(screen.getByText('31 jours')).toBeTruthy();
    expect(screen.getAllByText('5 000 €').length).toBeGreaterThan(0);
    // Jugé à l'échéance depuis le lot 96, et non plus au délai habituel.
    expect(screen.getAllByText(/en retard de/).length).toBeGreaterThan(0);
  });

  // Accuser un client sans référence serait pire que se taire.
  it('ne mesure rien quand aucune facture n’a été réglée', async () => {
    semer({ recettes: [recette({ encaisseeLe: null })] });
    render(<Factures />);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('tab', { name: /^Clients/ }));
    await utilisateur.click(await screen.findByRole('button', { name: /attendus|en retard|Pas de fiche/ }));
    await screen.findByRole('heading', { name: /Ses paiements/ });

    expect(screen.getByText(/pas encore mesurable$/)).toBeTruthy();
    expect(screen.queryByText(/plus que d’habitude/)).toBeNull();
  });
});

/**
 * La dépendance client.
 *
 * Perdre un client qui pèse 60 % du chiffre d'affaires ne se rattrape pas en
 * un trimestre. C'est une des rares choses qu'une application de comptabilité
 * peut voir venir — à condition de la mesurer et de la montrer.
 */
describe('la dépendance client, dans l’Analyse', () => {
  it('mesure le poids de chaque client dans l’année', async () => {
    semer({
      recettes: [
        recette({ id: 'r1', clientNom: 'Client A', montant: euros(7500), encaisseeLe: dateISO('2026-03-10') }),
        recette({ id: 'r2', clientNom: 'Client B', montant: euros(2500), encaisseeLe: dateISO('2026-04-10') })
      ]
    });
    render(<Activite />, analyse());

    const c = await carteDuVolet(CLIENTS, 'CA encaissé par client');
    expect(within(c).getByText('Client A')).toBeTruthy();
    expect(within(c).getByText('75 %')).toBeTruthy();
    expect(within(c).getByText('25 %')).toBeTruthy();
  });

  /**
   * Sur l'année, pas sur le mois. Un client peut ne rien régler en août sans
   * que la dépendance ait bougé — mesurée sur un seul mois, la concentration
   * sauterait d'un client à l'autre au gré des règlements.
   */
  it('compte les encaissements de toute l’année, pas du seul mois affiché', async () => {
    semer({
      recettes: [
        recette({ id: 'r1', clientNom: 'Client A', montant: euros(5000), encaisseeLe: dateISO('2026-01-15') })
      ]
    });
    render(<Activite />, analyse());
    const c = await carteDuVolet(CLIENTS, 'CA encaissé par client');
    expect(within(c).getByText('Client A')).toBeTruthy();
    expect(within(c).getByText('100 %')).toBeTruthy();
  });

  // Sans encaissement, la mesure n'existe pas : afficher « 0 % » pour un
  // client suggérerait qu'il en a un.
  it('dit que la dépendance ne se mesure pas encore', async () => {
    semer({ recettes: [] });
    render(<Activite />, analyse());
    expect(within(await carteDuVolet(CLIENTS, 'CA encaissé par client')).getByText(/ne se mesure pas/)).toBeTruthy();
  });
});

/**
 * LA PRÉVISION DE REVENU — LE PREMIER MAILLON DE LA CHAÎNE.
 *
 * Une mission doit se décliner en prévision de revenu, planning, facture du
 * mois et CRA. Le planning et le CRA existaient ; la prévision non : le tarif
 * journalier et le rythme étaient là, et rien n'en tirait ce qu'ils annoncent.
 */
describe('prévision de revenu du mois', () => {
  const avecRythme = () => mission({
    tjm: euros(400),
    entites: [entite({
      rythmes: [{
        du: dateISO('2026-01-01'), au: dateISO('2026-12-31'), tjm: euros(400),
        parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }
      }]
    })]
  });


  it('chiffre ce que le mois devrait rapporter', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />, analyse());
    // Juillet 2026 : 22 jours ouvrables à 400 € = 8 800 €.
    const ligne = await screen.findByRole('button', { name: /^Juillet, au planning/ }, { timeout: 3000 });
    expect(ligne.textContent).toMatch(/8\s*800/u);
  });

  /**
   * LE POINT QUI COMPTE. Prévu et retenu côte à côte : sans les deux, la
   * question « est-ce que je tiens ce que j'avais prévu ? » disparaît.
   */
  it('montre le retenu en face du prévu, mission par mission', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />, analyse());
    await userEvent.click(await screen.findByRole('button', { name: /^Juillet, au planning/ }, { timeout: 3000 }));
    const v = await screen.findByRole('dialog', { name: 'CA du mois, prévu' }, { timeout: 3000 });
    // 22 jours retenus sur 22 prévus : aucun ajustement n'a été posé.
    expect(within(v).getByText('22 / 22 j')).toBeTruthy();
    expect(v.textContent).toMatch(/prévus\s·\s8\s800\s€ retenus/u);
  });

  // Sans rythme, aucune journée n'est prévue : le volet le dit, sans tableau vide.
  it('le dit, sans rythme saisi', async () => {
    semer({ missions: [mission()] });
    render(<Activite />, analyse());
    await userEvent.click(await screen.findByRole('button', { name: /^Juillet, au planning/ }, { timeout: 3000 }));
    const v = await screen.findByRole('dialog', { name: 'CA du mois, prévu' }, { timeout: 3000 });
    expect(v.textContent).toMatch(/Aucune mission au planning en juillet/u);
  });
});

/**
 * « QUELLE MISSION ME RAPPORTE QUOI ET ME PREND COMBIEN DE CHARGE DE TEMPS »
 *
 * Personne ne l'avait jamais mise en face d'elle-même : l'ancienne
 * application avait le rapport et la charge dans deux écrans jamais croisés,
 * la maquette les jours par client sans le chiffre d'affaires en face.
 */
describe('rapport et charge par mission', () => {
  const rythme = (du: string, au: string, tjm: number) => ({
    du: dateISO(du), au: dateISO(au),
    parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 },
    tjm: euros(tjm)
  });

  const missionA = mission({
    id: 'a', description: 'Studio Lumen', clientNom: 'Studio Lumen',
    tjm: euros(800), debut: dateISO('2026-01-01'), fin: dateISO('2026-01-31'),
    entites: [entite({
      id: 'a-co', nom: 'Studio Lumen',
      rythmes: [rythme('2026-01-01', '2026-01-31', 800)]
    })]
  });

  const missionB = mission({
    id: 'b', description: 'Atelier Novak', clientNom: 'Atelier Novak',
    tjm: euros(400), debut: dateISO('2026-02-01'), fin: dateISO('2026-06-30'),
    entites: [entite({
      id: 'b-co', nom: 'Atelier Novak',
      rythmes: [rythme('2026-02-01', '2026-06-30', 400)]
    })]
  });

  /**
   * LE POINT QUI COMPTE. On compare des RATIOS et non des proportions : une
   * mission qui pèse peu dans le chiffre d'affaires en consommant beaucoup de
   * temps est un problème que sa part ne montre pas. Le tri met la réponse en
   * première ligne.
   */
  it('trie les missions du meilleur euro-jour au moins bon', async () => {
    semer({ missions: [missionB, missionA] });
    render(<Activite />, analyse());

    const lignes = within(await carteDuVolet(CLIENTS, 'Rentabilité par mission')).getAllByRole('row').filter(
      (l) => l.textContent?.includes('Studio Lumen') || l.textContent?.includes('Atelier Novak')
    );
    expect(lignes[0]?.textContent).toContain('Studio Lumen');
    expect(lignes[1]?.textContent).toContain('Atelier Novak');
  });

  /**
   * Les deux moitiés de la question, côte à côte : le rapport et la charge.
   * L'en-tête dit « Par jour », comme la maquette v2 — « € / jour » était le
   * mot de l'ancienne carte ; la colonne est la même.
   */
  it('met la part du temps en face de l’euro-jour', async () => {
    semer({ missions: [missionA, missionB] });
    render(<Activite />, analyse());

    const table = within(await carteDuVolet(CLIENTS, 'Rentabilité par mission')).getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Par jour' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Part du temps' })).toBeTruthy();
    expect(within(table).getByText('800 €')).toBeTruthy();
  });

  /*
   * Le tableau compte le planning de l'exercice, mois à venir compris :
   * « Réalisé » sur ces jours-là contredisait les jours faits de l'onglet
   * Missions, le même jour, pour la même mission. Le libellé dit sa base.
   */
  it('dit que la rentabilité se lit au planning de la période, mois à venir compris', async () => {
    semer({ missions: [missionA, missionB] });
    render(<Activite />, analyse());
    const c = await carteDuVolet(CLIENTS, 'Rentabilité par mission');
    expect(within(c).getByRole('columnheader', { name: 'Au planning' })).toBeTruthy();
    expect(within(c).queryByRole('columnheader', { name: 'Réalisé' })).toBeNull();
    expect(c.textContent).toMatch(/au planning, 2026, mois à venir compris/u);
  });

  /** Sans mission planifiée, la carte ne s'invente pas un tableau vide. */
  it('ne montre rien sans mission planifiée', async () => {
    semer({ missions: [] });
    render(<Activite />, analyse());
    const c = await carteDuVolet(CLIENTS, 'Rentabilité par mission');
    expect(within(c).queryByRole('table')).toBeNull();
    expect(within(c).getByText(/Aucune journée au planning/)).toBeTruthy();
  });

  /**
   * Les montants du tableau portent `data-montant` : un euro-jour dit le tarif
   * réel, et il restait lisible sur un écran partagé.
   */
  it('rend les montants masquables', async () => {
    semer({ missions: [missionA] });
    render(<Activite />, analyse());

    const table = within(await carteDuVolet(CLIENTS, 'Rentabilité par mission')).getByRole('table');
    expect(within(table).getByText('800 €').closest('[data-montant]')).toBeTruthy();
  });
});



/* ─────────────────────────────────────────────────────────────────────────
   Le mois partagé par les écrans est celui de la grille
   ───────────────────────────────────────────────────────────────────────── */

/**
 * L'ONGLET VIT DANS L'ADRESSE.
 *
 * L'action rapide « Télécharger le CRA » et la carte « Ce que le mois a
 * produit » doivent pouvoir DÉSIGNER l'onglet où elles mènent. Un état local
 * rouvrait toujours le planning.
 */
describe('Activité — les onglets suivent l’adresse', () => {
  it('porte les quatre onglets de la maquette, sans les factures ni les clients', () => {
    render(<Activite />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent?.replace(/\s*\d+$/u, '')))
      .toEqual(['Planning', 'Missions', 'Compte rendu', 'Analyse']);
  });

  it('écrit l’onglet choisi dans l’adresse', async () => {
    window.location.hash = '#/activite';
    render(<Activite />);
    await userEvent.click(screen.getByRole('tab', { name: /Analyse/ }));
    expect(window.location.hash).toBe('#/activite/analyse');
    await userEvent.click(screen.getByRole('tab', { name: /Planning/ }));
    expect(window.location.hash).toBe('#/activite');
  });

  /*
   * « Télécharger le CRA » ouvre l'onglet ET le document. À l'ordinateur, il est
   * à côté de la liste ; au téléphone il prend la page, et le clic sur l'onglet,
   * lui, montre la liste (`Activite.compteRendu.test`).
   */
  it('ouvre le document du mois visé depuis son adresse, puis rend celle de l’onglet', async () => {
    semer({ missions: [mission({ entites: [entite({ ajustements: { '2026-04-07': { quotite: 1 }, '2026-06-08': { quotite: 1 } } })] })] });
    window.location.hash = '#/activite/compte-rendu-2026-04';
    render(<Activite />);
    expect(screen.getByRole('tab', { name: /Compte rendu/ }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('heading', { name: 'Avril 2026' })).toBeTruthy();
    expect(window.location.hash).toBe('#/activite/compte-rendu');
  });

  it('suit le lien depuis l’écran lui-même', async () => {
    render(<Activite />);
    await act(async () => {
      window.location.hash = '#/activite/compte-rendu';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('heading', { name: 'Comptes rendus' })).toBeTruthy();
  });

  /**
   * `nouvelle-mission` est un GESTE, pas un onglet : il ouvre le formulaire,
   * puis l'adresse redevient celle de l'onglet — un rechargement ne doit pas
   * rouvrir un formulaire qu'on a fermé.
   */
  it('ouvre le formulaire de mission sur « nouvelle-mission », puis rend l’adresse de l’onglet', async () => {
    window.location.hash = '#/activite/nouvelle-mission';
    render(<Activite />);
    expect(await screen.findByRole('dialog', { name: 'Nouvelle mission' })).toBeTruthy();
    expect(window.location.hash).toBe('#/activite/missions');
  });

  /*
   * « Voir le planning de mars 2026 », depuis une facture qui s'écarte du
   * planning : on vient vérifier CE mois. Déposé sur la semaine en cours, on
   * le chercherait à coups de flèches — et l'on corrigerait peut-être la
   * mauvaise semaine. Une adresse saisie à la main qui ne vise aucun mois ne
   * déplace rien.
   */
  it('ouvre le planning sur le mois visé, en vue mois, puis rend l’adresse de l’onglet', async () => {
    window.location.hash = '#/activite/planning-2026-03';
    render(<Activite />);
    expect(screen.getByRole('status', { name: 'Période affichée' }).textContent).toBe('Mars 2026');
    expect(screen.getByRole('button', { name: /Mois$/ }).getAttribute('aria-pressed')).toBe('true');
    await vi.waitFor(() => expect(window.location.hash).toBe('#/activite'));
  });

  /* Le mois visé est celui de l'application, que les autres écrans lisent aussi. */
  it('déplace le mois de l’application quand c’est lui que l’écran lit', async () => {
    window.location.hash = '#/activite/planning-2026-03';
    const onMois = vi.fn();
    render(<Activite mois={mois('2026-07')} onMois={onMois} />);
    await vi.waitFor(() => expect(onMois).toHaveBeenCalledWith('2026-03'));
  });

  /*
   * Lot 74 : la carte de clôture du Pilote, du 1ᵉʳ au 5, vise le mois qui
   * vient de finir. L'onglet ouvrait sur le mois en cours : on aurait clôturé
   * décembre en croyant finir novembre.
   */
  it('descend à « Pour boucler le mois » du mois visé, puis rend l’adresse de l’onglet', async () => {
    window.location.hash = '#/activite/cloture-2026-11';
    render(<Activite />);
    expect(screen.getByRole('status', { name: 'Période affichée' }).textContent).toBe('Novembre 2026');
    const titre = await screen.findByRole('heading', { name: /^Pour boucler le mois/u });
    await vi.waitFor(() => expect(document.activeElement).toBe(titre));
    expect(window.location.hash).toBe('#/activite');
    cleanup();

    // Le mois visé est celui de l'application.
    window.location.hash = '#/activite/cloture-2026-11';
    const onMois = vi.fn();
    render(<Activite mois={mois('2026-12')} onMois={onMois} />);
    await vi.waitFor(() => expect(onMois).toHaveBeenCalledWith('2026-11'));
  });

  it('ignore une adresse de planning qui ne vise aucun mois', async () => {
    window.location.hash = '#/activite/planning-2026-13';
    render(<Activite />);
    expect(screen.getByRole('status', { name: 'Période affichée' }).textContent).toBe('Juillet 2026');
    await vi.waitFor(() => expect(window.location.hash).toBe('#/activite'));
  });

  /*
   * « + Nouveau › Congés » (décision 37) : on vient poser des congés, chaque jour
   * touché en pose un, sans passer par le panneau. « Terminer » rend la grille.
   */
  it('prépare la pose des congés sur « conges », et descend au calendrier', async () => {
    window.location.hash = '#/activite/conges';
    render(<Activite />);
    const carte = document.getElementById('carte-planning');
    await vi.waitFor(() => expect(document.activeElement).toBe(carte));
    expect(window.location.hash).toBe('#/activite');
    await userEvent.click(screen.getByRole('button', { name: /^Lundi 20 juillet|^lundi 20 juillet/u }));
    expect(useFaits.getState().faits.conges).toEqual([{ date: '2026-07-20', quotite: 1 }]);
    await userEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    await userEvent.click(screen.getByRole('button', { name: /^lundi 27 juillet/iu }));
    expect(useFaits.getState().faits.conges).toHaveLength(1);
    expect(await screen.findByRole('region', { name: 'Jours choisis' })).toBeTruthy();
  });
});
