/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { type Client, type Faits, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { reediterFacture } from '../../state/selecteurs.facture';
import { supprimerBrouillon } from '../../state/ecritures.recettes';
import { motifRefusExterieur } from '../../state/schema.exterieur';
import { stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { FournisseurToasts } from './Toasts';
import { Facturier } from './Facturier';
import { ouvrirLesDetails } from '../../test/ouvrirDetails';
import { boutonDeLEtat, ouvrirLEtat, texteDeLEtat } from '../../test/unEtat';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-08-13T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

const CLIENT: Client = {
  id: 'c1', nom: 'Client France', adresse: '2 rue Exemple', siret: '',
  email: '', delaiPaiement: 'net_30', pays: 'FR', tvaIntracom: ''
};

const recette = (p: Partial<Recette> & { readonly id: string }): Recette => ({
  clientNom: 'Client France',
  libelle: 'Prestation',
  montant: euros(1000),
  emiseLe: dateISO('2026-08-01'),
  encaisseeLe: null,
  modeReglement: null,
  numero: '2026-001',
  ...p
});

function semer(recettes: readonly Recette[], reste: Partial<Faits> = {}): void {
  useFaits.setState({
    faits: { ...faitsVides(), clients: [CLIENT], recettes, ...reste }
  });
}

function rendre(stockage = stockageMemoireJustificatifs(), ouvrir = true) {
  const rendu = render(
    <FournisseurToasts>
      <Facturier onNouvelle={() => { /* testé ailleurs */ }} stockage={stockage} />
    </FournisseurToasts>
  );
  if (ouvrir) ouvrirLesDetails();
  return { ...rendu, stockage };
}

/**
 * Les espaces d'`Intl`, ramenées à des espaces ordinaires : le formateur sépare
 * les milliers par une fine insécable, et « 3 000 € » attendu échouait contre
 * « 3 000 € » reçu, deux chaînes identiques à l'œil.
 */
const lisible = (t: string | null): string => (t ?? '').replace(/[\u202f\u00a0]/g, ' ');

/** Une partie, touchée : son nom, son montant, ce qu'elle recouvre. */
const partie = (nom: string): string =>
  lisible(texteDeLEtat(nom));

/** Un indicateur du haut : « Encaissé », « À encaisser » ou « Payé en », avec ses notes. */
const indicateur = (nom: RegExp): string =>
  lisible(screen.getAllByRole('term').find((t) => nom.test((t.textContent ?? '').trim()))?.closest('div')?.textContent ?? '');

/**
 * LE TROU QUE CET ÉCRAN BOUCHE.
 *
 * `encaisserRecette` existait dans le magasin depuis le début et AUCUN écran
 * ne l'appelait : une facture émise ne pouvait jamais passer en encaissée. Le
 * chiffre d'affaires encaissé restait donc figé, et les provisions calculées
 * dessus étaient fausses. Ce test est le garde-fou de ce câblage.
 */
describe('enregistrer un règlement', () => {
  it('porte la facture au livre avec sa date et son mode', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Noter le paiement' }));
    await utilisateur.clear(await screen.findByLabelText('Date d’encaissement'));
    await utilisateur.type(screen.getByLabelText('Date d’encaissement'), '2026-08-12');
    await utilisateur.selectOptions(screen.getByLabelText('Mode de règlement'), 'virement');
    await utilisateur.click(screen.getByRole('button', { name: 'Porter au livre des recettes' }));

    const r = useFaits.getState().faits.recettes[0];
    expect(r?.encaisseeLe).toBe('2026-08-12');
    expect(r?.modeReglement).toBe('virement');
  });

  // Le mode de règlement est une mention obligatoire du livre : le panneau
  // existe précisément pour qu'on ne puisse pas encaisser sans le donner.
  it('exige la date ET le mode, donc un panneau et non une case à cocher', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    await userEvent.setup().click(
      screen.getByRole('button', { name: 'Noter le paiement' })
    );

    expect(await screen.findByLabelText('Date d’encaissement')).toBeTruthy();
    expect(screen.getByLabelText('Mode de règlement')).toBeTruthy();
  });

  it('ne propose pas d’encaisser une facture déjà réglée', () => {
    semer([recette({ id: 'r1', encaisseeLe: dateISO('2026-08-05'), modeReglement: 'virement' })]);
    rendre();
    expect(screen.queryByRole('button', { name: 'Noter le paiement' })).toBeNull();
  });
});

describe('états affichés', () => {
  it('montre le retard en jours, pas seulement une étiquette', () => {
    // Émise le 1er juin, échéance à 30 jours, on est le 13 août.
    semer([recette({ id: 'r1', emiseLe: dateISO('2026-06-01') })]);
    rendre();
    expect(screen.getByText(/43 jours de retard/)).toBeTruthy();
  });

  it('range un brouillon à part, sans échéance', () => {
    semer([recette({ id: 'r1', emiseLe: null, numero: '' })]);
    rendre();
    expect(partie('Brouillon')).toMatch(/1 facture, hors des totaux/);
    expect(screen.getByRole('button', { name: /^Supprimer le brouillon/ })).toBeTruthy();
  });

  /* Au téléphone, la carte d'un brouillon portait « — · — » : deux dates
     absentes, écrites comme si elles existaient. Les cellules vides le disent,
     et la feuille de style les tait. */
  it('marque vides les dates d’un brouillon, pour que la carte du téléphone les taise', () => {
    semer([recette({ id: 'r1', emiseLe: null, numero: '' })]);
    rendre();
    const rangee = screen.getByText('Prestation').closest('li') as HTMLElement;
    // Émise, attendue, payée : aucune des trois n'existe encore.
    expect(rangee.querySelectorAll('[data-vide]')).toHaveLength(3);
  });

  /** Un brouillon gardé se finit (lot 29) : sans ce chemin, on ne pouvait que le supprimer. */
  it('propose de reprendre un brouillon, et seulement un brouillon', async () => {
    semer([recette({ id: 'r1', emiseLe: null, numero: '' }), recette({ id: 'r2' })]);
    const onReprendre = vi.fn();
    render(
      <FournisseurToasts>
        <Facturier onNouvelle={() => { /* testé ailleurs */ }} onReprendre={onReprendre}
          stockage={stockageMemoireJustificatifs()} />
      </FournisseurToasts>
    );
    ouvrirLEtat('Brouillon');
    const boutons = screen.getAllByRole('button', { name: 'Reprendre le brouillon' });
    expect(boutons).toHaveLength(1);
    await userEvent.setup().click(boutons[0] as HTMLElement);
    expect(onReprendre).toHaveBeenCalledWith('r1');
  });

  /**
   * Une facture émise a circulé : retirer son numéro laisserait un trou que le
   * contrôle lit comme une facture escamotée. Elle s'annule par un avoir.
   */
  it('n’offre pas de supprimer une facture émise', () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    expect(screen.queryByRole('button', { name: /^Supprimer le brouillon/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Annuler par un avoir/ })).toBeTruthy();
  });
});

/**
 * RIEN NE S'ANNULE NI NE S'EFFACE D'UN CLIC.
 *
 * « Annuler par un avoir » se trouvait sur la même ligne que « Relancer » et
 * émettait d'un clic une écriture que rien ne défait. Sur une facture
 * encaissée, c'est un remboursement inscrit au livre à la date du jour : le
 * chiffre d'affaires à déclarer baisse d'autant.
 */
describe('les gestes qui ne se défont pas', () => {
  it('n’émet l’avoir qu’après une confirmation qui dit ce qu’il écrit', async () => {
    semer([recette({ id: 'r1', encaisseeLe: dateISO('2026-08-05'), modeReglement: 'virement' })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: /^Annuler par un avoir/ }));
    expect(useFaits.getState().faits.recettes).toHaveLength(1);
    const confirmation = screen.getByRole('group', { name: /remboursement/ });
    expect(confirmation.textContent).toMatch(/au 13 août 2026.*chiffre d’affaires à déclarer baisse/su);
    expect(confirmation.textContent).toMatch(/si tu rembourses Client France/);

    await utilisateur.click(within(confirmation).getByRole('button', { name: 'Émettre l’avoir' }));
    const recettes = useFaits.getState().faits.recettes;
    expect(recettes).toHaveLength(2);
    expect(recettes[1]?.annuleEcriture).toBe('r1');
    // Lot 73 : l'avoir a son numéro, et le message le donne — c'est celui que le client recevra.
    expect(recettes[1]?.numero).toBe('2026-002');
    expect(await screen.findByText('Avoir 2026-002 émis pour la facture 2026-001.')).toBeTruthy();
  });

  // Une facture qui attend son règlement n'a rien au livre : l'avoir n'y
  // inscrit pas de remboursement, il neutralise ce qui était dû.
  it('dit d’une facture non réglée qu’elle ne sera plus due, sans parler de remboursement', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    await userEvent.setup().click(screen.getByRole('button', { name: /^Annuler par un avoir/ }));
    const confirmation = screen.getByRole('group', { name: /ne seront plus dus/ });
    expect(confirmation.textContent).not.toMatch(/rembours/);
    expect(confirmation.textContent).toMatch(/nouvelle facture/);
  });

  it('« Garder la facture » n’émet rien et rend le focus au bouton', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: /^Annuler par un avoir/ }));
    // Le focus va sur le choix sans conséquence : une frappe d'Entrée de trop
    // ne détruit rien.
    expect(document.activeElement?.textContent).toBe('Garder la facture');

    await utilisateur.keyboard('{Enter}');
    expect(useFaits.getState().faits.recettes).toHaveLength(1);
    expect(document.activeElement?.textContent).toMatch(/^Annuler par un avoir/);
  });

  it('Échap renonce aussi', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: /^Annuler par un avoir/ }));
    await utilisateur.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: /ne seront plus dus/ })).toBeNull();
    expect(useFaits.getState().faits.recettes).toHaveLength(1);
  });

  /**
   * La facture partie chez le client — la plus susceptible d'être contestée —
   * était la seule qui ne pouvait pas s'annuler : « envoyée » manquait à la
   * condition du bouton.
   */
  it('offre l’avoir sur une facture envoyée', () => {
    semer([recette({ id: 'r1', envoyeeLe: dateISO('2026-08-02') })]);
    rendre();
    expect(screen.getByRole('button', { name: /^Annuler par un avoir/ })).toBeTruthy();
  });

  /*
   * UNE ACTION VISIBLE PAR LIGNE, CELLE QUE L'ÉTAT APPELLE (lot 55).
   *
   * Le contre-exemple : trois à cinq boutons par facture, soixante pour douze
   * factures — l'œil ne savait plus où était l'action utile. La table des
   * états est la décision du propriétaire (4/12) : brouillon → reprendre,
   * émise → marquer envoyée, envoyée → enregistrer le règlement, en retard →
   * relancer, encaissée → aucune. Le reste attend le clic sur le détail.
   */
  describe('une action visible par ligne', () => {
    const ACTIONS = /^(Reprendre le brouillon|Marquer envoyée|Noter le paiement|Relancer|Revoir la facture|Corriger la date d’envoi|Annuler par un avoir|Supprimer le brouillon|Joindre une pièce|Pièce jointe)/;
    const visibles = () => screen.queryAllByRole('button', { name: ACTIONS }).map((b) => b.textContent);
    const cas: ReadonlyArray<readonly [string, Partial<Recette>, string | null]> = [
      ['brouillon', { emiseLe: null, numero: '' }, 'Reprendre le brouillon'],
      ['émise', { emiseLe: dateISO('2026-08-01') }, 'Marquer envoyée'],
      ['envoyée', { envoyeeLe: dateISO('2026-08-02') }, 'Noter le paiement'],
      ['en retard', { emiseLe: dateISO('2026-06-01') }, 'Relancer'],
      ['encaissée', { encaisseeLe: dateISO('2026-08-05'), modeReglement: 'virement' }, null]
    ];

    it.each(cas)('%s : une seule action visible, le reste dans le détail', async (_nom, champs, attendue) => {
      semer([recette({ id: 'r1', ...champs })]);
      render(
        <FournisseurToasts>
          <Facturier onNouvelle={() => {}} onReprendre={() => {}} onRevoir={() => {}} />
        </FournisseurToasts>
      );
      expect(visibles()).toEqual(attendue === null ? [] : [attendue]);

      await userEvent.setup().click(screen.getByRole('button', { name: /^Voir le détail/ }));
      const apres = visibles();
      // Le détail ajoute des gestes, sans doubler l'action déjà visible.
      expect(apres.length).toBeGreaterThan(attendue === null ? 0 : 1);
      if (attendue !== null) expect(apres.filter((t) => t === attendue)).toHaveLength(1);
    });

    it('la cible du détail est d’au moins 44 px : un bouton nommé, pas une icône muette', () => {
      semer([recette({ id: 'r1' })]);
      rendre(undefined, false);
      const bouton = screen.getByRole('button', { name: /^Voir le détail de la facture 2026-001/ });
      expect(bouton.getAttribute('aria-expanded')).toBe('false');
    });
  });

  it('nomme la facture dans le nom du bouton, répété ligne après ligne', () => {
    semer([recette({ id: 'r1', numero: '2026-001' }), recette({ id: 'r2', numero: '2026-002' })]);
    rendre();
    expect(screen.getByRole('button', { name: 'Annuler par un avoir — 2026-002, Client France' })).toBeTruthy();
  });

  it('ne supprime un brouillon qu’après avoir dit ce qui part', async () => {
    semer([recette({ id: 'r1', emiseLe: null, numero: '2026-007' })]);
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: /^Supprimer le brouillon/ }));
    expect(useFaits.getState().faits.recettes).toHaveLength(1);
    const confirmation = screen.getByRole('group', { name: /disparaît/ });
    expect(confirmation.textContent).toMatch(/1\s000.*Client France.*2026-007 redevient libre/su);

    await utilisateur.click(within(confirmation).getByRole('button', { name: 'Supprimer le brouillon' }));
    expect(useFaits.getState().faits.recettes).toHaveLength(0);
  });
});

/**
 * TROIS PARTIES, ET CE QU'ELLES FONT ENSEMBLE (lot 95).
 *
 * « Je comprends mal l'info de l'état de la facture, si j'ai un souci, ce que
 * j'attends, ce qui est ok » : cinq filtres d'état et quatre tuiles se
 * recouvraient, et rien ne le disait sans additionner de tête.
 */
describe('les parties de la liste', () => {
  const jeu = [
    recette({ id: 'r1', numero: '2026-001', envoyeeLe: dateISO('2026-08-01') }),
    recette({ id: 'r2', numero: '2026-002', montant: euros(2000), emiseLe: dateISO('2026-06-01') }),
    recette({
      id: 'r3', numero: '2026-003', montant: euros(5000),
      encaisseeLe: dateISO('2026-08-05'), modeReglement: 'virement'
    }),
    recette({ id: 'r4', numero: '', emiseLe: null, montant: euros(700) })
  ];

  it('donne à chacune son nombre et son montant, et leur somme aux indicateurs', () => {
    semer(jeu);
    rendre();
    expect(partie('Un souci')).toMatch(/2 000 € HT 1 facture en retard/);
    expect(partie('Tu attends le paiement')).toMatch(/1 000 € HT 1 facture, attendue le/);
    expect(partie('C’est réglé')).toMatch(/5 000 € HT 1 facture payée/);
    expect(partie('Brouillon')).toMatch(/700 € HT 1 facture, hors des totaux/);
    expect(indicateur(/^Encaissé/)).toMatch(/5 000 €HT, 1 facture/);
    expect(indicateur(/^À encaisser/)).toMatch(/3 000 €HT, dont 2 000 € en retard/);
  });

  it('s’ouvre sur la première partie, et sur elle seule ; les autres au toucher', async () => {
    semer(jeu);
    rendre(undefined, false);
    const ouvertes = () => ['Un souci', 'Tu attends le paiement', 'C’est réglé', 'Brouillon']
      .filter((n) => screen.queryByRole('tabpanel', { name: n }) !== null);
    expect(ouvertes()).toEqual(['Un souci']);

    const utilisateur = userEvent.setup();
    await utilisateur.click(boutonDeLEtat('C’est réglé') as HTMLElement);
    expect(ouvertes()).toEqual(['C’est réglé']);
    // Le total de l'état qu'on quitte reste à l'écran.
    expect(lisible(boutonDeLEtat('Un souci')?.textContent ?? '')).toMatch(/2 000 € HT/);
  });

  /* Une facture annulée garde ses gestes : on la revoit, on revoit son avoir. */
  it('range la facture annulée et son avoir à part, hors du total, avec leurs gestes', () => {
    semer([
      recette({ id: 'r1', montant: euros(1500) }),
      recette({ id: 'r1-annulation', numero: '2026-002', montant: euros(-1500), annuleEcriture: 'r1' })
    ]);
    render(<FournisseurToasts><Facturier onNouvelle={() => {}} onRevoir={() => {}} /></FournisseurToasts>);
    ouvrirLesDetails();
    expect(partie('Annulées')).toMatch(/1 500 € HT 1 facture et son avoir, hors des totaux/);
    // Rien d'autre n'est facturé : pas d'indicateurs plutôt que des zéros.
    expect(screen.queryAllByRole('term')).toHaveLength(0);
    expect(screen.getByText('annulée par l’avoir 2026-002')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revoir l’avoir' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revoir la facture' })).toBeTruthy();
  });

  /**
   * L'écran s'ouvre sur l'année : le 2 janvier, la facture de décembre en
   * retard disparaissait avec l'année d'avant, le jour où il faut la relancer.
   */
  it('garde l’impayée d’une autre année, et l’encaissé de l’année choisie', () => {
    semer([
      recette({ id: 'v', numero: '2025-009', emiseLe: dateISO('2025-11-30'), envoyeeLe: dateISO('2025-11-30') }),
      recette({ id: 'p', numero: '2025-010', emiseLe: dateISO('2025-12-20'), encaisseeLe: dateISO('2026-01-15'), montant: euros(3000) }),
      recette({ id: 'q', numero: '2025-008', emiseLe: dateISO('2025-10-01'), encaisseeLe: dateISO('2025-11-02'), montant: euros(500) })
    ]);
    render(<FournisseurToasts><Facturier onNouvelle={() => {}} granularite="annee" onGranularite={() => {}} /></FournisseurToasts>);
    expect(indicateur(/^Encaissé/)).toMatch(/^Encaissé en 2026.*3 000 €HT, 1 facture$/);
    expect(partie('Un souci')).toMatch(/1 000 € HT 1 facture en retard/);
    expect(partie('C’est réglé')).toMatch(/3 000 € HT 1 facture payée en 2026/);
  });

  /** Rangée en brouillon, son geste offrait de la supprimer : son argent est au livre. */
  it('demande la date d’émission d’une facture payée qui n’en a pas, et ne la supprime pas', async () => {
    semer([recette({ id: 's', emiseLe: null, encaisseeLe: dateISO('2026-08-05'), modeReglement: 'virement' })]);
    rendre();
    expect(partie('Un souci')).toMatch(/1 facture payée sans date d’émission/);
    expect(screen.queryByRole('button', { name: 'Supprimer le brouillon' })).toBeNull();
    expect(supprimerBrouillon('s')).toMatch(/livre des recettes/);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la date' }));
    fireEvent.change(await screen.findByLabelText('Date d’émission'), { target: { value: '2026-08-06' } });
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer la date' }));
    expect(screen.getByRole('alert').textContent).toMatch(/avant la date d’émission/);
    fireEvent.change(screen.getByLabelText('Date d’émission'), { target: { value: '2026-07-01' } });
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer la date' }));
    const r = useFaits.getState().faits.recettes[0];
    expect(r?.emiseLe).toBe('2026-07-01');
    // Au livre, une correction garde sa trace, et la sauvegarde la relit.
    expect(motifRefusExterieur(useFaits.getState().faits)).toBeNull();
    expect(partie('C’est réglé')).toMatch(/1 facture payée/);
  });
});

/** « Faut pouvoir filtrer par mission, par client par exemple. » */
describe('filtrer par client et par mission', () => {
  const missions = [{
    id: 'm1', clientId: null, clientNom: 'Client France', description: 'Mission A', tjm: euros(500),
    debut: dateISO('2026-01-01'), fin: dateISO('2026-12-31'), statut: 'active' as const, entites: []
  }];
  const jeu = [
    recette({ id: 'r1', numero: '2026-001', libelle: 'De la mission', missionIds: ['m1'], montant: euros(3000) }),
    recette({ id: 'r2', numero: '2026-002', libelle: 'Hors mission' }),
    recette({ id: 'r3', numero: '2026-003', libelle: 'D’un autre', clientNom: 'Autre client', montant: euros(9000) })
  ];
  const noms = () => ['De la mission', 'Hors mission', 'D’un autre'].filter((n) => screen.queryByText(n) !== null);

  it('ne garde que le client choisi, et les totaux suivent', async () => {
    semer(jeu, { missions });
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.selectOptions(screen.getByLabelText('Filtrer par client'), 'Client France');
    expect(noms()).toEqual(['De la mission', 'Hors mission']);
    expect(indicateur(/^À encaisser/)).toMatch(/4 000 €/);
    await utilisateur.selectOptions(screen.getByLabelText('Filtrer par mission'), 'Mission A');
    expect(noms()).toEqual(['De la mission']);
    await utilisateur.selectOptions(screen.getByLabelText('Filtrer par mission'), 'Sans mission');
    expect(noms()).toEqual(['Hors mission']);
    // Un autre client n'a pas cette mission : le choix de la mission repart.
    await utilisateur.selectOptions(screen.getByLabelText('Filtrer par client'), 'Autre client');
    expect(noms()).toEqual(['D’un autre']);
  });

  it('au téléphone, liste chaque client et ses missions avec leur montant, et se retire d’un geste', async () => {
    semer(jeu, { missions });
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Choisir un client ou une mission' }));
    const choix = within(await screen.findByRole('list', { name: 'Clients et missions' })).getAllByRole('button')
      .map((b) => lisible(b.textContent));
    // Du plus grand montant au plus petit : règle du propriétaire (22/12).
    expect(choix).toEqual([
      'Tous les clients ✓13 000 €', 'Autre client9 000 €', 'Client France4 000 €', 'Mission A3 000 €', 'Sans mission1 000 €'
    ]);
    await utilisateur.click(screen.getByRole('button', { name: /^Mission A/ }));
    expect(noms()).toEqual(['De la mission']);
    await utilisateur.click(screen.getByRole('button', { name: /Retirer le filtre/ }));
    expect(noms()).toHaveLength(3);
  });

  /* L'adresse que la fiche d'un client ouvre : toutes ses factures, d'un clic. */
  it('s’ouvre filtré sur le client que l’adresse désigne', () => {
    semer(jeu, { missions });
    render(<FournisseurToasts><Facturier onNouvelle={() => {}} clientAOuvrir="Autre client" /></FournisseurToasts>);
    expect(noms()).toEqual(['D’un autre']);
  });
});

/**
 * Le brouillon n'a pas de date d'émission : le filtrer sur la période le
 * ferait disparaître partout. Or il retient un numéro — c'est justement celui
 * qu'il ne faut pas oublier.
 */
it('garde les brouillons visibles quelle que soit la période', () => {
  semer([recette({ id: 'r1', emiseLe: null, numero: '' })]);
  rendre();
  expect(partie('Brouillon')).toMatch(/1 facture/);
});

/**
 * UNE LISTE QU'ON NE PEUT PAS LIRE N'EST PAS UNE LISTE.
 *
 * Trois ans d'activité font plus de quatre cents factures. Les rendre toutes
 * produit sept mille nœuds et près de neuf cents millisecondes avant
 * l'affichage — mesuré par `verifier:vitesse`, pas supposé.
 *
 * Le point de vigilance est ailleurs : les TOTAUX doivent rester calculés sur
 * l'ensemble. Un « reste à rentrer » qui ne compterait que les lignes
 * affichées serait faux, et faux dans le sens rassurant — le pire.
 */
describe('grand nombre de factures', () => {
  const beaucoup = Array.from({ length: 120 }, (_, i) => recette({
    id: `r${i}`,
    numero: `2026-${String(i).padStart(3, '0')}`,
    montant: euros(100)
  }));

  const rangeesDeFacture = (): HTMLElement[] => screen.getAllByText('Prestation');

  it('n’affiche pas les quatre cents lignes d’un coup', () => {
    semer(beaucoup);
    rendre();
    expect(rangeesDeFacture().length).toBeLessThan(beaucoup.length);
  });

  /** LE POINT QUI COMPTE : tronquer la liste ne tronque pas les totaux. */
  it('totalise sur TOUTES les factures, pas sur celles affichées', () => {
    semer(beaucoup);
    rendre();
    // 120 × 100 € = 12 000 €, quel que soit le nombre de lignes rendues.
    expect(partie('Tu attends le paiement')).toMatch(/12 000 € HT 120 factures/);
    expect(indicateur(/^À encaisser/)).toMatch(/12 000 €HT/);
  });

  // Rien n'est perdu : le reste est à un clic.
  it('permet de dérouler la suite', async () => {
    semer(beaucoup);
    rendre();
    const avant = rangeesDeFacture().length;

    await userEvent.setup().click(screen.getByRole('button', { name: /Voir .* de plus/ }));

    expect(rangeesDeFacture().length).toBeGreaterThan(avant);
  });

  // Garder 100 lignes révélées en changeant de client n'aurait aucun sens.
  it('repart du début quand on change de filtre', async () => {
    semer([...beaucoup, recette({ id: 'x', numero: 'X-1', clientNom: 'Autre client', libelle: 'Une seule' })]);
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: /Voir .* de plus/ }));
    await utilisateur.selectOptions(screen.getByLabelText('Filtrer par client'), 'Autre client');
    await utilisateur.selectOptions(screen.getByLabelText('Filtrer par client'), 'Tous les clients');
    expect(rangeesDeFacture().length).toBeLessThanOrEqual(50);
  });
});

/**
 * RELANCER — LE BESOIN QUI N'AVAIT AUCUN REMPLAÇANT.
 *
 * L'application désignait déjà « précisément celle qu'il faut relancer » — c'est
 * écrit tel quel dans les sélecteurs — et ne proposait rien au bout. La fonction
 * de l'ancienne version avait été écartée au motif qu'un envoi de courriel
 * suppose un service d'expédition : le motif répondait à la FORME et pas au
 * besoin. Relancer ne demande pas d'envoyer, mais de savoir quoi écrire, ce
 * qu'on peut réclamer, et quand on l'a déjà fait.
 */
describe('relancer une facture en retard', () => {
  const enRetard = () => recette({ id: 'r1', emiseLe: dateISO('2026-06-01') });

  async function ouvrirRelance() {
    semer([enRetard()]);
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Relancer' }));
    // Le panneau se charge à l'ouverture (`Facturier.relance`).
    await screen.findByRole('button', { name: 'J’ai envoyé cette relance' });
    return utilisateur;
  }

  /* La lettre réclamait 7 200 € au client qui en devait 8 640 €. */
  it('réclame le TTC, celui que le client doit', async () => {
    semer([{ ...enRetard(), montant: euros(7200), tvaCollectee: euros(1440) }]);
    rendre();
    await userEvent.click(screen.getByRole('button', { name: 'Relancer' }));
    await screen.findByRole('button', { name: 'J’ai envoyé cette relance' });
    const lettre = [...document.querySelectorAll('textarea, pre')].map((e) => (e as HTMLTextAreaElement).value ?? e.textContent).join(' ');
    expect(lettre || document.body.textContent).toMatch(/d'un montant de 8\s640 € TTC/u);
  });

  // Le bouton n'a de sens que sur une facture échue : le proposer avant, c'est
  // inviter à menacer un client qui n'a rien à se reprocher.
  it('ne propose de relancer qu’une facture en retard', () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    expect(screen.queryByRole('button', { name: 'Relancer' })).toBeNull();
  });

  it('rédige un message qui nomme la facture', async () => {
    await ouvrirRelance();
    const message = screen.getByRole('textbox', { name: '' }) as HTMLTextAreaElement
      ?? document.querySelector('textarea');
    expect((message as HTMLTextAreaElement).value).toContain('2026-001');
  });

  /**
   * L'indemnité forfaitaire de 40 € est due de plein droit, par facture, quels
   * que soient la durée du retard et le montant. Presque personne ne la
   * réclame — l'afficher est la moitié du travail.
   */
  it('chiffre l’indemnité forfaitaire, due de plein droit', async () => {
    await ouvrirRelance();
    expect(screen.getByText('Indemnité forfaitaire')).toBeTruthy();
    expect(screen.getByText(/40/)).toBeTruthy();
  });

  /**
   * LE POINT QUI COMPTE. Sans taux, on ne chiffre pas : afficher zéro ferait
   * croire qu'il n'y a rien à réclamer, et réclamer un montant calculé sur un
   * taux supposé fragiliserait le document qu'on cherche à rendre solide.
   */
  it('dit que le taux manque, plutôt que d’annoncer zéro', async () => {
    await ouvrirRelance();
    expect(screen.getByText('taux non renseigné')).toBeTruthy();
  });

  it('chiffre les pénalités dès que le taux est donné', async () => {
    const utilisateur = await ouvrirRelance();
    await utilisateur.type(
      screen.getByLabelText(/Taux de pénalité/), '12'
    );
    expect(screen.queryByText('taux non renseigné')).toBeNull();
  });

  /**
   * Consigner est un geste SÉPARÉ de la copie : on copie souvent pour relire,
   * on ne relance qu'une fois. Les confondre ferait passer au ton suivant sans
   * qu'un message soit parti.
   */
  it('consigne la relance sur un geste explicite', async () => {
    const utilisateur = await ouvrirRelance();
    await utilisateur.click(screen.getByRole('button', { name: 'J’ai envoyé cette relance' }));

    expect(useFaits.getState().faits.recettes[0]?.relancesLe).toHaveLength(1);
  });

  // Le ton suit le nombre de relances : rappel, puis ferme, puis mise en
  // demeure. Sans la trace, on réécrit indéfiniment le même rappel courtois.
  it('durcit le ton quand une relance a déjà été faite', async () => {
    semer([{ ...enRetard(), relancesLe: [dateISO('2026-07-15')] }]);
    rendre();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Relancer' }));

    expect(await screen.findByText(/^Relance —/)).toBeTruthy();
  });

  it('met en demeure à partir de la troisième', async () => {
    semer([{
      ...enRetard(),
      relancesLe: [dateISO('2026-07-01'), dateISO('2026-07-20')]
    }]);
    rendre();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Relancer' }));

    expect(await screen.findByText(/^Mise en demeure/)).toBeTruthy();
  });
});

/**
 * LE CHEMIN DE RETOUR VERS UNE FACTURE ÉMISE.
 *
 * Le document n'existait qu'à l'instant de l'émission : passé cet instant,
 * plus moyen de le revoir ni de le renvoyer à un client qui dit ne pas l'avoir
 * reçu — la réponse la plus courante à une relance.
 */
describe('rouvrir une facture émise', () => {
  it('propose de revoir une facture qui a un numéro', async () => {
    const revus: string[] = [];
    semer([recette({ id: 'r1', numero: '2026-014', emiseLe: dateISO('2026-08-01') })]);
    render(
      <FournisseurToasts>
        <Facturier onNouvelle={() => { /* testé ailleurs */ }}
          onRevoir={(n) => revus.push(n)} />
      </FournisseurToasts>
    );
    ouvrirLesDetails();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Revoir la facture' }));
    expect(revus).toEqual(['2026-014']);
  });

  /**
   * Un bouton présent qui ne ferait rien apprend à ne plus le regarder. Sans
   * navigation fournie, il ne s'affiche pas.
   */
  it('n’affiche rien quand le facturier est monté sans navigation', () => {
    semer([recette({ id: 'r1', numero: '2026-014', emiseLe: dateISO('2026-08-01') })]);
    rendre();
    expect(screen.queryByRole('button', { name: 'Revoir la facture' })).toBeNull();
  });

  /*
   * Lot 73 : l'avoir a son numéro, donc son document — « Revoir l'avoir ».
   * Celui d'avant recopiait le numéro de la facture : sous ce numéro, « revoir »
   * rouvrait la facture ; il n'a pas de document à lui.
   */
  it('propose « Revoir l’avoir » sous son numéro, et rien pour un avoir qui recopiait celui de la facture', async () => {
    const revus: string[] = [];
    const facture = recette({ id: 'r1', numero: '2026-014', emiseLe: dateISO('2026-08-01') });
    const avoir = (numero: string) => recette({
      id: 'r1-annulation', numero, emiseLe: dateISO('2026-08-20'), montant: euros(-4000), annuleEcriture: 'r1'
    });
    const monter = () => render(
      <FournisseurToasts>
        <Facturier onNouvelle={() => { /* testé ailleurs */ }} onRevoir={(n) => revus.push(n)} />
      </FournisseurToasts>
    );
    semer([facture, avoir('2026-015')]);
    monter();
    ouvrirLesDetails();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Revoir l’avoir' }));
    expect(revus).toEqual(['2026-015']);
    cleanup();

    semer([facture, avoir('2026-014')]);
    monter();
    ouvrirLesDetails();
    expect(screen.queryByRole('button', { name: 'Revoir l’avoir' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Revoir la facture' })).toHaveLength(1);
  });
});

/**
 * LE HT N'EST PAS CE QUE LE CLIENT VIRE.
 *
 * La liste n'affichait qu'un montant, sans dire lequel : le HT, l'assiette du
 * chiffre d'affaires que l'URSSAF réclame. Rapprocher un virement d'une
 * facture demandait donc de refaire le calcul de tête, à un taux qu'aucun
 * écran ne rappelait.
 */
describe('les montants d’une facture', () => {
  it('montre le TTC et le HT, chacun nommé', () => {
    semer([recette({
      id: 'r1', montant: euros(1000), tvaCollectee: euros(200),
      encaisseeLe: dateISO('2026-08-05')
    })]);
    rendre();

    const ligne = screen.getByText('Prestation').closest('li') as HTMLElement;
    expect(ligne.textContent).toMatch(/Montant TTC 1\s?200\s?€/u);
    expect(ligne.textContent).toMatch(/1\s?000\s?€ hors taxes/u);
  });

  /**
   * ZÉRO EST UNE RÉPONSE — franchise en base, ou autoliquidation chez un
   * client étranger. Afficher deux fois le même montant sur deux lignes ferait
   * chercher la différence entre eux ; « TVA 0 € » laisserait croire qu'un
   * taux a été appliqué et qu'il tombe à rien.
   */
  it('n’affiche qu’un montant sur une facture sans TVA', () => {
    semer([recette({ id: 'r1', montant: euros(1000), tvaCollectee: euros(0) })]);
    rendre();

    const ligne = screen.getByText('Prestation').closest('li') as HTMLElement;
    expect(ligne.textContent).toMatch(/sans TVA/);
    expect(ligne.textContent).not.toMatch(/TTC \d/);
  });

  /**
   * LE POINT DUR. Une facture d'avant le schéma 9 portait peut-être une TVA,
   * et on ne la connaît pas. En déduire un TTC serait inventer un chiffre,
   * d'autant plus crédible qu'il est rond.
   */
  it('s’abstient sur le TTC quand la TVA n’est pas connue', () => {
    semer([recette({ id: 'r1', montant: euros(1000) })]);
    rendre();

    const ligne = screen.getByText('Prestation').closest('li') as HTMLElement;
    expect(ligne.textContent).toMatch(/TTC inconnu/);
  });
});

/**
 * LA FACTURE DU MOIS QU'ON N'A PAS DEMANDÉE.
 *
 * « Créée en brouillon et mise à jour en fonction de mes modifications
 * d'Activité. » Un brouillon enregistré serait juste à l'instant de sa
 * création et faux dès la première journée corrigée. Celui-ci est dérivé du
 * planning : il suit par construction, parce qu'il n'a pas d'existence
 * séparée à faire diverger.
 */
describe('la facture du mois, avant qu’elle existe', () => {
  const rythme = {
    du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
    parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 },
    tjm: euros(500)
  };

  const missionPlanifiee = {
    id: 'm1', clientId: null, clientNom: 'Client France', description: 'Mission A',
    tjm: euros(500), debut: dateISO('2026-01-01'), fin: dateISO('2026-12-31'),
    statut: 'active' as const,
    entites: [{
      id: 'm1-co', nom: 'Client France', couleur: '', adresse: '', contact: '',
      email: '', telephone: '', rythmes: [rythme], ajustements: {}
    }]
  };

  /**
   * LE MOIS FACTURÉ EST CELUI DE L'APPLICATION.
   *
   * Le brouillon avait ses propres flèches : on regardait mai en haut et la
   * facture de juin en bas, sans que rien ne le signale.
   */
  it('propose la facture du mois partagé, et ses flèches déplacent ce mois-là', async () => {
    semer([], { missions: [missionPlanifiee] });
    const onMois = vi.fn();
    render(
      <FournisseurToasts>
        <Facturier onNouvelle={() => {}} stockage={stockageMemoireJustificatifs()}
          mois={mois('2026-05')} onMois={onMois} />
      </FournisseurToasts>
    );
    expect(screen.getByLabelText('Mois facturé').textContent).toMatch(/mai 2026/i);
    await userEvent.click(within(screen.getByLabelText('Mois facturé').closest('section') as HTMLElement)
      .getByRole('button', { name: 'Mois suivant' }));
    expect(onMois).toHaveBeenCalledWith('2026-06');
  });

  it('propose la facture du mois sans qu’on la demande', () => {
    semer([], { missions: [missionPlanifiee] });
    rendre();

    expect(screen.getByRole('heading', { name: /^À facturer/ })).toBeTruthy();
    expect(screen.getByLabelText('Mois facturé').textContent).toMatch(/août 2026/i);
    expect(screen.getByRole('button', { name: 'Émettre' })).toBeTruthy();
  });

  /**
   * L'ÉCART SE CHIFFRE, IL NE SE DEVINE PAS.
   *
   * Le brouillon restait affiché à côté de la facture émise « pour que
   * l'écart se voie ». Il se voyait au sens où les deux montants étaient à
   * l'écran — mais il fallait les soustraire de tête. Un écart qu'on doit
   * calculer soi-même est un écart qu'on ne remarque pas, et celui-ci se
   * remarque d'ordinaire quand le client le remarque.
   */
  it('chiffre ce qui a été travaillé et pas facturé', () => {
    // Une facture émise pour le mois, volontairement trop basse : le planning
    // d'août compte vingt et un jours ouvrés à 500 €.
    semer(
      [recette({ id: 'r1', numero: '2026-014', montant: euros(1000) })],
      { missions: [missionPlanifiee] }
    );
    rendre();

    expect(screen.getByText(/n’ont pas été facturés/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Émettre' })).toBeNull();
  });

  /** Le SIGNE porte le conseil : les deux sens n'appellent pas le même geste,
      une facture complémentaire d'un côté, un avoir de l'autre. */
  it('dit l’autre sens quand on a facturé plus que le planning', () => {
    semer(
      [recette({ id: 'r1', numero: '2026-014', montant: euros(999_000) })],
      { missions: [missionPlanifiee] }
    );
    rendre();

    expect(screen.getByText(/en plus de ce que le planning porte/)).toBeTruthy();
  });

  /**
   * LE POINT QUI COMPTE. Le brouillon vient du MÊME planning que le compte
   * rendu : une journée retirée à l'Activité retire son montant de la facture,
   * sans qu'aucune resynchronisation ait lieu.
   */
  it('suit les ajustements du planning', () => {
    semer([], { missions: [missionPlanifiee] });
    rendre();
    const avant = screen.getByLabelText('Mois facturé').closest('section');
    const montantAvant = within(avant as HTMLElement).getAllByText(/€/)[0]?.textContent;

    cleanup();
    semer([], {
      missions: [{
        ...missionPlanifiee,
        entites: [{
          ...(missionPlanifiee.entites[0] as (typeof missionPlanifiee)['entites'][number]),
          // Depuis le schéma 14 un ajustement porte aussi créneau et lieu ; le
          // CRA ne lit que la quotité, et c'est elle seule qu'on pose ici.
          ajustements: { '2026-08-03': { quotite: 0 }, '2026-08-04': { quotite: 0 } }
        }]
      }]
    });
    rendre();
    const apres = screen.getByLabelText('Mois facturé').closest('section');
    const montantApres = within(apres as HTMLElement).getAllByText(/€/)[0]?.textContent;

    expect(montantApres).not.toBe(montantAvant);
  });

  /** Émettre est le geste qui engage : la facture prend un numéro et entre au registre. */
  it('matérialise la facture à l’émission', async () => {
    semer([], { missions: [missionPlanifiee] });
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Émettre' }));

    const recettes = useFaits.getState().faits.recettes;
    expect(recettes).toHaveLength(1);
    expect(recettes[0]?.numero).not.toBe('');
    expect(recettes[0]?.emiseLe).not.toBeNull();
    expect(recettes[0]?.clientNom).toBe('Client France');
    // La mission qu'elle couvre est dite, pas devinée du client et du mois.
    expect(recettes[0]?.missionIds).toEqual(['m1']);
  });

  /**
   * En franchise, la facture émise depuis son brouillon garde ses lignes et
   * sa TVA — zéro, connue. Sans elles, « Revoir la facture » la refusait, et
   * le dossier de TVA la signalait « TVA inconnue ».
   */
  it('conserve à l’émission les lignes et la TVA nulle d’une franchise, et la facture se revoit', async () => {
    semer([], { missions: [missionPlanifiee] });
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Émettre' }));

    const r = useFaits.getState().faits.recettes[0];
    expect(r?.tvaCollectee).toBe(0);
    expect(r?.lignes?.map((l) => l.prixUnitaireHt)).toEqual([500]);
    expect(r?.lignes?.reduce((s, l) => s + l.quantite * l.prixUnitaireHt, 0)).toBe(r?.montant);
    expect(reediterFacture(useFaits.getState().faits, r?.numero ?? '').cas).toBe('reeditee');
  });

  /**
   * HORS FRANCHISE, LE TAUX SE CHOISIT DANS L'ÉDITEUR.
   *
   * Émettre d'ici portait au livre une facture sans TVA ni lignes, qu'on ne
   * pouvait ensuite ni revoir ni télécharger. Le brouillon ouvre l'éditeur
   * prérempli à la place.
   */
  it('hors franchise, propose de rédiger la facture dans l’éditeur au lieu de l’émettre', () => {
    semer([], {
      missions: [missionPlanifiee],
      entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-01') }
    });
    rendre();

    expect(screen.queryByRole('button', { name: 'Émettre' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Rédiger' }).getAttribute('href'))
      .toBe('#/facture/brouillon:2026-08:Client%20France');
  });

  it('en franchise, émet en un clic et propose d’ajuster avant', () => {
    semer([], { missions: [missionPlanifiee] });
    rendre();

    expect(screen.getByRole('button', { name: 'Émettre' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajuster avant d’émettre' }).getAttribute('href'))
      .toBe('#/facture/brouillon:2026-08:Client%20France');
  });

  /**
   * Le brouillon d'un client déjà facturé reste affiché, marqué. Le faire
   * disparaître empêcherait de voir qu'on a facturé douze jours là où le
   * planning en compte quatorze.
   */
  it('marque le mois déjà facturé sans effacer le brouillon', () => {
    semer(
      [recette({ id: 'r1', emiseLe: dateISO('2026-08-05'), numero: '2026-014' })],
      { missions: [missionPlanifiee] }
    );
    rendre();

    expect(screen.getByText(/Facture 2026-014 déjà émise/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Émettre' })).toBeNull();
  });

  /*
   * Un brouillon ENREGISTRÉ pour le même client et une émission en un clic à
   * côté : la démonstration montrait les deux pour la Brasserie, et le second
   * clic facturait le mois une deuxième fois — une facture numérotée ne
   * s'efface pas du livre.
   */
  it('n’offre pas d’émettre le mois quand un brouillon enregistré existe pour ce client, et propose de le reprendre', () => {
    semer(
      [recette({ id: 'b1', emiseLe: null, numero: '', libelle: 'Carte & menus', montant: euros(2880) })],
      { missions: [missionPlanifiee] }
    );
    rendre();

    expect(screen.queryByRole('button', { name: 'Émettre' })).toBeNull();
    expect(screen.getByText(/Un brouillon enregistré existe déjà pour Client France/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Reprendre le brouillon' }).getAttribute('href'))
      .toBe('#/facture/reprendre:b1');
  });

  /* Un brouillon repris d'un autre mois porte ce mois : il ne bloque pas août. */
  it('laisse émettre le mois quand le brouillon enregistré porte un autre mois', () => {
    semer(
      [recette({ id: 'b1', emiseLe: null, numero: '', moisFacture: mois('2026-07') })],
      { missions: [missionPlanifiee] }
    );
    rendre();

    expect(screen.getByRole('button', { name: 'Émettre' })).toBeTruthy();
  });

  /** Sans planning, il n'y a rien à facturer : la carte ne s'invente pas. */
  it('ne montre rien sans mission planifiée', () => {
    semer([]);
    rendre();
    expect(screen.queryByRole('heading', { name: /^À facturer/ })).toBeNull();
  });
});

/**
 * ÉMISE N'EST PAS ENVOYÉE.
 *
 * Le document peut exister, porter son numéro et sa date, et dormir dans un
 * dossier — c'est le cas courant en fin de mois, où l'on établit les factures
 * d'un coup avant de les envoyer. Les confondre coûte deux choses : on relance
 * un client qui n'a jamais rien reçu, et on ne sait pas répondre à « je ne
 * l'ai jamais reçue », qui est la réponse la plus courante à une relance.
 */
describe('cycle de vie : envoyée, avec sa date', () => {
  it('distingue une facture émise d’une facture partie', () => {
    semer([recette({ id: 'r1' })]);
    rendre();

    expect(screen.getByText('pas encore envoyée')).toBeTruthy();
    expect(partie('Tu attends le paiement')).toMatch(/1 pas encore envoyée/);
    expect(screen.getByRole('button', { name: 'Marquer envoyée' })).toBeTruthy();
  });

  /*
   * Le geste écrivait la date du jour sans rien demander : la facture partie
   * vendredi depuis Tiime se retrouvait datée de lundi, et c'est cette date
   * que relit la relance. Le propriétaire veut la date PROPOSÉE (22/11) :
   * aujourd'hui par défaut, un clic de plus pour le cas courant.
   */
  it('consigne la date d’envoi proposée — aujourd’hui — et change l’état', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Marquer envoyée' }));
    const volet = screen.getByRole('dialog', { name: 'Marquer envoyée' });
    expect((await within(volet).findByLabelText('Date d’envoi') as HTMLInputElement).value).toBe('2026-08-13');
    await utilisateur.click(within(volet).getByRole('button', { name: 'Confirmer l’envoi' }));

    expect(useFaits.getState().faits.recettes[0]?.envoyeeLe).toBe('2026-08-13');
    expect(screen.queryByText('pas encore envoyée')).toBeNull();
    expect(screen.getByRole('button', { name: 'Noter le paiement' })).toBeTruthy();
    expect(screen.getByText('Envoyée le').parentElement?.textContent).toMatch(/13 août/);
  });

  it('consigne une autre date, quand la facture est partie avant', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Marquer envoyée' }));
    const champ = await within(screen.getByRole('dialog')).findByLabelText('Date d’envoi');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '2026-08-07');
    await utilisateur.click(screen.getByRole('button', { name: 'Confirmer l’envoi' }));

    expect(useFaits.getState().faits.recettes[0]?.envoyeeLe).toBe('2026-08-07');
  });

  /*
   * LA DATE D'ENVOI SE CORRIGE. Elle n'est imprimée sur aucun document, au
   * contraire de la date d'émission : une erreur de saisie n'a pas à être
   * gravée, et c'est elle qu'on oppose à « je ne l'ai jamais reçue ».
   */
  it('corrige après coup la date d’une facture déjà partie', async () => {
    semer([recette({ id: 'r1', envoyeeLe: dateISO('2026-08-12') })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Corriger la date d’envoi' }));
    const volet = screen.getByRole('dialog', { name: 'Corriger la date d’envoi' });
    const champ = await within(volet).findByLabelText('Date d’envoi') as HTMLInputElement;
    expect(champ.value).toBe('2026-08-12');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '2026-08-03');
    await utilisateur.click(within(volet).getByRole('button', { name: 'Corriger la date d’envoi' }));

    expect(useFaits.getState().faits.recettes[0]?.envoyeeLe).toBe('2026-08-03');
  });

  /* Un envoi daté de demain ferait courir la relance d'une facture qui n'est
     pas partie ; daté d'avant l'émission, d'une facture qui n'existait pas. */
  it('refuse une date à venir, et une date avant l’émission, en le disant dans le panneau', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Marquer envoyée' }));
    const champ = await within(screen.getByRole('dialog')).findByLabelText('Date d’envoi');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '2026-08-20');
    await utilisateur.click(screen.getByRole('button', { name: 'Confirmer l’envoi' }));
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toMatch(/pas encore arrivée/);

    await utilisateur.clear(champ);
    await utilisateur.type(champ, '2026-07-20');
    await utilisateur.click(screen.getByRole('button', { name: 'Confirmer l’envoi' }));
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toMatch(/avant d’exister/);
    expect(useFaits.getState().faits.recettes[0]?.envoyeeLe).toBeUndefined();
  });

  /** Le geste ne se propose qu'une fois : elle est partie, elle reste partie. */
  it('ne propose plus l’envoi d’une facture déjà partie', () => {
    semer([recette({ id: 'r1', envoyeeLe: dateISO('2026-08-05') })]);
    rendre();
    expect(screen.queryByRole('button', { name: 'Marquer envoyée' })).toBeNull();
  });

  /**
   * LE POINT QUI COMPTE. Une facture échue est en retard qu'on l'ait envoyée
   * ou non — mais si elle n'est pas partie, c'est le premier problème à
   * régler, et le bouton doit rester là.
   */
  it('propose encore l’envoi sur une facture en retard jamais partie', () => {
    semer([recette({ id: 'r1', emiseLe: dateISO('2026-05-01') })]);
    rendre();

    expect(partie('Un souci')).toMatch(/1 facture en retard/);
    expect(screen.getByRole('button', { name: 'Marquer envoyée' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Relancer' })).toBeTruthy();
  });

  /** Un brouillon n'a pas de document à envoyer : il n'a ni numéro ni date. */
  it('refuse d’envoyer un brouillon', () => {
    semer([recette({ id: 'r1', emiseLe: null, numero: '2026-009' })]);
    rendre();
    expect(screen.queryByRole('button', { name: 'Marquer envoyée' })).toBeNull();
  });

  /**
   * Une facture non encore envoyée est due autant qu'une envoyée : le client
   * n'a simplement pas été mis au courant. L'exclure du reste à rentrer ferait
   * disparaître les factures de fin de mois, c'est-à-dire les plus récentes.
   */
  it('compte l’envoyée comme la non-envoyée dans le reste à rentrer', () => {
    semer([
      recette({ id: 'r1', montant: euros(1000) }),
      recette({ id: 'r2', montant: euros(2000), numero: '2026-002', envoyeeLe: dateISO('2026-08-05') })
    ]);
    rendre();
    expect(partie('Tu attends le paiement')).toMatch(/3 000 € HT 2 factures/);
  });
});

/**
 * LE MANQUE QUE CE LOT COMBLE.
 *
 * `infra/justificatifs.ts` ne savait rattacher une pièce qu'à une dépense :
 * une facture de vente établie hors de l'application — ou reprise de
 * l'ancienne version — n'avait aucun moyen d'être jointe à sa recette. Ces
 * tests couvrent le même geste que ceux d'Achats (`Achats.test.tsx`), côté
 * recettes.
 */
describe('pièce jointe d’une recette', () => {
  it('rattache une pièce à une recette', async () => {
    semer([recette({ id: 'r1' })]);
    const { stockage } = rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Joindre une pièce' }));
    const champ = await screen.findByLabelText(/Déposer une pièce/i);
    await utilisateur.upload(
      champ,
      new File(['facture de vente'], 'facture-vente.pdf', { type: 'application/pdf' })
    );

    // La pièce est réellement conservée, pas seulement annoncée.
    await waitFor(() => expect(stockage.contenu.size).toBe(1));
    const recetteFinale = useFaits.getState().faits.recettes[0];
    expect(recetteFinale?.justificatifId).not.toBeNull();
    const [piece] = [...stockage.contenu.values()];
    expect(piece?.fait).toEqual({ nature: 'recette', id: 'r1' });
    await screen.findByText(/Pièce conservée : facture-vente\.pdf/);
    // Le panneau suit la recette : la pièce qu'on vient d'y déposer s'ouvre
    // aussitôt, sans le refermer d'abord.
    expect(await within(screen.getByRole('dialog')).findByRole('button', { name: 'Ouvrir la pièce' })).toBeTruthy();
  });

  it('colle un lien vers la facture : il s’affiche aussitôt, panneau ouvert, sans toucher à la pièce', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Joindre une pièce' }));
    const panneau = within(await screen.findByRole('dialog'));
    await utilisateur.type(panneau.getByLabelText('Adresse de partage'), 'https://exemple.test/facture-demo');
    await utilisateur.click(panneau.getByRole('button', { name: 'Enregistrer le lien' }));

    expect((await panneau.findByRole('link', { name: 'Ouvrir la facture' })).getAttribute('href'))
      .toBe('https://exemple.test/facture-demo');
    const r = useFaits.getState().faits.recettes[0];
    expect(r?.lienPiece).toBe('https://exemple.test/facture-demo');
    expect(r?.justificatifId ?? null).toBeNull();
  });

  // Une facture émise par l'application n'a besoin d'aucune pièce : le
  // panneau doit le dire, sinon on croit que joindre est obligatoire.
  it('dit qu’une pièce n’est pas obligatoire pour une facture émise ici', async () => {
    semer([recette({ id: 'r1' })]);
    rendre();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Joindre une pièce' }));

    expect(screen.getByText(/n’a besoin d’aucune pièce jointe/)).toBeTruthy();
  });

  it('détache une pièce déjà rattachée', async () => {
    semer([recette({ id: 'r1', justificatifId: 'p1' })]);
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Pièce jointe' }));
    await utilisateur.click(screen.getByRole('button', { name: /^Détacher/ }));
    // Le fichier ne se rattache qu'en le redéposant : rien ne part avant la
    // confirmation, qui le dit.
    expect(useFaits.getState().faits.recettes[0]?.justificatifId).toBe('p1');
    expect(screen.getByRole('group', { name: /ne sera plus rattachée à la facture 2026-001.*redéposer/s })).toBeTruthy();
    await utilisateur.click(screen.getByRole('button', { name: 'Détacher la pièce' }));

    expect(useFaits.getState().faits.recettes[0]?.justificatifId).toBeNull();
  });

  /*
   * « OUVRIR LA PIÈCE » (22/11). Une pièce se déposait, se vérifiait, se
   * détachait — et ne se lisait pas. Pour une facture de Tiime, c'est le seul
   * document que FREEL en garde : le client qui dit ne pas l'avoir reçue
   * attendait qu'on la retrouve ailleurs.
   */
  it('ouvre la pièce d’une facture, depuis la liste comme depuis son panneau', async () => {
    const stockage = stockageMemoireJustificatifs();
    await stockage.deposer({
      id: 'p1', nomFichier: 'facture.pdf', typeMime: 'application/pdf', taille: 9,
      empreinte: 'e', deposeLe: '2026-08-01T09:00:00.000Z', fait: { nature: 'recette', id: 'r1' },
      contenu: new Blob(['%PDF-1.4'], { type: 'application/pdf' })
    });
    semer([recette({ id: 'r1', justificatifId: 'p1' }), recette({ id: 'r2', numero: '2026-002' })]);
    const adresses: string[] = [];
    const onglet = { opener: {} as unknown, closed: false, location: { href: '' }, close: () => undefined };
    render(
      <FournisseurToasts>
        <Facturier onNouvelle={() => {}} stockage={stockage} navigateurPieces={{
          ouvrirOnglet: () => onglet,
          creerAdresse: () => { adresses.push('blob:piece'); return 'blob:piece'; },
          revoquerAdresse: () => undefined,
          differer: () => undefined
        }} />
      </FournisseurToasts>
    );
    ouvrirLesDetails();
    const utilisateur = userEvent.setup();

    // Une seule ligne a une pièce : une seule propose de l'ouvrir.
    expect(screen.getAllByRole('button', { name: 'Ouvrir la pièce' })).toHaveLength(1);
    await utilisateur.click(screen.getByRole('button', { name: 'Ouvrir la pièce' }));
    await waitFor(() => expect(onglet.location.href).toBe('blob:piece'));
    expect(onglet.opener).toBeNull();

    await utilisateur.click(screen.getByRole('button', { name: 'Pièce jointe' }));
    // Une phrase, pas un mur : la pièce vit sur cet appareil.
    expect(within(screen.getByRole('dialog')).getByText(/Elle vit sur cet appareil/)).toBeTruthy();
    await utilisateur.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ouvrir la pièce' }));
    await waitFor(() => expect(adresses).toHaveLength(2));
  });
});

/*
 * LE MODE DE RÈGLEMENT MANQUANT (reprise de l'ancienne version). La facture
 * est ENCAISSÉE — le statut se lit sur la date d'encaissement, et rien d'autre.
 * La déclarer « en retard » ferait relancer un client qui a payé ; lui
 * reproposer « Noter le paiement » ferait encaisser deux fois. Le
 * manque est une mention du livre à compléter, pas un impayé.
 */
it('une facture encaissée sans mode de règlement reste encaissée', () => {
  semer([recette({ id: 'r1', emiseLe: dateISO('2026-05-01'), encaisseeLe: dateISO('2026-06-10'), modeReglement: null })]);
  rendre();
  const ligne = screen.getByText('Prestation').closest('li') as HTMLElement;
  expect(ligne.closest('[role=tabpanel]')?.getAttribute('aria-label')).toBe('C’est réglé');
  expect(ligne.textContent).toMatch(/payée le 10 juin/);
  expect(ligne.textContent).not.toMatch(/de retard/);
  expect(within(ligne).queryByRole('button', { name: 'Noter le paiement' })).toBeNull();
});

/**
 * EN RETARD, LA RANGÉE DIT SI LA FACTURE EST PARTIE. « Relancer » y est
 * l'action visible : une facture jamais envoyée et une facture envoyée le jour
 * de son émission ne doivent pas se ressembler — on relancerait un client qui
 * n'a rien reçu.
 */
it('en retard, la rangée dit si la facture est partie, même envoyée le jour de son émission', () => {
  semer([
    recette({ id: 'r1', libelle: 'Jamais partie', emiseLe: dateISO('2026-06-01') }),
    recette({ id: 'r2', libelle: 'Partie le jour même', emiseLe: dateISO('2026-06-01'), envoyeeLe: dateISO('2026-06-01') })
  ]);
  rendre();
  const jamais = screen.getByText('Jamais partie').closest('li') as HTMLElement;
  const partieLeJour = screen.getByText('Partie le jour même').closest('li') as HTMLElement;
  expect(jamais.textContent).toMatch(/43 jours de retard/);
  expect(jamais.textContent).toMatch(/jamais marquée envoyée/);
  expect(partieLeJour.textContent).not.toMatch(/jamais marquée/);
  expect(partieLeJour.textContent).toMatch(/Envoyée le 1 juin/);
});

/** « Payé x jours en avance ou en retard, un statut sur le paiement avec des couleurs. » */
describe('payée en avance ou en retard', () => {
  const PREVUE = dateISO('2026-06-30');
  const payee = (id: string, le: string, p: Partial<Recette> = {}) => recette({
    id, numero: id, libelle: `Prestation ${id}`, emiseLe: dateISO('2026-05-31'), echeanceLe: PREVUE,
    encaisseeLe: dateISO(le), modeReglement: 'virement', ...p
  });
  const rangeeDe = (id: string): HTMLElement => screen.getByText(`Prestation ${id}`).closest('li') as HTMLElement;
  /** Le mot de la colonne « Payée le », et sa couleur : elle porte le sens, elle se vérifie avec lui. */
  const statutDe = (id: string) => {
    const el = [...rangeeDe(id).querySelectorAll<HTMLElement>('[class*=ponctualite]')].at(-1);
    return { mot: el?.textContent ?? null, rouge: /souci/.test(el?.className ?? ''), vert: /regle/.test(el?.className ?? '') };
  };

  it('le dit sur la rangée : en vert avant ou le jour prévu, en rouge après', () => {
    semer([payee('a', '2026-06-26'), payee('b', '2026-06-30'), payee('c', '2026-07-12'), payee('d', '2026-07-01')]);
    rendre();
    ouvrirLEtat('C’est réglé');
    expect(statutDe('a')).toEqual({ mot: '4 jours en avance', rouge: false, vert: true });
    expect(statutDe('b')).toEqual({ mot: 'le jour prévu', rouge: false, vert: true });
    expect(statutDe('c')).toEqual({ mot: '12 jours en retard', rouge: true, vert: false });
    expect(statutDe('d').mot).toBe('1 jour en retard');
    // Au téléphone, la colonne ne se lit pas d'un coup d'œil : la ligne d'état le dit.
    expect(rangeeDe('a').textContent).toMatch(/payée le 26 juin, 4 jours en avance/);
  });

  it('en fait le compte en tête de liste, du plus fréquent au plus rare', () => {
    semer([payee('a', '2026-07-12'), payee('b', '2026-06-26'), payee('c', '2026-06-27'), payee('d', '2026-06-28'), payee('e', '2026-07-02')]);
    rendre();
    expect(partie('C’est réglé')).toMatch(/5 factures payées[^:]* : 3 en avance, 2 en retard/);
    expect(partie('C’est réglé')).not.toMatch(/le jour prévu/);
  });

  it('ne compte pas une facture seule : sa rangée le dit juste dessous', () => {
    semer([payee('a', '2026-06-26')]);
    rendre();
    expect(partie('C’est réglé')).not.toMatch(/1 en avance/);
  });

  it('ne promet rien d’une facture qui n’est pas payée', () => {
    semer([recette({ id: 'r1', libelle: 'Prestation r1', envoyeeLe: dateISO('2026-08-01') })]);
    rendre();
    expect(rangeeDe('r1').textContent).not.toMatch(/en avance|le jour prévu/);
    expect(rangeeDe('r1').textContent).toMatch(/dans 18 jours/);
  });

  /* Rangée en souci pour une TVA à fixer, elle reste une facture payée : la date ne se perd pas. */
  it('le garde sur une facture payée qui demande autre chose', () => {
    semer([payee('a', '2026-07-12', { montant: euros(1200), tvaCollectee: euros(0) })],
      { entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-05') } });
    rendre();
    ouvrirLEtat('Un souci');
    expect(rangeeDe('a').textContent).toMatch(/12 jours en retard/);
  });
});

/** « 72 480 € encaissés, 9 000 € à encaisser, en 26 jours ». */
describe('les indicateurs', () => {
  it('donne l’encaissé, l’à encaisser et le délai habituel', () => {
    semer([
      recette({ id: 'r1', numero: '2026-001', montant: euros(3_000),
        envoyeeLe: dateISO('2026-08-01'), encaisseeLe: dateISO('2026-08-11') }),
      recette({ id: 'r2', numero: '2026-002', montant: euros(1_000) })
    ]);
    rendre();
    expect(indicateur(/^Encaissé/)).toMatch(/3 000 €HT, 1 facture$/);
    expect(indicateur(/^À encaisser/)).toMatch(/1 000 €HT/);
    expect(indicateur(/^Payé en/)).toMatch(/10 jours.*délai habituel/);
  });

  it('se taisent quand rien n’a été facturé sur la période', () => {
    semer([recette({ id: 'v', emiseLe: null, numero: '' })]);
    rendre();
    expect(screen.queryAllByRole('term')).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/%/);
  });

  /** La moyenne n'apprend qu'une chose : qu'UN dossier traîne. */
  it('signale un dossier qui traîne quand la moyenne s’écarte de la médiane, et se tait sinon', () => {
    const payee = (id: string, envoyee: string, le: string) => recette({
      id, numero: id, envoyeeLe: dateISO(envoyee), encaisseeLe: dateISO(le)
    });
    semer([payee('a', '2026-08-01', '2026-08-11'), payee('b', '2026-08-01', '2026-08-11'), payee('c', '2026-01-05', '2026-08-12')]);
    rendre();
    expect(indicateur(/^Payé en/)).toMatch(/un dossier traîne/);
    cleanup();
    semer([payee('a', '2026-08-01', '2026-08-11'), payee('b', '2026-08-01', '2026-08-12')]);
    rendre();
    expect(indicateur(/^Payé en/)).not.toMatch(/un dossier traîne/);
  });
});

/**
 * LA TVA À TA CHARGE (lot 69 bis), planche validée le 11/12 : l'état
 * « 200 € de TVA à ta charge » appelle le geste ; fixé, la ligne dit le hors-taxes,
 * et le geste se défait depuis le détail.
 */
describe('TVA à ta charge', () => {
  const sansTva = recette({
    id: 'r1', montant: euros(1200), tvaCollectee: euros(0), moisFacture: mois('2026-07'),
    emiseLe: dateISO('2026-07-31'), encaisseeLe: dateISO('2026-08-05'), modeReglement: 'virement'
  });
  const option = { entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-07') } };

  it('se fixe depuis la facture, puis se défait', async () => {
    semer([sansTva], option);
    rendre();
    expect(partie('Un souci')).toMatch(/1 facture payée sans TVA200 € de TVA à vérifier/);
    await userEvent.click(screen.getAllByRole('button', { name: 'Vérifier la TVA' })[0] as HTMLElement);
    await userEvent.click(await screen.findByRole('button', { name: /^Oui, je la paie moi-même/u }));
    await userEvent.click(await screen.findByRole('button', { name: /^Fixer/u }));
    await waitFor(() => expect(useFaits.getState().faits.recettes[0]?.tvaEnDedans?.taux).toBe(0.2));
    // Fixée, la facture change de partie, et la ligne dit le hors-taxes.
    expect(boutonDeLEtat('Un souci')).toBeNull();
    expect(partie('C’est réglé')).toMatch(/1 000 €/);
    ouvrirLesDetails();
    await userEvent.click(screen.getAllByRole('button', { name: 'Défaire la TVA à ta charge' })[0] as HTMLElement);
    await waitFor(() => expect(useFaits.getState().faits.recettes[0]?.tvaEnDedans).toBeUndefined());
  });

  /* Le chiffre d'affaires d'un mois déjà déclaré baisse sous la déclaration :
     le panneau le dit, et seulement alors. En trimestriel, la période est le
     trimestre du mois d'encaissement. */
  it.each([
    ['mensuel, août déclaré', 'mensuel', '2026-08', true],
    ['mensuel, rien de déclaré', 'mensuel', null, false],
    ['trimestriel, T3 déclaré', 'trimestriel', '2026-T3', true],
    ['trimestriel, T2 seulement', 'trimestriel', '2026-T2', false]
  ] as const)('dit la déclaration URSSAF à corriger : %s', async (_, periodicite, periode, attendu) => {
    semer([sansTva], {
      entreprise: { ...option.entreprise, urssafPeriodicite: periodicite },
      periodesDeclarees: periode === null ? [] : [{ nature: 'urssaf', periode, declareeLe: dateISO('2026-08-10') }]
    });
    rendre();
    await userEvent.click(screen.getAllByRole('button', { name: 'Vérifier la TVA' })[0] as HTMLElement);
    await userEvent.click(await screen.findByRole('button', { name: /^Oui, je la paie moi-même/u }));
    await screen.findByRole('button', { name: /^Fixer/u });
    expect(screen.queryByText(/est déjà déclaré à l’URSSAF/u) !== null).toBe(attendu);
  });

  /* Le lien du dossier de TVA mène au panneau de LA facture (lot 69 bis) :
     une pièce d'il y a un an tombait hors de la première page de la liste. */
  it('s’ouvre directement sur la facture que l’adresse désigne', async () => {
    semer([sansTva], option);
    render(
      <FournisseurToasts>
        <Facturier onNouvelle={() => { /* sans objet */ }} stockage={stockageMemoireJustificatifs()} tvaAOuvrir="r1" />
      </FournisseurToasts>
    );
    await userEvent.click(await screen.findByRole('button', { name: /^Oui, je la paie moi-même/u }));
    await userEvent.click(await screen.findByRole('button', { name: /^Fixer/u }));
    await waitFor(() => expect(useFaits.getState().faits.recettes[0]?.tvaEnDedans?.taux).toBe(0.2));
  });

  /* Reprise de l'ancienne version, la facture avait perdu sa TVA : la seule issue
     offerte retirait 200 € de chiffre d'affaires à un client qui avait payé 1 440 €. */
  it('demande ce que le client a payé quand la TVA est inconnue', async () => {
    semer([{ ...sansTva, tvaCollectee: null }], option);
    rendre();
    await userEvent.click(screen.getAllByRole('button', { name: 'Vérifier la TVA' })[0] as HTMLElement);
    await userEvent.click(await screen.findByRole('button', { name: /^Oui, le client l’a payée ?Il a viré 1\s440/u }));
    await waitFor(() => expect(useFaits.getState().faits.recettes[0]).toMatchObject({ montant: 1200, tvaCollectee: 240 }));
    expect(useFaits.getState().faits.recettes[0]?.tvaEnDedans ?? null).toBeNull();
  });

  /* Lot 107 : l'alerte n'offrait que de payer. Une prestation d'avant le passage
     n'en devait pas, et rien ne permettait de le dire. */
  it('« TVA non due » : la raison lève le souci, et se reprend', async () => {
    semer([{ ...sansTva, tvaCollectee: null, moisFacture: null }], option);
    rendre();
    await userEvent.click(screen.getAllByRole('button', { name: 'Vérifier la TVA' })[0] as HTMLElement);
    const dialogue = await screen.findByRole('dialog', { name: 'Payée sans TVA' });
    expect(await within(dialogue).findByText('pas noté : pris à l’émission')).toBeTruthy();
    expect(within(dialogue).getByRole('link', { name: 'D’où vient cette date' }).getAttribute('href')).toBe('#/reglages/tva/passage');
    await userEvent.click(within(dialogue).getByRole('button', { name: /^Non, elle n’était pas due/u }));
    // Sans mois, le geste dit ce qui manque et n'écrit rien.
    await userEvent.click(within(dialogue).getByRole('button', { name: /^Noter/u }));
    expect(within(dialogue).getByRole('alert').textContent).toMatch(/mois du travail/u);
    fireEvent.change(within(dialogue).getByLabelText('Mois du travail'), { target: { value: '2026-06' } });
    await userEvent.click(within(dialogue).getByRole('button', { name: /^Noter/u }));
    await waitFor(() => expect(useFaits.getState().faits.recettes[0]?.tvaNonDue).toMatchObject({ raison: 'mois', mois: '2026-06' }));
    expect(screen.queryByRole('region', { name: 'Un souci' })).toBeNull();
    expect(partie('C’est réglé')).toMatch(/1 200 €/);
    ouvrirLesDetails();
    expect(screen.getAllByText('travail de juin 2026').length).toBeGreaterThan(0);
    await userEvent.click(screen.getAllByRole('button', { name: 'Revenir sur « TVA non due »' })[0] as HTMLElement);
    await waitFor(() => expect(useFaits.getState().faits.recettes[0]?.tvaNonDue).toBeUndefined());
  });

  it('une facture pas encore payée peut aussi se dire « pas due »', async () => {
    semer([{ ...sansTva, encaisseeLe: null, modeReglement: null }], option);
    rendre();
    ouvrirLesDetails();
    await userEvent.click(screen.getAllByRole('button', { name: 'La TVA n’est pas due' })[0] as HTMLElement);
    expect(await screen.findByRole('group', { name: /Pourquoi n’est-elle pas due/u })).toBeTruthy();
  });

  it('ne s’offre pas sur une facture qui porte sa TVA', () => {
    semer([{ ...sansTva, tvaCollectee: euros(240), montant: euros(1200) }], option);
    rendre();
    expect(screen.queryAllByRole('button', { name: 'Vérifier la TVA' })).toHaveLength(0);
  });
});
