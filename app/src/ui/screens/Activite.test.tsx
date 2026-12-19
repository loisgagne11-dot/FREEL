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
  window.location.hash = '#/activite/analyse';
  return {};
}

/**
 * Une carte de l'Analyse, une fois arrivée : l'onglet et ses cartes viennent
 * chacun dans leur morceau (lot 50), on attend leur titre avant de lire. Les
 * requêtes portent sur la carte, pas sur l'écran — le bénéfice, la journée
 * facturée et les missions ont chacun leurs montants et leur tableau.
 */
async function carte(titre: string | RegExp): Promise<HTMLElement> {
  const h = await screen.findByRole('heading', { name: titre }, { timeout: 3000 });
  return h.closest('section') as HTMLElement;
}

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

/**
 * Des ajustements écrits par leur seule quotité.
 *
 * Depuis le schéma 14, un ajustement porte aussi un créneau et un lieu. Aucun
 * des tests d'ici ne les regarde : les écrire à chaque ligne laisserait croire
 * qu'ils pèsent sur ce qu'on mesure.
 */
const poses = (quotites: Record<string, number>) =>
  Object.fromEntries(Object.entries(quotites).map(([d, quotite]) => [d, { quotite }]));

/**
 * Le geste courant du plan de charge, depuis que le clic ouvre un éditeur.
 *
 * Il en faut UN, partagé : ces trois étapes — cliquer la moitié, choisir le
 * type, enregistrer — se répètent dans une douzaine de tests, et trois d'entre
 * eux écrits à la main finiraient par ne plus décrire le même geste.
 */
async function editer(
  utilisateur: ReturnType<typeof userEvent.setup>,
  nomDeLaMoitie: RegExp,
  { type, portee, qui }: {
    readonly type?: 'Travail' | 'Congé' | 'Libre';
    readonly portee?: 'Matin' | 'Après-midi' | 'Journée';
    readonly qui?: string;
  } = {}
): Promise<void> {
  // `getAllBy…[0]` : sur la semaine, quatorze moitiés portent « libre ». Les
  // tests qui visent une journée précise passent une expression qui la nomme ;
  // ceux à qui n'importe quelle moitié libre convient prennent la première.
  await utilisateur.click(screen.getAllByRole('button', { name: nomDeLaMoitie })[0]!);
  // L'éditeur arrive à la demande (premier clic sur la grille) : on l'attend.
  await screen.findByRole('button', { name: 'Enregistrer' });
  if (portee !== undefined) {
    await utilisateur.click(screen.getByRole('button', { name: portee }));
  }
  if (type !== undefined) await utilisateur.click(screen.getByRole('button', { name: type }));
  if (qui !== undefined) await utilisateur.click(screen.getByRole('button', { name: qui }));
  await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer' }));
}

const recette = (m: Partial<Faits['recettes'][number]> = {}) => ({
  id: 'rec-1', clientNom: 'ClientA', libelle: 'Facture', montant: euros(4000),
  emiseLe: dateISO('2026-07-10'), encaisseeLe: null,
  modeReglement: null, numero: '2026-001', ...m
});

describe('plan de charge', () => {
  /**
   * L'ancienne application divisait par 20, une constante : un mois de mai à
   * 19 jours ouvrés donnait 95 % à qui avait travaillé tous les jours.
   *
   * Le nombre a quitté sa tuile d'en-tête pour la carte des congés — c'est là
   * qu'il se lit, à côté des fériés et des congés qui le composent. Ce que ce
   * test tient n'a pas changé : le dénominateur est celui du mois RÉEL.
   */
  it('affiche les jours ouvrables réels du mois', () => {
    render(<Activite />);
    // Juillet 2026 : 23 jours de semaine, moins le 14 juillet (mardi). Le
    // dénominateur se lit sous la jauge d'occupation, avec le férié qui
    // l'explique — la carte des congés qui les portait a été retirée.
    expect(screen.getByText(/\/ 22\s?j ouvrés/u)).toBeTruthy();
    expect(screen.getByText('Jours fériés du mois').nextSibling?.textContent).toBe('1');
  });

  /**
   * LE LIBELLÉ SUIT LA SOURCE, ET C'EST TOUT L'OBJET DE CE TEST.
   *
   * Sans rythme saisi, les journées se déduisent d'un montant divisé par un
   * tarif : ce sont des ÉQUIVALENT-JOURS, une estimation. Les annoncer comme
   * des jours travaillés ferait passer une déduction pour une mesure.
   *
   * Le chiffre a quitté sa tuile pour le repère de l'en-tête — un seul endroit
   * au lieu de trois cartes qu'il fallait dépasser pour atteindre la grille.
   */
  it('convertit les recettes du mois en équivalent-jours', () => {
    semer({ missions: [mission()], recettes: [recette()] });
    render(<Activite />);
    // 4 000 € à 400 € par jour → 10 jours, annoncés comme une estimation.
    const repere = screen.getByText(/équivalent-jours/);
    expect(repere.textContent).toMatch(/10\s?j/u);
  });

  /**
   * L'OCCUPATION A QUITTÉ LES TUILES POUR « LE MOIS EN CHIFFRES ».
   *
   * Elle s'affichait aux deux endroits, et les deux ne calculaient pas la même
   * chose. Le panneau la garde parce qu'il a la place d'écrire son
   * dénominateur — sans lui, « 45 % » ne se compare pas d'un mois à l'autre.
   * Le RAPPORT lui-même, lui, ne change pas : c'est ce que ce test tient.
   */
  it('rapporte les jours facturés aux jours ouvrables', () => {
    semer({ missions: [mission()], recettes: [recette()] });
    render(<Activite />);
    // 10 / 22 ≈ 45 %.
    expect(screen.getByText(/^Occupation en /u).parentElement?.textContent).toMatch(/45\s?%/u);
    expect(screen.getByText(/10 \/ 22\s?j ouvrés/u)).toBeTruthy();
  });

  /*
   * LE MOIS EN COURS SE DIT EN DEUX TEMPS (lot 75, audit du 19/12).
   *
   * « 15,5 j travaillés » le 15 décembre comptait comme faites les journées à
   * venir du planning. Le mois en cours dit ce que porte le planning ET ce qui
   * en est fait, jusqu'à aujourd'hui compris — la règle des « faits » de
   * « Ton année » ; un mois passé est travaillé, un mois à venir n'est qu'au
   * planning.
   */
  it('dit « au planning, dont … faits » pour le mois en cours, « travaillés » pour un mois passé', () => {
    semer({ missions: [mission({ entites: [entite({ ajustements: poses({
      '2026-06-10': 1, '2026-07-06': 1, '2026-07-15': 0.5, '2026-07-20': 1, '2026-08-03': 1
    }) })] })] });
    // Le repère de l'en-tête : le paragraphe qui suit le titre de la page.
    const repere = () => (screen.getByRole('heading', { level: 1 }).parentElement?.parentElement
      ?.querySelector('p:has(strong)')?.textContent ?? '').replace(/\s+/gu, ' ');
    render(<Activite />);
    expect(repere()).toMatch(/^2,5 j au planning, dont 1,5 faits/u);
    cleanup();

    render(<Activite mois={mois('2026-06')} onMois={() => {}} />);
    expect(repere()).toMatch(/^1 j travaillés/u);
    cleanup();

    render(<Activite mois={mois('2026-08')} onMois={() => {}} />);
    expect(repere()).toMatch(/^1 j au planning(?!, dont)/u);
  });

  /*
   * Le sous-titre ORIENTE (lot 75, audit du 19/12) : à quoi sert la page. La
   * règle de l'occupation qu'il énonçait n'est pas perdue — elle est dans la
   * bulle des Congés, là où on la cherche.
   */
  it('oriente par son sous-titre, et garde la règle de l’occupation dans la bulle des Congés', () => {
    render(<Activite />);
    const titre = screen.getByRole('heading', { level: 1 });
    expect(titre.nextElementSibling?.textContent).toBe('Où tu travailles, jour par jour : tes comptes rendus et tes factures en partent.');
    expect(document.body.textContent).toMatch(/Un jour posé sort du dénominateur/u);
  });

  // Les compter à un tarif supposé fabriquerait de l'occupation.
  it('signale les recettes dont le tarif journalier est inconnu', () => {
    semer({ recettes: [recette()] });
    render(<Activite />);
    expect(screen.getByText(/pas de tarif journalier connu/)).toBeTruthy();
    expect(screen.getByText(/équivalent-jours/).textContent).toMatch(/0\s?j/u);
  });

  it('n’affiche aucune occupation quand aucun jour n’est ouvrable', () => {
    const toutJuillet = Array.from(
      { length: 31 },
      (_, i) => ({ date: dateISO(`2026-07-${String(i + 1).padStart(2, '0')}`), quotite: 1 })
    );
    semer({ conges: toutJuillet });
    render(<Activite />);
    const ligne = screen.getByText(/^Occupation en /u).parentElement;
    expect(ligne?.textContent).toContain('—');
    expect(ligne?.textContent).not.toMatch(/0\s?%/u);
  });
});

/**
 * LE CONGÉ SE POSE SUR LE PLAN DE CHARGE, ET PLUS SUR UNE SECONDE GRILLE.
 *
 * Une carte « Congés du mois » portait son propre calendrier, sous celui du
 * plan de charge : deux trames de trente cases pour le même mois. Elle
 * existait parce que le clic sur le plan de charge ne savait que basculer du
 * travail. Depuis que ce clic ouvre un éditeur à trois réponses — travail,
 * congé, libre — elle ne répondait plus à aucune question que la première ne
 * traitait déjà.
 *
 * Ces tests-là ne mesurent donc plus la grille disparue, mais le geste qui l'a
 * remplacée : c'est le même effet sur les mêmes chiffres, par un autre chemin.
 */
describe('congé posé depuis le plan de charge', () => {
  const ouvrirSemaine = async () => {
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Semaine' }));
    return utilisateur;
  };

  // La modale de l'ancienne version empêchait de voir en même temps les jours
  // posés et leur effet sur l'occupation — la seule question qui se pose. La
  // grille reste dans la page ; seul l'éditeur s'ouvre en panneau.
  it('laisse la grille dans la page', () => {
    render(<Activite />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('group', { name: 'Vue du planning' })).toBeTruthy();
  });

  it('pose un congé sur la journée entière, et le retire', async () => {
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await editer(utilisateur, /13 juil\. 2026, matin/, { portee: 'Journée', type: 'Congé' });
    expect(useFaits.getState().faits.conges).toEqual([
      { date: '2026-07-13', quotite: 1 }
    ]);

    await editer(utilisateur, /13 juil\. 2026, matin/, { portee: 'Journée', type: 'Libre' });
    expect(useFaits.getState().faits.conges).toEqual([]);
  });

  /**
   * LA DEMI-JOURNÉE DE CONGÉ, QUE LA GRILLE DISPARUE NE SAVAIT PAS POSER.
   *
   * Son calendrier basculait la journée entière : une matinée de congé
   * s'arrondissait à un jour, et le solde grossissait de moitié sans que rien
   * ne le dise. C'est ce que l'éditeur rend enfin atteignable.
   */
  it('pose une demi-journée de congé', async () => {
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await editer(utilisateur, /13 juil\. 2026, matin/, { type: 'Congé' });
    expect(useFaits.getState().faits.conges).toEqual([
      { date: '2026-07-13', quotite: 0.5 }
    ]);
  });

  it('fait baisser les jours ouvrables et monter l’occupation', async () => {
    semer({ missions: [mission()], recettes: [recette()] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await editer(utilisateur, /13 juil\. 2026, matin/, { portee: 'Journée', type: 'Congé' });

    // 10 / 21 ≈ 48 %. Le congé sort du DÉNOMINATEUR : le même travail sur
    // moins de jours disponibles fait monter l'occupation, ce qui est le sens
    // de la mesure.
    expect(screen.getByText(/\/ 21\s?j ouvrés/u)).toBeTruthy();
    expect(screen.getByText(/^Occupation en /u).parentElement?.textContent).toMatch(/48\s?%/u);
  });

  /**
   * Un férié et un week-end restent CLIQUABLES — les astreintes et les rendus
   * de nuit existent, et l'ancienne application les déclarait déjà. Ce qui ne
   * doit pas arriver, c'est qu'un congé posé là consomme un jour : il n'en
   * retire aucun du dénominateur, puisqu'il n'y était pas.
   */
  it('ne consomme rien quand le congé tombe un jour férié', async () => {
    semer({ missions: [mission()], recettes: [recette()] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await editer(utilisateur, /14 juil\. 2026, matin/, { portee: 'Journée', type: 'Congé' });
    expect(screen.getByText(/\/ 22\s?j ouvrés/u)).toBeTruthy();
  });

  it('compte les congés de l’année entière, pas seulement du mois affiché', () => {
    semer({ conges: [
      { date: dateISO('2026-02-16'), quotite: 1 },
      { date: dateISO('2026-08-10'), quotite: 1 },
      { date: dateISO('2025-12-24'), quotite: 1 }
    ] });
    render(<Activite />);
    // Le cumul de l'ANNÉE a suivi la carte disparue jusque dans « Le mois en
    // chiffres » : c'est le seul endroit où il se lit, et le mois affiché n'y
    // répond pas.
    expect(screen.getByText('Congés posés dans l’année').nextSibling?.textContent).toBe('2');
  });
});

describe('navigation entre les mois', () => {
  /**
   * L'écran s'ouvre sur la SEMAINE, la maille où l'on corrige — donc les
   * flèches déplacent une semaine. On bascule sur le mois pour les tests qui
   * portent sur la navigation mensuelle : c'est le geste que fait
   * l'utilisateur, et le tester par ce chemin-là le vérifie vraiment.
   */
  const enVueMois = async () => {
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: /Mois/ }));
    return utilisateur;
  };

  // L'ancienne application recalculait tout sur « le mois courant » lu à
  // l'affichage : consulter un mois passé supposait de changer l'horloge.
  it('permet de reculer et d’avancer', async () => {
    render(<Activite />);
    const utilisateur = await enVueMois();

    await utilisateur.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(screen.getByRole('status', { name: 'Période affichée' }).textContent).toBe('juin 2026');

    await utilisateur.click(screen.getByRole('button', { name: 'Mois suivant' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(screen.getByRole('status', { name: 'Période affichée' }).textContent).toBe('août 2026');
  });

  it('franchit correctement le passage à l’année', async () => {
    render(<Activite />);
    const utilisateur = await enVueMois();
    for (let i = 0; i < 6; i++) {
      await utilisateur.click(screen.getByRole('button', { name: 'Mois suivant' }));
    }
    expect(screen.getByRole('status', { name: 'Période affichée' }).textContent).toBe('janvier 2027');
  });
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
    await screen.findByRole('heading', { name: /^Toutes les missions/ });

    // La liste est devenue le tableau du carnet (lot 48) : une ligne par
    // mission, le facturé, l'encaissé, et le reste sous l'encaissé.
    const ligne = within(screen.getByRole('table')).getByRole('button', { name: 'Mission A' }).closest('tr') as HTMLElement;
    // Les montants sont marqués pour le mode confidentialité, donc portés par
    // leur propre élément : on interroge le texte de la cellule entière plutôt
    // qu'un nœud unique.
    const cellule = (libelle: string) => ligne.querySelector(`[data-libelle="${libelle}"]`)?.textContent ?? '';
    expect(cellule('Facturé')).toMatch(/6\s000/u);
    expect(cellule('Encaissé')).toMatch(/4\s000/u);
    expect(cellule('Encaissé')).toMatch(/reste\s*2\s000/u);
  });

  it('signale un TJM absent au lieu d’en supposer un', async () => {
    semer({ missions: [mission({ tjm: euros(0) })] });
    render(<Activite />);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('tab', { name: /^Missions/ }));
    expect(screen.getByText('TJM non renseigné')).toBeTruthy();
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
    // L'onglet est chargé à la demande : attendre son arrivée.
    await screen.findByRole('heading', { name: /Carnet/ });

    expect(screen.getByText('31 j en médiane')).toBeTruthy();
    expect(screen.getByText('5 000 €')).toBeTruthy();
    expect(screen.getByText(/au-delà de son délai habituel/)).toBeTruthy();
  });

  // Accuser un client sans référence serait pire que se taire.
  it('ne mesure rien quand aucune facture n’a été réglée', async () => {
    semer({ recettes: [recette({ encaisseeLe: null })] });
    render(<Factures />);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('tab', { name: /^Clients/ }));
    await screen.findByRole('heading', { name: /Carnet/ });

    expect(screen.getByText('Délai non mesurable')).toBeTruthy();
    expect(screen.queryByText(/au-delà de son délai habituel/)).toBeNull();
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

    const c = await carte('CA encaissé par client');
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
    const c = await carte('CA encaissé par client');
    expect(within(c).getByText('Client A')).toBeTruthy();
    expect(within(c).getByText('100 %')).toBeTruthy();
  });

  // Sans encaissement, la mesure n'existe pas : afficher « 0 % » pour un
  // client suggérerait qu'il en a un.
  it('dit que la dépendance ne se mesure pas encore', async () => {
    semer({ recettes: [] });
    render(<Activite />, analyse());
    expect(within(await carte('CA encaissé par client')).getByText(/ne se mesure pas/)).toBeTruthy();
  });
});

/**
 * La vue semaine.
 *
 * Le rythme remplit le mois d'un coup ; ce qu'on corrige, on le corrige à la
 * semaine, parce que c'est l'horizon dont on se souvient. Une grille de
 * trente-et-un jours oblige à retrouver le bon — et une correction qu'on
 * renonce à faire est un CRA faux.
 */
describe('vue semaine', () => {
  const avecRythme = () => mission({
    entites: [entite({
      rythmes: [{
        du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
        parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 0.5 },
        tjm: euros(400)
      }]
    })]
  });

  const ouvrirSemaine = async () => {
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Semaine' }));
    return utilisateur;
  };

  it('remplit la semaine depuis le rythme, sans rien saisir', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />);
    await ouvrirSemaine();
    // Semaine du 13 juillet 2026 : lundi, mercredi et jeudi pleins, vendredi
    // à mi-temps — le mardi 14 est férié et ne se travaille pas.
    expect(screen.getByText(/3,5/u)).toBeTruthy();
  });

  // En vue semaine, avancer d'un mois ferait sauter quatre semaines : la
  // flèche cesserait de vouloir dire « la suivante ».
  it('fait avancer les flèches d’une semaine, pas d’un mois', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />);
    await ouvrirSemaine();
    expect(screen.getByRole('button', { name: 'Semaine suivante' })).toBeTruthy();
  });

  /**
   * LE CLIC VISE UNE MOITIÉ, ET LA MOITIÉ VISÉE EST CELLE QUI BOUGE.
   *
   * L'écran faisait tourner la JOURNÉE — entière, demie, rien, retour au
   * rythme — et « demie » remplissait toujours le matin : retirer une matinée
   * en gardant l'après-midi était impossible. Le schéma 14 donne la position,
   * et le geste la suit.
   */
  it('retire la moitié cliquée et laisse l’autre', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    const ajustements = () =>
      useFaits.getState().faits.missions[0]?.entites[0]?.ajustements ?? {};

    await editer(utilisateur, /13 juil\. 2026, matin/, { type: 'Libre' });
    expect(ajustements()['2026-07-13']?.quotite).toBe(0.5);
    expect(ajustements()['2026-07-13']?.creneaux).toEqual(['apresMidi']);

    await editer(utilisateur, /13 juil\. 2026, après-midi/, { type: 'Libre' });
    expect(ajustements()['2026-07-13']?.quotite).toBe(0);
    expect(ajustements()['2026-07-13']?.creneaux).toEqual([]);
  });

  /**
   * Revenir exactement à ce que le rythme prévoit EFFACE l'ajustement, au lieu
   * d'en poser un qui dit la même chose. C'est ce que le troisième état du
   * cycle tenait vraiment : sans lui, une correction annulée à la main
   * laisserait derrière elle un ajustement invisible — jusqu'au jour où le
   * rythme change et où cette journée-là ne suit pas.
   */
  it('efface l’ajustement quand la journée retombe sur le rythme', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    const ajustements = () =>
      useFaits.getState().faits.missions[0]?.entites[0]?.ajustements ?? {};

    await editer(utilisateur, /13 juil\. 2026, matin/, { type: 'Libre' });
    expect(ajustements()).toHaveProperty('2026-07-13');
    // Redonner la matinée au même client remet la journée sur le rythme :
    // l'ajustement doit DISPARAÎTRE, pas dire la même chose que le rythme.
    await editer(utilisateur, /13 juil\. 2026, matin/, { type: 'Travail' });
    expect(ajustements()).not.toHaveProperty('2026-07-13');
  });

  it('revient au calendrier mensuel', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();
    await utilisateur.click(screen.getByRole('button', { name: 'Mois' }));
    expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeTruthy();
  });
});

/**
 * Le compte rendu d'activité — le livrable de fin de mois.
 *
 * Rien ne s'y saisit : il découle du rythme et des ajustements. Le saisir une
 * seconde fois serait l'occasion de le saisir autrement, et un CRA qui
 * contredit le planning ne prouve rien.
 */
describe('compte rendu d’activité', () => {
  const avecRythmeCra = () => mission({
    tjm: euros(400),
    entites: [entite({
      rythmes: [{
        du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
        parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 0.5 },
        tjm: euros(400)
      }]
    })]
  });

  it('se remplit tout seul depuis le rythme', () => {
    semer({ missions: [avecRythmeCra()] });
    render(<Activite />);
    // Juillet 2026 : lundis à jeudis pleins, vendredis à mi-temps, moins le
    // 14 juillet férié. Le décompte se lit sur la carte, sans rien saisir.
    const carte = screen.getByRole('region', { name: /Ce que le mois a produit/ });
    expect(carte.textContent).toMatch(/jours? sur juillet/);
    expect(carte.textContent).toMatch(/19,5/u);
  });

  /*
   * LE DOCUMENT NE SE DESSINE PLUS ICI.
   *
   * Cette carte imprimait son propre CRA, à côté de celui que le générateur
   * d'Outils produit. Deux rendus du même papier finissent par ne plus dire la
   * même chose, et l'utilisateur ne sait plus lequel il vient d'envoyer. La
   * carte mène donc au générateur au lieu d'imprimer.
   */
  it('mène au générateur plutôt que d’imprimer un second document', () => {
    semer({ missions: [avecRythmeCra()] });
    render(<Activite />);
    expect(screen.queryByRole('button', { name: /Imprimer/ })).toBeNull();
    const lien = screen.getByRole('link', { name: /Générer le compte-rendu/ });
    expect(lien.getAttribute('href')).toBe('#/activite/compte-rendu');
  });

  /*
   * La valorisation au tarif journalier reste — pour l'utilisateur, sur SON
   * écran. Elle ne figure sur aucun document remis au client : un CRA qui
   * porte un prix se renégocie au lieu de se signer.
   */
  it('garde la valorisation du mois, qui ne part pas chez le client', () => {
    semer({ missions: [avecRythmeCra()] });
    render(<Activite />);
    const carte = screen.getByRole('region', { name: /Ce que le mois a produit/ });
    expect(carte.textContent).toMatch(/€/);
    expect(carte.textContent).toMatch(/le CRA ne porte aucun montant/);
  });

  /**
   * Un CRA vide n'est pas un livrable, c'est un document qu'on envoie par
   * erreur. Sans jour travaillé, l'écran le dit et n'offre pas d'en générer un.
   */
  it('n’offre pas de générer un mois sans activité', () => {
    semer({ missions: [mission()] }); // sans rythme
    render(<Activite />);
    expect(screen.queryByRole('link', { name: /Générer le compte-rendu/ })).toBeNull();
    expect(screen.getByText(/Aucun jour travaillé/)).toBeTruthy();
  });

  // Le CRA découle du planning : une journée effacée là-bas disparaît ici.
  it('suit les ajustements posés au planning', () => {
    const sansRien = mission({
      tjm: euros(400),
      entites: [entite({
        rythmes: [{
          du: dateISO('2026-07-01'), au: dateISO('2026-07-31'),
          parJour: { lun: 1 }, tjm: euros(400)
        }],
        ajustements: poses({
          '2026-07-06': 0, '2026-07-13': 0, '2026-07-20': 0, '2026-07-27': 0
        })
      })]
    });
    semer({ missions: [sansRien] });
    render(<Activite />);
    expect(screen.getByText(/Aucun jour travaillé/)).toBeTruthy();
  });
});

/**
 * UN CRÉNEAU VIDE NE DIT PAS À QUI LA JOURNÉE APPARTIENT.
 *
 * La première version en choisissait une en silence — la première mission
 * active. C'est ce que cette application refuse partout ailleurs : l'écran
 * propose, l'utilisateur tranche. Une journée rattachée au mauvais client
 * fausse DEUX comptes rendus d'un coup — celui qui la reçoit à tort, et celui
 * à qui elle manque — et rien ne le signale.
 */
describe('journée déclarée sur un créneau vide', () => {
  const ouvrirSemaine = async () => {
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Semaine' }));
    return utilisateur;
  };

  const deuxMissions = () => [
    mission({ id: 'mis-1', description: 'Mission A', entites: [entite({ id: 'a1' })] }),
    mission({ id: 'mis-2', description: 'Mission B', entites: [entite({ id: 'b1' })] })
  ];

  /**
   * LE CLIENT SE CHOISIT, IL NE SE DEVINE PAS.
   *
   * Une version en prenait un en silence — la première mission active. Une
   * journée rattachée au mauvais client fausse DEUX comptes rendus d'un coup :
   * celui qui la reçoit à tort et celui à qui elle manque, et rien ne le dit.
   */
  it('propose les missions en cours, et n’en pose aucune d’office', async () => {
    semer({ missions: deuxMissions() });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await utilisateur.click(screen.getAllByRole('button', { name: /, libre$/ })[0]!);

    expect(screen.getByRole('button', { name: 'Mission A' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mission B' })).toBeTruthy();
    // Rien n'a été posé tant qu'on n'a pas enregistré : ouvrir l'éditeur par
    // erreur ne doit coûter qu'une fermeture.
    expect(useFaits.getState().faits.missions.flatMap((m) => m.entites)
      .every((e) => Object.keys(e.ajustements).length === 0)).toBe(true);
  });

  it('pose la journée sur la mission choisie, et sur elle seule', async () => {
    semer({ missions: deuxMissions() });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await editer(utilisateur, /, libre$/, { type: 'Travail', qui: 'Mission B' });

    const missions = useFaits.getState().faits.missions;
    expect(Object.keys(missions[0]?.entites[0]?.ajustements ?? {})).toHaveLength(0);
    expect(Object.keys(missions[1]?.entites[0]?.ajustements ?? {})).toHaveLength(1);
  });

  /**
   * LE GESTE QUI CORRIGE UNE JOURNÉE ET DEMIE, ET C'EST LE POINT DUR DU LOT.
   *
   * Deux rythmes qui prévoient tous deux le lundi donnent 1,5 journée sur un
   * seul lundi : l'occupation passe au-dessus de 100 % et le CRA facturerait
   * du temps qui n'a pas existé. Le clic-bascule d'avant ne pouvait
   * qu'AJOUTER une moitié, jamais la retirer à quelqu'un d'autre.
   *
   * Attribuer la matinée à B la retire donc à A. C'est la seule façon de
   * défaire le doublon depuis l'écran.
   */
  it('retire la moitié à celui qui la tenait quand on l’attribue à un autre', async () => {
    const rythmeLundi = (id: string) => entite({
      id,
      rythmes: [{
        du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
        parJour: { lun: 1 }, tjm: euros(400)
      }]
    });
    semer({ missions: [
      mission({ id: 'mis-1', description: 'Mission A', entites: [rythmeLundi('a1')] }),
      mission({ id: 'mis-2', description: 'Mission B', entites: [rythmeLundi('b1')] })
    ] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await editer(utilisateur, /13 juil\. 2026, matin/, { type: 'Travail', qui: 'Mission B' });

    const missions = useFaits.getState().faits.missions;
    // A rend la matinée et garde son après-midi ; B la prend et garde la
    // sienne. Le lundi vaut de nouveau une journée, pas deux.
    expect(missions[0]?.entites[0]?.ajustements['2026-07-13']?.creneaux)
      .toEqual(['apresMidi']);
    expect(missions[1]?.entites[0]?.ajustements['2026-07-13']).toBeUndefined();
  });

  /**
   * UNE MISSION TERMINÉE NE SE FAIT PAS VOLER SES JOURNÉES.
   *
   * La liste n'offrait que les missions ACTIVES. L'éditeur s'ouvrant
   * pré-rempli sur l'occupant de la moitié cliquée, une mission terminée n'y
   * figurant pas, le pré-remplissage retombait sur la première mission active :
   * ouvrir une journée d'une mission finie et enregistrer sans rien toucher la
   * transférait en silence. Deux comptes rendus faussés d'un coup, et le geste
   * avait l'air d'être resté sans effet.
   */
  it('garde la journée sur la mission terminée qui la tient déjà', async () => {
    // Deux jours DISTINCTS : la mission finie tient le lundi, l'active le
    // mardi. Sans cela le lundi serait surengagé, et enregistrer le
    // corrigerait — ce qui est le bon comportement, mais pas ce qu'on mesure
    // ici.
    const rythme = (id: string, jour: 'lun' | 'mar') => entite({
      id,
      rythmes: [{
        du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
        parJour: { [jour]: 1 }, tjm: euros(400)
      }]
    });
    semer({ missions: [
      mission({
        id: 'mis-finie', description: 'Mission finie', statut: 'terminee',
        entites: [rythme('f1', 'lun')]
      }),
      mission({ id: 'mis-2', description: 'Mission B', entites: [rythme('b1', 'mar')] })
    ] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    // Ouvrir puis enregistrer sans rien changer ne doit RIEN changer.
    await editer(utilisateur, /13 juil\. 2026, matin/);

    const missions = useFaits.getState().faits.missions;
    expect(Object.keys(missions[0]?.entites[0]?.ajustements ?? {})).toHaveLength(0);
    expect(Object.keys(missions[1]?.entites[0]?.ajustements ?? {})).toHaveLength(0);
    // Et elle reste proposable, puisqu'elle tient la journée.
    await utilisateur.click(
      screen.getAllByRole('button', { name: /13 juil\. 2026, matin/ })[0]!
    );
    expect(screen.getByRole('button', { name: 'Mission finie' })).toBeTruthy();
  });

  /**
   * UN CLIENT ARRÊTÉ NE SE VOIT PLUS PROPOSER LA SUITE (lot 31).
   *
   * L'arrêt borne ses plages au 16 juillet. Le proposer pour le 17 laisserait
   * l'éditeur recréer une correction après l'arrêt : une journée chez un client
   * parti, que le CRA et la facture du mois compteraient.
   */
  describe('client opérationnel arrêté en cours de mission', () => {
    const agence = () => mission({
      id: 'mis-ag', description: 'Mission via agence',
      entites: [
        entite({
          id: 'fa', nom: 'Client final A',
          rythmes: [{ du: dateISO('2026-01-01'), au: dateISO('2026-12-31'), parJour: { mar: 1 }, tjm: euros(400) }]
        }),
        entite({
          id: 'fb', nom: 'Client final B',
          rythmes: [{ du: dateISO('2026-01-01'), au: dateISO('2026-07-16'), parJour: { lun: 1 }, tjm: euros(400) }]
        })
      ]
    });

    it('l’éditeur ne propose plus un client arrêté pour une journée après son arrêt', async () => {
      semer({ missions: [agence()] });
      render(<Activite />);
      const utilisateur = await ouvrirSemaine();

      await utilisateur.click(screen.getAllByRole('button', { name: /17 juil\. 2026, matin/ })[0]!);
      await screen.findByRole('button', { name: 'Enregistrer' });

      expect(screen.getByRole('button', { name: 'Mission via agence — Client final A' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Mission via agence — Client final B' })).toBeNull();
    });

    it('le propose encore pour une journée avant son arrêt', async () => {
      semer({ missions: [agence()] });
      render(<Activite />);
      const utilisateur = await ouvrirSemaine();

      await utilisateur.click(screen.getAllByRole('button', { name: /15 juil\. 2026, matin/ })[0]!);
      await screen.findByRole('button', { name: 'Enregistrer' });

      expect(screen.getByRole('button', { name: 'Mission via agence — Client final B' })).toBeTruthy();
    });
  });

  /** Le lieu ne se pose pas d'office : « 78 % de télétravail » se calcule sur
      les demi-journées DOCUMENTÉES, et un lieu inventé la fausserait. */
  it('n’enregistre aucun lieu tant qu’on n’en choisit pas', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await editer(utilisateur, /, libre$/, { type: 'Travail' });
    const pose = Object.values(
      useFaits.getState().faits.missions[0]?.entites[0]?.ajustements ?? {}
    )[0];
    expect(pose?.lieu).toBeUndefined();
  });

  it('enregistre le lieu quand on le choisit', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await utilisateur.click(screen.getAllByRole('button', { name: /, libre$/ })[0]!);
    await utilisateur.click(screen.getByRole('button', { name: 'Travail' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Sur site' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer' }));

    const pose = Object.values(
      useFaits.getState().faits.missions[0]?.entites[0]?.ajustements ?? {}
    )[0];
    expect(pose?.lieu).toBe('sur_site');
  });
});

/**
 * DÉFAIRE UNE SEMAINE DE CORRECTIONS.
 *
 * `resetReelsToTheorique` de l'ancienne application. Son pendant
 * `fillAllDays` n'a PAS été repris et n'a pas à l'être : ici le planning se
 * remplit déjà tout seul depuis le rythme, c'est le modèle même. Remplir à la
 * main n'aurait de sens que sur un planning vide — et un planning vide se
 * remplit en déclarant un rythme, pas en cliquant trente et une fois.
 *
 * Retirer les corrections, en revanche, reste nécessaire : un rythme changé
 * après coup laisse derrière lui des ajustements devenus faux.
 */
describe('revenir au rythme sur une semaine', () => {
  const avecRythmeSemaine = () => mission({
    entites: [entite({
      rythmes: [{
        du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
        parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 },
        tjm: euros(400)
      }]
    })]
  });

  const ouvrirSemaine = async () => {
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Semaine' }));
    return utilisateur;
  };

  // Un bouton toujours là qui ne fait rien apprend à ne plus le regarder.
  it('ne s’affiche que si la semaine porte une correction', async () => {
    semer({ missions: [avecRythmeSemaine()] });
    render(<Activite />);
    await ouvrirSemaine();

    expect(screen.queryByRole('button', { name: /Revenir au rythme/ })).toBeNull();
  });

  it('efface les corrections de la semaine, et d’elle seule', async () => {
    semer({
      missions: [mission({
        entites: [entite({
          rythmes: [{
            du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
            parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(400)
          }],
          // Deux corrections dans la semaine du 13/07, une hors de cette semaine.
          ajustements: poses({ '2026-07-13': 0, '2026-07-14': 0.5, '2026-06-01': 0 })
        })]
      })]
    });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();

    await utilisateur.click(screen.getByRole('button', { name: /Revenir au rythme/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Revenir au rythme' }));

    const ajustements = useFaits.getState().faits.missions[0]?.entites[0]?.ajustements ?? {};
    expect(ajustements).toEqual({ '2026-06-01': { quotite: 0 } });
  });

  /**
   * « Revenir au rythme » n'est pas « mettre à zéro » : la journée redevient
   * ce que le rythme prévoit. Les confondre rendrait le geste destructeur.
   */
  it('rend les journées au rythme, pas à zéro', async () => {
    semer({
      missions: [mission({
        entites: [entite({
          rythmes: [{
            du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
            parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(400)
          }],
          ajustements: poses({ '2026-07-13': 0 })
        })]
      })]
    });
    render(<Activite />);
    const utilisateur = await ouvrirSemaine();
    await utilisateur.click(screen.getByRole('button', { name: /Revenir au rythme/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Revenir au rythme' }));

    // Le lundi 13 juillet redevient travaillé sur ses DEUX moitiés, comme le
    // rythme le dit. Le remettre à zéro laisserait les deux à « libre ».
    expect(screen.getByRole('button', { name: /13 juil\. 2026, matin, ClientA/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /13 juil\. 2026, après-midi, ClientA/ }))
      .toBeTruthy();
  });
});

/**
 * POSER UNE PLAGE DE CONGÉS — L'ACTION QUI EXISTAIT SANS PORTE D'ENTRÉE.
 *
 * `poserPlageDeConges` vivait dans le magasin depuis le début, testée, et aucun
 * écran ne l'appelait : le calendrier ne posait qu'un jour à la fois. Trois
 * semaines de vacances coûtaient vingt et un clics, et la demi-journée — que le
 * schéma porte depuis la v2 et que le solde compte correctement — était
 * inatteignable.
 *
 * Même famille de défaut que les quatre actions non câblées du 13/08 : une
 * action du magasin est une promesse d'interface.
 */
describe('poser une plage de congés', () => {
  async function saisirPlage(du: string, au: string) {
    const utilisateur = userEvent.setup();
    await utilisateur.type(screen.getByLabelText('Du'), du);
    await utilisateur.type(screen.getByLabelText('Au'), au);
    return utilisateur;
  }

  it('pose une semaine entière d’un seul geste', async () => {
    render(<Activite />);
    // Lundi 6 au vendredi 10 juillet 2026.
    const utilisateur = await saisirPlage('2026-07-06', '2026-07-10');
    await utilisateur.click(screen.getByRole('button', { name: 'Poser ces congés' }));

    expect(useFaits.getState().faits.conges).toHaveLength(5);
  });

  /**
   * LE POINT QUI COMPTE. Un congé posé un dimanche gonflerait le solde et le
   * dénominateur d'occupation sans correspondre à rien.
   */
  it('n’enregistre ni les week-ends ni les fériés', async () => {
    render(<Activite />);
    // Du lundi 13 au vendredi 17 juillet : le 14 est férié, les 18-19 hors plage.
    const utilisateur = await saisirPlage('2026-07-13', '2026-07-17');
    await utilisateur.click(screen.getByRole('button', { name: 'Poser ces congés' }));

    const dates = useFaits.getState().faits.conges.map((c) => c.date);
    expect(dates).not.toContain('2026-07-14');
    expect(dates).toHaveLength(4);
  });

  /**
   * Le compte est annoncé AVANT le geste : découvrir après coup qu'on a posé
   * six jours de plus que voulu oblige à défaire à la main ce qu'on croyait
   * avoir fait d'un coup.
   */
  it('annonce le nombre de jours retenus avant de les poser', async () => {
    render(<Activite />);
    await saisirPlage('2026-07-06', '2026-07-19');
    // Deux semaines calendaires : dix jours de semaine, moins le 14 juillet
    // qui tombe un mardi. Neuf, pas dix — c'est exactement la soustraction
    // qu'on ne fait pas de tête en posant ses vacances.
    expect(screen.getByText(/9 jours ouvrés/)).toBeTruthy();
  });

  // La demi-journée existe au schéma et dans le solde ; elle n'avait aucune
  // commande.
  it('sait poser des demi-journées', async () => {
    render(<Activite />);
    const utilisateur = await saisirPlage('2026-07-06', '2026-07-07');
    await utilisateur.click(screen.getByLabelText('Demi-journées'));
    await utilisateur.click(screen.getByRole('button', { name: 'Poser ces congés' }));

    expect(useFaits.getState().faits.conges.every((c) => c.quotite === 0.5)).toBe(true);
  });

  // Décision 35, panneau 4 : un congé posé sur une journée travaillée ne
  // s'enregistre pas en silence — la plage demande, puis retire le travail.
  it('demande avant de poser un congé sur un jour travaillé, puis retire la journée', async () => {
    semer({ missions: [mission({ entites: [entite({ ajustements: poses({ '2026-07-07': 1 }) })] })] });
    render(<Activite />);
    const utilisateur = await saisirPlage('2026-07-06', '2026-07-07');
    await utilisateur.click(screen.getByRole('button', { name: 'Poser ces congés' }));
    expect(useFaits.getState().faits.conges).toHaveLength(0);
    expect(screen.getByText(/1 jour porte du travail saisi/)).toBeTruthy();

    await utilisateur.click(screen.getByRole('button', { name: 'Retirer le travail et poser' }));
    const f = useFaits.getState().faits;
    expect(f.conges).toHaveLength(2);
    expect(f.missions[0]?.entites[0]?.ajustements).toEqual({});
  });

  // Corriger une erreur de saisie doit coûter le même geste que la faire.
  it('retire une plage aussi facilement qu’elle la pose', async () => {
    semer({ conges: [
      { date: dateISO('2026-07-06'), quotite: 1 },
      { date: dateISO('2026-07-07'), quotite: 1 }
    ] });
    render(<Activite />);
    const utilisateur = await saisirPlage('2026-07-06', '2026-07-07');
    await utilisateur.click(screen.getByRole('button', { name: 'Les retirer' }));

    expect(useFaits.getState().faits.conges).toHaveLength(0);
  });

  // Un bouton actif sur une plage vide invite à un geste sans effet.
  it('n’offre rien à poser sur un week-end seul', async () => {
    render(<Activite />);
    await saisirPlage('2026-07-11', '2026-07-12');
    expect(screen.getByText(/Aucun jour ouvré/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Poser ces congés' }))
      .toHaveProperty('disabled', true);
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
    const bouton = await screen.findByRole('button', { name: /CA du mois, prévu/ }, { timeout: 3000 });
    // Juillet 2026 : 22 jours ouvrables à 400 € = 8 800 €. Le montant paraît
    // deux fois — prévu et retenu — puisqu'aucun ajustement n'a été posé.
    const c = bouton.closest('section') ?? document.body;
    expect(within(c as HTMLElement).getAllByText(/8\s*800/u).length).toBeGreaterThan(0);
  });

  /**
   * LE POINT QUI COMPTE. Prévu et retenu côte à côte : sans les deux, la
   * question « est-ce que je tiens ce que j'avais prévu ? » disparaît.
   *
   * On lit la ligne de mission, pas la synthèse : celle-ci ne s'affiche que
   * carte repliée, et les cartes s'ouvrent dépliées.
   */
  it('montre le retenu en face du prévu, mission par mission', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />, analyse());
    // 22 jours retenus sur 22 prévus : aucun ajustement n'a été posé.
    expect(await screen.findByText('22 / 22 j', undefined, { timeout: 3000 })).toBeTruthy();
  });

  /**
   * Repliée, la carte dit encore l'essentiel — c'est la règle du pli. Les deux
   * totaux y sont, et l'écart n'apparaît que s'il y en a un.
   */
  it('résume les deux totaux une fois repliée', async () => {
    semer({ missions: [avecRythme()] });
    render(<Activite />, analyse());
    await userEvent.setup().click(
      await screen.findByRole('button', { name: /CA du mois, prévu/ }, { timeout: 3000 })
    );

    const resume = screen.getByText(/prévus\s.*retenus/u);
    expect(resume.textContent).toMatch(/retenus/);
  });

  // Sans rythme, aucune journée n'est prévue : la carte n'a rien à dire et ne
  // s'affiche pas plutôt que d'annoncer zéro.
  it('ne s’affiche pas sans rythme saisi', async () => {
    semer({ missions: [mission()] });
    render(<Activite />, analyse());
    await carte('Rentabilité par mission');
    expect(screen.queryByText(/CA du mois, prévu/)).toBeNull();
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

    const lignes = within(await carte('Rentabilité par mission')).getAllByRole('row').filter(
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

    const table = within(await carte('Rentabilité par mission')).getByRole('table');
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
    const c = await carte('Rentabilité par mission');
    expect(within(c).getByRole('columnheader', { name: 'Au planning' })).toBeTruthy();
    expect(within(c).queryByRole('columnheader', { name: 'Réalisé' })).toBeNull();
    expect(c.textContent).toMatch(/au planning, 2026, mois à venir compris/u);
  });

  /** Sans mission planifiée, la carte ne s'invente pas un tableau vide. */
  it('ne montre rien sans mission planifiée', async () => {
    semer({ missions: [] });
    render(<Activite />, analyse());
    const c = await carte('Rentabilité par mission');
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

    const table = within(await carte('Rentabilité par mission')).getByRole('table');
    expect(within(table).getByText('800 €').closest('[data-montant]')).toBeTruthy();
  });
});



/* ─────────────────────────────────────────────────────────────────────────
   Le mois partagé par les écrans est celui de la grille
   ───────────────────────────────────────────────────────────────────────── */

/**
 * UN SEUL MOIS POUR TOUTE L'APPLICATION.
 *
 * Activité avait ses propres flèches et son propre mois : en revenant du
 * Pilote, on ne savait plus ce qu'on regardait. Le mois vient d'`App`, partagé
 * par les écrans, et les flèches de la grille le DÉPLACENT — elles ne tiennent
 * plus un second mois à elles. Depuis le lot 51, ce sont aussi les seules : la
 * barre du haut ne porte plus de période.
 */
describe('le mois partagé par les écrans', () => {
  const periode = () =>
    screen.getByRole('status', { name: 'Période affichée' }).textContent;

  /** L'écran s'ouvre sur la vue SEMAINE : le mois se lit après la bascule. */
  const enVueMois = async () => {
    const utilisateur = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await utilisateur.click(screen.getByRole('button', { name: /Mois/ }));
    return utilisateur;
  };

  it('affiche le mois partagé', async () => {
    render(<Activite mois={mois('2025-07')} onMois={() => {}} />);
    await enVueMois();
    expect(periode()).toBe('juillet 2025');
  });

  it('fait déplacer par ses flèches le mois partagé, pas un mois à elle', async () => {
    const onMois = vi.fn();
    render(<Activite mois={mois('2026-07')} onMois={onMois} />);
    const utilisateur = await enVueMois();

    await utilisateur.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(onMois).toHaveBeenCalledWith('2026-06');
  });
});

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
   * « Télécharger le CRA » ouvre l'onglet ET l'atelier : une action rapide qui
   * dépose sur l'onglet sans rien ouvrir déplacerait le second geste au lieu
   * de l'épargner. Le clic sur l'onglet, lui, n'ouvre rien.
   */
  it('ouvre le compte rendu ET son atelier depuis `#/activite/compte-rendu`', async () => {
    window.location.hash = '#/activite/compte-rendu';
    render(<Activite />);
    expect(screen.getByRole('tab', { name: /Compte rendu/ }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('ouvre l’atelier quand on suit le lien depuis l’écran lui-même', async () => {
    render(<Activite />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => {
      window.location.hash = '#/activite/compte-rendu';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('n’ouvre pas l’atelier au clic sur l’onglet', async () => {
    render(<Activite />);
    await userEvent.click(screen.getByRole('tab', { name: /Compte rendu/ }));
    expect(await screen.findByRole('heading', { name: /Générer un compte-rendu/ })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('referme l’atelier sans quitter l’onglet', async () => {
    window.location.hash = '#/activite/compte-rendu';
    render(<Activite />);
    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('button', { name: /Fermer/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('tab', { name: /Compte rendu/ }).getAttribute('aria-selected')).toBe('true');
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
    expect(screen.getByRole('status', { name: 'Période affichée' }).textContent).toBe('mars 2026');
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
  it('ouvre la clôture du mois visé, puis rend l’adresse de l’onglet', async () => {
    window.location.hash = '#/activite/cloture-2026-11';
    render(<Activite />);
    expect(screen.getByRole('heading', { level: 1, name: /Clôturer novembre 2026/u })).toBeTruthy();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/activite/cloture'));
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
    expect(screen.getByRole('button', { name: /Semaine$/ }).getAttribute('aria-pressed')).toBe('true');
    await vi.waitFor(() => expect(window.location.hash).toBe('#/activite'));
  });

  it('descend à la carte des congés sur « conges »', async () => {
    window.location.hash = '#/activite/conges';
    render(<Activite />);
    const carte = document.getElementById('carte-conges');
    expect(carte).not.toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(carte));
    expect(window.location.hash).toBe('#/activite');
  });
});
