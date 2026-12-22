/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { completerFaitsCourants } from '../../state/schema';
import { useFaits } from '../../state/store';
import { type Mois, dateISO, euros, mois } from '../../domain/types';
import type { FluxDuMois } from '../../state/selecteurs.natures';
import { OngletAnalyse } from './Activite.analyse';
import { GrapheDesNatures } from './Activite.analyse.flux';
import { joursEntiers } from './Activite.analyse.lecture';

/*
 * L'écran Analyse sur la démonstration au 10 juin 2026 — trois onglets depuis
 * la planche `direction/analyse-trois-sections.html`. Les règles sont tenues par les
 * sélecteurs (`selecteurs.analyse*.test`) ; ici, ce que l'écran en fait : le
 * bon nombre au bon endroit, la ligne qui ouvre sa carte, ce qui a disparu.
 */

const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  // L'onglet vit dans l'adresse : un test ne doit pas ouvrir le suivant ailleurs qu'au premier.
  window.location.hash = '#/activite/analyse';
  useFaits.setState({ faits: DEMO });
});

const ouvrir = () => render(<OngletAnalyse mois={mois('2026-06')} />);

/** Une carte de l'onglet ouvert, par son titre. */
async function carte(titre: string | RegExp): Promise<HTMLElement> {
  const h = await screen.findByRole('heading', { name: titre }, { timeout: 3000 });
  return h.closest('section') as HTMLElement;
}
const onglet = (nom: RegExp): Promise<void> => userEvent.click(screen.getByRole('tab', { name: nom }));
/** Une ligne de l'onglet ouvert, telle qu'on la lit. */
const ligne = (nom: RegExp): Promise<HTMLElement> => screen.findByRole('button', { name: nom }, { timeout: 3000 });
/** La ligne touchée, et le volet qu'elle ouvre. */
async function volet(nom: RegExp, titre: string | RegExp): Promise<HTMLElement> {
  await userEvent.click(await ligne(nom));
  const v = await screen.findByRole('dialog', { name: titre }, { timeout: 3000 });
  await waitFor(() => { expect(within(v).queryByText('Chargement…')).toBeNull(); }, { timeout: 3000 });
  return v;
}
const periode = (nom: string): Promise<void> => userEvent.selectOptions(screen.getByRole('combobox', { name: 'Changer de période' }), nom);

const espaces = (s: string): string => s.replace(/\s+/gu, ' ').trim();
const texte = (e: HTMLElement): string => espaces(e.textContent ?? '');
/** Un tableau lu ligne par ligne, ses cellules séparées d'une espace : « janvier 4 300 € 12,8 % 550 € ». */
const lignes = (t: HTMLElement): string =>
  [...t.querySelectorAll('tr')].map((r) => [...r.children].map((c) => texte(c as HTMLElement)).join(' ')).join(' | ');

/** Le héros de l'Analyse, par son intitulé : il nomme le chiffre affiché, après ou avant impôt (décision 39). */
const heros = (): HTMLElement => screen.getByRole('region', { name: /^Bénéfice (après|avant) impôt$/u });

describe('le bénéfice, avant et après impôt', () => {
  /*
   * Décision 39 (21/12, le propriétaire : « Après impôt en tête ») : 22 720 €
   * moins 2 908 € de cotisations, 45 € de CFP, 1 190 € de dépenses font
   * 18 577 € avant impôt ; moins 500 € d'impôt sur le revenu, 18 077 € — ce
   * qui te reste, en tête, et son « par mois » juste dessous. L'avant-impôt
   * suit. Remettre l'avant-impôt en tête, ou accrocher le « par mois » à
   * l'avant-impôt, fait tomber ce test.
   */
  it('met le bénéfice après impôt en tête, son par mois dessous, puis l’avant-impôt, et projette', async () => {
    ouvrir();
    const c = heros();
    expect(texte(c)).toMatch(/18 077 ?€ ?3 025 € par mois ?18 577 € avant impôt/u);
    // Le total des mois entiers ne s'écrit pas sous le total à ce jour : une partie plus grande que son tout.
    expect(texte(c)).not.toMatch(/15 125/u);
    expect(texte(await ligne(/^Projeté au 31 décembre/u))).toMatch(/après impôt, sans la CFE ?≈ 34 000 €/u);
    // L'explication attend derrière le « i » : elle nomme l'impôt, et les mois du « par mois ».
    const i = within(c).getByRole('button', { name: 'Comprendre le bénéfice après impôt' });
    expect(i.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(i);
    expect(texte(c)).toMatch(/tes cotisations, tes dépenses, la CFE et ton impôt/u);
    expect(texte(c)).toMatch(/des 5 mois entiers, de janvier à mai/u);
  });

  it('ouvre le projeté : ce qui s’ajoute à l’encaissé, son par mois, l’avant-impôt', async () => {
    ouvrir();
    const v = await volet(/^Projeté au 31 décembre/u, 'Projeté au 31 décembre');
    expect(texte(v)).toMatch(/≈ 34 000 € ?Après impôt, soit 2 837 € par mois ; avant impôt sur le revenu ≈ 35 000 €/u);
    expect(texte(v)).toMatch(/Encaissé à ce jour, hors taxes ?22 720 €/u);
    expect(texte(v)).toMatch(/◇ Sans la CFE 2026/u);
  });

  /*
   * Sans parts fiscales, l'impôt ne se calcule pas : l'intitulé nomme
   * l'avant-impôt, le seul chiffre affiché (un intitulé fixe portait deux
   * mesures sous un nom), le « par mois » se dit avant impôt, et l'après-impôt
   * ne s'invente pas.
   */
  it('sans impôt calculable : l’intitulé dit avant impôt, le par mois aussi, et pas d’après-impôt', () => {
    useFaits.setState({ faits: { ...DEMO, entreprise: { ...DEMO.entreprise, versementLiberatoire: false }, partsFiscales: null } });
    ouvrir();
    const c = heros();
    expect(texte(c)).toMatch(/^Bénéfice avant impôt.*18 577 ?€ ?3 107 € par mois, avant impôt/u);
    expect(texte(c)).not.toMatch(/€ avant impôt|Bénéfice après impôt/u);
    expect(texte(c)).toMatch(/◇ Impôt sur le revenu non calculé :/u);
    // Aucun barème ne manque : « un taux n'est pas encore publié » serait faux.
    expect(texte(c)).not.toMatch(/◇ Estimé/u);
    // Un anneau à qui il manque une part ment sur toutes les autres : la barre prend le relais.
    expect(c.querySelector('circle')).toBeNull();
    const parts = [...c.querySelectorAll('ul button')].map((b) => texte(b as HTMLElement));
    expect(parts.find((x) => x.startsWith('Impôt sur le revenu'))).toMatch(/—/u);
  });

  /*
   * La répartition dit chaque part en € et en % : « 15,2 % prélevés » remplace
   * le taux de prélèvement en tuile. La CFE sans avis se dit, elle ne vaut pas
   * un « 0 € » muet.
   */
  it('répartit l’encaissé en un anneau, et chaque part en € et en %', async () => {
    ouvrir();
    const c = heros();
    expect(texte(c)).toMatch(/Chiffre d’affaires encaissé ?22 720 € ?HT, au 10 juin 2026/u);
    expect(within(c).getByRole('img').getAttribute('aria-label')).toMatch(/Bénéfice après impôt 18\s077\s€/u);
    expect(texte(await ligne(/^Bénéfice après impôt/u))).toMatch(/18 077 € ?80 %/u);
    expect(texte(await ligne(/^Cotisations et CFP/u))).toMatch(/2 953 € ?13 %/u);
    expect(texte(await ligne(/^Dépenses et CFE/u))).toMatch(/1 190 € ?5 %/u);
  });

  /* « dont versé en rémunération » (propriétaire, 21/12) : pris DANS le
     bénéfice, et il mène à l'onglet qui l'explique. */
  it('dit la part versée en rémunération, qui mène à l’onglet des versements', async () => {
    ouvrir();
    await userEvent.click(await ligne(/^dont versé en rémunération/u));
    expect(screen.getByRole('tab', { name: /^Ce que tu te verses/u }).getAttribute('aria-selected')).toBe('true');
    expect(window.location.hash).toBe('#/activite/analyse/versements');
  });

  it('dit sur combien de mois il connaît le versé, quand le relevé n’en couvre qu’une partie', async () => {
    const [mv] = DEMO.mouvementsBancaires;
    if (mv === undefined) throw new Error('la démonstration a un relevé');
    useFaits.setState({ faits: { ...DEMO, mouvementsDuCompte: [], mouvementsBancaires: [
      { ...mv, id: 'seul', date: dateISO('2026-03-10'), montant: euros(-2000), sansContrepartie: 'remuneration', rapprocheAvec: null, ignoree: false }
    ] } });
    ouvrir();
    expect(texte(await ligne(/^dont versé en rémunération/u))).toMatch(/^dont versé en rémunération, sur 1 mois connu 2 000 €/u);
  });

  /* « Cotisations et CFP » disait 468 € ici et 547 € dans le détail du mois :
     le versement libératoire y était compris sans être nommé. */
  it('nomme le versement libératoire à part, au même montant dans le mois et dans la répartition', async () => {
    ouvrir();
    await periode('Mois');
    await userEvent.click(screen.getByRole('button', { name: /précédent/u }));
    const part = async (nom: RegExp) => /([\d ]+ €)/u.exec(texte(await ligne(nom)))?.[1]?.trim() ?? '';
    const [cotis, impot] = [await part(/^Cotisations et CFP/u), await part(/^Impôt sur le revenu/u)];
    await onglet(/^Ce que tu te verses/u);
    const v = await volet(/^mai/u, /mai/u);
    expect(texte(v)).toContain(`− Cotisations et CFP${cotis}`);
    expect(texte(v)).toContain(`− Impôt sur le revenu, versement libératoire${impot}`);
  });

  /*
   * Les noms du glossaire, dans l'ordre du bénéfice : ce qui reste, puis
   * l'impôt sur le revenu — côte à côte, ils font le bénéfice avant impôt —,
   * puis les charges. « CFP », plus « Formation professionnelle », qu'on
   * prenait pour une dépense de formation.
   */
  it('nomme les parts comme le glossaire, de la plus grande à la plus petite après ce qui reste', () => {
    ouvrir();
    const noms = [...heros().querySelectorAll('ul button[aria-expanded]')].map((b) => espaces(b.querySelector('span')?.textContent ?? ''));
    expect(noms).toEqual(['Bénéfice après impôt', 'Cotisations et CFP', 'Dépenses et CFE', 'Impôt sur le revenu']);
  });

  /*
   * L'équation dans l'ordre comptable : les charges de l'entreprise, le
   * bénéfice avant impôt, puis l'impôt sur le revenu et ce qui reste. L'impôt
   * rangé parmi les charges en faisait une charge de l'entreprise.
   */
  it('ouvre le bénéfice en équation : avant impôt, puis l’impôt sur le revenu, puis ce qui reste', async () => {
    ouvrir();
    const v = await volet(/^Bénéfice après impôt/u, /^Ton bénéfice, avant et après impôt/u);
    await within(v).findAllByRole('definition', undefined, { timeout: 3000 });
    const termes = [...(v.querySelector('dl') as HTMLElement).children].map((d) => texte(d as HTMLElement));
    expect(termes).toEqual([
      expect.stringMatching(/^Encaissé hors taxes ?22 720 €$/u),
      expect.stringMatching(/^− Cotisations sociales ?2 908 €$/u),
      expect.stringMatching(/^− CFP ?45 €$/u),
      expect.stringMatching(/^− CFE ?0 €$/u),
      expect.stringMatching(/^− Dépenses ?1 190 €$/u),
      expect.stringMatching(/^= Bénéfice avant impôt ?18 577 €$/u),
      expect.stringMatching(/^− Impôt sur le revenu ?500 €$/u),
      expect.stringMatching(/^= Bénéfice après impôt ?18 077 €$/u)
    ]);
    // Les mois entiers du héros (lot 78) : juin entamé compté disait 3 013 € sur 6 mois.
    expect(texte(v)).toMatch(/Soit 3 025 € par mois après impôt, sur les 5 mois entiers \(de janvier à mai\)/u);
  });

  /*
   * « Au clic sur un composant, je vois tous les détails qui le composent » :
   * la ligne de légende ouvre le volet ; les cotisations y sont au taux de
   * chaque mois, la fin de l'ACRE marquée.
   */
  it('ouvre le détail d’une part : les cotisations au taux de chaque mois', async () => {
    ouvrir();
    const v = await volet(/^Cotisations et CFP/u, 'Cotisations et CFP');
    expect(within(heros()).getAllByRole('button', { hidden: true }).find((b) => texte(b).startsWith('Cotisations et CFP'))?.getAttribute('aria-expanded')).toBe('true');
    const t = (await within(v).findAllByRole('table', undefined, { timeout: 3000 }))[0] as HTMLElement;
    expect(lignes(t)).toMatch(/janvier 4 300 € 12,8 % 550 €/u);
    expect(lignes(t)).toMatch(/◇ 30 septembre : fin de l’ACRE/u);
    expect(lignes(t)).toMatch(/octobre à décembre — 25,6 % —/u);
    // Regroupées sur la ligne, les deux restent distinctes dans le volet.
    expect(within(v).getByRole('heading', { name: 'CFP' })).toBeTruthy();
  });

  it('ouvre les dépenses regroupées par poste, la CFE à part', async () => {
    ouvrir();
    const v = await volet(/^Dépenses et CFE/u, 'Dépenses et CFE');
    expect(texte(await within(v).findByText('Coworking', { exact: false }))).toMatch(/chaque mois depuis avril, 3 × 264 €/u);
    expect(within(v).getByRole('heading', { name: 'CFE' })).toBeTruthy();
  });

  /* Une seule commande : l'année. 2025 relit le bénéfice de 2025, sans projeté. */
  it('relit une année close sans la projeter', async () => {
    ouvrir();
    const c = heros();
    await userEvent.click(screen.getByRole('button', { name: 'Période précédente' }));
    expect(texte(c)).toMatch(/5 720 € ?HT, 2025, d’octobre à décembre/u);
    expect(texte(c)).not.toMatch(/Projeté/u);
  });
});

/*
 * Lot 52 quater : une commande de période pour tout l'écran. Au pas « mois »,
 * le héros, le volet, le graphe et les clients lisent juin ; le seuil garde
 * l'exercice, les créances la situation du jour — et chaque carte le dit.
 */
describe('la période de l’Analyse', () => {
  it('au pas Mois : juin partout, et le volet retombe sur la part touchée', async () => {
    ouvrir();
    await periode('Mois');
    const h = heros();
    expect(texte(h)).toMatch(/HT, au 10 juin 2026/u);
    expect(texte(h)).not.toMatch(/par mois/u);
    // Lot 30 (maquette `analyse-periodes`) : au versement libératoire, le net
    // d'un mois est exact, et le héros le dit.
    expect(texte(h)).toMatch(/● Calcul exact, au versement libératoire/u);
    const v = await volet(/^Cotisations et CFP/u, 'Cotisations et CFP');
    expect(texte(v)).toMatch(/ce mois-là|juin/u);
    const t = (await within(v).findAllByRole('table', undefined, { timeout: 3000 }))[0] as HTMLElement;
    expect(lignes(t)).not.toMatch(/janvier/u);
  });

  it('se décale d’un mois, et se tait au-delà d’aujourd’hui', async () => {
    ouvrir();
    await periode('Mois');
    expect((screen.getByRole('button', { name: 'Période suivante' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Période précédente' }));
    expect(texte(heros())).toMatch(/mai 2026/u);
  });

  it('depuis la création : un exercice par barre, et le seuil sans objet', async () => {
    ouvrir();
    await periode('Depuis la création');
    // Rien à comparer ni à projeter : les lignes se retirent.
    expect(screen.queryByRole('button', { name: /^Comparaison N−1/u })).toBeNull();
    await onglet(/^Tes journées/u);
    const graphe = within(await carte('Chiffre d’affaires, en k€')).getByRole('img');
    expect(graphe.getAttribute('aria-label')).toMatch(/exercice par exercice depuis 2025/u);
    expect(texte(await volet(/^Marge sous le seuil de CA/u, 'Seuil de CA du régime micro'))).toMatch(/Sans objet depuis la création/u);
  });
});

describe('les cartes de l’Analyse, derrière leur ligne', () => {
  const journees = async (): Promise<void> => { ouvrir(); await onglet(/^Tes journées/u); };

  it('lit le plafond sur l’année projetée : 82 jours, comme la Trésorerie', async () => {
    await journees();
    expect(texte(await ligne(/^Marge sous le seuil de CA/u))).toMatch(/● année 2026, projetée/u);
    const c = await volet(/^Marge sous le seuil de CA/u, 'Seuil de CA du régime micro');
    expect(texte(c)).toMatch(/● Sous le plafond/u);
    expect(texte(c)).toMatch(/Tu peux encore travailler82 jours/u);
    expect(texte(c)).toMatch(/2025 : 5 720 €, sous son plafond réduit de 19 585 €/u);
  });

  it('dit ce qui reste d’une journée, et dès la fin de l’ACRE', async () => {
    await journees();
    // Plusieurs missions, plusieurs nets : la ligne en dit les bornes, jamais une moyenne.
    expect(texte(await ligne(/^TJM net, tout payé/u))).toMatch(/3 missions ?\d+ à \d+ €/u);
    const c = await volet(/^TJM net, tout payé/u, /^TJM\s: du brut au net$/u);
    expect(within(c).getByRole('columnheader', { name: 'Dès octobre' })).toBeTruthy();
    const mission = within(c).getAllByRole('row').find((r) => texte(r).includes('Refonte du site')) as HTMLElement;
    expect(lignes(mission.closest('table') as HTMLElement)).toMatch(/Studio Lumen, jusqu’au 31 juillet 520 € HT 430 € 364 €/u);
    expect(texte(c)).toMatch(/L’ACRE s’arrête le 30 septembre : dès octobre, les cotisations passent à 25,6 %/u);
    await userEvent.click(within(c).getByRole('button', { name: 'Le détail d’une journée' }));
    const v = await screen.findByRole('dialog', { name: /Une journée facturée/ });
    expect(texte(await within(v).findByText('Refonte du site'))).toBe('Refonte du site');
  });

  /*
   * Une journée se décompose dans l'ordre du bénéfice (décision 38) : ses
   * charges, son bénéfice avant impôt, puis l'impôt sur le revenu et ce qui
   * reste — la colonne de la carte s'appelle « Après impôt », comme la
   * dernière ligne du volet.
   */
  it('décompose une journée dans l’ordre du bénéfice, l’impôt sur le revenu à la fin', async () => {
    await journees();
    const c = await volet(/^TJM net, tout payé/u, /^TJM\s: du brut au net$/u);
    expect(within(c).getAllByRole('columnheader', { name: 'Après impôt' }).length).toBeGreaterThan(0);
    await userEvent.click(within(c).getByRole('button', { name: 'Le détail d’une journée' }));
    const v = await screen.findByRole('dialog', { name: /Une journée facturée/ });
    await within(v).findAllByRole('rowheader', undefined, { timeout: 3000 });
    const premier = within(v).getAllByRole('table')[0] as HTMLElement;
    expect(within(premier).getAllByRole('rowheader').map(texte)).toEqual([
      'Ta journée, hors taxes', '− Cotisations', '− CFP', '− CFE', '− Dépenses', '= Bénéfice avant impôt',
      '− Impôt sur le revenu', '= Bénéfice après impôt'
    ]);
    expect(texte(v)).toMatch(/de CFP/u);
    expect(texte(v)).not.toMatch(/de formation/u);
  });

  it('dit ce qu’il te faut au taux de chaque mois : six jours, puis sept', async () => {
    await journees();
    // Entiers, arrondis au-dessus : « un jour à virgule n'est pas vraiment possible ».
    expect(texte(await ligne(/^Jours à travailler par mois/u))).toMatch(/6 jours/u);
    const c = await volet(/^Jours à travailler par mois/u, 'Jours à travailler par mois');
    expect(texte(c)).toMatch(/6 jours/u);
    expect(texte(c)).toMatch(/puis 7 jours dès octobre, quand l’ACRE s’arrête/u);
    expect(texte(c)).toMatch(/TJM plancher — couvre ton besoin.*165 €/u);
    expect(texte(c)).toMatch(/≈ 4 435 €/u);
  });

  /* P6 : le TJM qui tient l'objectif, à côté du plancher — et rien sans objectif. */
  it('dit le TJM pour ton objectif, et le tait sans objectif saisi', async () => {
    await journees();
    const c = await volet(/^Jours à travailler par mois/u, 'Jours à travailler par mois');
    expect(texte(c)).toMatch(/TJM pour ton objectifce qu’il faut pour atteindre 4 435 € par mois après impôt.*314 €/u);
    cleanup();
    useFaits.setState({ faits: { ...DEMO, objectifCaAnnuel: null } });
    await journees();
    expect(texte(await volet(/^Jours à travailler par mois/u, 'Jours à travailler par mois'))).not.toMatch(/TJM pour ton objectif/u);
  });

  /* Décision 38 : la jauge du besoin écrivait encore « ton résultat net par
     mois » après le lot 77 — le vérificateur, sur un jeu sans planning, ne
     montait pas la carte. Elle nomme le bénéfice, et dit s'il est après impôt. */
  it('nomme le bénéfice après impôt sur la jauge du besoin, jamais le résultat net', async () => {
    await journees();
    const c = await volet(/^Jours à travailler par mois/u, 'Jours à travailler par mois');
    const jauge = within(c).getByRole('img', { name: /^Par mois/u });
    expect(jauge.getAttribute('aria-label')).toMatch(/ton bénéfice après impôt de \d{4}/u);
    expect(texte(c)).toMatch(/bénéfice après impôt, par mois, \d{4}/u);
    expect(`${texte(c)} ${jauge.getAttribute('aria-label') ?? ''}`).not.toMatch(/résultat net/iu);
  });

  /* L'encaissé seul d'abord, le réalisé d'un bouton (propriétaire, 21/12). */
  it('dessine l’encaissé, le réalisé à la demande, et les deux en cumul', async () => {
    await journees();
    const c = await carte('Chiffre d’affaires, en k€');
    const phrase = (): string => espaces(within(c).getByRole('img').getAttribute('aria-label') ?? '');
    expect(phrase()).toMatch(/^Chiffre d’affaires encaissé, hors taxes/u);
    expect(phrase()).not.toMatch(/Réalisé/u);
    await userEvent.click(within(c).getByRole('button', { name: 'Réalisé' }));
    expect(phrase()).toMatch(/Réalisé : .*février 2 080 €/u);
    // « Signé » se lit sur le réalisé : août n'encaisse que le travail de juin.
    expect(phrase()).toMatch(/Rien de signé après juillet/u);
    expect(texte(c)).toMatch(/Encaissé ?22 720 €Attendu ?19 370 €/u);
    await userEvent.click(within(c).getByRole('button', { name: 'Cumulé' }));
    expect(phrase()).toMatch(/en cumul.*juin 2\d \d{3} €, attendu compris/u);
    await userEvent.click(within(c).getByRole('button', { name: 'Voir en tableau' }));
    expect(within(c).getByRole('table')).toBeTruthy();
  });

  it('range ce qu’on te doit par retard, et le dit sur la ligne et sur l’onglet', async () => {
    ouvrir();
    expect(screen.getByRole('tab', { name: /^Ce que tu te verses/u }).textContent).toMatch(/\d/u);
    await onglet(/^Ce que tu te verses/u);
    expect(texte(await ligne(/^À encaisser/u))).toMatch(/▲ une facture en retard/u);
    const c = await volet(/^À encaisser/u, 'À encaisser');
    expect(texte(c)).toMatch(/▲ Une relance à faire/u);
    expect(texte(c)).toMatch(/Pas encore dues4 810 €2 factures/u);
  });
});

/*
 * Ce que la version 2 retire (décision 27) : le mot « net de poche », le tarif
 * effectif, le résultat projeté, « Facturé et encaissé ». Les voir revenir
 * serait relire la maquette de travers.
 */
describe('ce qui part', () => {
  it('ne montre ni net de poche, ni tarif effectif, ni résultat projeté, ni CA facturé', async () => {
    ouvrir();
    await onglet(/^Tes journées/u);
    await volet(/^Part du premier client/u, 'Clients et missions');
    const page = texte(document.body);
    expect(page).not.toMatch(/net de poche/iu);
    expect(page).not.toMatch(/tarif effectif/iu);
    expect(page).not.toMatch(/Résultat projeté/u);
    expect(page).not.toMatch(/CA facturé/u);
  });
});

describe('les nombres qui se lisent de travers', () => {
  it('arrondit les jours à travailler au-dessus : 10,1 jours en font onze', () => {
    expect([joursEntiers(10.1), joursEntiers(10), joursEntiers(6.0000000001)]).toEqual([11, 10, 6]);
  });

  it('sans entrée dans le mois, le repère des sorties reste sous zéro, dans le graphe', () => {
    const f = {
      mois: '2026-05' as Mois, attendu: null, aClasser: { montant: euros(0), nombre: 0 }, balance: euros(-3000),
      arrive: { entrees: euros(0), sorties: euros(3000), versements: euros(3000) }
    } as unknown as FluxDuMois;
    const { container } = render(<GrapheDesNatures flux={[f]} cumule={false} parAn={false} moisCourant={mois('2026-06')} telephone={false} />);
    const axe = Number(container.querySelector('line[class*="axe"]')?.getAttribute('y1'));
    const reperes = [...container.querySelectorAll('line[class*="grille"]')].map((l) => Number(l.getAttribute('y1')));
    expect(reperes.length).toBe(1);
    expect(reperes[0]).toBeGreaterThan(axe);
  });
});
