/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { dateISO, euros, mois } from '../../domain/types';
import type { Ajustements } from '../../domain/calculs/planning';
import { type Faits, faitsVides } from '../../state/schema';
import { planningDuMois } from '../../state/selecteurs.activite';
import { lireLePlanning } from './planning.lecture';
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
const complets = (f: Partial<Faits>): Faits => ({ ...faitsVides(), ...f }) as Faits;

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
  o: { mois?: string; choisis?: string[]; aTrancher?: string[]; etroit?: boolean } = {}
) => render(
  <VueMois
    planning={planningDuMois(complets(faits), mois(o.mois ?? '2026-06'))}
    libellePeriode="juin 2026"
    aujourdhui={D('2026-06-10')}
    lecture={lireLePlanning(complets(faits))}
    choisis={new Set(o.choisis ?? [])}
    aTrancher={new Set(o.aTrancher ?? [])}
    etroit={o.etroit ?? false}
  />
);

const jour = (nom: RegExp): HTMLElement => screen.getByRole('button', { name: nom });
const semaines = (c: HTMLElement): HTMLElement[] => [...c.querySelectorAll<HTMLElement>('[class*="semaine"]')];
/** Les barres peintes d'une semaine : début et largeur, en demi-journées. */
const barres = (s: HTMLElement | undefined) =>
  [...(s?.querySelectorAll<HTMLElement>('[class*="barre_"]') ?? [])].map((b) => ({
    texte: b.textContent,
    debut: Math.round(Number(/([\d.]+)%/u.exec(b.style.left)?.[1]) * 0.14),
    demis: Math.round(Number(/([\d.]+)%/u.exec(b.style.width)?.[1]) * 0.14),
    rang: b.style.getPropertyValue('--rang')
  }));
const TOUS_LES_JOURS = { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 };

describe('la grille du mois', () => {
  /** On choisit un JOUR : deux boutons par case doublaient les arrêts de clavier. */
  it('donne un seul bouton à chacun des trente jours de juin', () => {
    rendre();
    expect(screen.getAllByRole('button')).toHaveLength(30);
  });

  /**
   * LE DÉCALAGE DU 1ᵉʳ. Juin 2026 commence un lundi, juillet un mercredi. Un
   * décalage calculé sur un dimanche à zéro ferait glisser le mois d'un jour.
   */
  it('aligne le premier jour sur son jour de semaine', () => {
    const vides = (c: HTMLElement) =>
      [...(semaines(c)[0]?.children ?? [])].findIndex((e) => e.tagName === 'BUTTON');
    expect(vides(rendre().container)).toBe(0);
    cleanup();
    expect(vides(rendre({}, { mois: '2026-07' }).container)).toBe(2);
  });

  it('écrit le total de chaque semaine, et rien quand elle est vide', () => {
    const { container } = rendre({
      missions: [missionDe({ nom: 'Studio Démo', parJour: { lun: 1, mar: 0.5 }, ajustements: { '2026-06-15': { quotite: 0 }, '2026-06-16': { quotite: 0 } } })]
    });
    const totaux = semaines(container).map((s) => s.querySelector('[class*="total"]')?.textContent.replace(/\s/gu, ' '));
    expect(totaux).toEqual(['1,5 j', '1,5 j', '', '1,5 j', '1,5 j']);
  });

  it('dit quels jours sont choisis', () => {
    rendre({}, { choisis: ['2026-06-03'] });
    expect(jour(/^mercredi 3 juin/u).getAttribute('aria-pressed')).toBe('true');
    expect(jour(/^jeudi 4 juin/u).getAttribute('aria-pressed')).toBe('false');
  });
});

describe('les barres', () => {
  /** Le nom d'un client répété sur dix demi-journées noyait la semaine. */
  it('réunit une semaine chez un même client en une seule barre, nommée une fois', () => {
    const { container } = rendre({ missions: [missionDe({ nom: 'Studio Démo', parJour: TOUS_LES_JOURS })] });
    expect(barres(semaines(container)[0])).toEqual([{ texte: 'Studio Démo', debut: 0, demis: 10, rang: '0' }]);
  });

  /** Le 10 juin est aujourd'hui : ce qui suit est prévu, pas travaillé. */
  it('coupe la barre entre ce qui est fait et ce qui vient', () => {
    const { container } = rendre({ missions: [missionDe({ nom: 'Studio Démo', parJour: TOUS_LES_JOURS })] });
    const semaine = semaines(container)[1];
    expect(barres(semaine).map((b) => [b.debut, b.demis])).toEqual([[0, 6], [6, 4]]);
    const [fait, prevu] = [...(semaine?.querySelectorAll<HTMLElement>('[class*="barre_"]') ?? [])];
    expect(prevu?.style.background).not.toBe(fait?.style.background);
  });

  /**
   * La question de Loïs le 22/12 : deux missions la même semaine, et le matin
   * et l'après-midi d'une même journée. Une ligne chacune, chacune de son côté.
   */
  it('donne une ligne à chaque mission, le matin à gauche et l’après-midi à droite', () => {
    const { container } = rendre({
      missions: [
        missionDe({ nom: 'Client Un', parJour: { lun: 1, mar: 0.5 }, ajustements: { '2026-06-02': { quotite: 0.5, creneaux: ['matin'] } } }),
        missionDe({ nom: 'Client Deux', parJour: { mar: 0.5 }, ajustements: { '2026-06-02': { quotite: 0.5, creneaux: ['apresMidi'] } } })
      ]
    });
    const semaine = semaines(container)[0];
    expect(semaine?.style.getPropertyValue('--voies')).toBe('2');
    expect(barres(semaine).map(({ debut, demis, rang }) => [debut, demis, rang])).toEqual([[0, 3, '0'], [3, 1, '1']]);
    expect(jour(/^mardi 2 juin/u).getAttribute('aria-label'))
      .toBe('mardi 2 juin, matin Client Un, lieu à préciser, après-midi Client Deux, lieu à préciser');
  });

  /** Un créneau partagé garde ses DEUX clients : n'en montrer qu'un ferait
      disparaître du travail que le compte rendu, lui, compte. */
  it('montre les deux clients d’une même matinée, et dit que la journée déborde', () => {
    const { container } = rendre({
      missions: [missionDe({ nom: 'Client Un', parJour: { lun: 1 } }), missionDe({ nom: 'Client Deux', parJour: { lun: 1 } })]
    });
    expect(barres(semaines(container)[0])).toHaveLength(2);
    expect(jour(/^lundi 1ᵉʳ juin, Client Un.*et Client Deux.*plus d’une journée posée/u).textContent).toMatch(/2.j posés/u);
  });

  it('ne réclame un lieu que d’un jour fait', () => {
    rendre({ missions: [missionDe({ nom: 'Studio Démo', parJour: { lun: 1 } })] });
    expect(jour(/^lundi 8 juin, Studio Démo, lieu à préciser$/u)).toBeTruthy();
    expect(jour(/^lundi 15 juin, Studio Démo, prévu$/u)).toBeTruthy();
  });

  it('nomme le lieu saisi', () => {
    rendre({
      missions: [missionDe({ nom: 'Studio Démo', parJour: { lun: 1 }, ajustements: { '2026-06-01': { quotite: 1, lieu: 'sur_site' } } })]
    });
    expect(jour(/^lundi 1ᵉʳ juin, Studio Démo, sur site$/u)).toBeTruthy();
  });
});

describe('congés et jours chômés', () => {
  /** Le congé n'a pas de côté : il prend la moitié que le travail laisse. */
  it('range une demi-journée de congé du côté libre', () => {
    const { container } = rendre({
      conges: [{ date: D('2026-06-02'), quotite: 0.5 }],
      missions: [missionDe({ nom: 'Studio Démo', parJour: { mar: 0.5 }, ajustements: { '2026-06-02': { quotite: 0.5, creneaux: ['apresMidi'] } } })]
    });
    expect(jour(/^mardi 2 juin, matin congé, après-midi Studio Démo/u)).toBeTruthy();
    expect(barres(semaines(container)[0]).map((b) => [b.debut, b.demis])).toEqual([[2, 1], [3, 1]]);
  });

  it('signale le jour posé en congé et travaillé', () => {
    rendre({}, { aTrancher: ['2026-06-03'] });
    expect(jour(/^mercredi 3 juin, libre, à trancher$/u).textContent).toContain('à trancher');
  });

  /** Un rythme qui laisse un vendredi vide sans dire pourquoi se lit comme une panne. */
  it('nomme le férié dans sa case, et en entier dans son nom', () => {
    rendre({}, { mois: '2026-05' });
    const premierMai = jour(/^vendredi 1ᵉʳ mai, jour férié : /u);
    expect(premierMai.textContent.length).toBeGreaterThan(1);
    expect(premierMai.getAttribute('aria-label')).not.toContain('libre');
  });

  it('laisse choisir un samedi : astreintes et rendus de nuit existent', () => {
    rendre();
    expect(jour(/^samedi 6 juin, week-end$/u).getAttribute('data-date')).toBe('2026-06-06');
  });
});
