/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type Faits, entrepriseVide, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { chargerJeu, faitsAu, le } from '../../test/jeu-d-essai';
import { Pilote, salutation, sousTitre } from './Pilote';
import { AFaire, adresseDuSujet, lignesAFaire } from './Pilote.decisions';
import { pourcentages, pourcentagesDes } from './Pilote.pieces';
import { resoudreRoute } from '../navigation';
import { type DateISO, type Mois, dateISO, euros } from '../../domain/types';

/* La planche `pilote-v2.cjs`, sur le jeu d'essai au 30 novembre 2026,
   600 € d'impôt compris dans le virement du 27. */
const base = faitsAu(chargerJeu(), le(2026, 11, 30));
const novembre: Faits = {
  ...base,
  // L'avis de CFE est arrivé en novembre : `faitsAu`, qui range par échéance, le retirait.
  echeances: chargerJeu().echeances.map((e) => (e.payeeLe !== null && e.payeeLe > '2026-11-30' ? { ...e, payeeLe: null } : e)),
  mouvementsBancaires: base.mouvementsBancaires.map((m) => (
    m.id === 'mv-remuneration-2026-11' ? { ...m, impot: { montant: euros(600), exercice: 2026 } } : m))
};

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(le(2026, 11, 30));
  useFaits.setState({ faits: novembre });
});

const semer = (modif: Partial<Faits> = {}): void => { useFaits.setState({ faits: { ...faitsVides(), ...modif } }); };
const auTelephone = (): void => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('max-width'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined
  }));
};
const texteDe = (e: Element | null | undefined): string => (e?.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');
const carte = async (nom: string | RegExp): Promise<HTMLElement> => screen.findByRole('region', { name: nom });
const volet = async (): Promise<string> => texteDe(await screen.findByRole('dialog'));

describe('la salutation et la date', () => {
  it('nomme la personne et dit combien de choses l’attendent, en lettres, sans tiret', () => {
    expect(salutation('Camille', 2)).toBe('Bonjour Camille, deux choses à faire.');
    expect(salutation('Camille', 1)).toBe('Bonjour Camille, une chose à faire.');
    expect(salutation('Camille', 12)).toBe('Bonjour Camille, 12 choses à faire.');
    expect(salutation('  ', 0)).toBe('Bonjour, rien ne réclame ton attention.');
  });

  // Inconnu n'est pas zéro : « rien ne réclame » pendant le chargement dirait à tort que tout va bien.
  it('ne dit pas que rien ne réclame d’attention tant que les sujets sont inconnus', () => {
    expect(salutation('Camille', null)).toBe('Bonjour Camille.');
    render(<AFaire sujets={null} aujourdhui={dateISO('2026-11-30')} onOuvrir={() => {}} />);
    expect(screen.queryByText(/Rien ne réclame ton attention/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'À faire' })).toBeTruthy();
  });

  it('lit le prénom saisi en Réglages, jamais le nom de l’entreprise', async () => {
    semer({ entreprise: { ...entrepriseVide(), nom: 'Atelier', prenom: 'Camille' } });
    render(<Pilote />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^Bonjour Camille, /));
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toMatch(/Atelier/);
  });

  it('salue avec le nombre de lignes d’« À faire »', async () => {
    render(<Pilote />);
    const liste = await carte('À faire');
    await screen.findByRole('heading', { level: 1, name: 'Bonjour, cinq choses à faire.' });
    const groupe = await within(liste).findByRole('group', { name: 'À trancher sur ton relevé' });
    expect(within(liste).getAllByRole('listitem').filter((l) => !groupe.contains(l))).toHaveLength(4);
  });

  it('ne date que le jour', () => { expect(sousTitre(le(2026, 11, 30))).toBe('Lundi 30 novembre 2026'); });
});

describe('la page de la planche, au bureau', () => {
  it('pose les cinq cartes dans l’ordre, et rien de ce qui est parti', async () => {
    render(<Pilote />);
    await carte('Ton année 2026');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Bénéfice après impôt', 'Ton compte', 'À faire', 'Cette semaine', 'Ton année 2026'
    ]);
    const page = texteDe(document.body);
    expect(page).not.toMatch(/tenable chaque mois|douze mois devant|Plafond du régime micro/u);
  });

  it('« Ton compte » : ce qui est à toi, ce qui est provisionné, et la réponse à « me verser 3 000 € »', async () => {
    render(<Pilote />);
    const t = texteDe(await carte('Ton compte'));
    expect(t).toMatch(/14 350 € ?de trésorerie nette, sur 34 845 € en banque/u);
    expect(t).toMatch(/20 495 € provisionnés.*● sécurité tenue/u);
    expect(t).toMatch(/Impôt 2026 provisionné\+57 € en novembre 9 215 €/u);
    // La réponse d'abord ; jusqu'à quand se télécharge après.
    await waitFor(() => expect(texteDe(screen.getByRole('region', { name: 'Ton compte' })))
      .toMatch(/Te verser 3 000 € par moisargent jusqu’en ≈ \S+ 2028 ● oui/u));
  });

  it('« Ton année » : le bénéfice après impôt, l’écart avec l’an passé, la marge et ce que dit la prévision', async () => {
    render(<Pilote />);
    const t = texteDe(await carte('Ton année 2026'));
    expect(t).toMatch(/Bénéfice après impôt 44 538 € ≈ 48 400 € au 31 décembre/u);
    expect(t).toMatch(/Chiffre d’affaires encaissé, HT 72 480 € \+48 720 € par rapport au 30 novembre 2025/u);
    expect(t).toMatch(/Seuil de CA micro, 83 600 € HT ● pas de dépassement prévu 87 % encaissé 95 % prévu, 79 680 € HT marge 3 920 € HT/u);
  });

  it('sans foyer fiscal, l’intitulé dit avant impôt, et aucun montant ne compte l’impôt pour zéro', async () => {
    useFaits.setState({ faits: { ...novembre, partsFiscales: null } });
    render(<Pilote />);
    expect(texteDe(await carte('Ton année 2026'))).toMatch(/Bénéfice avant impôt/u);
    const compte = texteDe(await carte('Ton compte'));
    expect(compte).toMatch(/Ton disponible est surévalué/u);
    expect(compte).not.toMatch(/Impôt 2026|Te verser/u);
  });

  it('un dû qui dépasse le solde se dit, et ne se dessine pas', async () => {
    semer({ echeances: [{ id: 'gros', nature: 'urssaf', montant: 5000, echeanceLe: '2026-12-31', payeeLe: null, montantPaye: null }] as unknown as Faits['echeances'] });
    render(<Pilote />);
    const compte = await carte('Ton compte');
    expect(texteDe(compte)).toMatch(/▲ le dû dépasse ton solde/u);
    expect(within(compte).queryByRole('img')).toBeNull();
  });

  // Huit jours : à mettre à jour. Sept : encore à jour — la borne même.
  it('dit quand le relevé est à mettre à jour', async () => {
    const mouvement = (date: string) => ({ id: date, date, libelle: 'Virement', montant: 100 }) as unknown as Faits['mouvementsBancaires'][number];
    semer({ mouvementsBancaires: [mouvement('2026-11-22')] });
    render(<Pilote />);
    expect(within(await carte('Ton compte')).getByRole('link', { name: 'relevé à mettre à jour' }).getAttribute('href')).toBe('#/tresorerie/releve');
    cleanup();
    semer({ mouvementsBancaires: [mouvement('2026-11-23')] });
    render(<Pilote />);
    expect(within(await carte('Ton compte')).queryByRole('link', { name: 'relevé à mettre à jour' })).toBeNull();
  });
});

describe('le détail, au clic', () => {
  const ouvrir = async (nom: RegExp): Promise<string> => {
    render(<Pilote />);
    fireEvent.click(await screen.findByRole('button', { name: nom }));
    return volet();
  };

  it('la facture : la soustraction entière, jusqu’à « reste à te verser »', async () => {
    expect(await ouvrir(/reçus le 26 novembre/u)).toMatch(/Reçu le 26 novembre8 640 €− URSSAF et CFP, 25,8 %1 858 €− TVA due1 440 €− Impôt, 14,16 % du hors taxes1 020 €= Bénéfice après impôt4 322 €− Versé sur ton compte perso le 27 novembre2 400 €− Avoir remboursé le 12 novembre, sa part901 €− Dépenses de novembre0 €= Reste à te verser en novembre1 021 €/u);
  });

  it('l’impôt : depuis janvier, puis le mois', async () => {
    const t = await ouvrir(/^Impôt 2026 provisionné/u);
    expect(t).toMatch(/Depuis janvierImpôt sur tes 72 480 € encaissés10 265 €− Déjà prélevé1 050 €= Provisionné9 215 €/u);
    expect(t).toMatch(/Dont novembreImpôt sur tes 5 700 € encaissés807 €− Déjà prélevé750 €= À provisionner en novembre57 €/u);
  });

  it('le bénéfice, le chiffre d’affaires, le seuil, les paiements, la clôture', async () => {
    expect(await ouvrir(/^Bénéfice après impôt/u)).toMatch(/72 480 €− Cotisations et CFP16 365 €− Dépenses1 312 €= Avant impôt54 803 €− Impôt sur le revenu10 265 €= Après impôt44 538 €/u);
    cleanup();
    expect(await ouvrir(/^Chiffre d’affaires encaissé/u)).toMatch(/Encaissé en 2025, à la même date23 760 €Jours travaillés188 sur 227 ouvrésOccupation83 %/u);
    cleanup();
    expect(await ouvrir(/^Seuil de CA/u)).toMatch(/\+ Facture 2026-011, attendue le 31 décembre7 200 €= Prévu au 31 décembre79 680 €/u);
    cleanup();
    expect(await ouvrir(/^Prochain paiement attendu/u)).toMatch(/2026-011le 31 décembre8 640 €Hors taxes7 200 €TVA1 440 €En retard0 €/u);
    cleanup();
    expect(await ouvrir(/^Clôturer novembre/u)).toMatch(/0 sur 4Journées◇ à faire.*Déclaration○ à venir/u);
  });

  /* « Quelle dernière facture fait dépasser, pour demander de la décaler » (propriétaire, 22/12). */
  it('nomme la facture qui fait dépasser le seuil, et ce que change un paiement en janvier', async () => {
    const attendue = novembre.recettes.find((r) => r.id === 'rec-2026-011') as Faits['recettes'][number];
    useFaits.setState({ faits: { ...novembre, recettes: [...novembre.recettes, { ...attendue, id: 'z', numero: '2026-012', clientNom: 'Studio Démo', montant: euros(6320), tvaCollectee: euros(1264) }] } });
    render(<Pilote />);
    const t = texteDe(await carte('Ton année 2026'));
    expect(t).toMatch(/Seuil de CA micro, 83 600 € HT ▲ dépassement prévu en décembre.*au-dessus 2 400 €/u);
    fireEvent.click(await screen.findByRole('button', { name: /La facture 2026-012 fait dépasser/u }));
    expect(await volet()).toMatch(/Au-dessus du seuil de 83 600 € HT2 400 €Si 2026-012 est payée en janvierPrévu au 31 décembre79 680 €= Marge sous le seuil3 920 €/u);
  });
});

/* « Sous ce format téléphone, c'est trop long comme page » (propriétaire, 22/12). */
describe('au téléphone', () => {
  it('une ligne par sujet, les retards en vue, et la carte entière au clic', async () => {
    auTelephone();
    render(<Pilote />);
    const lignes = texteDe(await carte('Compte, semaine et année'));
    expect(lignes).toMatch(/Ton comptetrésorerie nette · ● sécurité tenue 14 350 €.*Cette semaine.*vendredi libre 4 jours.*Ton annéebénéfice après impôt · ● sous le seuil de CA 44 538 €/u);
    expect(within(await carte('À faire')).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: 'Ton compte' })).toBeNull();
    expect(texteDe(await screen.findByRole('link', { name: /À trancher/u }))).toMatch(/^◇ À trancher1 question sur ton relevé · Ton assurance RC Pro \? · 1 ligne reconnue, à rapprocher.*Répondre›$/u);
    const reste = screen.getByRole('button', { name: /À faire/u });
    expect(texteDe(reste)).toMatch(/^◇ À faireCFE 2026, Plateforme agréée 2/u);
    fireEvent.click(reste);
    const entiere = within(await screen.findByRole('dialog'));
    const groupe = await entiere.findByRole('group', { name: 'À trancher sur ton relevé' });
    expect(entiere.getAllByRole('listitem').filter((l) => !groupe.contains(l))).toHaveLength(4);
  });

  /* 60 000 € encaissés et 86 000 € prévus : le bureau alertait, le téléphone disait « après impôt ». */
  it('un dépassement prévu du seuil se lit sans ouvrir « Ton année »', async () => {
    const attendue = novembre.recettes.find((r) => r.id === 'rec-2026-011') as Faits['recettes'][number];
    useFaits.setState({ faits: { ...novembre, recettes: [...novembre.recettes, { ...attendue, id: 'z', numero: '2026-012', montant: euros(6320), tvaCollectee: euros(1264) }] } });
    auTelephone();
    render(<Pilote />);
    expect(texteDe(await carte('Compte, semaine et année'))).toMatch(/après impôt · ▲ dépassement du seuil prévu/u);
  });

  it('du compte à l’impôt, puis retour au compte, dans un seul volet', async () => {
    auTelephone();
    render(<Pilote />);
    fireEvent.click(await screen.findByRole('button', { name: /^Ton compte/u }));
    fireEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: /^Impôt 2026 provisionné/u }));
    expect(await volet()).toMatch(/Depuis janvier/u);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Ton compte' }));
    expect(await volet()).toMatch(/sur 34 845 € en banque/u);
  });
});

describe('« À faire »', () => {
  const sujet = (id: string, gravite: string, donnees: object = {}, ecran = 'obligations') => ({ id, ecran, gravite, nombre: 1, donnees });
  const cles = (sujets: readonly object[], passage: string | null = null, jour = '2026-11-30') =>
    lignesAFaire(sujets as never, passage as Mois | null, jour as DateISO).map((l) => l.cle);

  it('la plus urgente d’abord ; ce qui a une date devant soi avant ce qui est déjà en vigueur', () => {
    expect(cles([
      sujet('bareme-a-verifier', 'information', { verifieLe: '2026-01' }),
      sujet('echeance-facturation-electronique-reception', 'a_faire', { jours: -90, enVigueur: true, intitule: 'x', contexte: '' }),
      sujet('echeance-cfe', 'a_faire', { jours: 0, enVigueur: false, intitule: 'CFE 2026', contexte: '' }),
      sujet('aucune-echeance', 'retard')
    ], '2027-02')).toEqual([
      'aucune-echeance', 'echeance-cfe', 'passage-tva', 'echeance-facturation-electronique-reception', 'bareme-a-verifier'
    ]);
  });

  // Le seuil a sa carte, « Seuil de CA » : le garder ici le dirait deux fois.
  it('ne redit pas le seuil du micro', () => {
    expect(cles([sujet('plafond-micro', 'a_faire', { ca: 70000, plafond: 77700, depasse: false })])).toEqual([]);
  });

  it('ouvre les quatre points de fin d’année en décembre, et pas la veille ni le lendemain', () => {
    expect(cles([], null, '2026-11-30')).toEqual([]);
    expect(cles([], null, '2026-12-01')).toEqual(['fin-d-annee']);
    expect(cles([], null, '2026-12-31')).toEqual(['fin-d-annee']);
    expect(cles([], null, '2027-01-01')).toEqual([]);
  });

  it('l’état en titre de groupe, la date et le montant sur la ligne ; l’explication entière est derrière le « i »', async () => {
    render(<Pilote />);
    const lignes = within(await carte('À faire')).getAllByRole('listitem').map(texteDe);
    expect(screen.getAllByRole('heading', { level: 3 }).map(texteDe).slice(0, 2)).toEqual(['▲ En retard 2', '◇ À faire 2']);
    expect(lignes[0]).toBe('Déclarer l’URSSAF T3limite le 31 octobre4 598 €Déclarer ›');
    expect(lignes[1]).toMatch(/^2 factures sans TVA, à vérifieri?TVA due depuis le 26 juin 2026\..*Le mois du travail n’est pas noté.*Vérifier ›$/u);
    expect(lignes[2]).toMatch(/^CFE 2026.*le 15 décembre214 €Payer ›$/u);
    expect(lignes[3]).toMatch(/^Plateforme agréée.*obligatoire depuis le 1ᵉʳ septembreChoisir ›$/u);
  });

  it('dit que rien ne réclame d’attention quand la liste est connue et vide', () => {
    semer();
    render(<AFaire sujets={[]} aujourdhui={dateISO('2026-11-30')} onOuvrir={() => {}} />);
    expect(screen.getByText(/Rien ne réclame ton attention/)).toBeTruthy();
  });
});

/* Arrondis chacun de leur côté, quatre quarts et demi faisaient 101 %. */
it('les pourcentages d’une barre font cent', () => {
  expect(pourcentages([4322, 1020, 1858, 1440])).toEqual([50, 12, 21, 17]);
  expect(pourcentages([1, 1, 1]).reduce((t, x) => t + x, 0)).toBe(100);
  expect(pourcentages([0, 0])).toEqual([0, 0]);
});

// Au 15/12, le même compte disait 39 % à toi ici et 40 % à la Trésorerie, qui ne réunit pas la CFE à la TVA.
it('réunir deux parts ne change pas le pourcentage des autres', () => {
  const separees = pourcentages([13750, 9665, 7926, 3140, 214]);
  const reunies = pourcentagesDes([
    { nom: 'à toi', teinte: 'toi', montant: 13750 }, { nom: 'impôt', teinte: 'impot', montant: 9665 },
    { nom: 'URSSAF', teinte: 'urssaf', montant: 7926 }, { nom: 'TVA, CFE', teinte: 'tva', montant: 3354, reunit: [3140, 214] }
  ]);
  expect(reunies).toEqual([...separees.slice(0, 3), (separees[3] ?? 0) + (separees[4] ?? 0)]);
  expect(reunies[0]).toBe(40);
});

it('« + Nouveau » ouvre l’encaissement par son adresse, qui redevient celle du Pilote', async () => {
  window.location.hash = '#/pilote/encaissements';
  render(<Pilote />);
  expect(await screen.findByRole('dialog', { name: /Encaissements/ })).toBeTruthy();
  await waitFor(() => expect(window.location.hash).toBe('#/pilote'));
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
