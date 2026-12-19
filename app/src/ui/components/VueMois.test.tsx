/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import type { Ajustements, Creneau } from '../../domain/calculs/planning';
import { type Faits, faitsVides } from '../../state/schema';
import { planningDuMois } from '../../state/selecteurs.activite';
import { VueMois } from './VueMois';

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
});

const D = (s: string) => dateISO(s);

/**
 * Le planning vient du SÉLECTEUR, pas d'un objet fabriqué à la main.
 *
 * Un fixture recopié laisserait le test vert si la règle de répartition des
 * créneaux changeait : il vérifierait le fixture, pas la chaîne. Ici le
 * composant reçoit exactement ce que l'écran lui donne.
 */
function planning(faits: Partial<Faits> = {}) {
  return planningDuMois({ ...faitsVides(), ...faits } as Faits, mois('2026-06'));
}

const missionDe = (o: {
  nom: string; couleur?: string; parJour: Record<string, number>;
  ajustements?: Ajustements;
}) => ({
  id: `mis-${o.nom}`, clientId: null, clientNom: o.nom, description: 'Mission',
  tjm: euros(500), debut: D('2026-01-01'), fin: null, statut: 'active' as const,
  entites: [{
    id: `co-${o.nom}`, nom: o.nom, couleur: o.couleur ?? '', adresse: '',
    contact: '', email: '', telephone: '',
    rythmes: [{
      du: D('2026-01-01'), au: D('2026-12-31'),
      parJour: o.parJour, tjm: euros(500)
    }],
    ajustements: o.ajustements ?? {}
  }]
});

const rendre = (
  faits: Partial<Faits> = {},
  onBasculer: (d: string, m: string, e: string, c: Creneau) => void = () => { /* ailleurs */ }
) => render(
  <VueMois
    planning={planning(faits)}
    libellePeriode="juin 2026"
    aujourdhui={D('2026-06-10')}
    onBasculer={onBasculer}
  />
);

/* ─────────────────────────────────────────────────────────────────────────
   La grille
   ───────────────────────────────────────────────────────────────────────── */

describe('la grille du mois', () => {
  /* « Au planning » (lot 75) : le mois en cours porte aussi ses jours à venir. */
  it('dit le total du mois « au planning », pas « travaillé »', () => {
    rendre();
    expect(screen.getByText('Au planning ce mois')).toBeTruthy();
    expect(screen.queryByText(/Travaillé ce mois/u)).toBeNull();
  });

  /**
   * Juin 2026 compte 30 jours, et chacun porte DEUX moitiés : 60 cases. Un mois
   * dessiné avec une case par jour ne saurait pas montrer une demi-journée —
   * c'est le défaut que le schéma 14 est venu corriger.
   */
  it('donne deux moitiés à chacun des trente jours de juin', () => {
    rendre();
    expect(screen.getAllByRole('button')).toHaveLength(60);
  });

  /**
   * LE DÉCALAGE DU 1ᵉʳ.
   *
   * Le 1ᵉʳ juin 2026 est un LUNDI : la grille commence sans case vide. Un
   * décalage calculé sur un dimanche à zéro ferait glisser le mois entier d'un
   * jour, et chaque journée tomberait sur le mauvais jour de semaine.
   */
  it('aligne le premier jour sur son jour de semaine', () => {
    const { container } = rendre();
    // Juin 2026 commence un lundi : aucune case hors mois avant lui.
    expect(container.querySelectorAll('[class*="horsMois"]')).toHaveLength(0);
  });

  it('décale le premier jour d’un mois qui ne commence pas un lundi', () => {
    // Juillet 2026 commence un MERCREDI : deux cases vides devant.
    const { container } = render(
      <VueMois
        planning={planningDuMois(faitsVides(), mois('2026-07'))}
        libellePeriode="juillet 2026"
        aujourdhui={D('2026-07-01')}
        onBasculer={() => { /* ailleurs */ }}
      />
    );
    expect(container.querySelectorAll('[class*="horsMois"]')).toHaveLength(2);
  });
});

/* ─────────────────────────────────────────────────────────────────────────
   Ce que chaque case dit
   ───────────────────────────────────────────────────────────────────────── */

describe('ce que chaque moitié porte', () => {
  /**
   * LES INITIALES SONT UNE ABRÉVIATION, LE NOM ACCESSIBLE EST LA DONNÉE.
   *
   * Une case de mois fait soixante pixels : « Brasserie Vent d'Ouest » y serait
   * tronqué à « Brass… », ce qui ne distingue plus deux clients. Un lecteur
   * d'écran, lui, n'a pas de contrainte de largeur — lui servir « BV » serait
   * lui servir moins que ce que l'œil reçoit.
   */
  it('abrège à l’écran et nomme en entier pour la lecture', () => {
    rendre({ missions: [missionDe({ nom: 'Brasserie Vent', parJour: { lun: 1 } })] });

    const case1 = screen.getByRole('button', { name: /^1 juin 2026, matin, Brasserie Vent/ });
    expect(case1.textContent).toContain('BV');
    expect(case1.textContent).not.toContain('Brasserie Vent d');
  });

  /** Un nom d'un seul mot donne ses deux premières lettres, jamais une seule :
      « K » solitaire serait ambigu dès le deuxième client en K. */
  it('prend deux lettres même sur un nom d’un seul mot', () => {
    rendre({ missions: [missionDe({ nom: 'Kessler', parJour: { lun: 1 } })] });
    expect(screen.getByRole('button', { name: /^1 juin 2026, matin, Kessler/ }).textContent)
      .toContain('KE');
  });

  /**
   * Une demi-journée d'APRÈS-MIDI remplit la seconde moitié et laisse la
   * première vide — le cas qu'aucune convention ne sait rendre.
   */
  it('place une demi-journée d’après-midi sur la bonne moitié', () => {
    rendre({
      missions: [missionDe({
        nom: 'Studio Démo',
        parJour: { lun: 1 },
        ajustements: { '2026-06-01': { quotite: 0.5, creneaux: ['apresMidi'] } }
      })]
    });

    expect(screen.getByRole('button', { name: /^1 juin 2026, matin, libre/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^1 juin 2026, après-midi, Studio Démo/ }))
      .toBeTruthy();
  });

  /**
   * LE LIEU EST UN FAIT. Sur un créneau seulement RÉPARTI — la position n'a pas
   * été saisie — il n'y en a pas, et en dessiner un serait l'inventer.
   */
  it('ne montre le lieu que sur une position saisie', () => {
    rendre({
      missions: [missionDe({
        nom: 'Sur Site',
        parJour: { lun: 1 },
        ajustements: {
          '2026-06-01': { quotite: 1, creneaux: ['matin', 'apresMidi'], lieu: 'sur_site' }
        }
      })]
    });

    const saisi = screen.getByRole('button', { name: /^1 juin 2026, matin, Sur Site/ });
    const reparti = screen.getByRole('button', { name: /^8 juin 2026, matin, Sur Site/ });
    expect(saisi.textContent).toContain('▤');
    expect(reparti.textContent).not.toContain('▤');
  });

  /**
   * LE CAS QUE LE PRÉCÉDENT NE COUVRE PAS : un lieu POSÉ, mais sans créneau.
   *
   * La journée porte bien un lieu ; sa position, elle, reste inconnue, et les
   * deux moitiés sont réparties par convention. Dessiner le pictogramme sur la
   * matinée affirmerait qu'elle s'est passée à domicile — ce que personne n'a
   * saisi. Sans ce test, retirer la garde ne faisait rien échouer.
   */
  it('ne montre pas le lieu d’une journée dont la position est inconnue', () => {
    rendre({
      missions: [missionDe({
        nom: 'Sans Position',
        parJour: { lun: 1 },
        ajustements: { '2026-06-01': { quotite: 1, lieu: 'sur_site' } }
      })]
    });

    expect(screen.getByRole('button', { name: /^1 juin 2026, matin, Sans Position/ }).textContent)
      .not.toContain('▤');
  });

  /** Le congé porte sa lettre, et la légende la donne — sans elle, « C » n'est
      qu'un caractère de plus dans une case. */
  it('marque les congés d’un C', () => {
    rendre({ conges: [{ date: D('2026-06-02'), quotite: 1 }] });
    expect(screen.getByRole('button', { name: /^2 juin 2026, matin, congé/ }).textContent)
      .toContain('C');
  });

  /**
   * LA CASE MENTAIT DEUX FOIS SUR UN CRÉNEAU PARTAGÉ.
   *
   * Elle prenait le fond ET les initiales du seul PREMIER occupant : un
   * créneau à deux clients se lisait — couleur et lettres — comme n'en
   * portant qu'un seul, alors que le CRA du mois compte les deux. Sans ce
   * test, retirer la correction ne faisait rien échouer alors qu'un client
   * disparaissait de la grille.
   */
  it('ne réduit pas un créneau à deux occupants à la couleur et aux initiales du premier', () => {
    rendre({
      missions: [
        missionDe({ nom: 'Studio Lumen', couleur: '#22c55e', parJour: { lun: 1 } }),
        missionDe({ nom: 'Atelier Novak', couleur: '#3b82f6', parJour: { lun: 1 } })
      ]
    });

    const matin = screen.getByRole('button', { name: /^1 juin 2026, matin, Studio Lumen et/ });
    expect(matin.textContent).toContain('SL');
    expect(matin.textContent).toContain('AN');
    expect(matin.style.background).toContain('#22c55e');
    expect(matin.style.background).toContain('#3b82f6');
  });

  /**
   * LA TEINTE BRUTE DU CLIENT NE SUFFIT PAS COMME COULEUR DE TEXTE.
   *
   * Posée telle quelle, elle se lit bien sur le fond sombre du thème nuit
   * mais devient quasi invisible sur le fond pastel du thème clair — un
   * contrôle visuel l'a relevé : « SL » vert sur vert pâle. Le texte doit se
   * mélanger vers `--text`, le jeton qui va dans le sens INVERSE de celui de
   * la bande (mélangée vers `--panel`) : foncé sur fond clair, clair sur
   * fond sombre, sans qu'aucune couleur de client ne soit écrite en dur. Sans
   * ce test, remettre `color: premier.couleur` ne ferait rien échouer.
   */
  it('mélange les initiales colorées avec le texte du thème plutôt que de poser la teinte brute', () => {
    rendre({ missions: [missionDe({ nom: 'Studio Lumen', couleur: '#22c55e', parJour: { lun: 1 } })] });

    const matin = screen.getByRole('button', { name: /^1 juin 2026, matin, Studio Lumen/ });
    expect(matin.style.color).toBe('color-mix(in srgb, #22c55e 45%, var(--text))');
  });

  /**
   * LE DOSAGE DU FOND SUIT CELUI DU DESSIN, PAS CELUI DE LA TEINTE SAISIE.
   *
   * Le dessin teinte ses cases à 20 % d'opacité quelle que soit la couleur
   * posée dessous. Une teinte saisie par l'utilisateur peut être bien plus
   * vive que celles du dessin ; un dosage trop généreux (30 % avant cette
   * correction) laisse alors ressortir toute cette vivacité au lieu de
   * l'atténuer — c'est ce qu'un contrôle visuel a relevé en thème sombre :
   * bleu et violet francs là où le dessin les montre assourdis.
   */
  it('assourdit la teinte du client au même dosage que le dessin', () => {
    rendre({ missions: [missionDe({ nom: 'Studio Lumen', couleur: '#22c55e', parJour: { lun: 1 } })] });

    const matin = screen.getByRole('button', { name: /^1 juin 2026, matin, Studio Lumen/ });
    expect(matin.style.background).toContain('color-mix(in srgb, #22c55e 20%, var(--panel))');
  });
});

/* ─────────────────────────────────────────────────────────────────────────
   La légende, et le clic
   ───────────────────────────────────────────────────────────────────────── */

describe('la légende du mois', () => {
  it('donne la clé des initiales employées sur la grille', () => {
    rendre({ missions: [missionDe({ nom: 'Studio Démo', parJour: { lun: 1 } })] });

    const legende = screen.getByRole('list');
    expect(within(legende).getByText('SD')).toBeTruthy();
    expect(within(legende).getByText('Studio Démo')).toBeTruthy();
    expect(within(legende).getByText('Congé')).toBeTruthy();
  });

  // Les clients absents du mois n'y figurent pas : chercher une couleur qui
  // n'est nulle part sur la grille est une perte de temps garantie.
  it('ne nomme que les clients présents ce mois-ci', () => {
    rendre({
      missions: [
        missionDe({ nom: 'Présent', parJour: { lun: 1 } }),
        missionDe({ nom: 'Absent', parJour: {} })
      ]
    });

    const legende = screen.getByRole('list');
    expect(within(legende).getByText('Présent')).toBeTruthy();
    expect(within(legende).queryByText('Absent')).toBeNull();
  });
});

describe('le clic sur une moitié du mois', () => {
  /**
   * LE MÊME GESTE QUE LA SEMAINE.
   *
   * Deux onglets du même écran, à un clic l'un de l'autre : un clic qui
   * basculerait la journée entière ici et la moitié là-bas serait un piège.
   */
  it('remonte la date, la ligne et la moitié visée', async () => {
    const appels: unknown[][] = [];
    rendre(
      { missions: [missionDe({ nom: 'Studio Démo', parJour: { lun: 1 } })] },
      (...args) => appels.push(args)
    );

    await userEvent.setup()
      .click(screen.getByRole('button', { name: /^1 juin 2026, après-midi/ }));

    expect(appels).toHaveLength(1);
    expect(appels[0]?.[0]).toBe('2026-06-01');
    expect(appels[0]?.[3]).toBe('apresMidi');
  });

  /**
   * Un week-end reste cliquable : les astreintes et les rendus de nuit
   * existent, et un plan de charge qui les refuse fait perdre de l'argent.
   */
  it('laisse déclarer une moitié de week-end', async () => {
    const appels: unknown[][] = [];
    rendre({}, (...args) => appels.push(args));

    // Samedi 6 juin 2026.
    await userEvent.setup()
      .click(screen.getByRole('button', { name: /^6 juin 2026, matin/ }));

    expect(appels).toHaveLength(1);
  });
});

/* ─────────────────────────────────────────────────────────────────────────
   Le compte, et son accord avec la semaine
   ───────────────────────────────────────────────────────────────────────── */

describe('le compte du mois', () => {
  /**
   * Juin 2026 : 22 jours de semaine, aucun férié. Le même décompte que le plan
   * de charge, et par la même fonction du domaine — deux comptes de « jours
   * ouvrés » sur un même écran finissent par ne pas tomber d'accord.
   */
  it('annonce les jours ouvrés du mois', () => {
    rendre();
    // « j ouvrés », comme le dessin — voir la correction d'ergonomie sur
    // l'abréviation, dans VueMois.tsx.
    expect(screen.getByText(/22 j ouvrés/)).toBeTruthy();
  });

  /**
   * LE MOIS AVAIT DISPARU DU SOUS-TITRE.
   *
   * La référence dit « Juin 2026 · couleur = client · 22 j ouvrés » ; le
   * libellé était déjà reçu par le composant, mais ne servait qu'au nom
   * accessible du groupe — invisible à l'écran. Sans le mois en tête, savoir
   * de quand parlent ces « 22 j ouvrés » oblige à remonter à l'en-tête,
   * deux niveaux plus haut.
   */
  it('annonce le mois affiché en tête du sous-titre', () => {
    rendre();
    // Le libellé et le compte sont dans des éléments distincts du même
    // paragraphe : c'est le paragraphe entier qui doit commencer par le mois.
    const sousTitre = screen.getByText(/j ouvrés/).closest('p');
    expect(sousTitre?.textContent?.startsWith('juin 2026')).toBe(true);
  });

  it('nomme les congés à part, sans les retirer des ouvrés', () => {
    rendre({ conges: [{ date: D('2026-06-02'), quotite: 1 }] });
    const resume = screen.getByText(/j ouvrés/);
    expect(resume.textContent).toMatch(/22 j ouvrés/);
    expect(resume.textContent).toMatch(/dont 1 de congé/);
  });

  it('totalise ce qui a été travaillé', () => {
    rendre({ missions: [missionDe({ nom: 'Studio Démo', parJour: { lun: 1 } })] });
    // Juin 2026 compte cinq lundis : 1, 8, 15, 22, 29.
    expect(screen.getByText('5 j')).toBeTruthy();
  });
});

/* ─────────────────────────────────────────────────────────────────────────
   Les jours fériés
   ───────────────────────────────────────────────────────────────────────── */

describe('les jours fériés du mois', () => {
  const mai = () => render(
    <VueMois
      planning={planningDuMois(faitsVides(), mois('2026-05'))}
      libellePeriode="mai 2026"
      aujourdhui={D('2026-05-12')}
      onBasculer={() => { /* ailleurs */ }}
    />
  );

  /**
   * UN FÉRIÉ SE NOMME, IL NE SE DEVINE PAS.
   *
   * La case n'avait qu'une bordure en pointillé, la même qu'un samedi : on ne
   * savait pas pourquoi le rythme avait laissé ce lundi vide, et rien ne
   * distinguait Pentecôte d'un oubli de saisie. La forme courte va dans la case
   * (« Pentecôte »), la forme entière dans le nom accessible de chaque moitié
   * et dans la légende — la seule que lit le téléphone.
   */
  it('nomme le férié dans sa case, et en entier pour qui ne la voit pas', () => {
    mai();
    expect(screen.getByText('Pentecôte')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^25 mai 2026, matin, jour férié : Lundi de Pentecôte$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^25 mai 2026, après-midi, jour férié : Lundi de Pentecôte$/ })).toBeTruthy();
  });

  it('donne dans la légende le nom entier de chaque férié du mois', () => {
    mai();
    const legende = screen.getByText('Congé').closest('ul') as HTMLElement;
    for (const nom of ['Fête du Travail', 'Victoire 1945', 'Ascension', 'Lundi de Pentecôte']) {
      expect(within(legende).getByText(nom)).toBeTruthy();
    }
  });

  /**
   * Un mois sans férié n'a ni case teintée ni entrée de légende : « férié »
   * affiché en juin se lirait comme une erreur du calendrier.
   */
  it('ne parle pas de férié un mois qui n’en a pas', () => {
    rendre();
    expect(screen.queryByText('férié')).toBeNull();
  });
});
