/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { completerFaits } from '../../state/schema.migrations';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type Faits, entrepriseVide, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { etatPilote } from '../../state/selecteurs.pilote';
import { Pilote, salutation, sousTitre } from './Pilote';
import { ATraiter, adresseDuSujet } from './Pilote.decisions';
import { resoudreRoute } from '../navigation';
import { dateISO, euros } from '../../domain/types';
import { beneficeNetDeLAnnee, encoursParAnciennete } from '../../state/selecteurs.analyse';
import type { Mois } from '../../domain/types';
import { eur } from '../format';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
});

function semer(modif: Partial<Faits> = {}): void {
  useFaits.setState({ faits: { ...faitsVides(), ...modif } });
}

/**
 * « BONJOUR CAMILLE — DEUX DÉCISIONS T'ATTENDENT. »
 *
 * Le Pilote saluait l'ENTREPRISE (« Bonjour Atelier de démonstration ») et
 * comptait ses décisions dans une seconde phrase. Le prénom vient de
 * Réglages, jamais du code : le dépôt est public.
 */
describe('la salutation', () => {
  it('nomme la personne et dit combien de décisions l’attendent, en lettres', () => {
    expect(salutation('Camille', 2)).toBe('Bonjour Camille — deux choses à faire.');
    expect(salutation('Camille', 1)).toBe('Bonjour Camille — une chose à faire.');
  });

  it('salue sans nommer tant que le prénom manque, plutôt que de saluer l’entreprise', () => {
    expect(salutation('  ', 0)).toBe('Bonjour — rien ne réclame ton attention.');
  });

  it('passe aux chiffres au-delà de dix', () => {
    expect(salutation('Camille', 12)).toBe('Bonjour Camille — 12 choses à faire.');
  });

  it('lit le prénom saisi en Réglages', async () => {
    semer({ entreprise: { ...entrepriseVide(), nom: 'Atelier', prenom: 'Camille' } });
    render(<Pilote />);
    // Le calcul des sujets arrive après le premier rendu : la phrase complète
    // n'existe qu'ensuite.
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent)
      .toMatch(/^Bonjour Camille — /));
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toMatch(/Atelier/);
  });

  /**
   * INCONNU N'EST PAS ZÉRO.
   *
   * Le calcul des sujets voyage à part. Tant qu'il n'est pas là, dire « rien ne
   * réclame ton attention » ferait croire à un dossier en retard que tout va
   * bien — le sens dangereux de l'erreur. Si cette règle sautait, la
   * salutation et la carte des décisions annonceraient le calme pendant le
   * chargement.
   */
  it('ne dit pas que rien ne réclame d’attention tant que les sujets sont inconnus', () => {
    expect(salutation('Camille', null)).toBe('Bonjour Camille.');
    expect(salutation('Camille', null)).not.toMatch(/rien ne réclame/);

    render(<ATraiter sujets={null} />);
    expect(screen.queryByText(/Rien ne réclame ton attention/)).toBeNull();
    expect(screen.getByRole('heading', { name: /À faire/ })).toBeTruthy();
  });

  /* La ligne compacte de la maquette (propriétaire, 6/12) : l'état ouvre la
     sous-ligne, plus de note « levier → » ; le conseil du plafond, qui était
     un levier, est dans le contexte. */
  it('écrit l’état en tête de la sous-ligne, sans « levier → », et garde le conseil du plafond', () => {
    render(<ATraiter sujets={[{
      id: 'plafond-micro', ecran: 'argent', gravite: 'a_faire', nombre: 1,
      donnees: { ca: 70000, plafond: 77700, depasse: false }
    }] as never} />);
    const ligne = screen.getByText(/Plafond du régime micro proche/).closest('li');
    const texte = ligne?.textContent ?? '';
    expect(texte).toMatch(/◇ à faire · /u);
    expect(texte).toMatch(/deux années de suite, oui/u);
    expect(texte).not.toMatch(/levier/u);
  });

  it('dit que rien ne réclame d’attention quand la liste est connue et vide', () => {
    render(<ATraiter sujets={[]} />);
    expect(screen.getByText(/Rien ne réclame ton attention/)).toBeTruthy();
  });

  /*
   * La plus urgente d'abord (audit du 19/12) : trois lignes en vue, le reste
   * replié. Si le tri sautait, un retard donné en dernier par les sujets
   * finirait dans le repli, sous une information — la décision qui coûte se
   * cacherait derrière celle qui peut attendre. À gravité égale, l'ordre des
   * sujets est gardé.
   */
  it('met la plus urgente en tête, et garde l’ordre des sujets à gravité égale', () => {
    render(<ATraiter sujets={[
      { id: 'bareme-a-verifier', ecran: 'reglages', gravite: 'information', nombre: 1, donnees: { verifieLe: '2026-01' } },
      { id: 'livre-recettes-incomplet', ecran: 'factures', gravite: 'a_faire', nombre: 2, donnees: {} },
      { id: 'plafond-micro', ecran: 'argent', gravite: 'a_faire', nombre: 1, donnees: { ca: 70000, plafond: 77700, depasse: false } },
      { id: 'aucune-echeance', ecran: 'obligations', gravite: 'retard', nombre: 1, donnees: {} }
    ] as never} />);
    const carte = screen.getByRole('heading', { name: /À faire/ }).closest('section') as HTMLElement;
    const enVue = Array.from(carte.querySelectorAll(':scope > ul > li')).map((li) => li.textContent ?? '');
    expect(enVue).toHaveLength(3);
    expect(enVue[0]).toMatch(/^Aucune échéance enregistrée/u);
    expect(enVue[1]).toMatch(/^2 recettes sans mode de règlement/u);
    expect(enVue[2]).toMatch(/^Plafond du régime micro proche/u);
    const repli = carte.querySelector('details') as HTMLDetailsElement;
    expect(repli.querySelector('summary')?.textContent).toBe('Une autre décision');
    expect(repli.textContent).toMatch(/Barème à revérifier/u);
  });
});

/*
 * « CFE 2026 · Aujourd'hui » se cachait dans le repli (lot 80). La règle est
 * dans `aTraiter.urgence` ; ici, que la carte la lise — le passage à la TVA,
 * qu'elle ajoute elle-même, passait devant l'échéance du jour.
 */
it('garde en vue l’échéance du jour, devant le passage à la TVA et ce qui n’a pas de date', () => {
  const ligne = (id: string, gravite: string, donnees: object = {}) => ({ id, ecran: 'obligations', gravite, nombre: 1, donnees });
  render(<ATraiter passageTvaPrevu={'2027-02' as never} sujets={[
    ligne('aucune-echeance', 'retard'),
    ligne('periodes-a-declarer', 'retard'),
    ligne('echeance-cfe-2026', 'a_faire', { jours: 0, enVigueur: false, intitule: 'CFE 2026', contexte: null, action: 'Payer' }),
    ligne('plafond-micro', 'a_faire', { ca: 70000, plafond: 77700, depasse: false })
  ] as never} />);
  const carte = screen.getByRole('heading', { name: /À faire/ }).closest('section') as HTMLElement;
  const enVue = Array.from(carte.querySelectorAll(':scope > ul > li')).map((li) => li.textContent ?? '');
  expect(enVue).toHaveLength(3);
  expect(enVue[2]).toMatch(/^CFE 2026/u);
});

/**
 * LE PILOTE PAR QUESTIONS (lot 74, audit du 19/12).
 *
 * Que dois-je faire, combien puis-je me verser, vais-je tenir, où en est le
 * mois — puis ton année. « À faire » était la dernière case, à 1 253 px du
 * haut ; « À déclarer, à payer », qui en redisait les lignes, est parti. Le
 * flux du mois, la santé et les actions rapides n'y reviennent pas (lot 52).
 */
describe('la composition du Pilote', () => {
  it('pose « À faire » en tête, puis ce mois-ci, douze mois, la semaine et ton année', async () => {
    semer();
    render(<Pilote />);
    await screen.findByRole('heading', { name: /À faire/ });
    await screen.findByRole('heading', { name: 'Ton année' });
    const ordre = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent ?? '');
    expect(ordre.map((x) => x.replace(/\d+ à traiter/u, '').trim())).toEqual([
      'À faire',
      'Te verser, ce mois-ci',
      'À toi sur la facture reçue',
      'Ton disponible, douze mois devant',
      'Cette semaine',
      'Ton année'
    ]);
    expect(screen.queryByRole('heading', { name: 'À déclarer, à payer' })).toBeNull();
    // Ce qui vient est à un lien : Obligations.
    expect(screen.getByRole('link', { name: 'Échéances' }).getAttribute('href')).toBe('#/obligations');
  });

  /* La clôture du mois, du 25 au 5 (action 8 de l'audit) : du 1ᵉʳ au 5, c'est
     le mois PRÉCÉDENT qui se clôture, et le lien y mène. */
  it('montre la clôture du 25 au 5, sur le bon mois, et pas le reste du temps', async () => {
    vi.setSystemTime(new Date('2026-12-03T09:00:00Z'));
    semer();
    render(<Pilote />);
    const titre = await screen.findByRole('heading', { name: 'Clôturer novembre 2026' });
    const carte = titre.closest('section') as HTMLElement;
    expect(within(carte).getByRole('link', { name: 'Ouvrir' }).getAttribute('href')).toBe('#/activite/cloture-2026-11');
    expect(carte.textContent).toMatch(/Journées.*Comptes rendus.*Factures.*Déclaration/u);
    cleanup();

    vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
    semer();
    render(<Pilote />);
    await screen.findByRole('heading', { name: 'Ton année' });
    expect(screen.queryByRole('heading', { name: /^Clôturer/u })).toBeNull();
  });

  /* La salutation et le compteur de « À faire » disent le même nombre : les
     lignes affichées (`lignesDuAFaire`). Elle comptait les sujets et lisait
     « cinq décisions t'attendent » au-dessus de « 6 à traiter ». */
  it('salue avec le nombre de lignes que compte « À faire »', async () => {
    // La démonstration : un encours en retard et un passage de TVA prévu, là
    // où les lignes et les sujets ne tombent pas sur le même nombre.
    useFaits.setState({ faits: completerFaits(JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')) as unknown) });
    render(<Pilote />);
    const titre = await screen.findByRole('heading', { name: /À faire.*\d+ à traiter/u });
    const n = Number(/(\d+) à traiter/u.exec(titre.textContent ?? '')?.[1]);
    expect(n).toBe(titre.closest('section')?.querySelectorAll('li').length);
    const mots = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
    await screen.findByRole('heading', { level: 1, name: new RegExp(`${mots[n] ?? String(n)} choses? à faire`, 'u') });
  });

  /*
   * Décision 39 (21/12, « Après impôt en tête »), sur la démonstration au
   * 10 juin : le bénéfice après impôt en chiffre (18 077 €), l'avant-impôt
   * dans la note (18 577 €) — et le projeté dans le même ordre. Les nombres de
   * l'Analyse, au même euro (invariant 4). L'avant-impôt en tête fait tomber
   * ce test.
   */
  it('« Ton année » : le bénéfice après impôt en chiffre, l’avant-impôt dans la note, à ce jour et projeté', async () => {
    useFaits.setState({ faits: completerFaits(JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')) as unknown) });
    render(<Pilote />);
    const c = (await screen.findByRole('heading', { name: 'Ton année' })).closest('section') as HTMLElement;
    const t = (c.textContent ?? '').replace(/[\s  ]+/gu, ' ');
    expect(t).toMatch(/Bénéfice après impôt ?18 077 € ?à ce jour · avant impôt 18 577 €/u);
    expect(t).toMatch(/Projeté au 31\/12 ?≈ 34 000 € ?◇ Estimé · avant impôt ≈ 35 000 €/u);
  });

  /* Sans parts fiscales, le seul chiffre est l'avant-impôt : l'intitulé le nomme.
     Un intitulé « après impôt » sur un avant-impôt, c'est deux mesures sous un
     nom — le défaut de la décision 38. */
  it('« Ton année » sans impôt calculable : l’intitulé dit avant impôt', async () => {
    const demo = completerFaits(JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')) as unknown);
    useFaits.setState({ faits: { ...demo, entreprise: { ...demo.entreprise, versementLiberatoire: false }, partsFiscales: null } });
    render(<Pilote />);
    const c = (await screen.findByRole('heading', { name: 'Ton année' })).closest('section') as HTMLElement;
    const t = (c.textContent ?? '').replace(/[\s  ]+/gu, ' ');
    expect(t).toMatch(/Bénéfice avant impôt ?18 577 € ?à ce jour · impôt sur le revenu non calculé/u);
    expect(t).not.toMatch(/Bénéfice après impôt/u);
  });

  it('aucun sujet mais un encours : une ligne, et la salutation ne dit pas « rien ne réclame »', () => {
    useFaits.setState({ faits: completerFaits(JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')) as unknown) });
    const nombre = vi.fn();
    render(<ATraiter sujets={[]} onNombre={nombre} />);
    expect(nombre).toHaveBeenLastCalledWith(1);
    expect(screen.getByText(/1 à traiter/u)).toBeTruthy();
    expect(screen.queryByText(/Rien ne réclame/u)).toBeNull();
    expect(salutation('Camille', 1)).toBe('Bonjour Camille — une chose à faire.');
  });

  /* Lot 70 (P1, P7) : la case Activité devient « Ton année ». L'occupation dit
     sa période — sans elle, 42 % au Pilote et 93 % au Planning se lisaient
     comme deux mesures du même fait —, le CA dit sa base, et l'objectif en
     jours reste. Elle mène toujours à l'Analyse. */
  it('« Ton année » : CA hors taxes, bénéfice avant et après impôt, occupation sur l’année avec sa période, objectif en jours', async () => {
    semer();
    render(<Pilote />);
    const titre = await screen.findByRole('heading', { name: 'Ton année' });
    const c = titre.closest('section') as HTMLElement;
    expect(c.textContent).toMatch(/CA encaissé.*HT.*CA projeté au 31\/12.*HT/u);
    expect(c.textContent).toMatch(/Bénéfice après impôt.*à ce jour · avant impôt/u);
    expect(c.textContent).not.toMatch(/Résultat net/u);
    expect(c.textContent).toMatch(/Occupation sur l’année/u);
    expect(c.textContent).toMatch(/du 1ᵉʳ janvier au 10 juin/u);
    // « Capacité », plus « objectif » : les ouvrés moins le repos sont un plafond, pas un but (audit du 19/12).
    expect(c.textContent).toMatch(/Capacité 2026 · \d+ jours/u);
    expect(c.textContent).not.toMatch(/Objectif/u);
    expect(c.textContent).toMatch(/Faits .*Signés .*À trouver/u);
    expect(c.querySelector('a')?.getAttribute('href')).toBe('#/activite/analyse');
  });

  /* En décembre, l'année n'a plus rien à trouver : la capacité regarde la suivante. */
  it('« Ton année » : en décembre, la capacité est celle de l’année qui vient', async () => {
    vi.setSystemTime(new Date('2026-12-15T09:00:00'));
    semer();
    render(<Pilote />);
    const c = (await screen.findByRole('heading', { name: 'Ton année' })).closest('section') as HTMLElement;
    expect(c.textContent).toMatch(/Capacité 2027 · \d+ jours/u);
    expect(c.textContent).not.toMatch(/Faits \d/u);
    expect(c.textContent).toMatch(/Signés .*À trouver/u);
  });

  it('n’affiche plus le flux du mois, la santé ni les actions rapides', async () => {
    semer();
    render(<Pilote />);
    await screen.findByRole('heading', { name: /À faire/ });
    expect(screen.queryByRole('heading', { name: /Le flux du mois/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Santé/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pointer un encaissement' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mois précédent/ })).toBeNull();
  });

  it('dit le dû qui dépasse le solde au lieu de dessiner une barre qui déborde', () => {
    semer({
      echeances: [{
        id: 'gros', nature: 'urssaf', montant: 5000, echeanceLe: '2026-07-31', payeeLe: null, montantPaye: null
      }] as unknown as Faits['echeances']
    });
    render(<Pilote />);
    expect(screen.getByText(/Ton disponible est/)).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Ton solde/ })).toBeNull();
  });

  it('porte les gestes fréquents sous le chiffre au téléphone, et pas au bureau', async () => {
    semer();
    const { unmount } = render(<Pilote />);
    await screen.findByRole('heading', { name: /À faire/ });
    expect(screen.queryByRole('navigation', { name: 'Gestes fréquents' })).toBeNull();
    unmount();

    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: true, media: q, addEventListener: () => undefined, removeEventListener: () => undefined
    }));
    try {
      render(<Pilote />);
      const gestes = await screen.findByRole('navigation', { name: 'Gestes fréquents' });
      expect(Array.from(gestes.querySelectorAll('a')).map((a) => a.textContent))
        .toEqual(['Ma journée', 'Achat en photo', 'Compte rendu', 'Facture du mois']);
    } finally { vi.unstubAllGlobals(); }
  });

  it('ouvre la composition du versable depuis le détail replié', async () => {
    semer();
    render(<Pilote />);
    const repli = screen.getByText('Ce que contient ton solde').closest('details') as HTMLDetailsElement;
    // Replié : l'équation est un clic plus loin, pas retirée (décision 7).
    expect(repli.open).toBe(false);
    repli.open = true;
    fireEvent.click(within(repli).getByRole('button', { name: 'Le détail, ligne à ligne' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  /*
   * Lot 74 : le chiffre héros est le versement tenable — ce qu'on peut se
   * verser chaque mois —, et il mène à la Trésorerie. Le disponible (solde
   * moins les provisions) reste écrit, dans le détail replié.
   */
  it('met en tête le tenable, mène à la Trésorerie, et garde le disponible dans le détail', async () => {
    semer({
      soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-01-01'), reserve: euros(1000),
      echeances: [{
        id: 'u', nature: 'urssaf', montant: 1500, echeanceLe: '2026-07-31', payeeLe: null, montantPaye: null
      }] as unknown as Faits['echeances']
    });
    render(<Pilote />);
    const lien = await screen.findByRole('link', { name: /par mois : ouvrir la Trésorerie/ });
    expect(lien.getAttribute('href')).toBe('#/tresorerie');
    const disponible = screen.getByText('Disponible, à toi').closest('li');
    expect(disponible?.textContent?.replace(/\s/gu, '')).toMatch(/8[  .,]?500/u);
    // Le plafond de ce mois-ci : le versable, réserve gardée — écrit hors du repli.
    expect(screen.getByText(/ce mois-ci, en gardant ta trésorerie de sécurité de/u).textContent?.replace(/\s/gu, '')).toMatch(/7[  .,]?500/u);
  });

  /*
   * Deux montants, deux noms (lot 70, P2). « Tu peux te verser » est le nom du
   * versable — la Trésorerie descend « du solde à ce que tu peux te verser ».
   * Le tenable s'appelle « tenable chaque mois ». Un titre « Ce mois-ci, tu
   * peux te verser » posé sur le tenable donnait le même verbe aux deux.
   */
  it('nomme le tenable « tenable chaque mois », et réserve « tu peux te verser » au plafond', async () => {
    semer({ soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-01-01'), reserve: euros(1000) });
    render(<Pilote />);
    const heros = screen.getByRole('region', { name: 'Te verser, ce mois-ci' });
    const lien = await within(heros).findByRole('link', { name: /par mois : ouvrir la Trésorerie/ });
    const tenable = (lien.textContent ?? '').replace(/\s/gu, '');
    expect(within(heros).getByText(/^tenable chaque mois/u)).toBeTruthy();
    const plafond = within(heros).getByText(/^Tu peux te verser jusqu’à/u);
    expect(plafond.textContent?.replace(/\s/gu, '')).toMatch(/9[  .,]?000/u);
    expect(plafond.textContent?.replace(/\s/gu, '')).not.toContain(tenable);
    // Hors du repli, le verbe ne s'attache à aucun autre montant de la carte.
    expect(within(heros).queryAllByText(/tu peux te verser/iu).filter((n) => n.closest('details') === null)).toHaveLength(1);
  });

  /* Le solde se date : il venait d'un relevé vieux de dix-huit jours, et rien
     ne le disait (audit du 19/12). */
  it('date le solde du dernier relevé, et dit quand il est à mettre à jour', async () => {
    const mouvement = (date: string) => ({ id: date, date, libelle: 'Virement', montant: 100 }) as unknown as Faits['mouvementsBancaires'][number];
    // Huit jours : à mettre à jour. Sept : encore à jour — la borne même.
    semer({ soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-01-01'), mouvementsBancaires: [mouvement('2026-06-02')] });
    render(<Pilote />);
    const ligne = screen.getByText(/Solde du compte/u, { selector: 'p' });
    // Le relevé, et ce qui a été noté depuis : le solde n'est pas celui du relevé.
    expect(ligne.textContent).toMatch(/d’après ton relevé du 2 juin 2026 et ce que tu as noté depuis/u);
    expect(within(ligne).getByRole('link', { name: 'à mettre à jour' }).getAttribute('href')).toBe('#/tresorerie/releve');
    cleanup();
    semer({ soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-01-01'), mouvementsBancaires: [mouvement('2026-06-03')] });
    render(<Pilote />);
    expect(within(screen.getByText(/Solde du compte/u, { selector: 'p' })).queryByRole('link')).toBeNull();
  });

  it('liste chaque provision, même à zéro', () => {
    semer({ soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-01-01') });
    render(<Pilote />);
    for (const ligne of ['Impôt sur le revenu à mettre de côté', 'Cotisations URSSAF', 'TVA due', 'CFE']) {
      expect(screen.getByText(ligne)).toBeTruthy();
    }
  });

  const impayee = {
    id: 'impayee', clientNom: 'Client démo', libelle: 'Prestation', montant: 1500,
    emiseLe: '2026-04-02', encaisseeLe: null, modeReglement: null,
    numero: '2026-001', echeanceLe: '2026-05-02'
  } as unknown as Faits['recettes'][number];

  /** « + Nouveau » ouvre le panneau de n'importe où. */
  it('s’ouvre par son adresse, qui redevient celle du Pilote', async () => {
    semer({ recettes: [impayee] });
    window.location.hash = '#/pilote/encaissements';
    render(<Pilote />);
    expect(await screen.findByRole('dialog', { name: /Encaissements/ })).toBeTruthy();
    await waitFor(() => expect(window.location.hash).toBe('#/pilote'));
  });
});

/**
 * L'ACTION D'UN SUJET MÈNE OÙ LE GESTE SE FAIT (lot 51).
 *
 * Le compteur d'un sujet s'allume sur l'écran qui en porte la liste ; son
 * action, elle, doit ouvrir l'endroit où l'on agit. « Renseigner ma
 * plateforme » qui ouvrirait Obligations ferait chercher le réglage une
 * seconde fois — c'est dans Réglages › Facturation qu'il se saisit.
 */
describe('où mène l’action d’un sujet', () => {
  it('mène la plateforme agréée à Réglages › Facturation, bien que comptée sous Obligations', () => {
    expect(adresseDuSujet('echeance-facturation-electronique-reception', 'obligations'))
      .toBe('#/reglages/facturation');
    // L'émission de 2027 se note au même endroit (lot 73).
    expect(adresseDuSujet('echeance-facturation-electronique-emission', 'obligations'))
      .toBe('#/reglages/facturation');
  });

  it('mène un barème à vérifier à la section qui le porte', () => {
    expect(adresseDuSujet('bareme-a-verifier', 'reglages')).toBe('#/reglages/fiscal');
  });

  // Arriver en haut d'Obligations faisait chercher la ligne une seconde fois.
  it('mène une obligation à son dossier', () => {
    expect(adresseDuSujet('echeance-cfe-paiement-2026', 'obligations')).toBe('#/obligations/cfe-paiement-2026');
    expect(adresseDuSujet('periodes-a-declarer', 'obligations', { periode: '2026-T3' }))
      .toBe('#/obligations/urssaf-2026-T3');
    expect(adresseDuSujet('des-en-retard', 'obligations', { depuis: '2026-05' })).toBe('#/obligations/des-2026-05');
    expect(adresseDuSujet('livre-recettes-incomplet', 'obligations')).toBe('#/obligations/livre');
    expect(resoudreRoute(adresseDuSujet('periodes-a-declarer', 'obligations', { periode: '2026-T3' })).ecran.id)
      .toBe('obligations');
  });

  it('mène les autres sujets à leur écran, qui existe', () => {
    for (const ecran of ['factures', 'tresorerie', 'obligations'] as const) {
      expect(resoudreRoute(adresseDuSujet('x', ecran)).ecran.id).toBe(ecran);
    }
  });
});

/**
 * « MARDI 10 JUIN 2026. RIEN D'URGENT. » (lot 52)
 *
 * La planche date le jour et dit le constat. Les sujets inconnus ne sont pas
 * « rien d'urgent » : on ne dit alors que la date.
 */
describe('le sous-titre', () => {
  const JOUR = new Date('2026-06-10T09:00:00Z');
  it('date le jour, puis dit le constat', () => {
    expect(sousTitre([], JOUR)).toBe('Mercredi 10 juin 2026. Rien d’urgent.');
    expect(sousTitre([{ gravite: 'retard' }], JOUR)).toBe('Mercredi 10 juin 2026. Un retard à traiter.');
    expect(sousTitre([{ gravite: 'retard' }, { gravite: 'retard' }, { gravite: 'a_faire' }], JOUR))
      .toBe('Mercredi 10 juin 2026. 2 retards à traiter.');
  });
  it('ne dit que la date tant que les sujets sont inconnus', () => {
    expect(sousTitre(null, JOUR)).toBe('Mercredi 10 juin 2026.');
  });
});

/*
 * La case lit les obligations, pas le dû par nature : rebranchée sur
 * `tresorerieDouzeMois().du`, elle perdait le « ≈ » et l'état de déclaration.
 */
/*
 * « Ton année » ne calcule rien : elle lit le résultat net de l'Analyse, la
 * comparaison de la Synthèse. Un Pilote qui dirait un autre résultat que
 * l'Analyse ouverte juste après ferait douter des deux (invariant 4) ; et la
 * démonstration, qui n'a pas douze mois, ne peut pas afficher de progression
 * — la planche en montrait une, « + 12 % », d'exemple.
 */
describe('« Ton année » sur la démonstration, au 10 juin 2026', () => {
  it('dit le résultat net de l’Analyse, et pourquoi l’an passé ne se compare pas encore', async () => {
    const brut: unknown = JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8'));
    const faits = completerFaits(brut);
    useFaits.setState({ faits });
    render(<Pilote />);
    const titre = await screen.findByRole('heading', { name: 'Ton année' });
    const texte = titre.closest('section')?.textContent ?? '';
    const net = beneficeNetDeLAnnee(faits, 2026);
    expect(net.statut).not.toBe('refuse');
    if (net.statut === 'refuse') return;
    expect(texte).toContain(eur(net.valeur.composition.benefice));
    expect(texte).toMatch(/Il faut douze mois d’activité pour te comparer à l’an passé/u);
    expect(texte).toMatch(/Sur l’an passé—Il faut douze mois/u);
  });
});

/*
 * « À faire » dit ce que le Pilote taisait (P4, P5) : la somme qu'on attend
 * de ses clients, et un passage à la TVA que seul le planning annonce. Sans
 * eux, on apprenait la TVA en émettant la première facture qui devait la
 * porter.
 */
/*
 * En décembre, la démonstration a un an passé — celui de sa création, commencé
 * en cours d'année. Le Pilote formate la ligne lui-même : un « + 240 % » y
 * comparerait des mois de 2026 à quelques mois de 2025, et se lirait comme une
 * activité triplée.
 */
it('« Ton année » au 14 décembre : l’an passé de création se dit en deux montants, sans pourcentage', async () => {
  vi.setSystemTime(new Date('2026-12-14T09:00:00Z'));
  const brut: unknown = JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8'));
  // Non recalé : écrite au 10 juin 2026, la démonstration a encaissé en 2025, son année de création.
  useFaits.setState({ faits: completerFaits(brut) });
  render(<Pilote />);
  await screen.findByRole('heading', { name: 'Ton année' });
  const ligne = screen.getByText(/^Sur l’an passé, au 14 décembre/u).parentElement?.textContent ?? '';
  expect(ligne).toMatch(/contre/u);
  expect(ligne).not.toMatch(/%/u);
  expect(screen.getByText(/L’an passé commence le/u)).toBeTruthy();
});

describe('« À faire » : l’encours et la TVA prévue', () => {
  it('dit l’encours hors taxes de la démonstration, à la source des créances de l’Analyse', () => {
    const faits = completerFaits(JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')) as unknown);
    useFaits.setState({ faits });
    render(<ATraiter sujets={[]} />);
    const total = encoursParAnciennete(faits).reduce((t, x) => t + x.montant, 0);
    expect(total).toBeGreaterThan(0);
    expect(screen.getByText(/HT à encaisser/u).textContent).toContain(eur(total));
  });

  /*
   * Le retard se dit une fois, et le compteur compte ce qu'on voit. L'encours
   * disait « dont 1 200 € en retard » et le sujet « 1 facture en retard » juste
   * dessous ; « 1 à traiter » surmontait trois lignes. Si la règle sautait,
   * on lirait deux fois le même retard et un nombre qui ne tombe sur rien.
   */
  it('dit le retard une seule fois, Relancer sur l’encours, et compte les lignes affichées', () => {
    const faits = completerFaits(JSON.parse(readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')) as unknown);
    useFaits.setState({ faits });
    expect(encoursParAnciennete(faits).some((x) => x.anciennete !== 'non_echue' && x.nombre > 0)).toBe(true);
    render(<ATraiter
      sujets={[
        { id: 'factures-en-retard', ecran: 'factures', gravite: 'retard', nombre: 1, donnees: { total: 1200, plusAncienne: 20, client: 'Client d’essai' } },
        { id: 'plafond-micro', ecran: 'argent', gravite: 'a_faire', nombre: 1, donnees: { ca: 70000, plafond: 77700, depasse: false } }
      ] as never}
      passageTvaPrevu={'2026-08' as Mois}
    />);
    const carteAFaire = screen.getByRole('heading', { name: /À faire/ }).closest('section') as HTMLElement;
    const lignes = carteAFaire.querySelectorAll('li');
    expect(lignes).toHaveLength(3);
    expect(carteAFaire.textContent).toMatch(/3 à traiter/u);
    expect(carteAFaire.textContent?.match(/en retard/gu)).toHaveLength(2);
    expect(screen.queryByText(/facture en retard/u)).toBeNull();
    const encours = screen.getByText(/HT à encaisser/u).closest('li') as HTMLElement;
    expect(encours.textContent).toMatch(/la plus ancienne en retard de 20 jours/u);
    expect(within(encours).getByRole('link', { name: 'Relancer' }).getAttribute('href')).toBe('#/factures');
  });

  it('annonce le mois où la TVA deviendrait due, au conditionnel du planning', () => {
    render(<ATraiter sujets={[]} passageTvaPrevu={'2026-08' as Mois} />);
    expect(screen.getByText(/TVA due dès août 2026, si le planning se réalise/u)).toBeTruthy();
    cleanup();
    render(<ATraiter sujets={[]} />);
    expect(screen.queryByText(/TVA due dès/u)).toBeNull();
  });
});

/*
 * « À faire », la plus urgente d'abord, trois en vue (lot 74). Les autres sont
 * repliées, pas coupées : dans la page, comptées par le compteur.
 */
describe('« À faire » sur la démonstration, au 10 juin 2026', () => {
  it('montre trois décisions, replie les autres, et les compte toutes', async () => {
    const brut: unknown = JSON.parse(
      readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')
    );
    useFaits.setState({ faits: completerFaits(brut) });
    render(<Pilote />);
    const titre = await screen.findByRole('heading', { name: /À faire.*\d+ à traiter/u });
    const carte = titre.closest('section') as HTMLElement;
    const n = Number(/(\d+) à traiter/u.exec(titre.textContent ?? '')?.[1]);
    expect(n).toBeGreaterThan(3);
    const repli = carte.querySelector('details') as HTMLDetailsElement;
    expect(repli.open).toBe(false);
    expect(within(repli).getByText(`${n - 3} autres décisions`)).toBeTruthy();
    expect(carte.querySelectorAll('li').length).toBe(n);
    expect(repli.querySelectorAll('li').length).toBe(n - 3);
  });
});

/*
 * Lot fiscal, décision du propriétaire (6/12) : au barème, un foyer incomplet
 * fait s'abstenir le versable ET le versement tenable — aucun des deux montants
 * calculés sans l'impôt ne s'affiche, « Verser » se retire, et « À faire »
 * mène à Réglages › Impôt.
 */
describe('le foyer fiscal incomplet', () => {
  it('le Pilote ne montre ni versable ni tenable sans l’impôt', async () => {
    semer({
      soldeInitial: euros(30_000), soldeInitialAu: dateISO('2026-01-01'), reserve: euros(1_000),
      recettes: [{
        id: 'r', clientNom: 'Client démo', libelle: 'Mission', montant: euros(20_000), emiseLe: dateISO('2026-04-01'),
        encaisseeLe: dateISO('2026-04-10'), modeReglement: 'virement', numero: 'F-1'
      }]
    });
    const etat = etatPilote(useFaits.getState().faits, useFaits.getState().faits.echeances, new Date());
    expect(etat.foyerIncomplet).not.toBeNull();
    render(<Pilote />);
    const liens = await screen.findAllByRole('link', { name: /À compléter.: ton foyer fiscal/u });
    expect(liens.length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('button', { name: 'Verser sur mon compte' })).toBeNull();
    const texte = (document.body.textContent ?? '').replace(/\s/gu, ' ');
    expect(texte).not.toContain(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(etat.tresorerie.versable).replace(/\s/gu, ' '));
    // Le disponible est dit surévalué, en alerte, avec le lien qui le corrige
    // (propriétaire, 6/12) — et non plus une simple mention « ◇ ».
    expect(texte).toMatch(/Ton disponible est surévalué/u);
    // Un seul encadré pour un même manque : le bandeau ne le redit pas.
    expect(screen.queryByText('Montants sous-évalués')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Compléter ton foyer fiscal' })[0]?.getAttribute('href')).toBe('#/reglages/impot');
  });

  it('« À faire » mène au foyer fiscal', () => {
    expect(adresseDuSujet('foyer-fiscal-incomplet', 'reglages')).toBe('#/reglages/impot');
  });
});
