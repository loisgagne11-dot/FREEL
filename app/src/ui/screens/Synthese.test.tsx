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

describe('la Synthèse, sur la démonstration au 10 juin', () => {
  beforeEach(() => { useFaits.setState({ faits: DEMO }); });

  /* La règle vise le crédit immobilier du foyer, avant impôt : sa phrase ne se paraphrase pas. */
  it('écrit la règle du HCSF mot pour mot, avec son repère marqué estimé', () => {
    render(<Synthese />);
    expect(texte()).toContain(
      'Repère pour un crédit immobilier personnel : 35 % des revenus nets avant impôt du foyer, toutes mensualités et assurance comprises (HCSF). La banque retient tes avis d’imposition.'
    );
    expect(texte()).toMatch(/Mensualité au plus, repère 35 % ◇ Estimé/u);
  });

  /*
   * « Tes attestations les confirment » affirmait ce que l'application ne
   * vérifie pas ; « à jour ✓ » se tait quand un dossier s'abstient — la
   * démonstration a une CA3 dont le jour de dépôt dépend du nom, non saisi.
   */
  it('n’affirme rien qu’elle ne sache : ni attestations, ni « à jour », ni « + 12 % » d’exemple', () => {
    render(<Synthese />);
    expect(texte()).not.toMatch(/attestations/u);
    expect(texte()).not.toMatch(/à jour ✓/u);
    expect(texte()).not.toMatch(/exemple|illustration/u);
    expect(texte()).toMatch(/la comparaison viendra en octobre 2026/u);
  });

  /*
   * Un nom par notion (lot 70, P2 ; décisions 38 et 39) : la carte dit le
   * bénéfice après impôt, puis avant impôt sur le revenu, comme « Ton année » ;
   * et ce que tu peux te verser se compte en mois de ton besoin, sa base dite.
   */
  it('nomme le bénéfice comme le Pilote, après puis avant impôt, et dit la base des mois de besoin', () => {
    render(<Synthese />);
    const carte = screen.getByRole('heading', { name: 'Bénéfice après impôt' }).closest('section') as HTMLElement;
    expect((carte.textContent ?? '').replace(/\s+/gu, ' ')).toMatch(/Bénéfice après impôt ?18 077 € ?sur les mois entiers.*Avant impôt sur le revenu : 18 577 €/u);
    expect((carte.textContent ?? '').replace(/\s+/gu, ' ')).toMatch(/≈ 34 000 € après impôt projetés au 31\/12/u);
    expect(texte()).not.toMatch(/Il te reste|De quoi tenir|Résultat net/u);
    expect(texte()).toMatch(/Tu peux te verser\s*\d+(,\d+)? mois de ton besoin/u);
  });

  /* Sans parts fiscales, le titre nomme l'avant-impôt, le seul chiffre affiché. */
  it('sans impôt calculable, la carte s’intitule « Bénéfice avant impôt »', () => {
    useFaits.setState({ faits: { ...DEMO, entreprise: { ...DEMO.entreprise, versementLiberatoire: false }, partsFiscales: null } as Faits });
    render(<Synthese />);
    const carte = screen.getByRole('heading', { name: 'Bénéfice avant impôt' }).closest('section') as HTMLElement;
    expect((carte.textContent ?? '').replace(/\s+/gu, ' ')).toMatch(/Bénéfice avant impôt ?18 577 €/u);
    expect(screen.queryByRole('heading', { name: 'Bénéfice après impôt' })).toBeNull();
    expect(carte.textContent ?? '').not.toMatch(/Avant impôt sur le revenu/u);
  });

  /*
   * Décision 38 : le tableau des années porte les deux bénéfices, l'avant-impôt
   * d'abord ; le « par mois » est celui de l'après-impôt. Une seule colonne
   * « résultat net » laissait deviner lequel ; les permuter fait tomber ce test.
   */
  it('tabule le bénéfice avant impôt, puis après impôt et son par mois', () => {
    render(<Synthese />);
    const ligne = screen.getByRole('rowheader', { name: '2026 — réel, janvier à mai' }).closest('tr') as HTMLElement;
    const table = ligne.closest('table') as HTMLElement;
    expect([...table.querySelectorAll('thead th')].map((th) => th.textContent))
      .toEqual(['Période', 'Mois', 'CA HT', 'Bénéfice avant impôt', 'Après impôt', 'Par mois']);
    const cellules = [...ligne.children].map((td) => (td.textContent ?? '').replace(/\s+/gu, ' ').trim());
    expect(cellules[4]).toBe('15 125 €');
    expect(cellules[5]).toBe('3 025 €');
    expect(Number(cellules[3]?.replace(/\D/gu, ''))).toBeGreaterThan(15_125);
  });

  /* Le « par mois » de la carte et du tableau est celui des mois entiers : janvier à mai. */
  it('dit le résultat par mois sur cinq mois entiers, et nomme ces mois', () => {
    render(<Synthese />);
    expect(texte()).toMatch(/sur les mois entiers, janvier à mai : 15 125 € après impôt, soit 3 025 € par mois sur 5 mois/u);
    expect(screen.getByRole('rowheader', { name: '2026 — réel, janvier à mai' })).toBeTruthy();
  });

  /*
   * Une étape dont le jour de dépôt est inconnu n'a pas de rang dans un ordre
   * de dates. Rangée à la fin de son mois, la CA3 d'un achat hors de France
   * (≈ 14 €, juin) passait devant l'URSSAF du trimestre (≈ 1 970 €, 31 juillet) :
   * la carte annonçait la petite somme et taisait celle qui pèse.
   */
  /*
   * « Date à préciser : …, et 2 autres » renvoyait aux Obligations de 2026,
   * qui n'en montraient que deux : la troisième était la déclaration des
   * revenus de 2027, dont le jour n'est pas publié. Compter ce que la page
   * liée ne montre pas, c'est envoyer chercher une ligne qui n'y est pas.
   */
  it('ne compte parmi les dates à préciser que celles de l’année que montrent les Obligations', () => {
    const s = synthese(DEMO, new Date('2026-06-10T09:00:00Z'));
    expect(s.declarationsSansDate.every((o) => (o.declaration?.mois ?? '') <= '2026-12')).toBe(true);
    expect(s.declarationsSansDate.map((o) => o.id)).not.toContain('revenus-2027');
  });

  it('choisit la prochaine déclaration parmi les étapes datées, et signale à part celle dont le jour manque', () => {
    const s = synthese(DEMO, new Date('2026-06-10T09:00:00Z'));
    const p = s.prochaineDeclaration;
    expect(p?.dossier).toBe('urssaf');
    expect(p?.declaration?.limite).toMatchObject({ statut: 'publie', valeur: '2026-07-31' });
    expect(s.declarationsSansDate.map((o) => o.id)).toEqual(['ca3-2026-05', 'ca3-2026-06']);
    render(<Synthese />);
    const carte = screen.getByRole('heading', { name: 'Prochaine déclaration' }).closest('section') as HTMLElement;
    const t = (carte.textContent ?? '').replace(/\s+/gu, ' ');
    expect(t).toMatch(/≈ 1 9\d\d €/u);
    expect(t).toMatch(/Date à préciser : TVA sur un achat hors de France \(≈ 14 €\), et 1 autre · Obligations/u);
  });

  /*
   * Le même stock, le même nom que le héros du Pilote : « Disponible
   * aujourd'hui » lui collait un second nom, et le banquier comme
   * l'utilisateur auraient cherché deux nombres.
   */
  it('nomme « Disponible » le disponible du héros du Pilote, au même montant', async () => {
    const { etatPilote } = await import('../../state/selecteurs.pilote');
    const dispo = etatPilote(DEMO, DEMO.echeances, new Date('2026-06-10T09:00:00Z')).tresorerie.dispo;
    expect(synthese(DEMO, new Date('2026-06-10T09:00:00Z')).disponible).toBe(dispo);
    render(<Synthese />);
    const carte = screen.getByRole('heading', { name: 'Ta solidité' }).closest('section') as HTMLElement;
    expect(carte.textContent).not.toMatch(/Disponible aujourd/u);
    const ligne = [...carte.querySelectorAll('div')].find((d) => d.firstElementChild?.textContent === 'Disponible');
    expect(ligne?.textContent?.replace(/\s/gu, '')).toBe(`Disponible${dispo.toLocaleString('fr-FR', { maximumFractionDigits: 0 }).replace(/\s/gu, '')}€`);
  });

  /* Imprimer passe par le navigateur, qui sait aussi enregistrer en PDF : rien d'externe. */
  it('imprime par le navigateur', () => {
    const imprimer = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render(<Synthese />);
    fireEvent.click(screen.getByRole('button', { name: 'Imprimer ou enregistrer en PDF' }));
    expect(imprimer).toHaveBeenCalledOnce();
  });
});

describe('la Synthèse au barème', () => {
  /*
   * Au barème, l'impôt d'un mois est la part d'un impôt annuel (le taux de
   * l'année × l'encaissé) : une répartition. Le résultat ramené au mois porte ◇
   * même quand le statut est `publie` — sinon le banquier lit un fait là où
   * l'application a réparti.
   */
  it('marque ◇ le résultat par mois quand l’impôt est au barème', () => {
    const bareme = {
      ...DEMO,
      entreprise: { ...DEMO.entreprise, versementLiberatoire: false, historiqueVl: [] },
      partsFiscales: 1,
      autresRevenusFoyer: euros(0),
      ...FOYER_SANS_ALLEGEMENT
    } as Faits;
    const s = synthese(bareme, new Date('2026-06-10T09:00:00Z'));
    expect(s.parMoisAnnee.statut !== 'refuse' && s.parMoisAnnee.valeur.auBareme).toBe(true);
    useFaits.setState({ faits: bareme });
    render(<Synthese />);
    expect(texte()).toMatch(/par mois sur 5 mois ◇ Estimé/u);
  });
});

describe('la Synthèse du jeu d’essai au 15 décembre', () => {
  /*
   * Le mois en cours peut être négatif : ses charges courent avant ses
   * encaissements. La carte affichait 44 324 € « dont janvier à novembre :
   * 44 538 € » — une partie plus grande que son tout (lot 72).
   */
  it('ne présente pas les mois entiers comme une partie du total', async () => {
    const { chargerJeu } = await import('../../test/jeu-d-essai');
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0));
    useFaits.setState({ faits: chargerJeu() });
    render(<Synthese />);
    expect(texte()).not.toMatch(/dont janvier/u);
    // Décision 39 : le bénéfice après impôt en tête, l'avant-impôt dessous, puis les mois entiers après impôt.
    expect(texte()).toMatch(/44 324 €\s*sur les mois entiers, janvier à novembre : 44 538 € après impôt, soit 4 049 € par mois sur 11 mois.*Avant impôt sur le revenu : 54 589 €/u);
  });

  /* Lot 78 : le projeté du tableau s'arrondit comme au Pilote et dans
     l'Analyse — « ≈ 48 538 € » ici, « ≈ 48 500 € » là, pour le même calcul. */
  it('arrondit le bénéfice projeté à la centaine, comme le Pilote', async () => {
    const { chargerJeu } = await import('../../test/jeu-d-essai');
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0));
    useFaits.setState({ faits: chargerJeu() });
    render(<Synthese />);
    const ligne = screen.getByRole('row', { name: /projeté au 31\/12/u });
    expect(ligne.textContent?.replace(/\s/gu, ' ')).toMatch(/≈ 59 800 €.*≈ 48 500 €/u);
  });

  /* Audit du 19/12 : « Seuil de TVA · 193 % ». Passé la franchise, la jauge
     pleine ne mesure plus rien ; la carte dit depuis quand la TVA est due. */
  it('dit depuis quand la TVA est due au lieu d’une jauge au-delà de 100 %', async () => {
    const { chargerJeu } = await import('../../test/jeu-d-essai');
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0));
    useFaits.setState({ faits: chargerJeu() });
    render(<Synthese />);
    const carte = screen.getByRole('heading', { name: 'Ta solidité' }).closest('section') as HTMLElement;
    expect(carte.textContent).toMatch(/TVAdue depuis le 26 juin 2026/u);
    expect(carte.textContent).not.toMatch(/Seuil de TVA/u);
    expect(carte.textContent).toMatch(/Plafond micro · \d+\s%/u);
  });
});

describe('la Synthèse d’un compte vide', () => {
  /* Le contrôle responsive charge l'écran vide : chaque carte s'y abstient, aucune ne tombe. */
  it('se rend sans activité, en disant ce qui manque plutôt qu’un zéro', () => {
    useFaits.setState({ faits: faitsVides() });
    render(<Synthese />);
    expect(screen.getByRole('heading', { level: 1, name: 'Synthèse 2026' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Sur deux ans — ce que ton activité te dégage' })).toBeTruthy();
    expect(texte()).toMatch(/Aucun encaissement cette année/u);
  });
});
