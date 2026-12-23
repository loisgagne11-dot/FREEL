/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ouvrirLEtat, texteDeLEtat } from '../../test/unEtat';
import { dateISO, euros, ratio } from '../../domain/types';
import { type Depense, type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Releve } from './Releve';

afterEach(cleanup);

beforeEach(() => {
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

function semer(modifications: Partial<Faits> = {}): void {
  useFaits.setState({ faits: { ...faitsVides(), ...modifications } });
}

const depense = (m: Partial<Depense> = {}): Depense => ({
  id: 'dep-1', libelle: 'Abonnement', fournisseur: 'Fournisseur',
  provenance: 'france', montantTtc: euros(120), tauxTva: ratio(0.20),
  payeeLe: dateISO('2026-07-15'), justificatifId: null,
  rapprochement: 'en_attente', ...m
});

/** Payée dix jours plus tôt : le même jour, montant et date suffiraient à la ranger seule. */
const aDemander = (): Depense => depense({ payeeLe: dateISO('2026-07-05') });

const CSV = [
  'Date;Libellé;Montant',
  '15/07/2026;PRLV ABONNEMENT;-120,00',
  '20/07/2026;FRAIS DE TENUE DE COMPTE;-4,50'
].join('\n');

const fichier = (contenu = CSV, nom = 'releve.csv') =>
  new File([contenu], nom, { type: 'text/csv' });

async function importer(contenu = CSV) {
  const utilisateur = userEvent.setup();
  await utilisateur.upload(screen.getByLabelText(/Fichier du relevé/i), fichier(contenu));
  await waitFor(() =>
    expect(useFaits.getState().faits.mouvementsBancaires.length).toBeGreaterThan(0));
  return utilisateur;
}

const ligneDe = (libelle: string): HTMLElement => screen.getByText(libelle).closest('li') as HTMLElement;

/** Renommer, retirer, effacer : repliés en bas de la fenêtre, on n'y vient qu'exprès. */
const tesComptes = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: /^(Tes comptes|Effacer le relevé)/ }));
const texteDe = texteDeLEtat;
/** Les fenêtres se téléchargent au premier toucher : la première fois prend plus d'une seconde. */
const LONG = { timeout: 5000 };

/** Les classements moins probables sont derrière « Autre chose » : la question, elle, a sa réponse d'un clic. */
async function autreChose(u: ReturnType<typeof userEvent.setup>, libelle: string): Promise<HTMLElement> {
  await u.click(within(ligneDe(libelle)).getByRole('button', { name: /^(Autre chose|Répondre)$/ }));
  return screen.findByRole('dialog', { name: 'C’est quoi ?' }, LONG);
}

/** « Un virement pour moi », puis tout pour soi ou une part d'impôt. */
async function pourMoi(u: ReturnType<typeof userEvent.setup>, libelle: string, suite: RegExp): Promise<HTMLElement> {
  const d = await autreChose(u, libelle);
  await u.click(within(d).getByRole('button', { name: /^Un virement pour moi/ }));
  await u.click(within(d).getByRole('button', { name: suite }));
  return d;
}

describe('« Importer », au milieu de la liste', () => {
  /** Ce que le défilement fait dans un navigateur : le formulaire au-dessus du corps visible, ou dedans. */
  function defiler(horsDeVue: boolean): void {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const haut = this.className.includes('corps') ? 60 : horsDeVue ? -500 : 60;
      return { top: haut, bottom: haut + 100 } as DOMRect;
    });
  }
  const champ = (): HTMLElement | null => screen.queryByLabelText(/Fichier du relevé/i);

  it('amène le formulaire à l’écran, qu’il soit fermé ou déjà ouvert plus haut', async () => {
    const amener = vi.fn();
    Element.prototype.scrollIntoView = amener;
    try {
      render(<Releve entree="tout" />);
      const bouton = screen.getByRole('button', { name: 'Importer' });
      defiler(true);
      await userEvent.click(bouton);
      expect(champ()).not.toBeNull();
      expect(amener).toHaveBeenCalledTimes(1);
      await userEvent.click(bouton);
      expect(champ()).not.toBeNull();
      expect(amener).toHaveBeenCalledTimes(2);
      // En vue, il se replie : c'est le seul moyen de rendre la place à la liste.
      defiler(false);
      await userEvent.click(bouton);
      expect(champ()).toBeNull();
    } finally {
      vi.restoreAllMocks();
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('le même fichier se reprend après un refus', async () => {
    render(<Releve />);
    const input = champ() as HTMLInputElement;
    const vide = vi.spyOn(input, 'value', 'set');
    await userEvent.click(input);
    expect(vide).toHaveBeenCalledWith('');
  });
});

describe('import', () => {
  it('enregistre les opérations du fichier', async () => {
    render(<Releve />);
    await importer();
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(2);
    await screen.findByText(/2 opération\(s\) ajoutée\(s\)/);
  });

  // Il n'existe pas de format d'export bancaire : une colonne mal interprétée
  // produirait des montants plausibles, et rien ne la signalerait.
  it('dit ce qu’il a compris du fichier', async () => {
    render(<Releve />);
    await importer();
    expect(screen.getByText('Colonne montant').nextSibling?.textContent).toBe('Montant');
    expect(screen.getByText('Format de date').nextSibling?.textContent).toBe('JJ/MM/AAAA');
  });

  // On exporte « le mois dernier », puis « les trois derniers mois » : le
  // chevauchement est le cas ordinaire.
  it('ne double pas le solde à un réimport, et le dit', async () => {
    render(<Releve />);
    const utilisateur = await importer();

    await utilisateur.upload(screen.getByLabelText(/Fichier du relevé/i), fichier());
    await screen.findByText(/déjà présente\(s\) et non dupliquée\(s\)/);
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(2);
  });

  it('refuse un fichier sans colonnes reconnaissables, en disant ce qu’il attend', async () => {
    render(<Releve />);
    const utilisateur = userEvent.setup();
    await utilisateur.upload(
      screen.getByLabelText(/Fichier du relevé/i),
      fichier('Colonne A;Colonne B\n1;2')
    );
    // Le motif est cherché dans la zone de retour, et non dans la page :
    // l'explication repliée du « i » parle elle aussi de dates et de montants.
    await waitFor(() => expect(screen.getAllByRole('status').map((e) => e.textContent).join(' ')).toMatch(/Aucune ligne de titres reconnue/));
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(0);
  });

  // Les écarter en silence ferait croire à un relevé complet.
  it('rend compte des lignes écartées', async () => {
    render(<Releve />);
    await importer([
      'Date;Libellé;Montant',
      '15/07/2026;PRLV ABONNEMENT;-120,00',
      'TOTAL;;−124,50'
    ].join('\n'));
    expect(screen.getByText(/1 ligne\(s\) écartée\(s\)/)).toBeTruthy();
  });

  /**
   * Un clic vidait tout, sans retour possible — chaque rapprochement fait à la
   * main avec. La confirmation dit ce qui part, et que les dépenses restent.
   */
  it('efface les opérations après confirmation, sans toucher aux dépenses', async () => {
    semer({ depenses: [aDemander()] });
    render(<Releve />);
    const utilisateur = await importer();
    await utilisateur.click(within(ligneDe('PRLV ABONNEMENT')).getByRole('button', { name: 'C’est ça' }));

    await tesComptes(utilisateur);
    await utilisateur.click(screen.getByRole('button', { name: /Effacer les opérations/ }));
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(2);
    const confirmation = screen.getByRole('group', { name: /quitteront le relevé/ });
    expect(confirmation.textContent).toMatch(/2 opérations quitteront le relevé, dont 1 déjà rapprochée/);
    expect(confirmation.textContent).toMatch(/Tes dépenses et tes recettes restent/);

    await utilisateur.click(screen.getByRole('button', { name: 'Tout effacer' }));
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(0);
    expect(useFaits.getState().faits.depenses).toHaveLength(1);
  });

  it('« Garder le relevé » n’efface rien', async () => {
    render(<Releve />);
    const utilisateur = await importer();
    await tesComptes(utilisateur);
    await utilisateur.click(screen.getByRole('button', { name: /Effacer les opérations/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Garder le relevé' }));
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(2);
  });

  /**
   * Le bouton cliqué disparaît sous la confirmation : le focus retombait au
   * début de la page, et le clavier repartait de la barre du haut.
   */
  it('pose le focus sur « Garder le relevé », et le rend au bouton quand on garde', async () => {
    render(<Releve />);
    const utilisateur = await importer();
    await tesComptes(utilisateur);
    await utilisateur.click(screen.getByRole('button', { name: /Effacer les opérations/ }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Garder le relevé' }));

    await utilisateur.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Effacer les opérations/ }));
  });
});

/**
 * Une ligne venue d'un autre compte, un doublon : elle se retire seule, sans
 * effacer le relevé — et sans emporter la pièce qu'elle rapprochait.
 */
describe('retirer une ligne', () => {
  it('retire la seule ligne visée, après confirmation, et garde la dépense rapprochée', async () => {
    semer({ depenses: [aDemander()] });
    render(<Releve />);
    const utilisateur = await importer();
    const mouvements = () => useFaits.getState().faits.mouvementsBancaires;
    const abonnement = mouvements().find((m) => m.libelle === 'PRLV ABONNEMENT');

    await autreChose(utilisateur, 'PRLV ABONNEMENT');
    await utilisateur.click(screen.getByRole('button', { name: /Retirer cette ligne du relevé — PRLV ABONNEMENT/ }));
    expect(mouvements()).toHaveLength(2);
    await utilisateur.click(screen.getByRole('button', { name: 'Retirer la ligne' }));

    expect(mouvements().map((m) => m.id)).not.toContain(abonnement?.id);
    expect(mouvements()).toHaveLength(1);
    expect(useFaits.getState().faits.depenses).toHaveLength(1);
  });

  it('« Garder » ne retire rien', async () => {
    render(<Releve />);
    const utilisateur = await importer();
    await autreChose(utilisateur, 'PRLV ABONNEMENT');
    await utilisateur.click(screen.getByRole('button', { name: /Retirer cette ligne du relevé — PRLV ABONNEMENT/ }));
    await utilisateur.click(screen.getByRole('button', { name: 'Garder' }));
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(2);
  });
});

describe('rapprochement', () => {
  // « Que le rapprochement se fasse lorsque j'ajouterai un relevé à jour » (propriétaire, 23/12).
  it('l’achat noté à l’avance se range seul à l’import, sans perdre sa pièce', async () => {
    semer({ depenses: [depense({ justificatifId: 'j1' })] });
    render(<Releve />);
    await importer();
    await screen.findByText(/1 classée\(s\) seule\(s\)/);
    expect(texteDe('C’est rapproché')).toMatch(/Abonnement.*rangée seule : montant et date de l’achat que tu avais noté/);
    expect(useFaits.getState().faits.depenses).toMatchObject([{ id: 'dep-1', justificatifId: 'j1' }]);
    expect(useFaits.getState().faits.mouvementsBancaires.find((m) => m.montant === -120)?.rapprocheAvec).toBe('dep-1');
  });

  // L'ancienne application appariait seule : un appariement faux devenait
  // invisible.
  it('propose sans trancher, même quand un seul candidat correspond', async () => {
    semer({ depenses: [aDemander()] });
    render(<Releve />);
    await importer();

    expect(ligneDe('PRLV ABONNEMENT').textContent).toMatch(/Abonnement.*\u00a0\?.*même montant : à toi de confirmer/);
    // Rien n'est rapproché tant que personne n'a cliqué.
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.rapprocheAvec).toBeNull();
  });

  it('rattache au clic, et permet de défaire', async () => {
    semer({ depenses: [aDemander()] });
    render(<Releve />);
    const utilisateur = await importer();

    await utilisateur.click(within(ligneDe('PRLV ABONNEMENT')).getByRole('button', { name: 'C’est ça' }));
    const rapproche = useFaits.getState().faits.mouvementsBancaires
      .find((m) => m.rapprocheAvec !== null);
    expect(rapproche?.rapprocheAvec).toBe('dep-1');

    expect(document.activeElement?.textContent).toBe('Défaire');
    await utilisateur.click(screen.getByRole('button', { name: /^Défaire/ }));
    expect(useFaits.getState().faits.mouvementsBancaires
      .every((m) => m.rapprocheAvec === null)).toBe(true);
  });

  // Sans cet état, frais bancaires et virements personnels resteraient
  // éternellement « à traiter » et l'écran ne serait plus regardé.
  it('permet de déclarer qu’aucune écriture ne correspond', async () => {
    render(<Releve />);
    const utilisateur = await importer();

    const d = await autreChose(utilisateur, 'FRAIS DE TENUE DE COMPTE');
    await utilisateur.click(within(d).getByRole('button', { name: /^Des frais de banque/ }));
    expect(useFaits.getState().faits.mouvementsBancaires
      .some((m) => m.sansContrepartie !== null)).toBe(true);
    expect(ligneDe('FRAIS DE TENUE DE COMPTE').textContent).toMatch(/Frais ou remboursement.*compte dans ton solde/);
  });

  it('dit quand rien ne correspond, au lieu de laisser la ligne muette', async () => {
    render(<Releve />);
    await importer();
    expect(screen.getAllByText('C’est quoi ?').length).toBe(2);
    // Une sortie inexpliquée peut devenir un achat, pièce et TVA comprises (14/12).
    expect(screen.getAllByRole('link', { name: /Un achat, avec sa pièce/ })[0]?.getAttribute('href')).toMatch(/^#\/achats\/depense:/);
  });

  it('compte séparément ce qui est tranché et ce qui reste', async () => {
    semer({ depenses: [aDemander()] });
    render(<Releve />);
    const utilisateur = await importer();

    expect(texteDe('À toi de dire')).toMatch(/2 questions, 124,50 €/);
    await utilisateur.click(within(ligneDe('PRLV ABONNEMENT')).getByRole('button', { name: 'C’est ça' }));
    expect(texteDe('À toi de dire')).toMatch(/1 question, 4,50 €/);
  });
});

/** Une seule fenêtre : ce qui est réglé se lit d'abord, et se corrige au toucher, là où on le lit. */
describe('ce qui est rapproché', () => {
  const mv = (id: string, date: string, m: Partial<Faits['mouvementsBancaires'][number]> = {}): Faits['mouvementsBancaires'][number] => ({
    id, date: dateISO(date), libelle: `OP ${id}`, montant: euros(-100), rapprocheAvec: null, sansContrepartie: 'remuneration', ignoree: false, ...m
  });

  it('se corrige au toucher de la ligne, et y revient en question', async () => {
    semer({ mouvementsBancaires: [mv('1', '2026-07-15')] });
    render(<Releve />);
    const u = userEvent.setup();
    expect(screen.queryByRole('button', { name: /^Reprendre/ })).toBeNull();
    await u.click(within(ligneDe('OP 1')).getByRole('button', { name: 'Versé à toi' }));
    expect(within(ligneDe('OP 1')).getByRole('button', { name: /Retirer du relevé/ })).toBeTruthy();
    await u.click(within(ligneDe('OP 1')).getByRole('button', { name: /^Reprendre/ }));
    expect(texteDe('À toi de dire')).toMatch(/1 question.*OP 1/);
  });

  // Une question de l'an dernier ne se perd pas parce qu'on regarde cette année ; une ligne réglée, si.
  it('se lit par année, les questions restant toujours là', async () => {
    semer({ mouvementsBancaires: [mv('1', '2026-07-15'), mv('2', '2025-07-15'), mv('3', '2025-08-15', { sansContrepartie: null })] });
    render(<Releve />);
    expect(texteDe('C’est rapproché')).toMatch(/1 versement.*OP 1/);
    expect(screen.queryByText('OP 2')).toBeNull();
    expect(texteDe('À toi de dire')).toMatch(/OP 3/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Année précédente' }));
    expect(texteDe('C’est rapproché')).toMatch(/OP 2/);
    expect(screen.queryByText('OP 1')).toBeNull();
    expect(texteDe('À toi de dire')).toMatch(/OP 3/);
  });

  it('compte chaque ligne une fois, ce que tu as noté compris', () => {
    semer({
      mouvementsBancaires: [mv('1', '2026-07-15'), mv('2', '2026-07-16', { sansContrepartie: null, ignoree: true }), mv('3', '2026-07-17', { sansContrepartie: 'autre' })],
      mouvementsDuCompte: [{ id: 'n', date: dateISO('2026-07-18'), montant: euros(-4), nature: 'frais', libelle: 'Frais notés' }]
    });
    render(<Releve />);
    expect(texteDe('C’est rapproché')).toMatch(/4 0 à une pièce, 1 versement, 0 rangée seule, 1 sans pièce, 1 hors activité, 1 noté par toi/);
    expect(ligneDe('Frais notés').textContent).toMatch(/noté par toi/);
  });
});

/** L'écart n'est « tes questions » que lorsqu'il en est la somme : sinon, y répondre ne le ferait pas tomber. */
describe('l’écart avec la banque', () => {
  const base = { soldeInitial: euros(1_000), soldeInitialAu: dateISO('2026-01-01') };
  const ligne = (id: string, montant: number, m: Partial<Faits['mouvementsBancaires'][number]> = {}): Faits['mouvementsBancaires'][number] => ({
    id, date: dateISO('2026-07-15'), libelle: `OP ${id}`, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...m
  });

  it('dit que ce sont tes questions quand il en est la somme', () => {
    semer({ ...base, mouvementsBancaires: [ligne('1', -46.8), ligne('2', -42)] });
    render(<Releve />);
    expect(screen.getByText(/d’écart avec ta banque/).textContent).toMatch(/88,80/);
    expect(screen.getByText('Ce sont tes 2 questions. Réponds, et les deux tombent d’accord.')).toBeTruthy();
  });

  it('ne le promet pas quand une saisie absente du relevé s’y ajoute', () => {
    semer({ ...base, mouvementsBancaires: [ligne('1', -46.8), ligne('2', -42)], depenses: [depense({ montantTtc: euros(10) })] });
    render(<Releve />);
    expect(screen.queryByText(/tombent d’accord/)).toBeNull();
    expect(screen.getByText('Un mouvement à traiter, ou une saisie absente du relevé.')).toBeTruthy();
  });
});

describe('sans relevé', () => {
  // Afficher un solde figé comme s'il était à jour serait pire que de dire
  // qu'il ne l'est pas.
  it('dit que le solde n’est pas suivi', () => {
    render(<Releve />);
    expect(screen.getByText(/ton solde part du solde initial/)).toBeTruthy();
  });
});

/**
 * NOMMER UN VIREMENT, PAS EN SAISIR UN.
 *
 * Se verser de l'argent n'est pas une opération comptable en micro : la
 * personne et l'entreprise sont la même. Le virement figure déjà au relevé et
 * le solde le reflète déjà — l'enregistrer comme un fait distinct le
 * compterait deux fois. Il n'y a donc rien à saisir, seulement à nommer.
 */
describe('rémunération versée', () => {
  it('se déclare sur un débit, et se lit sur la ligne', async () => {
    render(<Releve />);
    const utilisateur = await importer();

    await pourMoi(utilisateur, 'PRLV ABONNEMENT', /^Tout est pour moi/);

    expect(useFaits.getState().faits.mouvementsBancaires
      .some((m) => m.sansContrepartie === 'remuneration')).toBe(true);
    expect(screen.getAllByText('Versé à toi').length).toBeGreaterThan(0);
  });

  /**
   * Un crédit ne peut pas être un virement qu'on s'est versé. L'offrir
   * inviterait à mal classer une recette — et une recette mal classée sort du
   * chiffre d'affaires.
   */
  it('n’est pas proposée sur un crédit', async () => {
    render(<Releve />);
    const utilisateur = await importer([
      'Date;Libellé;Montant',
      '15/07/2026;VIR RECU CLIENT;+4200,00'
    ].join('\n'));
    const d = await autreChose(utilisateur, 'VIR RECU CLIENT');

    // « Un remboursement, un apport » reste offert. « Un virement pour moi »,
    // non : ce serait inviter à classer une recette hors du chiffre d'affaires.
    expect(within(d).getByRole('button', { name: /^Un remboursement, un apport/ })).toBeTruthy();
    expect(within(d).queryByRole('button', { name: /^Un virement pour moi/ })).toBeNull();
  });

  it('se reprend, comme tout classement', async () => {
    render(<Releve />);
    const utilisateur = await importer();

    await pourMoi(utilisateur, 'PRLV ABONNEMENT', /^Tout est pour moi/);
    await utilisateur.click(screen.getAllByRole('button', { name: /^Reprendre/ })[0]!);

    expect(useFaits.getState().faits.mouvementsBancaires
      .every((m) => m.sansContrepartie === null)).toBe(true);
  });
});

/**
 * UN VIREMENT QUI COMPREND DE L'IMPÔT (décision 41) : une part pour soi, une
 * part pour le fisc, sur la même ligne.
 */
describe('un virement qui comprend de l’impôt', () => {
  const ligne = () => useFaits.getState().faits.mouvementsBancaires.find((m) => m.montant === -120);
  const ouvrir = async () => {
    render(<Releve />);
    const u = await importer();
    return { u, li: await pourMoi(u, 'PRLV ABONNEMENT', /^Une part est pour l’impôt/) };
  };

  it('se saisit en part et en année, et se lit sur la ligne', async () => {
    const { u, li } = await ouvrir();
    await u.type(within(li).getByLabelText('Part pour l’impôt'), '20');
    await u.selectOptions(within(li).getByLabelText('Impôt sur les revenus de'), '2025');
    await u.click(within(li).getByRole('button', { name: 'Enregistrer' }));
    expect(ligne()).toMatchObject({ sansContrepartie: 'remuneration', impot: { montant: 20, exercice: 2025 } });
    expect(ligneDe('PRLV ABONNEMENT').textContent?.replace(/[\u00a0\u202f]/gu, ' ')).toMatch(/Versé à toi.*dont 20 € d’impôt \(revenus de 2025\)/u);
    expect(within(ligneDe('PRLV ABONNEMENT')).getByRole('button', { name: 'Changer la part d’impôt' })).toBeTruthy();
  });

  it.each(['0', '121', 'abc'])('refuse une part de « %s » sur 120 €', async (saisie) => {
    const { u, li } = await ouvrir();
    await u.type(within(li).getByLabelText('Part pour l’impôt'), saisie);
    expect((within(li).getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement).disabled).toBe(true);
    expect(ligne()?.sansContrepartie).toBeNull();
  });

  it('reprise, la ligne perd sa part', async () => {
    const { u, li } = await ouvrir();
    await u.type(within(li).getByLabelText('Part pour l’impôt'), '20');
    await u.click(within(li).getByRole('button', { name: 'Enregistrer' }));
    await u.click(within(ligneDe('PRLV ABONNEMENT')).getByRole('button', { name: /^Reprendre/ }));
    expect(ligne()).toMatchObject({ sansContrepartie: null, impot: null });
  });

  it('n’est pas proposé sur un crédit', async () => {
    render(<Releve />);
    const u = await importer(['Date;Libellé;Montant', '15/07/2026;VIR RECU CLIENT;+4200,00'].join('\n'));
    const d = await autreChose(u, 'VIR RECU CLIENT');
    expect(d.textContent).not.toMatch(/impôt/);
  });
});

/**
 * Un prélèvement classé « sans contrepartie » s'ajoute à l'échéance qui compte
 * déjà : le relevé la propose, et avertit avant tout autre classement.
 */
describe('un débit du montant d’une échéance', () => {
  const urssaf = (m: Partial<Faits['echeances'][number]> = {}): Faits['echeances'][number] => ({
    id: 'ech-1', nature: 'urssaf', montant: euros(2_000), echeanceLe: dateISO('2026-07-31'),
    payeeLe: null, montantPaye: null, periode: null, ...m
  });
  const ligne = (m: Partial<Faits['mouvementsBancaires'][number]> = {}): Faits['mouvementsBancaires'][number] => ({
    id: 'mv-1', date: dateISO('2026-07-31'), libelle: 'PRLV DEMO', montant: euros(-2_000),
    rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...m
  });
  const mv = () => useFaits.getState().faits.mouvementsBancaires[0];

  it('se pointe d’un clic, et le bouton dit qu’il la marque payée', async () => {
    semer({ echeances: [urssaf()], mouvementsBancaires: [ligne()] });
    render(<Releve />);
    expect(ligneDe('PRLV DEMO').textContent).toMatch(/Cotisations URSSAF, échéance du .*\u00a0\?/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'C’est elle, marquer payée' }));
    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBe('2026-07-31');
    expect(mv()?.rapprocheAvec).toBe('ech-1');
  });

  it.each(['Des frais de banque, un remboursement', 'Un virement pour moi'])(
    '« %s » avertit avant d’écrire', async (nom) => {
      semer({ echeances: [urssaf()], mouvementsBancaires: [ligne()] });
      render(<Releve />);
      const u = userEvent.setup();
      const d = await autreChose(u, 'PRLV DEMO');
      await u.click(within(d).getByRole('button', { name: new RegExp(`^${nom}`) }));
      expect(screen.getByRole('group', { name: 'Ce débit a le montant d’une échéance' })).toBeTruthy();
      expect(mv()?.sansContrepartie).toBeNull();
      await u.click(screen.getByRole('button', { name: 'C’est cette échéance' }));
      expect(mv()).toMatchObject({ rapprocheAvec: 'ech-1', sansContrepartie: null });
    }
  );

  it('laisse classer autrement quand on le confirme', async () => {
    semer({ echeances: [urssaf()], mouvementsBancaires: [ligne()] });
    render(<Releve />);
    const u = userEvent.setup();
    const d = await autreChose(u, 'PRLV DEMO');
    await u.click(within(d).getByRole('button', { name: /^Des frais de banque/ }));
    await u.click(screen.getByRole('button', { name: 'Non, autre chose' }));
    expect(mv()?.sansContrepartie).toBe('autre');
  });

  it('signale la ligne déjà classée qui compte en double', () => {
    semer({ echeances: [urssaf({ payeeLe: dateISO('2026-07-31') })], mouvementsBancaires: [ligne({ sansContrepartie: 'autre' })] });
    render(<Releve />);
    expect(screen.getByText(/Si c’est elle, elle compte deux/)).toBeTruthy();
  });
});

/** La planche `mouvements.html`, 1 : ce qui est sûr se classe seul, une réponse devient une règle. */
describe('les questions, les réponses, et ce qui se classe seul', () => {
  const cfe = (m: Partial<Faits['echeances'][number]> = {}): Faits['echeances'][number] => ({
    id: 'ech-cfe', nature: 'cfe', montant: euros(214), echeanceLe: dateISO('2026-07-15'), payeeLe: null, montantPaye: null, ...m
  });
  const csv = (...l: string[]): string => ['Date;Libellé;Montant', ...l].join('\n');
  const mouvement = (libelle: string) => useFaits.getState().faits.mouvementsBancaires.find((m) => m.libelle === libelle);

  it('classe l’échéance à l’import, dit ses deux signes, et « Annuler » reprend le paiement', async () => {
    semer({ echeances: [cfe()] });
    render(<Releve />);
    const u = await importer(csv('15/07/2026;PRLV DGFIP CFE;-214,00'));
    await screen.findByText(/1 classée\(s\) seule\(s\)/);
    const groupe = ouvrirLEtat('C’est rapproché');
    expect(groupe.textContent).toMatch(/1 rangée seule.*CFE.*échéance payée.*rangée seule : montant et date de l’échéance/);
    await u.click(within(groupe).getByRole('button', { name: /CFE.*échéance payée/ }));
    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBe('2026-07-15');
    await u.click(within(groupe).getByRole('button', { name: /Annuler/ }));
    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBeNull();
    expect(within(ouvrirLEtat('À toi de dire')).getByText('PRLV DGFIP CFE')).toBeTruthy();
  });

  it('« Assurance RC Pro » d’un clic crée l’achat, et dit la règle retenue', async () => {
    render(<Releve />);
    const u = await importer(csv('03/06/2026;PRLV ASSURANCE DEMO;-42,00', '03/07/2026;PRLV ASSURANCE DEMO;-42,00'));
    await u.click(screen.getAllByRole('button', { name: 'Assurance RC Pro' })[0]!);
    expect(screen.getByText(/Retenu : RC Pro revient chaque mois, et se rangera seule dans tes achats\. Une autre ligne en attente l’a suivie\./)).toBeTruthy();
    const { depenses, depensesRecurrentes } = useFaits.getState().faits;
    expect(depenses.map((d) => [d.categorie, d.tauxTva, d.justificatifId])).toEqual([['Assurance RC Pro', 0, null], ['Assurance RC Pro', 0, null]]);
    expect(depensesRecurrentes).toMatchObject([{ rythme: 'mois', montantTtc: 42 }]);
    expect(depenses.every((d) => d.recurrenteId === depensesRecurrentes[0]?.id)).toBe(true);
  });

  it('un restaurant se demande, et mène à la photo du ticket', async () => {
    render(<Releve />);
    await importer(csv('19/07/2026;CB BISTROT DEMO;-46,80'));
    expect(ligneDe('CB BISTROT DEMO').textContent).toMatch(/Un repas\u00a0\?.*première fois chez ce commerçant/);
    expect(screen.getByRole('link', { name: 'Repas pro, photo du ticket' }).getAttribute('href')).toMatch(/^#\/achats\/repas:/);
    expect(mouvement('CB BISTROT DEMO')?.rapprocheAvec).toBeNull();
  });

  it('un virement perso se demande toujours, impôt compris ou non', async () => {
    render(<Releve />);
    const u = await importer(csv('27/06/2026;VIR VERS COMPTE PERSONNEL DEMO;-3000,00', '27/07/2026;VIR VERS COMPTE PERSONNEL DEMO;-3000,00'));
    const premier = screen.getAllByRole('button', { name: 'C’est ça' })[0]!;
    expect(screen.getAllByRole('button', { name: 'Il comprend de l’impôt' })).toHaveLength(2);
    await u.click(premier);
    expect(useFaits.getState().faits.reglesClassement).toHaveLength(0);
    expect(screen.getByText(/même bénéficiaire qu’un virement déjà classé/)).toBeTruthy();
  });
});

/** La planche `rapprochement.html` : ce que FREEL attend, à plusieurs, et ce qui revient (décision 63). */
describe('deux virements pour plusieurs prélèvements', () => {
  const vir = (id: string, date: string, montant: number): Faits['mouvementsBancaires'][number] => ({
    id, date: dateISO(date), libelle: 'VIR VERS COMPTE PRO DEMO', montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false
  });
  const ech = (id: string, nature: 'cfe' | 'impot' | 'tva', montant: number): Faits['echeances'][number] => ({
    id, nature, montant: euros(montant), echeanceLe: dateISO('2026-07-15'), payeeLe: null, montantPaye: null
  });
  const troisEcheances = { echeances: [ech('e1', 'cfe', 214), ech('e2', 'impot', 150), ech('e3', 'tva', 1136)] };

  it('ne posent qu’une question, y répondent d’un clic, et se défont d’un clic', async () => {
    semer({ ...troisEcheances, mouvementsBancaires: [vir('v1', '2026-07-10', -900), vir('v2', '2026-07-14', -600)] });
    render(<Releve />);
    const u = userEvent.setup();
    expect(texteDe('À toi de dire')).toMatch(/1 question, 1.500,00 €.*2 virements · même total que ces 3 prélèvements/);
    await u.click(within(ouvrirLEtat('À toi de dire')).getByRole('button', { name: 'C’est ça' }));
    const payees = () => useFaits.getState().faits.echeances.filter((e) => e.payeeLe !== null).length;
    expect(payees()).toBe(3);
    expect(texteDe('À toi de dire')).toMatch(/Payé depuis ton autre compte.*2 virements, 10 juil\. et 14 juil\..*CFE 214 €/);
    await u.click(screen.getByRole('button', { name: /^Défaire/ }));
    expect(payees()).toBe(0);
    expect(texteDe('À toi de dire')).toMatch(/1 question/);
  });

  it('se choisissent à la main quand le total ne tombe pas juste, et disent le reste', async () => {
    semer({ ...troisEcheances, mouvementsBancaires: [vir('v1', '2026-07-10', -900), vir('v2', '2026-07-14', -700)] });
    render(<Releve />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Choisir ce qu’ils ont payé' }));
    const d = await screen.findByRole('dialog', { name: 'Payé depuis ton autre compte' }, LONG);
    for (const nom of [/CFE/, /Impôt/, /TVA/]) {
      const c = within(d).getByRole('checkbox', { name: nom }) as HTMLInputElement;
      if (!c.checked) await u.click(c);
    }
    expect(d.textContent).toMatch(/Reste 100.€ sur ton autre compte/);
    await u.click(within(d).getByRole('button', { name: 'Valider' }));
    expect(useFaits.getState().faits.regroupements).toMatchObject([{ nature: 'autre_compte' }]);
    expect(useFaits.getState().faits.echeances.every((e) => e.payeeLe !== null)).toBe(true);
  });
});

describe('« Pas encore passé »', () => {
  it('ajoute une dépense qui revient, et la corrige au toucher', async () => {
    render(<Releve entree="attendus" />);
    const u = userEvent.setup();
    // Sans relevé non plus : c'est par là qu'on commence, avant d'avoir importé.
    expect(within(ouvrirLEtat('Pas encore passé')).getByRole('button', { name: '+ Une dépense qui revient' })).toBeTruthy();
    cleanup();
    semer({ depensesRecurrentes: [{
      id: 'r1', libelle: 'RC Pro', fournisseur: 'RC Pro', cle: null, montantTtc: euros(42), variable: false, rythme: 'mois',
      depuis: dateISO('2020-01-05'), jusquAu: null, categorie: 'Assurance RC Pro', tauxTva: ratio(0), provenance: 'france'
    }] });
    render(<Releve entree="attendus" />);
    expect(texteDe('Pas encore passé')).toMatch(/RC Pro.*42 € TTC/);
    await u.click(within(ouvrirLEtat('Pas encore passé')).getAllByRole('button', { name: /^RC Pro/ })[0]!);
    const d = await screen.findByRole('dialog', { name: 'Une dépense qui revient' }, LONG);
    await u.clear(await within(d).findByLabelText('Montant TTC', {}, LONG));
    await u.type(within(d).getByLabelText('Montant TTC'), '45,50');
    await u.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    expect(useFaits.getState().faits.depensesRecurrentes[0]?.montantTtc).toBe(45.5);
    expect(screen.getByText('RC Pro est à jour.')).toBeTruthy();
  });
});

/** « Faut pouvoir ajouter la facture a posteriori » (propriétaire, 23/12). */
describe('la facture qui arrive après', () => {
  it('se demande sur la ligne rapprochée d’un achat sans pièce, et plus ensuite', async () => {
    const mvt = { id: 'm1', date: dateISO('2026-07-15'), libelle: 'CB OP', montant: euros(-120), rapprocheAvec: 'dep-1', sansContrepartie: null, ignoree: false };
    semer({ depenses: [depense({ rapprochement: 'rapproche' })], mouvementsBancaires: [mvt] });
    render(<Releve />);
    const u = userEvent.setup();
    await u.click(within(ligneDe('CB OP')).getByRole('button', { name: 'Abonnement' }));
    expect(screen.getByRole('link', { name: 'Ajouter la facture' }).getAttribute('href')).toBe('#/achats/piece:dep-1');
    cleanup();
    semer({ depenses: [depense({ rapprochement: 'rapproche', justificatifId: 'j1' })], mouvementsBancaires: [mvt] });
    render(<Releve />);
    await u.click(within(ligneDe('CB OP')).getByRole('button', { name: 'Abonnement' }));
    expect(screen.queryByRole('link', { name: 'Ajouter la facture' })).toBeNull();
  });
});
