/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { etatPilote } from '../../state/selecteurs.pilote';
import { jeuAu, le } from '../../test/jeu-d-essai';
import { appliquerConfidentialite } from '../confidentialite';
import { eur } from '../format';
import { questionsDuReleve, vueDesQuestions } from '../questionsDuReleve';
import { Tresorerie } from './Tresorerie';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  window.location.hash = '#/tresorerie';
});

const LONG = { timeout: 8000 };
/** Le jeu d'essai au soir du 30 novembre 2026, la date de la planche. */
function auJeuDEssai(): void {
  vi.setSystemTime(le(2026, 11, 30));
  const f = jeuAu(dateISO('2026-11-30'));
  useFaits.setState({ faits: { ...f, entreprise: { ...f.entreprise, partGardeeRetiree: null } } });
}
const nombre = (s: string | undefined): number => Number((s ?? '').replace(/[^\d-]/gu, ''));
const texte = (e: Element | null): string => (e?.textContent ?? '').replace(/\s+/gu, ' ');

/**
 * TRÉSORERIE (lot 90, décision 46) : LE COMPTE À L'INSTANT, PUIS MOIS PAR MOIS.
 */
describe('l’écran Trésorerie', () => {
  it('ouvre sur le compte et ses mois, sans redire le Pilote ni Obligations', async () => {
    render(<Tresorerie />);
    expect(screen.getByRole('heading', { level: 1, name: 'Ton compte' })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Sur ton compte' }, LONG)).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Mois par mois' }, LONG)).toBeTruthy();
    expect(screen.queryByText(/Ce qui est dû|Le flux du mois|Tes seuils/u)).toBeNull();
  });

  it('l’ancienne vue Année mène à l’Analyse', async () => {
    window.location.hash = '#/tresorerie/annee';
    render(<Tresorerie />);
    await waitFor(() => expect(window.location.hash).toBe('#/activite/analyse'));
    expect(useFaits.getState().faits).toEqual(faitsVides());
  });

  it('sans relevé, le dit et offre de l’importer', async () => {
    render(<Tresorerie />);
    const compte = await screen.findByRole('region', { name: 'Sur ton compte' }, LONG);
    expect(within(compte).getByText(/Aucun relevé importé/u)).toBeTruthy();
    await userEvent.click(within(compte).getByRole('button', { name: 'Importer un relevé' }));
    expect(await screen.findByRole('dialog', { name: 'Ton relevé' })).toBeTruthy();
  });

  /* Le propriétaire ne le trouvait pas au téléphone (23/12) : sous l'anneau sans
     relevé, au fond du relevé ensuite. En tête, dans les deux cas, et une fois. */
  it.each([['sans relevé', false], ['avec un relevé', true]])('au téléphone, %s, l’import est en tête de « Sur ton compte »', async (_, avec) => {
    if (avec) auJeuDEssai();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('760'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
    try {
      render(<Tresorerie />);
      const compte = await screen.findByRole('region', { name: 'Sur ton compte' }, LONG);
      const [importer, ...autres] = screen.getAllByRole('button', { name: 'Importer un relevé' });
      expect(autres).toHaveLength(0);
      expect(compte.contains(importer!)).toBe(true);
      await userEvent.click(importer!);
      expect(await screen.findByLabelText(/Fichier du relevé/u, undefined, LONG)).toBeTruthy();
    } finally { vi.unstubAllGlobals(); }
  });

  /* L'action rapide « Importer un relevé » et le pointage d'un versement y
     mènent : le relevé doit s'ouvrir, puis l'adresse redevenir celle de
     l'écran — fermer puis recharger ne doit pas le rouvrir. */
  it('ouvre le relevé sur `#/tresorerie/releve`, puis rend l’adresse de l’écran', async () => {
    window.location.hash = '#/tresorerie/releve';
    render(<Tresorerie />);
    expect(await screen.findByRole('dialog', { name: 'Ton relevé' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: /Importer un relevé/ })).toBeTruthy();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/tresorerie'));
  });

});

describe('le compte, à l’instant', () => {
  beforeEach(auJeuDEssai);

  it('l’anneau : « à toi » et les provisions, de la plus grande à la plus petite', async () => {
    render(<Tresorerie />);
    const parts = within(await screen.findByRole('list', { name: 'À qui est l’argent du compte' }, LONG)).getAllByRole('button').map(texte);
    expect(parts.map((x) => /^(Trésorerie nette|Impôt|URSSAF|TVA|CFE)/u.exec(x)?.[0])).toEqual(['Trésorerie nette', 'Impôt', 'URSSAF', 'TVA', 'CFE']);
    expect(parts[2]).toMatch(/en retard/u);
    // Les parts font cent : un anneau à 99 % se lit comme une erreur.
    expect(parts.reduce((t, x) => t + Number(/(\d+) %/u.exec(x)?.[1]), 0)).toBe(100);
  });

  /* « Toujours classés du plus grand au plus petit, partout » : « à toi » n'est pas premier par principe. */
  it('« à toi » passe après une provision plus grosse', async () => {
    useFaits.setState((e) => ({ faits: { ...e.faits, mouvementsDuCompte: [...e.faits.mouvementsDuCompte,
      { id: 'mc-1', date: dateISO('2026-11-29'), montant: euros(-12_000), nature: 'versementASoi' as const, libelle: '' }] } }));
    render(<Tresorerie />);
    const parts = within(await screen.findByRole('list', { name: 'À qui est l’argent du compte' }, LONG)).getAllByRole('button').map(texte);
    expect(parts.map((x) => /^(Trésorerie nette|Impôt|URSSAF|TVA|CFE)/u.exec(x)?.[0])).toEqual(['Impôt', 'URSSAF', 'TVA', 'Trésorerie nette', 'CFE']);
  });

  it('le graphe ne dit aucun montant à voix haute en mode discret', async () => {
    appliquerConfidentialite(true);
    render(<Tresorerie />);
    expect((await screen.findByRole('img', { name: /à la fin de chaque mois/u }, LONG)).getAttribute('aria-label')).not.toMatch(/€/u);
    appliquerConfidentialite(false);
  });

  /* Le « Répondre » du Pilote ouvrait le relevé entier : l'import d'abord, les questions dessous. */
  it('ouvre les questions seules sur `#/tresorerie/questions`, puis rend l’adresse de l’écran', async () => {
    window.location.hash = '#/tresorerie/questions';
    render(<Tresorerie />);
    const d = await screen.findByRole('dialog', { name: 'Ton relevé' }, LONG);
    expect(within(d).getAllByRole('button', { name: /^(Autre|Répondre)$/u })).toHaveLength(questionsDuReleve(useFaits.getState().faits).length);
    // L'import et les lignes déjà réglées attendent, à un toucher.
    expect(within(d).queryByLabelText(/Fichier du relevé/u)).toBeNull();
    expect(within(d).getAllByRole('button', { expanded: false }).length).toBeGreaterThan(3);
    await vi.waitFor(() => expect(window.location.hash).toBe('#/tresorerie'));
  });

  it('les questions du relevé sont celles du Pilote, et se tranchent ici', async () => {
    render(<Tresorerie />);
    const compte = await screen.findByRole('region', { name: 'Sur ton compte' }, LONG);
    const n = questionsDuReleve(useFaits.getState().faits).length;
    expect(n).toBeGreaterThan(0);
    expect(texte(compte)).toMatch(new RegExp(`À vérifier ?${n}`, 'u'));
    await userEvent.click(within(compte).getByRole('button', { name: /Assurance RC Pro/u }));
    // Une seule ligne d'assurance au relevé : rien ne dit son rythme, on le demande.
    const d = await screen.findByRole('dialog', { name: 'Une dépense qui revient' }, LONG);
    await userEvent.click(within(d).getByRole('radio', { name: 'Mois' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Enregistrer' }));
    expect(questionsDuReleve(useFaits.getState().faits)).toHaveLength(n - 1);
    // La dernière répondue, l'état disparaît : « À vérifier 0 » n'aurait rien demandé.
    expect(within(compte).queryByRole('tab', { name: /^À vérifier/u }) === null).toBe(n === 1);
  });

  it('au clic sur le solde : la soustraction, jusqu’à ce que tu peux te verser', async () => {
    render(<Tresorerie />);
    await userEvent.click(await screen.findByRole('button', { name: /à qui est cet argent/u }, LONG));
    const d = await screen.findByRole('dialog', { name: 'À qui est cet argent' }, LONG);
    expect(texte(d)).toMatch(/Impôt.*URSSAF.*TVA.*CFE.*Trésorerie nette.*Trésorerie de sécurité.*Tu peux te verser/u);
    expect(within(d).getByRole('button', { name: 'Me verser' })).toBeTruthy();
  });

  it('au clic sur la CFE : son avis, et « Marquer payée » qui l’écrit', async () => {
    render(<Tresorerie />);
    await userEvent.click(within(await screen.findByRole('list', { name: 'À qui est l’argent du compte' }, LONG)).getByRole('button', { name: /^CFE/u }));
    const d = await screen.findByRole('dialog', { name: 'CFE provisionnée' }, LONG);
    await userEvent.click(within(d).getByRole('button', { name: 'Marquer payée' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Confirmer le paiement' }));
    expect(useFaits.getState().faits.echeances.find((e) => e.nature === 'cfe' && e.echeanceLe === '2026-12-15')?.payeeLe).toBe('2026-11-30');
  });

  it('« Tout le relevé » ouvre la même fenêtre, le mois le plus récent d’abord', async () => {
    render(<Tresorerie />);
    await userEvent.click(await screen.findByRole('button', { name: /Tout le relevé/u }, LONG));
    const d = await screen.findByRole('dialog', { name: 'Ton relevé' }, LONG);
    expect(within(d).getByRole<HTMLSelectElement>('combobox', { name: 'Mois affiché' }).value).toBe('2026-11');
    expect(within(d).queryByLabelText(/Fichier du relevé/u)).toBeNull();
    expect(within(d).getByRole('button', { name: 'Noter un mouvement à la main' })).toBeTruthy();
  });
});

describe('mois par mois', () => {
  beforeEach(auJeuDEssai);
  const carte = async () => screen.findByRole('region', { name: 'Mois par mois' }, LONG);

  it('le mois courant est l’anneau : même « à toi », au même instant', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const { dispo } = etatPilote(useFaits.getState().faits).tresorerie;
    expect(texte(c)).toMatch(new RegExp(`Novembre ?aujourd’hui, réel.*Trésorerie nette ?${eur(dispo).replace(/\s+/gu, ' ')} en tout`, 'u'));
    expect(c.querySelectorAll('[data-nature="prevu"] [data-prevu]').length).toBeGreaterThan(0);
    expect(c.querySelectorAll('[data-nature="reel"] [data-prevu]')).toHaveLength(0);
  });

  /* Quatre groupes pliables ne disaient ni ce que le mois avait gagné, ni ce que les provisions en avaient pris. */
  it('le mois se lit en cascade : ce qui rentre, ce qui sort, la balance, les provisions, la trésorerie nette', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const etapes = [...c.querySelectorAll('[data-etape]')];
    expect(etapes.map((e) => e.getAttribute('data-etape'))).toEqual(['rentrees', 'perso', 'charges', 'verifier', 'balance', 'provisions', 'toi']);
    const lire = (cle: string): number => Number((c.querySelector(`[data-etape="${cle}"] b`)?.textContent ?? '').replace(/−/gu, '-').replace(/[^\d-]/gu, ''));
    expect(lire('rentrees') + lire('perso') + lire('verifier') + lire('charges')).toBe(lire('balance'));
    expect(lire('balance') + lire('provisions')).toBe(lire('toi'));
    // Au clic sur une barre, son détail ; un avoir s'y lit, que le total cachait.
    await userEvent.click(within(c).getByRole('button', { name: /^Rentrées/u }));
    expect(c.querySelectorAll('[data-etape="rentrees"] li')).toHaveLength(2);
    await userEvent.click(within(c).getByRole('button', { name: /^À vérifier au relevé/u }));
    expect(within(c).getByRole('link', { name: /Répondre/u }).getAttribute('href')).toBe('#/tresorerie/questions');
    expect(within(c).getByRole('button', { name: /^Rentrées/u }).getAttribute('aria-expanded')).toBe('false');
  });

  it('la barre choisie porte ses provisions, et leur liste les nomme à l’euro', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const surLaBarre = [...c.querySelectorAll('[data-mois="2026-11"] text[data-part]')].map((x) => x.getAttribute('data-part'));
    expect(surLaBarre).toEqual(['impot', 'urssaf', 'tva']);
    expect(c.querySelectorAll('[data-mois="2026-10"] text[data-part]')).toHaveLength(0);
    // La CFE fait deux pixels : seule la liste la dit.
    expect(texte(within(c).getByRole('group', { name: 'Provisions du mois' }))).toMatch(/Provisions de novembre.*Impôt.*URSSAF.*TVA.*CFE ?214 €/u);
  });

  it('les flèches changent de mois et de partie', async () => {
    render(<Tresorerie />);
    const c = await carte();
    within(c).getByRole('img', { name: /à la fin de chaque mois/u }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(texte(c)).toMatch(/Décembre ?prévu au 31/u);
    await userEvent.keyboard('{ArrowUp}');
    expect(texte(c)).toMatch(/à payer ce mois-ci/u);
    await userEvent.keyboard('{ArrowRight}');
    expect(texte(c)).toMatch(/Décembre ?prévu au 31/u);
  });

  it('une année sans données ne s’ouvre pas, la suivante est toute prévue', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const [avant, apres] = [within(c).getByRole('button', { name: 'Année précédente' }), within(c).getByRole('button', { name: 'Année suivante' })];
    expect((avant as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(apres);
    expect(c.querySelectorAll('[data-nature="prevu"]')).toHaveLength(12);
    expect((apres as HTMLButtonElement).disabled).toBe(true);
  });

  it('le minimum et la sécurité sont ceux des Réglages', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const { besoinMensuel, reserve } = useFaits.getState().faits;
    await userEvent.click(within(c).getByRole('button', { name: 'Minimum souhaité : 500 euros de plus' }));
    await userEvent.click(within(c).getByRole('button', { name: 'Trésorerie de sécurité : 500 euros de moins' }));
    expect(useFaits.getState().faits.besoinMensuel).toBe(besoinMensuel + 500);
    expect(useFaits.getState().faits.reserve).toBe(reserve - 500);
  });

  it('au-delà de ce que les missions rapportent, le dit', async () => {
    useFaits.setState((e) => ({ faits: { ...e.faits, besoinMensuel: euros(9_000) } }));
    render(<Tresorerie />);
    expect(texte(await carte())).toMatch(/Ce montant dépasse ce que tes missions rapportent/u);
  });

  it('« Et si ? » raccourcit une mission sans rien enregistrer', async () => {
    render(<Tresorerie />);
    const c = await carte();
    const avant = useFaits.getState().faits;
    await userEvent.click(within(c).getByText('Et si ?', { exact: false }));
    await userEvent.click(within(c).getByRole('button', { name: 'Finir un mois plus tôt' }));
    expect(texte(c)).toMatch(/jusqu’en mai 2027/u);
    expect(useFaits.getState().faits).toBe(avant);
  });

  it('le jour le plus bas ouvre son mois, sa courbe et ses lignes, sans volet', async () => {
    // 3 000 € versés en novembre : il en manque 500 au minimum souhaité.
    useFaits.setState((e) => ({ faits: { ...e.faits, besoinMensuel: euros(3_500) } }));
    render(<Tresorerie />);
    const c = await carte();
    await userEvent.click(within(c).getByRole('button', { name: /Jour le plus bas/u }));
    expect(await within(c).findByText('Trésorerie nette, jour après jour', undefined, LONG)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(within(c).getByRole('button', { name: /^Rentrées/u }));
    expect(await within(c).findByRole('button', { name: 'Pointer' }, LONG)).toBeTruthy();
    await userEvent.click(within(c).getByRole('button', { name: /^Impôts et cotisations/u }));
    expect((await within(c).findAllByRole('button', { name: 'Payer' }, LONG)).length).toBeGreaterThan(0);
    // Le mois choisi prend les couleurs de l'anneau, les autres gardent le gris des provisions.
    expect(c.querySelectorAll('[data-mois="2026-12"] [fill*="c-impot"]').length).toBeGreaterThan(0);
    expect(c.querySelectorAll('[data-mois="2026-11"] [fill*="c-impot"]')).toHaveLength(0);
    // Le mois en cours s'y ventile : ce qu'il reste à verser se dit, il n'est plus fondu dans un « Reste de novembre ».
    expect(texte(c.querySelector('[data-etape="charges"]') as HTMLElement)).toMatch(/dont.*en retard.*URSSAF.*en retard.*CFE/u);
    await userEvent.click(within(c).getByRole('button', { name: /^Versé sur ton compte perso/u }));
    expect(await within(c).findByText('Encore en novembre', { exact: false }, LONG)).toBeTruthy();
  });

  it('au téléphone, une vue à la fois : l’instant, puis l’année, tout plié', async () => {
    const avant = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('760'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    try {
      render(<Tresorerie />);
      expect(await screen.findByRole('region', { name: 'Sur ton compte' }, LONG)).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Mois par mois' })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Par mois' }));
      const c = await carte();
      expect(screen.queryByRole('region', { name: 'Sur ton compte' })).toBeNull();
      expect(within(c).getByRole('button', { name: /^Trésorerie nette/u }).getAttribute('aria-expanded')).toBe('false');
    } finally { window.matchMedia = avant; }
  });
});

/**
 * DÉCISION 24 : LA PART GARDÉE SE FOND DANS LA RÉSERVE, ET L'ÉCRAN LE DIT UNE FOIS.
 *
 * Si le bandeau ne s'affichait pas, « à te verser » monterait de 10 % sans un
 * mot chez qui gardait une marge ; s'il ne se taisait pas après « Compris », on
 * cesserait de lire les bandeaux de cet écran.
 */
describe('la part gardée retirée', () => {
  const avecPart = (partGardeeRetiree: number | null) => useFaits.setState({
    faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, partGardeeRetiree } }
  });

  it('dit le pourcentage d’avant, et renvoie à la réserve', () => {
    avecPart(10);
    render(<Tresorerie />);
    const bandeau = screen.getByRole('status', { name: 'Part gardée retirée' });
    expect(bandeau.textContent).toMatch(/Tu gardais 10\s%\sde chaque versement/u);
    expect(bandeau.textContent).toMatch(/un seul «\s?à te verser\s?» désormais/u);
    expect(within(bandeau).getByRole('link', { name: 'Relever ma trésorerie de sécurité' }).getAttribute('href'))
      .toBe('#/reglages/reserve');
  });

  it('se tait après « Compris », pour toujours', async () => {
    avecPart(10);
    render(<Tresorerie />);
    await userEvent.click(screen.getByRole('button', { name: 'Compris' }));
    expect(useFaits.getState().faits.entreprise.partGardeeRetiree).toBeNull();
    expect(screen.queryByRole('status', { name: 'Part gardée retirée' })).toBeNull();
  });

  it('ne dit rien à qui ne gardait rien', () => {
    avecPart(null);
    render(<Tresorerie />);
    expect(screen.queryByRole('status', { name: 'Part gardée retirée' })).toBeNull();
  });
});

/* « un compte juste » (propriétaire, 22/12) : du fichier de la banque à la provision, sans
   passer par un calcul à part. Un paiement compté au solde mais pas retiré de sa provision
   prendrait deux fois l'argent, et « à toi » baisserait pour rien. */
describe('du relevé à tes provisions', () => {
  const pose = (avecLaLigne: boolean) => {
    vi.setSystemTime(le(2026, 12, 15));
    const f = jeuAu(dateISO('2026-12-15'));
    useFaits.setState({ faits: { ...f, mouvementsBancaires: f.mouvementsBancaires.filter((m) => avecLaLigne || m.montant !== -214) } });
    render(<Tresorerie />);
  };
  const lu = async () => {
    const carte = await screen.findByRole('region', { name: 'Sur ton compte' }, LONG);
    const part = (n: RegExp) => within(carte).queryAllByRole('button', { name: n }).map((b) => texte(b))[0] ?? null;
    return { carte, cfe: part(/^CFE/), aToi: part(/^Trésorerie nette \d/)?.match(/[\d ]+€/)?.[0], solde: texte(carte).match(/Sur ton compte.*?([\d ]+€)/u)?.[1] };
  };

  it('une ligne sûre se rapproche à l’import : seule la ligne importée sort du solde, la CFE s’éteint', async () => {
    pose(false);
    const avant = await lu();
    const attente = -vueDesQuestions(useFaits.getState().faits).rangees.filter((x) => x.ecritures.every((e) => e.aPayer === true)).reduce((t, x) => t + x.mouvement.montant, 0);
    expect(avant.cfe).toMatch(/214 €/);
    expect(nombre(avant.aToi)).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Importer un relevé' }));
    await userEvent.upload(await screen.findByLabelText(/Fichier du relevé/iu, undefined, LONG),
      new File(['Date;Libellé;Montant\n15/12/2026;PRLV DGFIP CFE DEMO;-214,00'], 'releve.csv', { type: 'text/csv' }));
    await waitFor(async () => expect((await lu()).cfe).toBeNull(), LONG);
    const apres = await lu();
    /* L'import rapproche aussi ce qui attendait déjà : le solde les comptait, il ne
       bouge que de la ligne qui arrive. La CFE quitte sa provision en même temps. */
    expect(attente).toBeGreaterThan(0);
    expect(Math.abs(nombre(avant.solde) - nombre(apres.solde) - 214)).toBeLessThan(1);
    expect(Math.abs(nombre(avant.aToi) - nombre(apres.aToi))).toBeLessThanOrEqual(1);
  });

  it('une ligne reconnue attend « Tout rapprocher », et ne touche à rien avant', async () => {
    pose(true);
    const avant = await lu();
    expect(avant.cfe).toMatch(/214 €/);
    expect(nombre(avant.aToi)).toBeGreaterThan(0);
    const { faits } = useFaits.getState();
    const rangees = -vueDesQuestions(faits).rangees.filter((x) => x.ecritures.every((e) => e.aPayer === true)).reduce((t, x) => t + x.mouvement.montant, 0);
    expect(rangees).toBeGreaterThan(214);
    await userEvent.click(within(avant.carte).getByRole('button', { name: 'Tout rapprocher' }));
    await waitFor(async () => expect((await lu()).cfe).toBeNull(), LONG);
    const apres = await lu();
    // Ces lignes étaient déjà parties du compte : le solde ne bouge pas. La CFE, qui
    // restait provisionnée alors qu'elle était payée, rend ses 214 €.
    expect(nombre(apres.solde)).toBe(nombre(avant.solde));
    expect(Math.abs(nombre(apres.aToi) - nombre(avant.aToi) - 214)).toBeLessThanOrEqual(1);
  });
});
