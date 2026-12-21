/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { euros, dateISO } from '../../domain/types';
import type { FluxDuMois } from '../../state/selecteurs';
import { FluxCard } from './FluxCard';

afterEach(cleanup);

const RIEN = {};

const FLUX: FluxDuMois = {
  entrees: {
    encaisse: euros(4000),
    enAttente: euros(1500),
    lignes: [
      {
        id: 'r1', libelle: 'Client de démo', montant: euros(4000),
        date: dateISO('2026-08-04'), regle: true
      },
      {
        id: 'r2', libelle: 'Autre client', montant: euros(1500),
        date: dateISO('2026-07-02'), regle: false
      }
    ]
  },
  sorties: {
    total: euros(980), constate: euros(200), aProvisionner: euros(780),
    payeCeMois: euros(0), aPayerCeMois: euros(0), echeancesPlusTard: euros(0), aPayerPlusTard: euros(780), lignes: []
  },
  remuneration: { versable: euros(2500), provisions: euros(980), impotAMettreDeCote: null }
};

describe('le flux du mois', () => {
  it('montre les entrées et le dû côte à côte', () => {
    render(<FluxCard flux={FLUX} periode="août 2026" {...RIEN} />);
    expect(screen.getByText('Entrées')).toBeTruthy();
    // La colonne porte le dû du jour : « Dû », pas « Sorties » (E3).
    expect(screen.getByText('À payer ce mois\u2011ci')).toBeTruthy();
  });

  /**
   * « Dû · 20 945 € » en décembre, dont 20 731 € qui ne tombent qu'en 2027
   * (lot 79) : la tête ne porte que le mois ; le reste du dû reste lisible.
   */
  it('met en tête ce qui est à payer ce mois-ci, et le reste du dû plus tard', () => {
    const decembre: FluxDuMois = {
      ...FLUX,
      sorties: { ...FLUX.sorties, total: euros(20945), payeCeMois: euros(120), aPayerCeMois: euros(214), aPayerPlusTard: euros(20731) }
    };
    render(<FluxCard flux={decembre} periode="décembre 2026" {...RIEN} />);
    const colonne = screen.getByText('À payer ce mois\u2011ci').parentElement as HTMLElement;
    const texte = (colonne.textContent ?? '').replace(/\s/gu, '');
    expect(texte).toMatch(/^Àpayercemois\u2011ci214€/u);
    expect(texte).not.toContain('20945');
    expect(texte).toContain('120€déjàpayé·20731€àpayerplustard');
  });

  // Le montant de la note a ses lignes : les échéances saisies des mois
  // suivants, puis ce qui n'est pas encore appelé.
  it('montre les lignes qui font « à payer plus tard »', () => {
    const plusTard: FluxDuMois = {
      ...FLUX,
      sorties: { ...FLUX.sorties, echeancesPlusTard: euros(1000), aProvisionner: euros(780), aPayerPlusTard: euros(1780) }
    };
    render(<FluxCard flux={plusTard} periode="août 2026" {...RIEN} onPayer={vi.fn()} />);
    const colonne = screen.getByText('À payer ce mois\u2011ci').parentElement as HTMLElement;
    const ligne = within(colonne).getByText('Échéances des mois suivants').closest('a');
    expect(ligne?.getAttribute('href')).toBe('#/obligations');
    expect((ligne?.textContent ?? '').replace(/\s/gu, '')).toContain('1000€');
    expect((colonne.textContent ?? '').replace(/\s/gu, '')).toContain('1780€àpayerplustard');
  });

  it('chiffre ce qui reste en attente de règlement', () => {
    render(<FluxCard flux={FLUX} periode="août 2026" {...RIEN} />);
    const note = (screen.getByText('Entrées').parentElement as HTMLElement).querySelector('p');
    expect(note?.textContent).toMatch(/1\s*500.*en attente/u);
  });

  /**
   * Le point dur. Tant qu'aucune échéance n'est saisie, la liste est vide —
   * mais la dette existe : elle naît de l'encaissement. Un total tiré de la
   * liste afficherait « 0 € de sorties » à quelqu'un qui doit des milliers
   * d'euros de cotisations, ce qui est le pire chiffre possible sur cet écran.
   */
  it('chiffre les sorties même sans aucune échéance listée', () => {
    render(<FluxCard flux={FLUX} periode="août 2026" {...RIEN} />);
    expect(screen.getAllByText(/pas encore appelé/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('À payer plus tard, sur tes encaissements').length).toBeGreaterThan(0);
    expect(screen.queryByText('Charges sur encaissements')).toBeNull();
  });

  /* La carte est sous celle du solde, qui dit déjà « À te verser » et porte
     « Verser sur mon compte » : les répéter faisait deux fois le même chiffre
     et deux boutons pour un geste (propriétaire, 6/12). */
  it('ne répète ni l’« à te verser » ni le bouton de versement', () => {
    render(<FluxCard flux={FLUX} periode="août 2026" {...RIEN} />);
    expect(screen.queryByText('À te verser')).toBeNull();
    expect(screen.queryAllByRole('link', { name: /Verser/ })).toHaveLength(0);
  });
});

/**
 * LE DÉTAIL SORT DES COLONNES.
 *
 * Trois colonnes tiennent dans 390 px ; trois LISTES, non. Le détail est donc
 * groupé sous un seul dépliant, en pleine largeur — plutôt que de masquer les
 * montants du détail sur téléphone comme le fait la maquette, ce qui reviendrait
 * à proposer un « voir le détail » qui ne détaille rien.
 */
describe('le détail', () => {
  it('reste replié tant qu’on ne le demande pas', () => {
    render(<FluxCard flux={FLUX} periode="août 2026" {...RIEN} />);
    const bouton = screen.getByRole('button', { name: 'Voir le détail' });
    expect(bouton.getAttribute('aria-expanded')).toBe('false');
    // Le conteneur existe — `aria-controls` le désigne —, son contenu arrive
    // au premier dépliage.
    const conteneur = document.getElementById(bouton.getAttribute('aria-controls') as string);
    expect(conteneur?.hidden).toBe(true);
  });

  it('ouvre les listes de toutes les colonnes d’un seul geste', async () => {
    render(<FluxCard flux={FLUX} periode="août 2026" {...RIEN} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Voir le détail' }));

    expect(await screen.findByText(/Encaissements \(2\)/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Masquer le détail' })).toBeTruthy();
  });

  // Les montants du détail sont la raison d'être du détail : ils survivent au
  // portrait, à la différence de la maquette.
  it('garde les montants dans les lignes de détail', async () => {
    render(<FluxCard flux={FLUX} periode="août 2026" {...RIEN} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Voir le détail' }));
    const bouton = () => screen.getByRole('button', { name: 'Masquer le détail' });

    const details = document.getElementById(bouton().getAttribute('aria-controls') as string) as HTMLElement;
    const ligne = (await within(details).findByText(/Client de démo/)).closest('li') as HTMLElement;
    expect(ligne.textContent).toMatch(/4\s*000/u);
  });

  /**
   * Un dépliant vide s'ouvre sur du néant, et apprend que les dépliants ne
   * contiennent rien.
   */
  it('ne s’offre pas quand il n’y a rien à déplier', () => {
    const vide: FluxDuMois = {
      ...FLUX,
      entrees: { ...FLUX.entrees, lignes: [] },
      sorties: { ...FLUX.sorties, aProvisionner: euros(0), lignes: [] }
    };
    render(<FluxCard flux={vide} periode="août 2026" {...RIEN} />);
    expect(screen.queryByRole('button', { name: /détail/ })).toBeNull();
  });
});

/**
 * CHAQUE LIGNE A SON STATUT, ET LE STATUT MÈNE OÙ IL SE MET À JOUR.
 *
 * Un total seul ne dit pas QUI n'a pas payé. Le handoff met sous chaque
 * colonne ses lignes, avec une pastille — et « clique un statut pour le
 * mettre à jour ».
 */
describe('les lignes et leurs pastilles', () => {
  const avecRetard: FluxDuMois = {
    ...FLUX,
    entrees: {
      ...FLUX.entrees,
      lignes: [...FLUX.entrees.lignes, {
        id: 'r3', libelle: 'Client en retard', montant: euros(1200),
        date: dateISO('2026-05-02'), regle: false, enRetard: true
      }]
    }
  };

  it('distingue encaissé, en attente et en retard', () => {
    render(<FluxCard flux={avecRetard} periode="août 2026" {...RIEN} />);
    const colonne = screen.getByText('Entrées').parentElement as HTMLElement;
    const pastille = (nom: string) =>
      within(colonne).getByText(nom).closest('a')?.textContent ?? '';
    expect(pastille('Client de démo')).toMatch(/encaissé/);
    expect(pastille('Autre client')).toMatch(/en attente/);
    expect(pastille('Client en retard')).toMatch(/en retard/);
  });

  // La liste des factures est un onglet d'Activité (formule A du rail).
  it('mène une facture à la liste des factures, une sortie à l’échéancier', () => {
    render(<FluxCard flux={avecRetard} periode="août 2026" {...RIEN} />);
    const entrees = screen.getByText('Entrées').parentElement as HTMLElement;
    const sorties = screen.getByText('À payer ce mois\u2011ci').parentElement as HTMLElement;
    expect(within(entrees).getByText('Autre client').closest('a')?.getAttribute('href')).toBe('#/factures');
    expect(within(sorties).getByText('À payer plus tard, sur tes encaissements').closest('a')?.getAttribute('href')).toBe('#/obligations');
  });

  /**
   * « Clique un statut pour le mettre à jour » : sur le Pilote, la pastille
   * d'une facture qui attend son argent ouvre le panneau qui la pointe, au lieu
   * d'emmener la chercher dans le facturier.
   */
  it('ouvre le pointage d’une facture en attente ou en retard, pas d’une facture encaissée', async () => {
    const onPointer = vi.fn();
    render(<FluxCard flux={avecRetard} periode="août 2026" {...RIEN} onPointer={onPointer} />);
    const entrees = screen.getByText('Entrées').parentElement as HTMLElement;

    await userEvent.click(within(entrees).getByRole('button', { name: /Client en retard.*pointer l’encaissement/ }));
    expect(onPointer).toHaveBeenCalledWith('r3');

    expect(within(entrees).getByText('Client de démo').closest('a')?.getAttribute('href')).toBe('#/factures');
    const sorties = screen.getByText('À payer ce mois\u2011ci').parentElement as HTMLElement;
    expect(within(sorties).queryByRole('button')).toBeNull();
  });

  /**
   * Côté Sorties, le même geste : la pastille d'une échéance à payer ouvre son
   * pointage. « À payer plus tard » n'est pas une échéance mais une
   * estimation — rien à payer — et garde son lien.
   */
  it('ouvre le paiement d’une échéance à payer, pas celui d’une estimation ni d’une payée', async () => {
    const onPayer = vi.fn();
    const avecEcheances: FluxDuMois = {
      ...FLUX,
      sorties: {
        ...FLUX.sorties,
        lignes: [
          { id: 'e-payee', libelle: 'TVA', montant: euros(300), date: dateISO('2026-08-01'), regle: true },
          { id: 'e-retard', libelle: 'Cotisations URSSAF', montant: euros(900), date: dateISO('2026-07-05'), regle: false, enRetard: true }
        ]
      }
    };
    render(<FluxCard flux={avecEcheances} periode="août 2026" {...RIEN} onPayer={onPayer} />);
    const sorties = screen.getByText('À payer ce mois\u2011ci').parentElement as HTMLElement;

    await userEvent.click(within(sorties).getByRole('button', { name: /Cotisations URSSAF.*pointer le paiement/ }));
    expect(onPayer).toHaveBeenCalledWith('e-retard');
    expect(within(sorties).getByText('TVA').closest('a')?.getAttribute('href')).toBe('#/obligations');
    expect(within(sorties).getByText('À payer plus tard, sur tes encaissements').closest('a')?.getAttribute('href')).toBe('#/obligations');
  });

  it('fait de même dans le détail déplié, la seule vue des lignes sur téléphone', async () => {
    const onPointer = vi.fn();
    render(<FluxCard flux={avecRetard} periode="août 2026" {...RIEN} onPointer={onPointer} />);
    await userEvent.click(screen.getByRole('button', { name: 'Voir le détail' }));

    await userEvent.click(await screen.findByRole('button', { name: /pointer l’encaissement : Autre client/ }));
    expect(onPointer).toHaveBeenCalledWith('r2');
  });
});


