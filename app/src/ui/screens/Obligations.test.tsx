/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOYER_SANS_ALLEGEMENT } from '../../test/foyer';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { type Client, type Faits, type Recette, faitsVides } from '../../state/schema';
import { erreurCase5HY } from '../../state/selecteurs.avisImpot';
import { useFaits } from '../../state/store';
import { chargerJeu, faitsAu, le } from '../../test/jeu-d-essai';
import { useCompteursATraiter } from '../useATraiter';
import { RailNav } from '../components/RailNav';
import { FournisseurToasts } from '../components/Toasts';
import { obligationsEntre } from '../../state/selecteurs.obligations';
import { Obligations } from './Obligations';

const telecharger = vi.fn();
vi.mock('../../infra/telechargement', async (original) => ({
  ...(await original<typeof import('../../infra/telechargement')>()),
  telecharger: (...args: unknown[]) => { telecharger(...args); }
}));

afterEach(() => {
  cleanup(); vi.useRealTimers(); window.location.hash = ''; telecharger.mockReset(); window.localStorage.clear();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  window.location.hash = '#/obligations';
});

/** Le jeu d'essai au 15 décembre 2026 : un trimestre URSSAF en retard, une CFE, la facture électronique. */
const essai = (): Faits => faitsAu(chargerJeu(), le(2026, 12, 15));

const recetteSansMode = (): Recette => ({
  id: 'sans-mode', clientNom: 'Client de démonstration', libelle: 'Prestation', montant: euros(500),
  emiseLe: dateISO('2026-11-02'), encaisseeLe: dateISO('2026-11-20'), modeReglement: null, numero: 'F-ESSAI'
});

/** Ce que fait le Shell : le rail lit les compteurs par le même crochet. */
function Rail() {
  const faits = useFaits((e) => e.faits);
  const compteurs = useCompteursATraiter(faits);
  return <RailNav ecranActif="obligations" {...(compteurs === undefined ? {} : { compteurs })} />;
}

/**
 * L'EN-TÊTE (lot 53, 3a) : un titre dérivé, les années, le calendrier.
 */
/** Une vue à la fois : trois boutons près du titre. */
const versLaVue = (nom: string): Promise<void> => userEvent.click(screen.getByRole('tab', { name: nom }));

describe('l’en-tête d’Obligations', () => {
  /*
   * LE TITRE ET LA PASTILLE DU RAIL COMPTENT LA MÊME CHOSE.
   *
   * Un livre des recettes incomplet n'est pas une obligation datée, mais il
   * se règle ici et le rail le compte : un titre qui compterait les seules
   * obligations à traiter dirait « trois » sous une pastille « 4 ».
   */
  it('dit le nombre de la pastille du rail', async () => {
    useFaits.setState({ faits: { ...essai(), recettes: [...essai().recettes, recetteSansMode()] } });
    render(<><Rail /><Obligations annee={2026} onAnnee={() => {}} /></>);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Quatre choses à faire, dont une en retard.');
    const entree = within(screen.getByRole('navigation', { name: 'Navigation principale' }))
      .getByRole('link', { name: 'Obligations' });
    await waitFor(() => expect(entree.textContent).toContain('4'));
  });

  // Un dossier qui commence : la déclaration de juin s'ouvre en juillet.
  it('dit jusqu’à quand rien ne presse', () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    render(<Obligations annee={2026} onAnnee={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Rien à faire avant le 1ᵉʳ juillet.');
  });

  // En décembre, une année civile ne montre plus rien de ce qui vient : la
  // roadmap s'ouvre autour d'aujourd'hui, les années restent au choix.
  it('ouvre la roadmap autour d’aujourd’hui, et offre les années qui portent une obligation', async () => {
    const onAnnee = vi.fn();
    useFaits.setState({ faits: essai() });
    render(<Obligations annee={2026} onAnnee={onAnnee} />);
    await versLaVue('Roadmap');
    const segment = await screen.findByRole('group', { name: 'Période' });
    expect(within(segment).getAllByRole('button').map((b) => b.textContent)).toEqual(['Autour d’aujourd’hui', '2025', '2026', '2027']);
    expect(within(segment).getByRole('button', { name: 'Autour d’aujourd’hui' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(within(segment).getByRole('button', { name: '2025' }));
    expect(within(segment).getByRole('button', { name: 'Autour d’aujourd’hui' }).getAttribute('aria-pressed')).toBe('false');
    expect(onAnnee).toHaveBeenCalledWith(2025);
  });

  // Sans serveur, rien ne s'abonne : le bouton le dit avant, le message après.
  it('« Mettre dans mon agenda » télécharge un .ics, et dit qu’il ne se met pas à jour seul', async () => {
    useFaits.setState({ faits: essai() });
    render(<Obligations annee={2026} onAnnee={() => {}} />);
    await versLaVue('Roadmap');
    const bouton = await screen.findByRole('button', { name: 'Mettre dans mon agenda' });
    expect(screen.getByText(/Sans serveur, il ne se met pas à jour seul/u)).toBeTruthy();
    await userEvent.click(bouton);
    await waitFor(() => expect(telecharger).toHaveBeenCalledTimes(1));
    const [nom, contenu, type] = telecharger.mock.calls[0] as [string, string, string];
    expect(nom).toBe('freel-obligations-2026-12-15.ics');
    expect(type).toMatch(/^text\/calendar/u);
    expect(contenu).toMatch(/^BEGIN:VCALENDAR\r\n/u);
  });
});

describe('les registres', () => {
  it.each(['Déclaration de TVA', 'Livre des recettes', 'Déclaration européenne de services'])('ouvre « %s » en panneau', async (titre) => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    render(<Obligations annee={2026} />);
    await versLaVue('Documents');
    const carte = await screen.findByRole('region', { name: 'Registres, en cas de contrôle' });
    await userEvent.click(within(carte).getByRole('button', { name: new RegExp(`^${titre}`, 'u') }));
    expect(await screen.findByRole('dialog')).toBe(screen.getByRole('dialog', { name: titre }));
  });
});

/** L'écran dans ses fournisseurs, à une date du jeu d'essai ou sur des faits donnés. */
function poser(faits: Faits, annee = 2026) {
  useFaits.setState({ faits });
  return render(<FournisseurToasts><Obligations annee={annee} onAnnee={() => {}} /></FournisseurToasts>);
}

const carteListe = () => screen.getByRole('region', { name: /^À (faire|suivre)$/u });
const lignes = () => within(carteListe()).getAllByRole('button', { name: /›$|./u }).filter((b) => b.closest('li') !== null);
/** Ce que la roadmap porte sur la ligne d'un organisme. */
const surLaLigne = async (organisme: string): Promise<string[]> =>
  within(await screen.findByRole('group', { name: organisme })).getAllByRole('button')
    .map((b) => (b.getAttribute('aria-label') ?? '').replace(/\u00a0|\u202f/gu, ' '));

/** Le téléphone : `useTelephone` lit `matchMedia`, absent de jsdom. */
const auTelephone = (): void => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
};

/**
 * « À FAIRE » (lot 89) : l'urgence d'abord, une ligne par obligation.
 */
describe('la liste « À faire »', () => {
  // La CFE prévue et son avis saisi sont une même dette : une ligne.
  it('ne montre qu’une ligne par obligation, prévue et saisie réunies', () => {
    poser(essai());
    const cfe = lignes().filter((b) => /CFE 2026/u.test(b.textContent ?? ''));
    expect(cfe).toHaveLength(1);
    expect(cfe[0]?.textContent).toMatch(/214.*Aujourd’hui, dernier jour pour payer/u);
  });

  it('met le retard en tête, la formalité sans sanction après, et finit par ce qui vient', () => {
    poser(essai());
    expect(lignes().map((b) => (b.textContent ?? '').replace(/\u00a0|\u202f/gu, ' '))).toEqual([
      expect.stringMatching(/^Déclarer l’URSSAF T34 597,56 €45 jours de retard, limite le 31 octobre/u),
      expect.stringMatching(/^CFE 2026/u),
      expect.stringMatching(/^Plateforme agrééeDepuis le 1ᵉʳ septembre, sans sanction en 2026/u),
      expect.stringMatching(/^Ton avis d’impôt 2025À comparer, deux montants à recopier/u),
      expect.stringMatching(/^Déclarer l’URSSAF T4≈.*Du 1ᵉʳ janvier au 1ᵉʳ février/u)
    ]);
  });

  /*
   * CHAQUE CHOSE QUE LE TITRE COMPTE A SA LIGNE. Le livre incomplet se comptait
   * au titre et au rail sans apparaître nulle part sur l'écran.
   */
  it('montre le livre des recettes à compléter, et l’ouvre', async () => {
    poser({ ...essai(), recettes: [...essai().recettes, recetteSansMode()] });
    await userEvent.click(within(carteListe()).getByRole('button', { name: /^Livre des recettes/u }));
    expect(await screen.findByRole('dialog', { name: 'Livre des recettes' })).toBeTruthy();
  });

  /*
   * UN PAIEMENT URSSAF SANS PÉRIODE. Le T3 payé le 2 novembre, sans dire que
   * c'était le T3 : l'argent est parti et sa provision reste. La ligne vient en
   * tête, la réponse règle la période, et rien n'est rattaché sans le dire.
   */
  it('met en tête un paiement URSSAF sans période, et la réponse règle la période', async () => {
    const sansPeriode = {
      id: 'ech-orpheline', nature: 'urssaf' as const, montant: euros(4597.56), echeanceLe: dateISO('2026-11-02'),
      payeeLe: dateISO('2026-11-02'), montantPaye: null, periode: null
    };
    poser({ ...essai(), echeances: [...essai().echeances, sansPeriode] });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Quatre choses à faire, dont une en retard.');
    expect(lignes()[0]?.textContent).toMatch(/^Un paiement URSSAF sans période.*À préciser, parti le 2 novembre/u);
    await userEvent.click(lignes()[0] as HTMLElement);
    const panneau = await screen.findByRole('dialog', { name: 'Corriger l’échéance' });
    const champ = await within(panneau).findByLabelText<HTMLSelectElement>('Période réglée');
    expect(champ.value).toBe('');
    await userEvent.click(within(panneau).getByRole('button', { name: 'Enregistrer la correction' }));
    expect(within(panneau).getByRole('alert').textContent).toMatch(/Dis quel trimestre/u);
    await userEvent.selectOptions(champ, '2026-T3');
    await userEvent.click(within(panneau).getByRole('button', { name: 'Enregistrer la correction' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^Deux choses à faire(?!, dont)/u);
    // Dire de quel trimestre était l'appel ne défait pas son paiement.
    expect(useFaits.getState().faits.echeances.at(-1)).toMatchObject({ periode: '2026-T3', payeeLe: '2026-11-02' });
    expect(lignes().some((b) => /URSSAF T3|sans période/u.test(b.textContent ?? ''))).toBe(false);
  });

  // L'automne de qui n'a pas encore son avis : le solde de l'an passé, que
  // la provision garde déjà, posé aux dates où l'administration le prélève.
  it('place le solde estimé de l’an passé à ses dates officielles', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    poser({
      ...faitsVides(),
      recettes: [{
        id: 'r1', clientNom: 'Client démo', libelle: 'Mission', montant: euros(40_000),
        emiseLe: dateISO('2025-06-01'), encaisseeLe: dateISO('2025-06-10'),
        modeReglement: 'virement', numero: '2025-001'
      }],
      ...FOYER_SANS_ALLEGEMENT, partsFiscales: 1, autresRevenusFoyer: euros(0)
    } as Faits);
    await versLaVue('Roadmap');
    await userEvent.click(await screen.findByRole('button', { name: '2026' }));
    const soldes = (await surLaLigne('Impôt')).filter((x) => /solde 2025/u.test(x));
    expect(soldes.map((x) => /(\d+ \S+), ≈/u.exec(x)?.[1])).toEqual(['25 septembre', '26 octobre', '25 novembre', '28 décembre']);
    expect(screen.getByText(/^4 fois ≈/u)).toBeTruthy();
  });

  // Une liste sans échéance saisie se lirait « rien à payer » : c'est
  // l'inverse, le dû ne connaît que des estimations.
  it('dit que le disponible est surestimé tant qu’aucune échéance n’est saisie', () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    poser({ ...faitsVides(), soldeInitial: euros(10_000) } as Faits);
    expect(within(carteListe()).getByText(/surestimé/u)).toBeTruthy();
  });
});

/**
 * SAISIR UNE ÉCHÉANCE : ouverte par « + Nouveau », à son adresse, avec la
 * période d'un appel URSSAF.
 */
/** Une adresse suivie pendant que l'écran est ouvert. */
async function allerA(cle: string): Promise<void> {
  await act(async () => { window.location.hash = `#/obligations/${cle}`; await new Promise((r) => { setTimeout(r, 0); }); });
}

describe('saisir une échéance', () => {
  // Un appel saisi à la main ne réglait aucune période : la déclaration en
  // créait un second, et le dû le comptait deux fois.
  it('dit la période qu’un appel URSSAF règle, proposée d’après sa date', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    poser({ ...faitsVides(), entreprise: { ...faitsVides().entreprise, urssafPeriodicite: 'trimestriel' } } as Faits);
    await allerA('saisir');
    const panneau = await screen.findByRole('dialog', { name: 'Saisir une échéance' });
    await userEvent.type(await within(panneau).findByLabelText('Montant appelé (€)'), '1484');
    await userEvent.type(within(panneau).getByLabelText('Date d’échéance'), '2026-04-30');
    expect((within(panneau).getByLabelText('Période réglée') as HTMLSelectElement).value).toBe('2026-T1');
    await userEvent.click(within(panneau).getByRole('button', { name: 'Enregistrer l’échéance' }));
    expect(useFaits.getState().faits.echeances).toMatchObject([
      { nature: 'urssaf', montant: 1484, echeanceLe: '2026-04-30', periode: '2026-T1', payeeLe: null }
    ]);
  });

  // « Aucune » est un choix, pas un oubli : une régularisation ne règle
  // aucune période, et la suggestion ne doit pas la rattacher en douce.
  it('garde « aucune période » quand on la choisit', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    poser({ ...faitsVides(), entreprise: { ...faitsVides().entreprise, urssafPeriodicite: 'trimestriel' } } as Faits);
    await allerA('saisir');
    const panneau = await screen.findByRole('dialog', { name: 'Saisir une échéance' });
    await userEvent.type(await within(panneau).findByLabelText('Montant appelé (€)'), '120');
    await userEvent.type(within(panneau).getByLabelText('Date d’échéance'), '2026-04-30');
    await userEvent.selectOptions(within(panneau).getByLabelText('Période réglée'), 'aucune');
    await userEvent.click(within(panneau).getByRole('button', { name: 'Enregistrer l’échéance' }));
    expect(useFaits.getState().faits.echeances[0]).toMatchObject({ periode: null, obligation: 'urssaf-regularisation' });
  });

  // Rien ne la suggère ni ne la choisit : l'échéance ne s'enregistre pas en
  // laissant la somme provisionnée deux fois.
  it('refuse un appel URSSAF dont la période n’est pas dite', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    poser({ ...faitsVides(), entreprise: { ...faitsVides().entreprise, urssafPeriodicite: 'trimestriel' } } as Faits);
    await allerA('saisir');
    const panneau = await screen.findByRole('dialog', { name: 'Saisir une échéance' });
    await userEvent.type(await within(panneau).findByLabelText('Montant appelé (€)'), '120');
    // Mars ne porte aucune limite trimestrielle : aucune suggestion.
    await userEvent.type(within(panneau).getByLabelText('Date d’échéance'), '2026-03-12');
    await userEvent.click(within(panneau).getByRole('button', { name: 'Enregistrer l’échéance' }));
    expect(within(panneau).getByRole('alert').textContent).toMatch(/quel trimestre/u);
    expect(useFaits.getState().faits.echeances).toEqual([]);
  });

  /*
   * PAYÉ AVEC RETARD : la date ne dit plus la période, le montant si. Le T3
   * payé le 2 décembre se rangeait sur rien, et restait provisionné.
   */
  it('propose la période du même montant, et note le paiement avec sa date', async () => {
    poser(essai());
    await allerA('saisir');
    const panneau = await screen.findByRole('dialog', { name: 'Saisir une échéance' });
    await userEvent.type(await within(panneau).findByLabelText('Montant appelé (€)'), '4597,56');
    await userEvent.type(within(panneau).getByLabelText('Date d’échéance'), '2026-12-02');
    await userEvent.type(within(panneau).getByLabelText('Déjà payée le (facultatif)'), '2026-12-02');
    expect(within(panneau).getByLabelText<HTMLSelectElement>('Période réglée').value).toBe('2026-T3');
    await userEvent.click(within(panneau).getByRole('button', { name: 'Enregistrer l’échéance' }));
    expect(useFaits.getState().faits.echeances.at(-1)).toMatchObject({ periode: '2026-T3', payeeLe: '2026-12-02', montant: 4597.56 });
    expect(lignes().some((b) => /URSSAF T3/u.test(b.textContent ?? ''))).toBe(false);
  });
});

describe('la roadmap', () => {
  // L'état se lit, il n'est pas qu'une forme ni qu'une couleur.
  it('range chaque démarche sur la ligne de son organisme, l’état écrit', async () => {
    poser(essai());
    await versLaVue('Roadmap');
    expect(await surLaLigne('URSSAF')).toEqual([
      expect.stringMatching(/^URSSAF T2 2026, fait, payée le/u),
      expect.stringMatching(/^Déclarer l’URSSAF T3, en retard, limite le 31 octobre, 4 598 €/u),
      expect.stringMatching(/^Déclarer l’URSSAF T4, du 1ᵉʳ janvier au 1ᵉʳ février, ≈/u),
      'Déclarer l’URSSAF T1 2027, du 1ᵉʳ avril au 30 avril'
    ]);
    // Plus de liste à côté : une vue à la fois.
    expect(screen.queryByRole('region', { name: 'À faire' })).toBeNull();
  });

  /* Le solde de l'année en cours tombe à l'automne suivant : prévu à l'Analyse et
     à la Trésorerie, il manquait au calendrier de 2027. */
  it('porte le solde d’impôt de l’année en cours à l’automne suivant', async () => {
    poser(essai(), 2027);
    await versLaVue('Roadmap');
    await userEvent.click(await screen.findByRole('button', { name: '2027' }));
    expect((await surLaLigne('Impôt')).filter((x) => /solde 2026.*≈/u.test(x))).toHaveLength(4);
  });

  it('ouvre le dossier par-dessus, et garde la roadmap derrière', async () => {
    poser(essai());
    await versLaVue('Roadmap');
    await userEvent.click(await screen.findByRole('button', { name: /^URSSAF T2 2026/u }));
    const panneau = await screen.findByRole('dialog', { name: 'URSSAF T2 2026' });
    expect(await within(panneau).findByText(/^Fait/u)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Roadmap' })).toBeTruthy();
  });

  // Une série d'acomptes réunie ne doit pas perdre le geste : chacun se pointe.
  it('ouvre chaque acompte de la série', async () => {
    poser(essai());
    await versLaVue('Roadmap');
    await userEvent.click(await screen.findByRole('button', { name: /^Impôt, acompte, octobre/u }));
    expect(await screen.findByRole('dialog', { name: 'Impôt, acompte' })).toBeTruthy();
  });

  // Une vue est un lieu : recharger ou revenir y ramène.
  it('a son adresse', async () => {
    window.location.hash = '#/obligations/roadmap';
    poser(essai());
    expect(await screen.findByRole('region', { name: 'Roadmap' })).toBeTruthy();
    expect(window.location.hash).toBe('#/obligations/roadmap');
    await versLaVue('Documents');
    expect(window.location.hash).toBe('#/obligations/documents');
  });
});

/**
 * AU TÉLÉPHONE : le titre court, la liste seule, le dossier en volet.
 */
describe('au téléphone', () => {
  it('dit le compte sans phrase, et montre une vue à la fois', async () => {
    auTelephone();
    poser(essai());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1 en retard, 2 à faire');
    expect(screen.getAllByRole('tab').map((b) => b.textContent)).toEqual(['À faire', 'Roadmap', 'Documents']);
    expect(screen.queryByRole('region', { name: 'Dossier' })).toBeNull();
    await versLaVue('Roadmap');
    expect(screen.queryByRole('region', { name: 'À faire' })).toBeNull();
    expect(await screen.findByRole('button', { name: 'Aujourd’hui' })).toBeTruthy();
  });

  it('ouvre le dossier d’une ligne en volet', async () => {
    auTelephone();
    poser(essai());
    await userEvent.click(within(carteListe()).getByRole('button', { name: /^Déclarer l’URSSAF T3/u }));
    const volet = await screen.findByRole('dialog', { name: 'Déclarer l’URSSAF T3' });
    // Le volet cache la liste : il redit l'état.
    expect(await within(volet).findByText('45 jours de retard')).toBeTruthy();
  });
});

const dossier = () => screen.getByRole('region', { name: 'Dossier' });
const titreDuDossier = async (): Promise<string> =>
  (await within(dossier()).findByRole('heading', { level: 2 })).textContent ?? '';

/**
 * LE DOSSIER (lot 53, 3d) : à droite au bureau, celui de la prochaine chose
 * à faire tant que rien n'est choisi ; ouvert par son adresse depuis les
 * autres écrans.
 */
describe('le dossier', () => {
  // L'écran s'ouvrait sur la dernière chose faite : on lisait le passé avant
  // ce qui attend.
  it('montre par défaut la prochaine chose à faire', async () => {
    poser(essai());
    expect(await titreDuDossier()).toBe('Déclarer l’URSSAF T3');
  });

  it('montre celui de la ligne choisie, et la marque', async () => {
    poser(essai());
    const u = userEvent.setup();
    const ligne = within(carteListe()).getByRole('button', { name: /^CFE 2026/u });
    await u.click(ligne);
    expect(await titreDuDossier()).toBe('CFE 2026');
    expect(ligne.getAttribute('aria-current')).toBe('true');
  });

  /*
   * L'ADRESSE D'UN DOSSIER.
   *
   * Le flux du Pilote et la Trésorerie ne connaissent que l'échéance : leur
   * lien `#/obligations/saisie-<id>` doit ouvrir l'obligation qui la porte.
   * Arriver en haut de l'écran obligeait à chercher la ligne une seconde fois.
   */
  it('s’ouvre par son adresse — une obligation, ou l’échéance qu’elle porte —, puis rend l’adresse de l’écran', async () => {
    window.location.hash = '#/obligations/urssaf-2026-T2';
    const { unmount } = poser(essai());
    expect(await titreDuDossier()).toBe('URSSAF T2 2026');
    await waitFor(() => expect(window.location.hash).toBe('#/obligations'));
    unmount();
    window.location.hash = '#/obligations/saisie-ech-cfe-2026';
    poser(essai());
    expect(await titreDuDossier()).toBe('CFE 2026');
  });

  /* Lot 67 : une CA12 dont le montant ne se calcule pas le dit, pièce
     nommée — « — » seul se lisait comme une déclaration néant. */
  it('dit pourquoi le montant d’une CA12 ne se calcule pas', async () => {
    const f = essai();
    const sansTva: Recette = {
      id: 'r-sans-tva', numero: 'F-ESSAI-1', clientNom: 'Client démo', libelle: 'Prestation', montant: euros(1000),
      emiseLe: dateISO('2026-11-02'), encaisseeLe: dateISO('2026-11-10'), modeReglement: 'virement'
    };
    window.location.hash = '#/obligations/ca12-2026';
    // Le jeu franchit en juin ; ses missions de juillet et de septembre
    // portent une TVA de 0, qui compte comme absente depuis le lot 69 bis
    // (le prédicat commun) : elles sont nommées avec la facture ajoutée.
    poser({ ...f, recettes: [...f.recettes, sansTva] });
    expect(await titreDuDossier()).toBe('Déclarer la TVA 2026');
    expect(screen.getByText(/^3 prestations d’après ton passage à la TVA \(juin 2026\) n’ont pas de TVA connue \(n° 2026-007 .*n° F-ESSAI-1/u)).toBeTruthy();
    // Chaque pièce mène au geste (lot 69 bis).
    const liens = within(dossier()).getAllByRole('link', { name: 'Vérifier la TVA →' });
    expect(liens).toHaveLength(3);
    expect(liens.at(-1)?.getAttribute('href')).toBe('#/factures/tva-r-sans-tva');
  });

  /* Le montant à recopier contient encore la TVA des factures payées sans elle :
     17 820 € déclarés pour 17 020 €. Fixée, la liste fait la somme du montant. */
  it('dit la TVA comprise dans les recettes à déclarer à l’URSSAF', async () => {
    window.location.hash = '#/obligations/urssaf-2026-T3';
    poser(essai());
    await titreDuDossier();
    const t = (dossier().textContent ?? '').replace(/\s+/gu, ' ');
    expect(t).toMatch(/hors taxes17 820 €/u);
    expect(t).toMatch(/Dont 800 € de TVA que tu dois sur une facture payée sans TVA/u);
  });

  /* Lot 69 bis : le paiement saisi depuis un dossier de TVA porte le lien à
     son obligation. Rangé au seul mois de sa date, le solde de la CA12
     partageait mai 2027 avec la CA3 d'avril. */
  it('lie le paiement saisi depuis la CA12 à la CA12', async () => {
    window.location.hash = '#/obligations/ca12-2026';
    poser(essai());
    expect(await titreDuDossier()).toBe('Déclarer la TVA 2026');
    await userEvent.click(within(dossier()).getByRole('button', { name: 'Saisir le paiement' }));
    const montant = await screen.findByLabelText(/Montant appelé/u);
    await userEvent.clear(montant);
    await userEvent.type(montant, '500');
    await userEvent.click(screen.getByRole('button', { name: /^Enregistrer/u }));
    await waitFor(() => expect(useFaits.getState().faits.echeances.some((e) => e.obligation === 'ca12-2026')).toBe(true));
  });

  // Une adresse vient de n'importe où : mal formée, elle ne casse rien, et
  // l'écran s'ouvre sur son dossier par défaut.
  it('ignore une adresse mal formée', async () => {
    window.location.hash = '#/obligations/%E0%A4%A';
    poser(essai());
    expect(await titreDuDossier()).toBe('Déclarer l’URSSAF T3');
  });

  it('change d’année pour montrer le dossier demandé', async () => {
    const onAnnee = vi.fn();
    window.location.hash = '#/obligations/urssaf-2025-T3';
    useFaits.setState({ faits: essai() });
    render(<FournisseurToasts><Obligations annee={2026} onAnnee={onAnnee} /></FournisseurToasts>);
    await waitFor(() => expect(onAnnee).toHaveBeenCalledWith(2025));
  });
});

const clientDe = (): Client => ({
  id: 'c1', nom: 'ClientDE', adresse: '', siret: '', email: '',
  delaiPaiement: 'net_30', pays: 'DE', tvaIntracom: 'DE123456789'
});

/** Ouvre un dossier par son adresse, et le rend. */
async function ouvrir(cle: string, titre: RegExp): Promise<HTMLElement> {
  await allerA(cle);
  await within(dossier()).findByRole('heading', { level: 2, name: titre });
  return dossier();
}

/** Chaque nature a son dossier, sur le modèle URSSAF, et son geste daté. */
describe('les dossiers des autres natures', () => {
  // L'amende est par déclaration manquante : « Marquer déposée » l'éteint.
  it('DES : marque déposée à la date du jour', async () => {
    vi.setSystemTime(new Date('2026-08-05T09:00:00Z'));
    poser({
      ...faitsVides(), clients: [clientDe()],
      recettes: [{ ...recetteSansMode(), clientNom: 'ClientDE', emiseLe: dateISO('2026-07-15'), encaisseeLe: null, montant: euros(4000) }]
    } as Faits);
    const d = await ouvrir('des-2026-07', /Déclaration européenne de services, juillet 2026/u);
    await userEvent.click(within(d).getByRole('button', { name: 'Marquer déposée' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    expect(useFaits.getState().faits.periodesDeclarees).toEqual([{ nature: 'des', periode: '2026-07', declareeLe: '2026-08-05' }]);
  });

  // La case du formulaire, le montant brut, et rien de déduit.
  it('déclaration de revenus : la case, le montant brut, et « Je l’ai déclarée le… »', async () => {
    vi.setSystemTime(new Date('2027-05-10T09:00:00Z'));
    const faits = essai();
    poser({ ...faits, entreprise: { ...faits.entreprise, codePostal: '69001' } }, 2027);
    const d = await ouvrir('revenus-2027', /Déclarer tes revenus 2026/u);
    expect(within(d).getAllByText(/^5HQ$/u)).toHaveLength(1);
    expect(within(d).getByText(/Ne déduis rien/u)).toBeTruthy();
    await userEvent.click(within(d).getByRole('button', { name: 'Je l’ai déclarée le…' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    expect(useFaits.getState().faits.periodesDeclarees).toContainEqual({ nature: 'revenus', periode: '2027', declareeLe: '2027-05-10' });
  });

  /* L'erreur qui a motivé le lot 116 : 5HY remplie du bénéfice. La liste y mène
     d'août à décembre, deux montants suffisent, la réclamation est écrite. */
  it('avis d’impôt : la case 5HY à laisser vide, l’erreur reconnue, la réclamation prête', async () => {
    vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
    const faits = essai();
    poser({ ...faits, periodesDeclarees: [...faits.periodesDeclarees, { nature: 'revenus', periode: '2026', declareeLe: dateISO('2026-05-20') }] });
    const cout = erreurCase5HY(faits, 2025)?.cout ?? 0;
    expect(cout).toBeGreaterThan(1000);
    await userEvent.click(screen.getByRole('button', { name: /^Ton avis d’impôt 2025/u }));
    const d = dossier();
    expect(await within(d).findByText('5HY')).toBeTruthy();
    const avis = within(d).getByRole('region', { name: 'Ton avis d’impôt 2025' });
    await userEvent.click(within(avis).getByRole('button', { name: 'Comparer' }));
    expect(within(avis).getByRole('alert').textContent).toMatch(/Écris 0/u);
    await userEvent.type(within(avis).getByRole('textbox', { name: /Impôt sur le revenu/u }), '1 000');
    await userEvent.type(within(avis).getByRole('textbox', { name: /Prélèvements sociaux/u }), String(cout));
    await userEvent.click(within(avis).getByRole('button', { name: 'Comparer' }));
    expect(within(avis).getByRole('status').textContent).toMatch(/réclamés en trop, sans doute/u);
    expect(within(avis).getByRole('status').textContent).toMatch(/Envoie une réclamation.*31 décembre 2028/u);
    expect(within(avis).getByText(/Je conteste/u).textContent).toMatch(/déjà déclaré en case 5HQ/u);
    expect(useFaits.getState().faits.avisImpot).toEqual([{ annee: 2025, impot: 1000, prelevementsSociaux: cout }]);
    expect(screen.queryByRole('button', { name: /^Ton avis d’impôt 2025/u })).toBeNull();
  });

  // Saisie, la CFE entre dans le dû ; le dossier prépare la saisie.
  it('CFE : « Saisir l’avis » ouvre la saisie, nature et date posées', async () => {
    vi.setSystemTime(new Date('2026-11-20T09:00:00Z'));
    const faits = essai();
    poser({ ...faits, echeances: faits.echeances.filter((e) => e.nature !== 'cfe') });
    const d = await ouvrir('cfe-paiement-2026', /CFE 2026/u);
    await userEvent.click(within(d).getByRole('button', { name: 'Saisir l’avis' }));
    const panneau = await screen.findByRole('dialog', { name: 'Saisir une échéance' });
    expect((await within(panneau).findByLabelText<HTMLSelectElement>('Nature')).value).toBe('cfe');
    expect(within(panneau).getByLabelText<HTMLInputElement>('Date d’échéance').value).toBe('2026-12-15');
  });

  // Le jour de la CA3 dépend de l'initiale du nom : demandée, jamais devinée.
  // Lot 30 : un seul champ, au Profil — le dossier y mène au lieu de le redemander.
  it('TVA : dit pourquoi le nom manque et mène au profil, sans second champ', async () => {
    vi.setSystemTime(new Date('2027-04-02T09:00:00Z'));
    const faits = essai();
    poser({ ...faits, entreprise: { ...faits.entreprise, nomExploitant: '' } }, 2027);
    const d = await ouvrir('ca3-2027-T1', /Déclarer la TVA/u);
    expect(within(d).queryByLabelText('Ton nom de famille')).toBeNull();
    expect(within(d).getByRole('link', { name: 'Le renseigner dans ton profil' }).getAttribute('href')).toBe('#/reglages');
  });

  /*
   * Déposée, la CA3 a donné l'ordre de télérèglement (29/11) : la limite à
   * tenir n'est plus la question, le jour du débit l'est. « Limite le … »
   * cède la place au prélèvement attendu, et la ligne dit « Paiement attendu ».
   */
  it('TVA : déposée, dit le prélèvement attendu à la place de la limite', async () => {
    vi.setSystemTime(new Date('2026-12-10T09:00:00Z'));
    poser({
      ...faitsVides(),
      entreprise: {
        ...faitsVides().entreprise, tvaDepuis: mois('2025-01'), regimeTva: 'reel_normal', nomExploitant: 'Durand', codePostal: '33000'
      },
      recettes: [{ ...recetteSansMode(), modeReglement: 'virement', emiseLe: dateISO('2026-11-10'), encaisseeLe: dateISO('2026-11-10'), tvaCollectee: euros(200) }]
    } as Faits);
    const d = await ouvrir('ca3-2026-11', /TVA, novembre/u);
    expect(within(carteListe()).getByText(/limite le 16 décembre/u)).toBeTruthy();
    await userEvent.click(within(d).getByRole('button', { name: 'Marquer déposée' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    expect(within(d).getByText('Déclarée le 10 décembre, prélèvement attendu le 16 décembre.')).toBeTruthy();
    expect(within(carteListe()).queryByText(/limite le 16/u)).toBeNull();
    expect(within(carteListe()).getByText('Paiement attendu')).toBeTruthy();
  });

  // Une attestation se renouvelle en changeant sa date, pas en en empilant une.
  it('pièce : se modifie sur place', async () => {
    poser(essai(), 2027);
    // La fin de validité est dans l'identifiant : on prend celui de la roadmap.
    const piece = obligationsEntre(essai(), dateISO('1970-01-01'), dateISO('2027-12-31'), dateISO('2026-12-15')).find((o) => o.dossier === 'piece');
    const d = await ouvrir(piece?.id ?? '', /Attestation de vigilance/u);
    const champ = within(d).getByLabelText('Obtenue le');
    await userEvent.clear(champ);
    await userEvent.type(champ, '2026-12-01');
    await userEvent.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    const vigilance = useFaits.getState().faits.pieces.find((p) => p.id === 'piece-vigilance');
    expect(vigilance?.obtenueLe).toBe('2026-12-01');
    expect(useFaits.getState().faits.pieces).toHaveLength(essai().pieces.length);
  });

  // Le dossier renvoyait à Réglages pour un seul champ.
  it('plateforme agréée : se note ici, et quitte la liste', async () => {
    poser(essai());
    const d = await ouvrir('facturation-electronique-reception', /Plateforme agréée/u);
    await userEvent.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    expect(within(d).getByRole('alert').textContent).toMatch(/Écris le nom/u);
    await userEvent.type(within(d).getByLabelText('Ma plateforme'), 'Plateforme démo');
    await userEvent.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    expect(useFaits.getState().faits.entreprise.plateformeAgreee).toEqual({ nom: 'Plateforme démo', depuis: null });
    expect(lignes().some((b) => /^Plateforme agréée/u.test(b.textContent ?? ''))).toBe(false);
  });

  /*
   * LE RELEVÉ A DÉJÀ LA RÉPONSE. Un débit du montant de la CFE attendait au
   * relevé pendant que son dossier demandait de saisir la date à la main.
   */
  it('propose le débit du relevé qui ressemble au paiement attendu', async () => {
    const f = essai();
    const debit = { ...f.mouvementsBancaires[0], id: 'mv-cfe', date: dateISO('2026-12-15'), libelle: 'PRLV DGFIP CFE', montant: euros(-214),
      rapprocheAvec: null, sansContrepartie: null, impot: null, ignoree: false, classement: null } as Faits['mouvementsBancaires'][number];
    poser({ ...f, mouvementsBancaires: [...f.mouvementsBancaires.filter((m) => m.montant !== -214), debit] });
    const d = await ouvrir('saisie-ech-cfe-2026', /CFE 2026/u);
    await userEvent.click(within(d).getByRole('button', { name: 'Oui, c’est payé' }));
    expect(useFaits.getState().faits.echeances.find((e) => e.id === 'ech-cfe-2026')?.payeeLe).toBe('2026-12-15');
    expect(useFaits.getState().faits.mouvementsBancaires.find((m) => m.id === 'mv-cfe')?.rapprocheAvec).toBe('ech-cfe-2026');
  });
});

/**
 * « PIÈCES POUR TES CLIENTS » (lot 53, 3e ; dans « Documents » depuis le lot 93).
 */
describe('les pièces à fournir', () => {
  const pieces = () => screen.getByRole('region', { name: 'Pièces pour tes clients' });
  const boutons = () => within(pieces()).getAllByRole('button').filter((b) => b.closest('li') !== null);
  const ouvrirDocuments = async (faits: Faits): Promise<void> => {
    poser(faits);
    await versLaVue('Documents');
    await screen.findByRole('button', { name: /Une autre pièce/u });
  };
  const demo = (): Faits => ({
    ...faitsVides(),
    pieces: [
      { id: 'v', sorte: 'vigilance', libelle: 'Attestation', obtenueLe: dateISO('2026-05-04'), valableJusquau: null, provisoire: false },
      { id: 'rc', sorte: 'rc_pro', libelle: 'RC', obtenueLe: dateISO('2026-01-05'), valableJusquau: dateISO('2026-12-31'), provisoire: false },
      { id: 's', sorte: 'sirene', libelle: 'Avis', obtenueLe: dateISO('2026-04-15'), valableJusquau: null, provisoire: false }
    ]
  } as Faits);

  /*
   * UNE PIÈCE « AUTRE » SE CRÉE DEPUIS LA CARTE (lot 55).
   *
   * Le contre-exemple : elle n'arrivait que par import. Le client qui demande
   * un « Kbis de moins de trois mois » n'avait aucun moyen de le consigner. Le
   * nom est obligatoire : sans lui, la liste afficherait plusieurs fois
   * « Pièce à fournir ».
   */
  it('crée une pièce « autre » nommée, et refuse de l’enregistrer sans nom', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    await ouvrirDocuments(demo());
    const u = userEvent.setup();
    await u.click(within(pieces()).getByRole('button', { name: /Une autre pièce/ }));
    await u.type(await within(pieces()).findByLabelText('Obtenue le'), '2026-06-01');
    await u.click(within(pieces()).getByRole('button', { name: 'Enregistrer' }));
    expect(within(pieces()).getByRole('alert').textContent).toMatch(/Donne un nom/);
    expect(useFaits.getState().faits.pieces.some((p) => p.sorte === 'autre')).toBe(false);

    await u.type(within(pieces()).getByLabelText('Nom de la pièce'), 'Kbis de moins de trois mois');
    await u.click(within(pieces()).getByRole('button', { name: 'Enregistrer' }));
    const creee = useFaits.getState().faits.pieces.find((p) => p.sorte === 'autre');
    expect(creee?.libelle).toBe('Kbis de moins de trois mois');
    expect(within(pieces()).getByRole('button', { name: /^Kbis de moins de trois mois, obtenue le 1ᵉʳ juin/ })).toBeTruthy();
  });

  // L'avis SIRENE n'a aucune durée officielle : « à jour » serait affirmer ce
  // que personne n'a dit (décision 25). La vigilance se juge à sa date
  // d'obtention, pas à une fin qu'elle ne porte pas.
  it('dit chaque pièce telle que sa règle la lit — et jamais l’avis SIRENE « à jour »', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    await ouvrirDocuments(demo());
    expect(boutons()[0]?.textContent).toMatch(/À jour, à refaire tous les six mois.*obtenue le 4 mai/u);
    expect(boutons()[1]?.textContent).toMatch(/À jour, obtenue le 5 janvier.*valable jusqu’au 31 décembre/u);
    expect(boutons()[2]?.textContent).toMatch(/téléchargé le 15 avril/u);
    expect(boutons()[2]?.textContent).not.toMatch(/À jour/u);
    // La plateforme agréée est une démarche : sa ligne est dans « À faire », pas ici aussi.
    expect(within(pieces()).queryByText(/Plateforme/u)).toBeNull();
  });

  // Six mois et un jour : le client la redemande.
  it('passe une attestation de plus de six mois en « expirée »', async () => {
    vi.setSystemTime(new Date('2026-11-05T09:00:00Z'));
    await ouvrirDocuments(demo());
    expect(boutons()[0]?.textContent).toMatch(/Expirée/u);
  });

  // Une pièce se modifie sur place : la carte devient son formulaire.
  it('se modifie sur place', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    await ouvrirDocuments(demo());
    const u = userEvent.setup();
    await u.click(boutons()[0] as HTMLElement);
    const champ = await within(pieces()).findByLabelText('Obtenue le');
    await u.clear(champ);
    await u.type(champ, '2026-06-01');
    await u.click(within(pieces()).getByRole('button', { name: 'Enregistrer' }));
    expect(useFaits.getState().faits.pieces.find((p) => p.id === 'v')?.obtenueLe).toBe('2026-06-01');
    expect(boutons()[0]?.textContent).toMatch(/obtenue le 1ᵉʳ juin/u);
  });

  // Une pièce qu'on n'a pas n'est pas en retard : rien n'oblige à l'avoir
  // avant qu'un client la demande.
  it('crée la pièce qui manque', async () => {
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
    await ouvrirDocuments(faitsVides());
    const u = userEvent.setup();
    const sirene = boutons()[2] as HTMLElement;
    expect(sirene.textContent).toMatch(/Télécharger/u);
    await u.click(sirene);
    await u.type(await within(pieces()).findByLabelText('Téléchargé le'), '2026-06-09');
    await u.click(within(pieces()).getByRole('button', { name: 'Enregistrer' }));
    expect(useFaits.getState().faits.pieces).toMatchObject([{ sorte: 'sirene', obtenueLe: '2026-06-09' }]);
  });
});
