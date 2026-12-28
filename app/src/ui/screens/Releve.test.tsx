/** @vitest-environment jsdom */

import { detailDuSolde } from '../../state/selecteurs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, ratio } from '../../domain/types';
import { type Depense, type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { publierEtatSynchro } from '../../infra/synchro.etat';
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
  await utilisateur.upload(await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }), fichier(contenu));
  await waitFor(() =>
    expect(useFaits.getState().faits.mouvementsBancaires.length).toBeGreaterThan(0));
  return utilisateur;
}

/** Sa ligne, pas le résumé de sa rubrique, qui cite parfois le même libellé. */
const ligneDe = (libelle: string): HTMLElement => screen.getAllByText(libelle).map((e) => e.closest('li')).find((li) => li !== null) as HTMLElement;

/** Renommer, retirer, effacer : repliés en bas de la fenêtre, on n'y vient qu'exprès. */
const tesComptes = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: /^(Tes comptes|Effacer le relevé)/ }));
/** Les fenêtres se téléchargent au premier toucher : la première fois prend plus d'une seconde. */
const LONG = { timeout: 5000 };

/** Tout ouvrir : les rubriques du mois sont fermées à l'arrivée. */
async function ouvrirLeMois(u: ReturnType<typeof userEvent.setup>): Promise<void> {
  for (const nom of ['Rentrées', 'Sorties', 'Rien à voir avec mon activité']) {
    const section = screen.queryByRole('region', { name: nom });
    for (const b of section?.querySelectorAll<HTMLElement>('div > button[aria-expanded="false"]') ?? []) await u.click(b);
  }
}
const aVerifier = (): HTMLElement => screen.getByRole('region', { name: /^À vérifier/ });
const texteAVerifier = (): string => (aVerifier().textContent ?? '').replace(/\s+/gu, ' ');

/** « Autre » sur un doute, « Changer de rubrique » sur une ligne rangée : la même fenêtre. */
async function autreChose(u: ReturnType<typeof userEvent.setup>, libelle: string): Promise<HTMLElement> {
  if (screen.queryByText(libelle) === null) await ouvrirLeMois(u);
  const doute = within(ligneDe(libelle)).queryByRole('button', { name: /^(Autre|Répondre)$/ });
  if (doute !== null) await u.click(doute);
  else {
    await u.click(within(ligneDe(libelle)).getAllByRole('button').find((b) => b.getAttribute('aria-expanded') === 'false')!);
    await u.click(within(ligneDe(libelle)).getByRole('button', { name: /^Changer de rubrique/ }));
  }
  return screen.findByRole('dialog', { name: /^(C’est quoi \?|Changer de rubrique)$/ }, LONG);
}

/** « Rémunération », puis tout pour soi ou une part d'impôt. */
async function pourMoi(u: ReturnType<typeof userEvent.setup>, libelle: string, suite: RegExp): Promise<HTMLElement> {
  const d = await autreChose(u, libelle);
  await u.click(within(d).getByRole('button', { name: /^Rémunération/ }));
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
      await waitFor(() => expect(champ()).not.toBeNull(), LONG);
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
    const input = await screen.findByLabelText<HTMLInputElement>(/Fichier du relevé/i, undefined, LONG);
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

    await utilisateur.upload(await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }), fichier());
    await screen.findByText(/déjà présente\(s\) et non dupliquée\(s\)/);
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(2);
  });

  it('refuse un fichier sans colonnes reconnaissables, en disant ce qu’il attend', async () => {
    render(<Releve />);
    const utilisateur = userEvent.setup();
    await utilisateur.upload(
      await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }),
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
    semer({ depenses: [depense({ montantTtc: euros(77) })] });
    render(<Releve />);
    const utilisateur = await importer();
    await pourMoi(utilisateur, 'PRLV ABONNEMENT', /^Tout est pour moi/);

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

    await ouvrirLeMois(utilisateur);
    await utilisateur.click(within(ligneDe('PRLV ABONNEMENT')).getByRole('button', { name: 'Abonnement' }));
    await utilisateur.click(screen.getByRole('button', { name: /Retirer du relevé — PRLV ABONNEMENT/ }));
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
    await screen.findByText(/2 rapprochée\(s\) seule\(s\)/);
    await ouvrirLeMois(userEvent.setup());
    expect(ligneDe('PRLV ABONNEMENT').textContent).toMatch(/Abonnement.*rapprochée seule : montant et date de l’achat que tu avais noté/);
    expect(useFaits.getState().faits.depenses).toMatchObject([{ id: 'dep-1', justificatifId: 'j1' }]);
    expect(useFaits.getState().faits.mouvementsBancaires.find((m) => m.montant === -120)?.rapprocheAvec).toBe('dep-1');
  });

  /* « Ya pas de rapprochement automatique qui se font » (propriétaire, 23/12) :
     un relevé importé avant ce lot attendait encore un clic par lot de lignes. */
  const enAttente = (): Partial<Faits> => ({
    depenses: [aDemander()],
    mouvementsBancaires: [['m1', '2026-07-15', 'PRLV ABONNEMENT', -120], ['m2', '2026-07-20', 'FRAIS DE TENUE DE COMPTE', -4.5]].map(([id, date, libelle, montant]) => ({
      id: String(id), date: dateISO(String(date)), libelle: String(libelle), montant: euros(Number(montant)), rapprocheAvec: null, sansContrepartie: null, ignoree: false
    }))
  });

  it('rapproche seule, à l’ouverture, ce qui est sûr ; « Annuler » rend tout, et ne recommence pas', async () => {
    semer(enAttente());
    const avant = useFaits.getState().faits;
    render(<Releve entree="tout" />);
    const u = userEvent.setup();
    expect(screen.getByText('2 lignes rapprochées automatiquement')).toBeTruthy();
    expect(useFaits.getState().faits.mouvementsBancaires.map((m) => [m.rapprocheAvec, m.sansContrepartie])).toEqual([['dep-1', null], [null, 'autre']]);
    await u.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(useFaits.getState().faits).toBe(avant);
    expect(screen.queryByText(/rapprochées automatiquement/)).toBeNull();

    // Fermé puis rouvert : ce qu'on vient de reprendre reste repris.
    cleanup();
    render(<Releve entree="tout" />);
    expect(useFaits.getState().faits).toBe(avant);

    // Reste la voie d'avant, d'un geste.
    await u.click(screen.getByRole('button', { name: 'Tout rapprocher' }));
    expect(document.activeElement?.textContent).toBe('2 lignes rapprochées.');
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.rapprocheAvec).toBe('dep-1');
    expect(useFaits.getState().faits.depenses).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Tout rapprocher' })).toBeNull();
  });

  // Le téléphone rapprochait ses lignes d'hier pendant que l'ordinateur avait les siennes : FREEL demandait lequel garder.
  it('relié à un compte, attend de l’avoir relu avant d’écrire seule', () => {
    localStorage.setItem('freel.session.supabase.v1', JSON.stringify({ jeton: 'j', jetonRafraichissement: 'r', expireLe: 9e15, utilisateurId: 'u-demo', email: 'demo@exemple.test' }));
    localStorage.setItem('freel.synchro.appareil.v1', JSON.stringify({ compte: 'u-demo', version: 1, le: '2026-07-01T08:00:00.000Z', empreinte: 'essai', modifieLe: null }));
    semer(enAttente());
    const avant = useFaits.getState().faits;
    render(<Releve entree="tout" />);
    expect(useFaits.getState().faits).toBe(avant);
    act(() => publierEtatSynchro({ phase: 'hors-ligne', aEnvoyer: false }));
    expect(useFaits.getState().faits).toBe(avant);
    act(() => publierEtatSynchro({ phase: 'a-jour', le: '2026-07-20T08:00:00.000Z' }));
    expect(screen.getByText('2 lignes rapprochées automatiquement')).toBeTruthy();
    publierEtatSynchro({ phase: 'inactif' });
    localStorage.clear();
  });

  // Une facture encaissée entre au livre des recettes, qui ne s'efface pas : elle seule attend un geste.
  it('une facture encore due ne se marque pas payée toute seule', async () => {
    semer({
      ...enAttente(),
      recettes: [{ id: 'r1', clientNom: 'Atelier Demo', montant: euros(900), encaisseeLe: null, emiseLe: dateISO('2026-07-01'), numero: '2026-801', libelle: '', tvaCollectee: euros(0), modeReglement: 'virement', annuleEcriture: null } as unknown as Faits['recettes'][number]],
      mouvementsBancaires: [...enAttente().mouvementsBancaires!, { id: 'm3', date: dateISO('2026-07-18'), libelle: 'VIR RECU ATELIER DEMO', montant: euros(900), rapprocheAvec: null, sansContrepartie: null, ignoree: false }]
    });
    render(<Releve entree="tout" />);
    expect(screen.getByText('2 lignes rapprochées automatiquement')).toBeTruthy();
    expect(useFaits.getState().faits.recettes[0]?.encaisseeLe).toBeNull();
    expect(screen.getByRole('group', { name: 'Lignes reconnues, à rapprocher' }).textContent).toMatch(/^1 facture payée d’après ton relevé2026-801\. À confirmer/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Marquer payée' }));
    expect(useFaits.getState().faits.recettes[0]?.encaisseeLe).toBe('2026-07-18');
  });

  /* « La sélection ne me permet pas de classer un repas comme repas ni une
     dépense pour du matériel directement » (propriétaire, 23/12). */
  it('« Matériel » se note d’un clic, change de catégorie sur place, et se défait', async () => {
    render(<Releve />);
    const u = await importer();
    await u.click(within(aVerifier()).getByRole('button', { name: 'Matériel' }));
    const depenses = () => useFaits.getState().faits.depenses;
    expect(depenses()).toMatchObject([{ montantTtc: 120, categorie: 'Matériel', libelle: 'Matériel', tauxTva: 0.2, tauxSuppose: true, justificatifId: null }]);
    expect(useFaits.getState().faits.mouvementsBancaires.find((m) => m.montant === -120)?.rapprocheAvec).toBe(depenses()[0]?.id);
    expect(screen.getByText(/Notée en « Matériel »\. Le prochain achat chez Abonnement s’y rangera seul/)).toBeTruthy();

    await u.selectOptions(within(aVerifier()).getByRole('combobox', { name: /^Catégorie/ }), 'Repas');
    expect(depenses()).toMatchObject([{ categorie: 'Repas', libelle: 'Repas', tauxTva: 0.1, tauxSuppose: true }]);

    await u.click(within(aVerifier()).getByRole('button', { name: /^Changer de rubrique/ }));
    expect(useFaits.getState().faits.mouvementsBancaires.every((m) => m.rapprocheAvec === null)).toBe(true);
    expect(depenses()).toHaveLength(0);
  });

  it('toutes les catégories tiennent dans « C’est quoi ? »', async () => {
    render(<Releve />);
    const u = await importer();
    const d = await autreChose(u, 'PRLV ABONNEMENT');
    const noms = within(within(d).getByRole('group', { name: 'Une dépense' })).getAllByRole('button').map((b) => b.textContent);
    expect(noms.slice(0, 3)).toEqual(['Restaurant', 'Matériel', 'Logiciels']);
    expect(noms).toHaveLength(14);
    await u.click(within(d).getByRole('button', { name: 'Coworking' }));
    expect(useFaits.getState().faits.depenses).toMatchObject([{ categorie: 'Coworking' }]);
  });

  it('un commerçant sans catégorie se range d’un clic, avec tous ses achats', async () => {
    render(<Releve />);
    const u = await importer(['Date;Libellé;Montant', '10/07/2026;CB TABLE DEMO;-21,00', '16/07/2026;CB TABLE DEMO;-34,00', '17/07/2026;CB OUTILS DEMO;-60,00'].join('\n'));
    const carte = await screen.findByRole('region', { name: /^Achats sans catégorie/ }, LONG);
    expect(within(carte).getAllByRole('listitem').map((li) => (li.textContent ?? '').match(/^\D+/u)?.[0].trim())).toEqual(['Outils Demo', 'Table Demo']);
    await u.click(within(within(carte).getByRole('group', { name: 'Catégorie, Table Demo' })).getByRole('button', { name: 'Restaurant' }));
    const deTable = useFaits.getState().faits.depenses.filter((d) => d.fournisseur === 'Table Demo');
    expect(deTable.map((d) => [d.categorie, d.tauxTva])).toEqual([['Repas', 0.1], ['Repas', 0.1]]);
    expect(useFaits.getState().faits.depenses.find((d) => d.fournisseur === 'Outils Demo')?.categorie).toBeNull();
  });

  // Sans cet état, frais bancaires et virements personnels resteraient
  // éternellement « à traiter » et l'écran ne serait plus regardé.
  it('permet de déclarer qu’aucune écriture ne correspond', async () => {
    render(<Releve />);
    const utilisateur = await importer();

    const d = await autreChose(utilisateur, 'PRLV ABONNEMENT');
    await utilisateur.click(within(d).getByRole('button', { name: /^Frais de banque/ }));
    expect(useFaits.getState().faits.mouvementsBancaires.every((m) => m.sansContrepartie === 'autre')).toBe(true);
    expect(within(aVerifier()).getByText('PRLV ABONNEMENT').closest('li')?.textContent).toMatch(/Frais ou remboursement.*compte dans ton solde/);
  });

  it('demande seulement ce que rien ne range', async () => {
    render(<Releve />);
    const u = await importer();
    expect(screen.getByRole('region', { name: 'À vérifier 1' })).toBeTruthy();
    expect(screen.getAllByText('C’est quoi ?').length).toBe(1);
    // Une sortie inexpliquée peut devenir un achat, pièce et TVA comprises (14/12).
    const d = await autreChose(u, 'PRLV ABONNEMENT');
    expect(within(d).getByRole('link', { name: /^J’ai la facture sous la main/ }).getAttribute('href')).toMatch(/^#\/achats\/depense:/);
  });

  it('une ligne rangée change de rubrique, et la réponse s’écrit', async () => {
    render(<Releve />);
    const u = await importer();
    await ouvrirLeMois(u);
    await u.click(within(ligneDe('FRAIS DE TENUE DE COMPTE')).getAllByRole('button')[0]!);
    await u.click(within(ligneDe('FRAIS DE TENUE DE COMPTE')).getByRole('button', { name: /^Changer de rubrique/ }));
    // Elle repasse en question, avec toutes ses réponses, et ne se range plus seule.
    expect(texteAVerifier()).toMatch(/FRAIS DE TENUE DE COMPTE/);
    await u.click(within(aVerifier()).getAllByRole('button', { name: 'Autre' }).at(-1)!);
    const d = await screen.findByRole('dialog', { name: 'C’est quoi ?' }, LONG);
    await u.click(within(d).getByRole('button', { name: /^Rien à voir/ }));
    expect(useFaits.getState().faits.mouvementsBancaires.find((m) => m.montant === -4.5)?.ignoree).toBe(true);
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
    await ouvrirLeMois(u);
    expect(screen.queryByRole('button', { name: /^Reprendre/ })).toBeNull();
    await u.click(within(ligneDe('OP 1')).getByRole('button', { name: 'Versé sur ton compte perso' }));
    expect(within(ligneDe('OP 1')).getByRole('button', { name: /Retirer du relevé/ })).toBeTruthy();
    await u.click(within(ligneDe('OP 1')).getByRole('button', { name: /^Reprendre/ }));
    expect(texteAVerifier()).toMatch(/^À vérifier 1.*OP 1/);
  });

  // Une question de l'an dernier ne se perd pas parce qu'on regarde ce mois-ci ; une ligne réglée, si.
  it('se lit par mois, les questions restant toujours là', async () => {
    semer({ mouvementsBancaires: [mv('1', '2026-07-15'), mv('2', '2025-07-15'), mv('3', '2025-08-15', { sansContrepartie: null })] });
    render(<Releve />);
    const u = userEvent.setup();
    const mois = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Mois affiché' });
    expect(mois().value).toBe('2026-07');
    await ouvrirLeMois(u);
    expect(screen.getByText('OP 1')).toBeTruthy();
    expect(screen.queryByText('OP 2')).toBeNull();
    expect(texteAVerifier()).toMatch(/OP 3/);
    await u.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(mois().value).toBe('2026-06');
    await u.selectOptions(mois(), '2025-07');
    await ouvrirLeMois(u);
    expect(screen.getByText('OP 2')).toBeTruthy();
    expect(screen.queryByText('OP 1')).toBeNull();
    expect(texteAVerifier()).toMatch(/OP 3/);
  });

  it('une facture annulée se lit remboursée, avec son montant, jamais reçue', () => {
    const recette = (id: string, numero: string, montant: number, encaisseeLe: string, annuleEcriture: string | null = null): Faits['recettes'][number] => ({
      id, clientNom: 'Atelier Demo', montant: euros(montant), encaisseeLe: dateISO(encaisseeLe), emiseLe: dateISO('2026-07-01'), numero, libelle: '',
      tvaCollectee: euros(0), modeReglement: 'virement', annuleEcriture
    } as unknown as Faits['recettes'][number]);
    semer({
      recettes: [recette('a', '2026-801', 900, '2026-07-10'), recette('b', '2026-802', -300, '2026-07-12', 'z')],
      mouvementsBancaires: [mv('1', '2026-07-10', { montant: euros(900), sansContrepartie: null, rapprocheAvec: 'a' }), mv('2', '2026-07-12', { montant: euros(-300), sansContrepartie: null, rapprocheAvec: 'b' })]
    });
    render(<Releve />);
    expect((screen.getByRole('region', { name: 'Rentrées' }).textContent ?? '').replace(/\s+/gu, ' ')).toMatch(/2026-801 reçue, 2026-802 remboursée \(300 €\)/);
  });

  it('chaque ligne est dans sa rubrique, ce que tu as noté compris', async () => {
    semer({
      mouvementsBancaires: [mv('1', '2026-07-15'), mv('2', '2026-07-16', { sansContrepartie: null, ignoree: true }), mv('3', '2026-07-17', { sansContrepartie: 'autre' })],
      mouvementsDuCompte: [{ id: 'n', date: dateISO('2026-07-18'), montant: euros(-4), nature: 'frais', libelle: 'Frais notés' }]
    });
    render(<Releve />);
    const sorties = screen.getByRole('region', { name: 'Sorties' });
    const lignes = [...sorties.querySelectorAll('button')].map((b) => (b.textContent ?? '').replace(/\s+/gu, ' ').trim());
    expect(lignes).toEqual([expect.stringMatching(/^Frais de banque, remboursements 2 lignes 104 €$/), expect.stringMatching(/^Rémunération 100 €$/)]);
    expect(screen.getByRole('region', { name: 'Rien à voir avec mon activité' }).textContent).toMatch(/ne compte nulle part.*1 ligne/);
    await ouvrirLeMois(userEvent.setup());
    expect(ligneDe('noté par toi').textContent).toMatch(/Frais notés/);
  });
});

describe('le solde face à la banque', () => {
  const base = { soldeInitial: euros(1_000), soldeInitialAu: dateISO('2026-01-01') };
  const ligne = (id: string, montant: number, m: Partial<Faits['mouvementsBancaires'][number]> = {}): Faits['mouvementsBancaires'][number] => ({
    id, date: dateISO('2026-07-15'), libelle: `OP ${id}`, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...m
  });

  it('compte les lignes sans réponse, puis vérifie contre le solde que ta banque affiche', async () => {
    semer({ ...base, mouvementsBancaires: [ligne('1', -46.8), ligne('2', -42)] });
    render(<Releve entree="tout" />);
    const u = userEvent.setup();
    const etat = screen.getByRole('button', { name: /pas encore vérifié/ });
    expect(etat.textContent).toMatch(/2 lignes sans réponse, déjà comptées/);
    await u.click(etat);
    await u.type(screen.getByLabelText(/^Quel solde ta banque affiche-t-elle au 15 juillet/), '900');
    await u.click(screen.getByRole('button', { name: 'Vérifier' }));
    // 1 000 − 88,80 = 911,20 : FREEL en compte 11,20 de plus.
    expect(screen.getByText('FREEL, au 15 juillet').parentElement?.textContent).toMatch(/911,20/);
    expect(screen.getByText('Écart').parentElement?.textContent).toMatch(/[−-]11,20/);
    await u.click(screen.getByRole('button', { name: 'Partir du solde de ma banque' }));
    expect(useFaits.getState().faits.soldeInitial).toBe(988.8);
    expect(screen.getByText(/Égal à ta banque au 15 juillet/)).toBeTruthy();
  });

  it('refuse un solde illisible, et n’écrit rien', async () => {
    semer({ ...base, mouvementsBancaires: [ligne('1', -46.8)] });
    render(<Releve entree="tout" />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: /pas encore vérifié/ }));
    await u.type(screen.getByLabelText(/^Quel solde ta banque/), '9OO');
    await u.click(screen.getByRole('button', { name: 'Vérifier' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Écris un montant/);
    expect(useFaits.getState().faits.soldeConstate ?? null).toBeNull();
  });

  /* L'ancienne version avait noté la même assurance des dizaines de fois le même
     jour : elles sortaient du solde. Elles n'en sortent plus, et se nomment. */
  it('nomme les dépenses que le relevé ne montre pas, et les retire d’un geste, après confirmation', async () => {
    const fantome = (n: number): Depense => depense({ id: `f${n}`, libelle: '(récurrent)', fournisseur: 'Assurance Demo', montantTtc: euros(10), payeeLe: dateISO('2026-06-14') });
    semer({
      ...base, mouvementsBancaires: [ligne('0', -5, { date: dateISO('2026-06-14'), sansContrepartie: 'autre' }), ligne('1', -7, { sansContrepartie: 'autre' })],
      depenses: [fantome(1), fantome(2), fantome(3), depense({ id: 'vraie', libelle: 'Chaise', montantTtc: euros(90), payeeLe: dateISO('2026-06-20') })]
    });
    render(<Releve entree="tout" />);
    const u = userEvent.setup();
    expect(detailDuSolde(useFaits.getState().faits).montant).toBe(988);
    const carte = await screen.findByRole('region', { name: /^Pas sur ton relevé/ }, LONG);
    const lu = () => within(carte).getAllByRole('listitem').map((li) => (li.textContent ?? '').replace(/\s+/gu, ' '));
    expect(lu()[0]).toMatch(/^Chaise .*90 €/);
    expect(lu()[1]).toMatch(/^Assurance Demo 3 fois, le 14 juin.*30 €/);
    await u.click(within(carte).getByRole('button', { name: /^Retirer les 3/ }));
    expect(useFaits.getState().faits.depenses).toHaveLength(4);
    await u.click(within(carte).getByRole('button', { name: 'Retirer les 3' }));
    expect(useFaits.getState().faits.depenses.map((d) => d.id)).toEqual(['vraie']);
    await u.click(within(carte).getByRole('button', { name: /^Retirer — Chaise/ }));
    await u.click(within(carte).getByRole('button', { name: 'Retirer la dépense' }));
    expect(detailDuSolde(useFaits.getState().faits).montant).toBe(988);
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
    expect(screen.getAllByText('Versé sur ton compte perso').length).toBeGreaterThan(0);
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

    // « Un remboursement, un apport » reste offert. « Rémunération »,
    // non : ce serait inviter à classer une recette hors du chiffre d'affaires.
    expect(within(d).getByRole('button', { name: /^Un remboursement, un apport/ })).toBeTruthy();
    expect(within(d).queryByRole('button', { name: /^Rémunération/ })).toBeNull();
  });

  it('se reprend, comme tout classement', async () => {
    render(<Releve />);
    const utilisateur = await importer();

    await pourMoi(utilisateur, 'PRLV ABONNEMENT', /^Tout est pour moi/);
    await utilisateur.click(screen.getAllByRole('button', { name: /^Reprendre/ })[0]!);

    expect(useFaits.getState().faits.mouvementsBancaires
      .some((m) => m.sansContrepartie === 'remuneration')).toBe(false);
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
    expect(ligneDe('PRLV ABONNEMENT').textContent?.replace(/[\u00a0\u202f]/gu, ' ')).toMatch(/Versé sur ton compte perso.*dont 20 € d’impôt \(revenus de 2025\)/u);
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

  it.each(['Frais de banque, un remboursement', 'Rémunération'])(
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
    await u.click(within(d).getByRole('button', { name: /^Frais de banque/ }));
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

  it('classe l’échéance à l’import, dit ses deux signes, et « Changer de rubrique » reprend le paiement', async () => {
    semer({ echeances: [cfe()] });
    render(<Releve />);
    const u = await importer(csv('15/07/2026;PRLV DGFIP CFE;-214,00'));
    await screen.findByText(/1 rapprochée\(s\) seule\(s\)/);
    const groupe = screen.getByRole('region', { name: 'Sorties' });
    await ouvrirLeMois(u);
    expect(groupe.textContent).toMatch(/CFE.*échéance payée.*rapprochée seule : montant et date de l’échéance/);
    await u.click(within(groupe).getByRole('button', { name: /CFE.*échéance payée/ }));
    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBe('2026-07-15');
    await u.click(within(groupe).getByRole('button', { name: /^Changer de rubrique/ }));
    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBeNull();
    expect(within(aVerifier()).getByText('PRLV DGFIP CFE')).toBeTruthy();
  });

  it('une même assurance deux mois de suite est une dépense qui revient, écrite en une fois', async () => {
    render(<Releve />);
    await importer(csv('03/06/2026;PRLV ASSURANCE DEMO;-42,00', '03/07/2026;PRLV ASSURANCE DEMO;-42,00'));
    expect(screen.queryByRole('region', { name: /^À vérifier/ })).toBeNull();
    const { depenses, depensesRecurrentes } = useFaits.getState().faits;
    expect(depenses.map((d) => [d.categorie, d.tauxTva, d.justificatifId])).toEqual([[null, 0, null], [null, 0, null]]);
    expect(depensesRecurrentes).toMatchObject([{ rythme: 'mois', montantTtc: 42 }]);
    expect(depenses.every((d) => d.recurrenteId === depensesRecurrentes[0]?.id)).toBe(true);
  });

  it('vue une seule fois, l’assurance se demande : FREEL n’invente pas son rythme', async () => {
    render(<Releve />);
    const u = await importer(csv('03/07/2026;PRLV ASSURANCE DEMO;-42,00'));
    await u.click(within(aVerifier()).getByRole('button', { name: 'RC Pro' }));
    expect(await screen.findByRole('dialog', { name: 'Une dépense qui revient' }, LONG)).toBeTruthy();
    expect(useFaits.getState().faits.depensesRecurrentes).toHaveLength(0);
  });

  it('un restaurant se range dans « Autres dépenses », et mène à la photo du ticket', async () => {
    render(<Releve />);
    const u = await importer(csv('19/07/2026;CB BISTROT DEMO;-46,80'));
    await ouvrirLeMois(u);
    expect(ligneDe('CB BISTROT DEMO').textContent).toMatch(/Repas/);
    await u.click(within(ligneDe('CB BISTROT DEMO')).getAllByRole('button')[0]!);
    expect(screen.getByRole('link', { name: 'Photo du ticket' }).getAttribute('href')).toBe(`#/achats/piece:${mouvement('CB BISTROT DEMO')?.rapprocheAvec}`);
  });

  it('un virement perso se range en rémunération, sans poser de règle', async () => {
    render(<Releve />);
    await importer(csv('27/06/2026;VIR VERS COMPTE PERSONNEL DEMO;-3000,00', '27/07/2026;VIR VERS COMPTE PERSONNEL DEMO;-3000,00'));
    expect(useFaits.getState().faits.mouvementsBancaires.map((m) => [m.sansContrepartie, m.impot ?? null])).toEqual([['remuneration', null], ['remuneration', null]]);
    expect(useFaits.getState().faits.reglesClassement).toHaveLength(0);
  });

  /* « Surtout pour les impôts » (propriétaire, 23/12) : 3 150 € pour un acompte de 150 €. */
  it('un virement du montant habituel plus l’acompte se demande, et s’écrit d’un clic', async () => {
    semer({ echeances: [{ id: 'ac', nature: 'impot', montant: euros(150), echeanceLe: dateISO('2026-12-15'), payeeLe: null, montantPaye: null, exercice: 2026 }] });
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(2026, 11, 20) });
    try {
      render(<Releve />);
      const u = await importer(csv('27/09/2026;VIR VERS COMPTE PERSONNEL DEMO;-3000,00', '27/10/2026;VIR VERS COMPTE PERSONNEL DEMO;-3000,00', '10/12/2026;VIR VERS COMPTE PERSONNEL DEMO;-3150,00'));
      expect(texteAVerifier()).toMatch(/150 € d’impôt dedans \?/);
      await u.click(within(aVerifier()).getByRole('button', { name: 'Oui' }));
      expect(useFaits.getState().faits.mouvementsBancaires.find((m) => m.montant === -3150)).toMatchObject({ sansContrepartie: 'remuneration', impot: { montant: 150, exercice: 2026 } });
    } finally { vi.useRealTimers(); }
  });

  it('« PRLV DGFIP » se dit en un clic, puis se rattache à l’échéance de cette nature', async () => {
    semer({ echeances: [cfe({ montant: euros(214) })] });
    render(<Releve />);
    const u = await importer(csv('15/07/2026;PRLV DGFIP DEMO;-512,00'));
    expect(texteAVerifier()).toMatch(/TVA, impôt ou CFE \?.*aucun montant attendu ne correspond/);
    await u.click(within(aVerifier()).getByRole('button', { name: 'CFE' }));
    // 512 € pour 214 € attendus : on ne la dit pas payée sans la montrer.
    const d = await screen.findByRole('dialog', { name: 'Quelle échéance, CFE ?' }, LONG);
    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBeNull();
    await u.click(within(d).getByRole('button', { name: /CFE.*214/ }));
    expect(useFaits.getState().faits.echeances[0]).toMatchObject({ payeeLe: '2026-07-15', montantPaye: 512 });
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

  it('se rangent ensemble quand le total tombe juste, chaque échéance dans sa rubrique, et se défont', async () => {
    semer({ ...troisEcheances, mouvementsBancaires: [vir('v1', '2026-07-10', -900), vir('v2', '2026-07-14', -600)] });
    render(<Releve />);
    const u = userEvent.setup();
    const payees = () => useFaits.getState().faits.echeances.filter((e) => e.payeeLe !== null).length;
    const sorties = () => (screen.getByRole('region', { name: 'Sorties' }).textContent ?? '').replace(/\s+/gu, ' ');
    // Compter aussi les virements aurait doublé les sorties.
    expect(sorties()).toMatch(/^Sorties prévu 1 500 € 1 500 €TVA.*1 136 €.*CFE.*214 €.*Impôt.*150 €/);
    expect(screen.getByText('2 lignes rapprochées automatiquement')).toBeTruthy();
    expect(payees()).toBe(3);
    await ouvrirLeMois(u);
    const cfe = screen.getAllByText('VIR VERS COMPTE PRO DEMO').map((e) => e.closest('li')!).find((l) => /^\d\d\/\d\dCFE/.test(l.textContent ?? ''))!;
    expect(cfe.textContent).toMatch(/2 virements, 10 juil\. et 14 juil\./);
    await u.click(within(cfe).getAllByRole('button')[0]!);
    await u.click(within(cfe).getByRole('button', { name: /^Défaire/ }));
    expect(payees()).toBe(0);
    // Défaite, elle se demande : la ranger de nouveau au même endroit n'aurait rien défait.
    expect(texteAVerifier()).toMatch(/^À vérifier 1.*2 virements/);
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
    expect(screen.getByRole('button', { name: '+ Une dépense qui revient' })).toBeTruthy();
    cleanup();
    semer({ depensesRecurrentes: [{
      id: 'r1', libelle: 'RC Pro', fournisseur: 'RC Pro', cle: null, montantTtc: euros(42), variable: false, rythme: 'mois',
      depuis: dateISO('2020-01-05'), jusquAu: null, categorie: 'Assurance RC Pro', tauxTva: ratio(0), provenance: 'france'
    }] });
    render(<Releve entree="attendus" />);
    const attendu = screen.getByText('Pas encore passé').closest('details')!;
    expect(attendu.open).toBe(true);
    expect(attendu.textContent).toMatch(/RC Pro.*42.€.*TTC/);
    await u.click(within(attendu).getAllByRole('button', { name: /^RC Pro/ })[0]!);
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
    await ouvrirLeMois(u);
    await u.click(within(ligneDe('CB OP')).getByRole('button', { name: 'Abonnement' }));
    expect(screen.getByRole('link', { name: 'Ajouter la facture' }).getAttribute('href')).toBe('#/achats/piece:dep-1');
    cleanup();
    semer({ depenses: [depense({ rapprochement: 'rapproche', justificatifId: 'j1' })], mouvementsBancaires: [mvt] });
    render(<Releve />);
    await ouvrirLeMois(u);
    await u.click(within(ligneDe('CB OP')).getByRole('button', { name: 'Abonnement' }));
    expect(screen.queryByRole('link', { name: 'Ajouter la facture' })).toBeNull();
  });
});

/* Décision 68 : un avis faux se prélève sans bruit pendant quatre mois. */
describe('un prélèvement d’impôt bien plus élevé que prévu', () => {
  const impotPrevu = (): void => semer({
    echeances: [{ id: 'solde', nature: 'impot', montant: euros(367), echeanceLe: dateISO('2026-07-15'), payeeLe: null, exercice: 2025 }] as unknown as Faits['echeances']
  });

  it('propose de comparer l’avis avant de marquer payé', async () => {
    impotPrevu();
    render(<Releve />);
    const u = await importer('Date;Libellé;Montant\n15/07/2026;PRLV DGFIP IMPOT SUR LE REVENU;-1595,00');
    expect(texteAVerifier()).toMatch(/1 228 € de plus que prévu : ton avis est peut-être faux/u);
    expect(within(aVerifier()).getByRole('link', { name: 'Comparer avec ton avis' }).getAttribute('href')).toBe('#/obligations/revenus-2026');
    await u.click(within(aVerifier()).getByRole('button', { name: 'C’est normal, marquer payée' }));
    expect(useFaits.getState().faits.echeances[0]).toMatchObject({ payeeLe: '2026-07-15', montantPaye: 1595 });
  });

  it('un petit écart se règle comme avant', async () => {
    impotPrevu();
    render(<Releve />);
    await importer('Date;Libellé;Montant\n15/07/2026;PRLV DGFIP IMPOT SUR LE REVENU;-390,00');
    expect(within(aVerifier()).getByRole('button', { name: 'Oui, marquer payée' })).toBeTruthy();
    expect(within(aVerifier()).queryByRole('link', { name: 'Comparer avec ton avis' })).toBeNull();
  });
});
