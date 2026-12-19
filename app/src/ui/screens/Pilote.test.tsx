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
});

/**
 * LE PILOTE EN QUATRE RÉPONSES (lot 52).
 *
 * Le chiffre qui décide, seul en tête ; puis douze mois, activité, échéances,
 * à faire. Le flux du mois, la santé et les actions rapides n'y sont plus : ils
 * ont une place ailleurs (`AUDIT-GRAPHES-ET-INDICATEURS`, lot 52), et un test
 * dit qu'ils ne reviennent pas par la fenêtre.
 */
describe('la composition du Pilote', () => {
  it('met le chiffre en tête, puis les cinq cases, dans cet ordre', async () => {
    semer();
    render(<Pilote />);
    await screen.findByRole('heading', { name: /À faire/ });
    await screen.findByRole('heading', { name: 'Ton année' });
    const ordre = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent ?? '');
    expect(ordre.map((x) => x.replace(/\d+ à traiter/u, '').trim())).toEqual([
      'Disponible',
      'Ton disponible, douze mois devant',
      'Ton année',
      'À déclarer, à payer',
      'Cette semaine',
      'À faire'
    ]);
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
  it('« Ton année » : CA hors taxes, résultat net, occupation sur l’année avec sa période, objectif en jours', async () => {
    semer();
    render(<Pilote />);
    const titre = await screen.findByRole('heading', { name: 'Ton année' });
    const c = titre.closest('section') as HTMLElement;
    expect(c.textContent).toMatch(/CA encaissé.*HT.*CA projeté au 31\/12.*HT/u);
    expect(c.textContent).toMatch(/Résultat net (après|avant) impôt/u);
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

  it('ouvre la composition du versable depuis le lien sous le découpage', async () => {
    semer();
    render(<Pilote />);
    fireEvent.click(screen.getByRole('button', { name: /D’où vient ce que tu peux te verser/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  /**
   * LE BÉNÉFICE NET EST LE SOLDE MOINS CE QUI EST DÛ — et il mène à la Trésorerie.
   *
   * Le propriétaire lisait un solde qui ne bougeait pas ; le chiffre en tête
   * est maintenant ce qui reste après les provisions, et il dit lesquelles : une
   * ligne par provision, même à zéro. Une provision à zéro omise ne se
   * distinguerait pas d'une provision oubliée.
   */
  it('met en tête le solde moins les provisions, et mène à la Trésorerie', () => {
    semer({
      soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-01-01'), reserve: euros(1000),
      echeances: [{
        id: 'u', nature: 'urssaf', montant: 1500, echeanceLe: '2026-07-31', payeeLe: null, montantPaye: null
      }] as unknown as Faits['echeances']
    });
    render(<Pilote />);
    const lien = screen.getByRole('link', { name: /ouvrir la Trésorerie/ });
    expect(lien.getAttribute('href')).toBe('#/tresorerie');
    expect(lien.textContent?.replace(/\s/gu, '')).toMatch(/^8[  .,]?500/u);
  });

  it('liste chaque provision, même à zéro', () => {
    semer({ soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-01-01') });
    render(<Pilote />);
    for (const ligne of ['Impôt sur le revenu à mettre de côté', 'Cotisations URSSAF', 'TVA à reverser', 'CFE']) {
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

describe('« À déclarer, à payer » sur la démonstration, au 10 juin 2026', () => {
  it('dit le montant estimé et que l’URSSAF est déclarable le 1ᵉʳ juillet', async () => {
    const brut: unknown = JSON.parse(
      readFileSync(`${process.cwd()}/public/jeu-de-demonstration.json`, 'utf8')
    );
    useFaits.setState({ faits: completerFaits(brut) });
    render(<Pilote />);
    const titre = await screen.findByRole('heading', { name: 'À déclarer, à payer' });
    const cas = titre.closest('section');
    expect(cas).not.toBeNull();
    const texte = cas?.textContent ?? '';
    expect(texte).toMatch(/URSSAF, T2 2026/u);
    expect(texte).toMatch(/≈/u);
    expect(texte).toMatch(/déclarable le 1ᵉʳ juillet/u);
    expect(texte).toMatch(/jour à confirmer/u);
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
