/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { euros } from '../../domain/types';
import { type Faits, completerFaitsCourants, faitsVides } from '../../state/schema';
import { synthese } from '../../state/selecteurs.synthese';
import { FOYER_SANS_ALLEGEMENT } from '../../test/foyer';
import { useFaits } from '../../state/store';
import { Synthese } from './Synthese';

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
});

const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);
const texte = (): string => (document.body.textContent ?? '').replace(/\s+/gu, ' ');

/** La partie repliable d'un titre : son en-tête et son détail. */
const partie = (titre: string): string => {
  const t = [...document.querySelectorAll('summary')].find((x) => x.textContent?.startsWith(titre));
  return (t?.closest('details')?.textContent ?? '').replace(/\s+/gu, ' ');
};
const onglet = (nom: string): void => { fireEvent.click(screen.getByRole('tab', { name: nom })); };

describe('« Ton activité », sur la démonstration au 10 juin', () => {
  beforeEach(() => { useFaits.setState({ faits: DEMO }); });

  it('n’affirme rien qu’elle ne sache : ni « à jour », ni exemple', () => {
    render(<Synthese />);
    expect(partie('Prochaine déclaration')).not.toMatch(/à jour/u);
    expect(texte()).not.toMatch(/exemple|illustration/u);
    fireEvent.click(screen.getByRole('button', { name: 'Cumulé' }));
    expect(texte()).toMatch(/la comparaison viendra en octobre 2026/u);
  });

  /* Un nom par notion (décisions 38 et 39) : après impôt en tête, avant impôt dessous. */
  it('nomme le bénéfice après impôt, puis avant, et le projeté du Pilote', () => {
    render(<Synthese />);
    onglet('Bénéfice');
    expect(screen.getByRole('heading', { name: 'Bénéfice après impôt, au 10 juin' })).toBeTruthy();
    expect(texte()).toMatch(/18 077 € ?18 577 € avant impôt · ≈ 34 000 € au 31 décembre/u);
  });

  /* Sans parts fiscales, le titre nomme l'avant-impôt, le seul chiffre affiché. */
  it('sans impôt calculable, le titre dit « avant impôt »', () => {
    useFaits.setState({ faits: { ...DEMO, entreprise: { ...DEMO.entreprise, versementLiberatoire: false }, partsFiscales: null } as Faits });
    render(<Synthese />);
    onglet('Bénéfice');
    expect(screen.getByRole('heading', { name: 'Bénéfice avant impôt, au 10 juin' })).toBeTruthy();
    expect(texte()).toMatch(/18 577 €/u);
  });

  /* Une seule colonne « résultat net » laissait deviner laquelle ; les permuter fait tomber ce test. */
  it('tabule le bénéfice avant impôt, puis après impôt et son par mois', () => {
    render(<Synthese />);
    const ligne = screen.getByRole('rowheader', { name: '2026 au 10 juin' }).closest('tr') as HTMLElement;
    const table = ligne.closest('table') as HTMLElement;
    expect([...table.querySelectorAll('thead th')].map((th) => th.textContent))
      .toEqual(['Période', 'CA encaissé HT', 'Bénéfice avant impôt', 'Bénéfice après impôt', 'Après impôt, par mois', 'Revenu imposable']);
    const cellules = [...ligne.children].map((td) => (td.textContent ?? '').replace(/\s+/gu, ' ').trim());
    expect(cellules.slice(1, 5)).toEqual(['22 720 €', '18 577 €', '18 077 €', '3 025 €']);
    expect(texte()).toMatch(/sur les seuls mois entiers \(janvier à mai pour 2026\)/u);
  });

  /* Le graphe se touche : au téléphone, les valeurs au-dessus des barres ne tiennent pas. */
  it('dit un mois touché, et le tait touché à nouveau', () => {
    render(<Synthese />);
    const barre = screen.getByRole('button', { name: /^mai 2026/u });
    fireEvent.click(barre);
    expect(texte()).toMatch(/Mai 2026 : [\d ]+ € encaissés/u);
    fireEvent.click(barre);
    expect(texte()).not.toMatch(/Mai 2026 :/u);
  });

  /* Compter ce que la page liée ne montre pas, c'est envoyer chercher une ligne qui n'y est pas. */
  it('ne compte parmi les dates à préciser que celles de l’année que montrent les Obligations', () => {
    const s = synthese(DEMO, new Date('2026-06-10T09:00:00Z'));
    expect(s.declarationsSansDate.every((o) => (o.declaration?.mois ?? '') <= '2026-12')).toBe(true);
    expect(s.declarationsSansDate.map((o) => o.id)).not.toContain('revenus-2027');
  });

  /*
   * Une étape dont le jour est inconnu n'a pas de rang dans un ordre de dates :
   * rangée à la fin de son mois, une TVA de 14 € passait devant l'URSSAF du
   * trimestre, et la page annonçait la petite somme.
   */
  it('choisit la prochaine déclaration parmi les étapes datées, et signale à part celle dont le jour manque', () => {
    const s = synthese(DEMO, new Date('2026-06-10T09:00:00Z'));
    expect(s.prochaineDeclaration?.declaration?.limite).toMatchObject({ statut: 'publie', valeur: '2026-07-31' });
    render(<Synthese />);
    const t = partie('Prochaine déclaration');
    expect(t).toMatch(/≈ 1 9\d\d €avant le 31 juillet/u);
    expect(t).toMatch(/Date à préciser : TVA sur un achat hors de France \(≈ 14 €\), et 1 autre/u);
    expect(screen.getByRole('link', { name: 'Ouvrir Obligations' }).getAttribute('href')).toBe('#/obligations');
  });

  /* Le même stock que le héros du Pilote : deux nombres auraient fait chercher lequel croire. */
  it('porte en trésorerie disponible le disponible du Pilote', async () => {
    const { etatPilote } = await import('../../state/selecteurs.pilote');
    const dispo = etatPilote(DEMO, DEMO.echeances, new Date('2026-06-10T09:00:00Z')).tresorerie.dispo;
    render(<Synthese />);
    expect(partie('Trésorerie disponible').replace(/\s/gu, '')).toContain(`${Math.round(dispo)}€`);
    expect(partie('Trésorerie disponible')).toMatch(/Tu peux te verser \d+(,\d+)? mois de ton besoin/u);
  });

  it('imprime par le navigateur, parties repliées ouvertes le temps du papier', () => {
    const imprimer = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render(<Synthese />);
    fireEvent.click(screen.getByRole('button', { name: 'Imprimer' }));
    expect(imprimer).toHaveBeenCalledOnce();
    const clients = [...document.querySelectorAll('details')][2] as HTMLDetailsElement;
    clients.open = false;
    window.dispatchEvent(new Event('beforeprint'));
    expect(clients.open).toBe(true);
    window.dispatchEvent(new Event('afterprint'));
    expect(clients.open).toBe(false);
  });
});

describe('« Ton activité » au barème', () => {
  /* L'impôt d'un mois est la part d'un impôt annuel : sans ◇, on lirait un fait là où l'application a réparti. */
  it('dit que l’impôt est estimé', () => {
    const bareme = {
      ...DEMO, entreprise: { ...DEMO.entreprise, versementLiberatoire: false, historiqueVl: [] },
      partsFiscales: 1, autresRevenusFoyer: euros(0), ...FOYER_SANS_ALLEGEMENT
    } as Faits;
    const s = synthese(bareme, new Date('2026-06-10T09:00:00Z'));
    expect(s.parMoisAnnee.statut !== 'refuse' && s.parMoisAnnee.valeur.auBareme).toBe(true);
    useFaits.setState({ faits: bareme });
    render(<Synthese />);
    expect(texte()).toMatch(/L’impôt est estimé au barème de chaque année/u);
  });
});

describe('« Ton activité » du jeu d’essai au 15 décembre', () => {
  beforeEach(async () => {
    const { chargerJeu } = await import('../../test/jeu-d-essai');
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0));
    useFaits.setState({ faits: chargerJeu() });
    render(<Synthese />);
  });

  /* Lot 78 : « ≈ 48 538 € » ici, « ≈ 48 500 € » au Pilote, pour le même calcul. */
  it('arrondit le bénéfice projeté à la centaine, comme le Pilote', () => {
    const ligne = screen.getByRole('row', { name: /estimée au 31 décembre/u });
    expect(ligne.textContent?.replace(/\s/gu, ' ')).toMatch(/≈ 59 800 €.*≈ 48 500 €/u);
  });

  /* Audit du 19/12 : « Seuil de TVA · 193 % ». Passé la franchise, la jauge pleine ne mesure plus rien. */
  it('dit depuis quand la TVA est due au lieu d’une jauge au-delà de 100 %', () => {
    expect(partie('Plafond micro')).toMatch(/87 %≈ 95 % au 31 décembre, sans dépassement/u);
    expect(partie('Plafond micro')).toMatch(/TVAdue depuis le 26 juin 2026/u);
    expect(partie('Plafond micro')).not.toMatch(/Franchise/u);
  });

  /* La carte d'avant disait « avant le 31 octobre » en décembre, comme si l'échéance était devant. */
  it('dit en retard une déclaration dont la date est passée', () => {
    expect(partie('Prochaine déclaration')).toMatch(/4 598 €en retard depuis le 31 octobre/u);
    expect(partie('Prochaine déclaration')).toMatch(/Déclarations1 en retard/u);
  });

  it('compte au carnet les jours du planning d’une mission sans fin', () => {
    expect(partie('Carnet de commandes')).toMatch(/57 190 €115 jours au planning, jusqu’en juin 2027/u);
  });
});

describe('la Synthèse d’un compte vide', () => {
  /* Le contrôle responsive charge l'écran vide : chaque partie s'y abstient, aucune ne tombe. */
  it('se rend sans activité, en disant ce qui manque plutôt qu’un zéro', () => {
    useFaits.setState({ faits: faitsVides() });
    render(<Synthese />);
    expect(screen.getByRole('heading', { level: 1, name: 'Synthèse' })).toBeTruthy();
    expect(texte()).toMatch(/Aucun encaissement cette année/u);
  });
});
