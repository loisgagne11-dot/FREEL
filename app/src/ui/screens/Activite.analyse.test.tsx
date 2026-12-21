/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { completerFaitsCourants } from '../../state/schema';
import { useFaits } from '../../state/store';
import { mois } from '../../domain/types';
import { OngletAnalyse } from './Activite.analyse';

/*
 * L'écran Analyse sur la démonstration au 10 juin 2026 — les nombres de la
 * maquette `direction/analyse.html`, version 2. Les règles sont tenues par les
 * sélecteurs (`selecteurs.analyse*.test`) ; ici, ce que l'écran en fait : le
 * bon nombre au bon endroit, la part qui s'ouvre, ce qui a disparu.
 */

const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: DEMO });
});

const ouvrir = () => render(<OngletAnalyse mois={mois('2026-06')} />);

async function carte(titre: string | RegExp): Promise<HTMLElement> {
  const h = await screen.findByRole('heading', { name: titre }, { timeout: 3000 });
  return h.closest('section') as HTMLElement;
}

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
  it('met le bénéfice après impôt en tête, son par mois dessous, puis l’avant-impôt, et projette les deux', () => {
    ouvrir();
    const c = heros();
    expect(texte(c)).toMatch(/Bénéfice après impôt.*18 077 ?€ ?soit 3 025 € par mois sur les 5 mois entiers \(de janvier à mai\) ?Avant impôt sur le revenu : 18 577 €/u);
    expect(texte(c)).not.toMatch(/Avant impôt sur le revenu : 18 577 €,? ?soit/u);
    // La définition décrit le chiffre de tête : elle nomme l'impôt.
    expect(texte(c)).toMatch(/tes dépenses à leur coût réel et ton impôt sur le revenu/u);
    // Le total des mois entiers ne s'écrit pas sous le total à ce jour : une partie plus grande que son tout.
    expect(texte(c)).not.toMatch(/15 125/u);
    // Lot 78 : la Synthèse dit 3 025 € sur les mêmes mois ; juin entamé compté entier disait 3 013 €.
    expect(texte(c)).not.toMatch(/compté entier/u);
    expect(texte(c)).toMatch(/Projeté au 31 décembre ?≈ 34 000 € ?après impôt, soit 2 837 € par mois ; avant impôt sur le revenu ≈ 35 000 €/u);
    expect(texte(c)).toMatch(/◇ Sans la CFE 2026/u);
    // L'abattement est lu au barème, pas écrit en dur ; il fait le revenu imposable, pas le bénéfice.
    expect(texte(c)).toMatch(/Pas ton revenu imposable : celui-là retire un abattement forfaitaire de 34 %/u);
    expect(texte(c)).toMatch(/tes dépenses à leur coût réel/u);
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
    expect(texte(c)).toMatch(/^Bénéfice avant impôt.*18 577 ?€ ?soit 3 107 € par mois sur les 5 mois entiers \(de janvier à mai\), avant impôt/u);
    expect(texte(c)).not.toMatch(/Avant impôt sur le revenu|Bénéfice après impôt/u);
    expect(texte(c)).toMatch(/tes dépenses à leur coût réel\. Pas ton/u);
    expect(texte(c)).toMatch(/◇ Impôt sur le revenu non calculé :/u);
    // Aucun barème ne manque : « un taux n'est pas encore publié » serait faux.
    expect(texte(c)).not.toMatch(/◇ Estimé/u);
    const parts = [...c.querySelectorAll('ul button')].map((b) => texte(b as HTMLElement));
    expect(parts[0]).toMatch(/^Bénéfice avant impôt/u);
    expect(parts[1]).toMatch(/^Impôt sur le revenu.*non calculé/u);
  });

  /*
   * La répartition dit chaque part en € et en % : « 15,2 % prélevés » remplace
   * le taux de prélèvement en tuile. La CFE sans avis se dit, elle ne vaut pas
   * un « 0 € » muet.
   */
  it('répartit l’encaissé, part par part', () => {
    ouvrir();
    const c = heros();
    expect(texte(c)).toMatch(/Tes 22 720 € encaissés hors taxes : 15,2 % prélevés, 5,2 % dépensés, 79,6 % à toi/u);
    const parts = within(c).getAllByRole('button', { expanded: false }).map(texte);
    expect(parts.find((p) => p.startsWith('Cotisations sociales'))).toMatch(/2 908 € ?12,8 %/u);
    expect(parts.find((p) => p.startsWith('CFE'))).toMatch(/pas d’avis/u);
  });

  /*
   * Les noms du glossaire, dans l'ordre du bénéfice : ce qui reste, puis
   * l'impôt sur le revenu — côte à côte, ils font le bénéfice avant impôt —,
   * puis les charges. « CFP », plus « Formation professionnelle », qu'on
   * prenait pour une dépense de formation.
   */
  it('nomme les parts comme le glossaire, l’impôt sur le revenu juste après ce qui reste', () => {
    ouvrir();
    // La légende sous la barre : le nom de chaque part, sans son montant.
    const noms = [...heros().querySelectorAll('ul button')].map((b) => espaces(b.querySelector('span')?.textContent ?? ''));
    expect(noms).toEqual(['Bénéfice après impôt', 'Impôt sur le revenu', 'Cotisations sociales', 'CFP', 'CFE', 'Dépenses']);
  });

  /*
   * L'équation dans l'ordre comptable : les charges de l'entreprise, le
   * bénéfice avant impôt, puis l'impôt sur le revenu et ce qui reste. L'impôt
   * rangé parmi les charges en faisait une charge de l'entreprise.
   */
  it('ouvre le bénéfice en équation : avant impôt, puis l’impôt sur le revenu, puis ce qui reste', async () => {
    ouvrir();
    const c = heros();
    await userEvent.click(within(c).getAllByRole('button').find((b) => texte(b).startsWith('Bénéfice après impôt')) as HTMLElement);
    const volet = await screen.findByRole('dialog', { name: /^Ton bénéfice, avant et après impôt/u });
    await within(volet).findAllByRole('definition', undefined, { timeout: 3000 });
    const termes = [...(volet.querySelector('dl') as HTMLElement).children].map((d) => texte(d as HTMLElement));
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
    expect(texte(volet)).toMatch(/Soit 3 025 € par mois après impôt, sur les 5 mois entiers \(de janvier à mai\)/u);
  });

  /*
   * « Au clic sur un composant, je vois tous les détails qui le composent » :
   * la ligne de légende ouvre le volet ; les cotisations y sont au taux de
   * chaque mois, la fin de l'ACRE marquée.
   */
  it('ouvre le détail d’une part : les cotisations au taux de chaque mois', async () => {
    ouvrir();
    const c = heros();
    const ligne = within(c).getAllByRole('button').find((b) => texte(b).startsWith('Cotisations sociales')) as HTMLElement;
    await userEvent.click(ligne);
    const volet = await screen.findByRole('dialog', { name: /Cotisations sociales/ });
    expect(ligne.getAttribute('aria-expanded')).toBe('true');
    const t = await within(volet).findByRole('table', undefined, { timeout: 3000 });
    expect(lignes(t)).toMatch(/janvier 4 300 € 12,8 % 550 €/u);
    expect(lignes(t)).toMatch(/◇ 30 septembre : fin de l’ACRE/u);
    expect(lignes(t)).toMatch(/octobre à décembre — 25,6 % —/u);
  });

  it('ouvre les dépenses regroupées par poste', async () => {
    ouvrir();
    const c = heros();
    await userEvent.click(within(c).getAllByRole('button').find((b) => texte(b).startsWith('Dépenses')) as HTMLElement);
    const volet = await screen.findByRole('dialog', { name: /Dépenses/ });
    expect(texte(await within(volet).findByText('Coworking', { exact: false }))).toMatch(/chaque mois depuis avril, 3 × 264 €/u);
  });

  /* Une seule commande : l'année. 2025 relit le bénéfice de 2025, sans projeté. */
  it('relit une année close sans la projeter', async () => {
    ouvrir();
    const c = heros();
    // La commande de période est en tête de l'écran (lot 52 quater) : l'exercice précédent.
    await userEvent.click(screen.getByRole('button', { name: 'Période précédente' }));
    expect(texte(c)).toMatch(/2025, d’octobre à décembre/u);
    expect(texte(c)).toMatch(/Tes 5 720 € encaissés/u);
    expect(within(c).queryByLabelText('Projeté au 31 décembre')).toBeNull();
    expect(texte(c)).toMatch(/exonérée/u);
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
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }));
    const h = heros();
    expect(texte(h)).toMatch(/juin 2026, au 10 juin/u);
    expect(texte(h)).not.toMatch(/par mois/u);
    // Lot 30 (maquette `analyse-periodes`) : au versement libératoire, le net
    // d'un mois est exact, et le héros le dit.
    expect(texte(h)).toMatch(/● Calcul exact au versement libératoire/u);
    expect(texte(await carte('Chiffre d’affaires réalisé et encaissé'))).toMatch(/Période : juin 2026/u);
    expect(texte(await carte('Seuil de CA du régime micro'))).toMatch(/Exercice 2026/u);
    expect(texte(await carte('À encaisser'))).toMatch(/Situation au 10 juin/u);
    expect(texte(await carte('TJM\u00a0: du brut au net'))).toMatch(/Prévisionnel 12 mois/u);
    const ligne = within(h).getAllByRole('button').find((b) => texte(b).startsWith('Cotisations sociales')) as HTMLElement;
    const montant = texte(ligne).match(/(\d[\d  ]*) €/u)?.[1];
    await userEvent.click(ligne);
    const volet = await screen.findByRole('dialog', { name: /Cotisations sociales/ });
    expect(texte(volet)).toMatch(/juin 2026 · une part de ton encaissé/u);
    const t = await within(volet).findByRole('table', undefined, { timeout: 3000 });
    expect(lignes(t)).not.toMatch(/janvier/u);
    expect(texte(volet)).toContain(`${montant} €`);
  });

  it('se décale d’un mois, et se tait au-delà d’aujourd’hui', async () => {
    ouvrir();
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }));
    expect((screen.getByRole('button', { name: 'Période suivante' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Période précédente' }));
    expect(texte(heros())).toMatch(/mai 2026/u);
  });

  it('depuis la création : un exercice par barre, et le seuil sans objet', async () => {
    ouvrir();
    await userEvent.click(screen.getByRole('button', { name: 'Depuis la création' }));
    expect(texte(await carte('Seuil de CA du régime micro'))).toMatch(/Sans objet depuis la création/u);
    expect(texte(await carte('Comparaison N−1'))).toMatch(/Sans objet/u);
    const graphe = within(await carte('Chiffre d’affaires réalisé et encaissé')).getByRole('img');
    expect(graphe.getAttribute('aria-label')).toMatch(/exercice par exercice depuis 2025/u);
  });
});

describe('les cartes de l’Analyse', () => {
  it('lit le plafond sur l’année projetée : 82 jours, comme la Trésorerie', async () => {
    ouvrir();
    const c = await carte('Seuil de CA du régime micro');
    expect(texte(c)).toMatch(/● Sous le plafond/u);
    expect(texte(c)).toMatch(/Tu peux encore travailler82 jours/u);
    expect(texte(c)).toMatch(/2025 : 5 720 €, sous son plafond réduit de 19 585 €/u);
  });

  it('dit ce qui reste d’une journée, et dès la fin de l’ACRE', async () => {
    ouvrir();
    const c = await carte('TJM\u00a0: du brut au net');
    expect(within(c).getByRole('columnheader', { name: 'Dès octobre' })).toBeTruthy();
    const ligne = within(c).getAllByRole('row').find((r) => texte(r).includes('Refonte du site')) as HTMLElement;
    expect(lignes(ligne.closest('table') as HTMLElement)).toMatch(/Studio Lumen, jusqu’au 31 juillet 520 € HT 430 € 364 €/u);
    expect(texte(c)).toMatch(/L’ACRE s’arrête le 30 septembre : dès octobre, les cotisations passent à 25,6 %/u);
    await userEvent.click(within(c).getByRole('button', { name: 'Le détail d’une journée' }));
    const volet = await screen.findByRole('dialog', { name: /Une journée facturée/ });
    expect(texte(await within(volet).findByText('Refonte du site'))).toBe('Refonte du site');
  });

  /*
   * Une journée se décompose dans l'ordre du bénéfice (décision 38) : ses
   * charges, son bénéfice avant impôt, puis l'impôt sur le revenu et ce qui
   * reste — la colonne de la carte s'appelle « Après impôt », comme la
   * dernière ligne du volet.
   */
  it('décompose une journée dans l’ordre du bénéfice, l’impôt sur le revenu à la fin', async () => {
    ouvrir();
    const c = await carte('TJM\u00a0: du brut au net');
    expect(within(c).getAllByRole('columnheader', { name: 'Après impôt' }).length).toBeGreaterThan(0);
    await userEvent.click(within(c).getByRole('button', { name: 'Le détail d’une journée' }));
    const volet = await screen.findByRole('dialog', { name: /Une journée facturée/ });
    await within(volet).findAllByRole('rowheader', undefined, { timeout: 3000 });
    const premier = within(volet).getAllByRole('table')[0] as HTMLElement;
    expect(within(premier).getAllByRole('rowheader').map(texte)).toEqual([
      'Ta journée, hors taxes', '− Cotisations', '− CFP', '− CFE', '− Dépenses', '= Bénéfice avant impôt',
      '− Impôt sur le revenu', '= Bénéfice après impôt'
    ]);
    expect(texte(volet)).toMatch(/de CFP/u);
    expect(texte(volet)).not.toMatch(/de formation/u);
  });

  it('dit ce qu’il te faut au taux de chaque mois : 5,6 jours, puis 6,6', async () => {
    ouvrir();
    const c = await carte('CA cible et TJM plancher');
    expect(texte(c)).toMatch(/5,6 jours/u);
    expect(texte(c)).toMatch(/puis 6,6 jours dès octobre, quand l’ACRE s’arrête/u);
    expect(texte(c)).toMatch(/TJM plancher — couvre ton besoin.*165 €/u);
    expect(texte(c)).toMatch(/≈ 4 435 €/u);
  });

  /* P6 : le TJM qui tient l'objectif, à côté du plancher — et rien sans objectif. */
  it('dit le TJM pour ton objectif, et le tait sans objectif saisi', async () => {
    ouvrir();
    const c = await carte('CA cible et TJM plancher');
    expect(texte(c)).toMatch(/TJM pour ton objectifce qu’il faut pour atteindre 4 435 € par mois après impôt.*314 €/u);
    cleanup();
    useFaits.setState({ faits: { ...DEMO, objectifCaAnnuel: null } });
    ouvrir();
    expect(texte(await carte('CA cible et TJM plancher'))).not.toMatch(/TJM pour ton objectif/u);
  });

  /* Décision 38 : la jauge du besoin écrivait encore « ton résultat net par
     mois » après le lot 77 — le vérificateur, sur un jeu sans planning, ne
     montait pas la carte. Elle nomme le bénéfice, et dit s'il est après impôt. */
  it('nomme le bénéfice après impôt sur la jauge du besoin, jamais le résultat net', async () => {
    ouvrir();
    const c = await carte('CA cible et TJM plancher');
    const jauge = within(c).getByRole('img', { name: /^Par mois/u });
    expect(jauge.getAttribute('aria-label')).toMatch(/ton bénéfice après impôt de \d{4}/u);
    expect(texte(c)).toMatch(/bénéfice après impôt, par mois, \d{4}/u);
    expect(`${texte(c)} ${jauge.getAttribute('aria-label') ?? ''}`).not.toMatch(/résultat net/iu);
  });

  it('dessine le réalisé et l’encaissé, février repris de ses factures', async () => {
    ouvrir();
    const c = await carte('Chiffre d’affaires réalisé et encaissé');
    const graphe = within(c).getByRole('img', { name: /Réalisé et encaissé hors taxes/ });
    expect(espaces(graphe.getAttribute('aria-label') ?? '')).toMatch(/février 2 080 €/u);
    // « Signé » se lit sur le réalisé : août n'encaisse que le travail de juin.
    expect(graphe.getAttribute('aria-label')).toMatch(/rien de signé après juillet/u);
    expect(texte(c)).toMatch(/Attendu d’ici décembre19 370 €/u);
    await userEvent.click(within(c).getByRole('button', { name: 'Voir en tableau' }));
    expect(within(c).getByRole('table')).toBeTruthy();
  });

  it('range ce qu’on te doit par retard', async () => {
    ouvrir();
    const c = await carte('À encaisser');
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
    await carte('Rentabilité par mission');
    const page = texte(document.body);
    expect(page).not.toMatch(/net de poche/iu);
    expect(page).not.toMatch(/tarif effectif/iu);
    expect(page).not.toMatch(/Résultat projeté/u);
    expect(page).not.toMatch(/CA facturé/u);
  });
});
