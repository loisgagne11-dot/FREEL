/** @vitest-environment jsdom */

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { dateISO } from '../../domain/types';
import { CRENEAUX, creneauxOccupes } from '../../domain/calculs/planning';
import type { Creneau, Lieu } from '../../domain/calculs/planning';
import type { JourDeLaSemaine, PlanningSemaine } from '../../state/selecteurs.activite';
import { faitsVides } from '../../state/schema';
import { lireLePlanning } from './planning.lecture';
import { VueSemaine } from './VueSemaine';

afterEach(cleanup);

/** Une ligne d'occupation, telle que le sélecteur la rend. */
const ligne = (o: {
  nom?: string; description?: string; couleur?: string;
  retenu?: number; ajuste?: boolean; lieu?: Lieu | null;
  creneaux?: readonly Creneau[] | null;
} = {}) => ({
  missionId: 'mis-1',
  entiteId: `co-${o.nom ?? 'A'}`,
  libelle: o.description ?? 'Mission',
  nom: o.nom ?? 'Studio Démo',
  description: o.description ?? 'Design system',
  couleur: o.couleur ?? '',
  prevu: 1,
  retenu: o.retenu ?? 1,
  ajuste: o.ajuste ?? false,
  lieu: o.lieu ?? null,
  positions: o.creneaux ?? null
});

/**
 * Un jour, avec ses créneaux dérivés comme le sélecteur les dérive.
 *
 * Le fabricant emploie `creneauxOccupes` — la MÊME fonction que le sélecteur.
 * Le recopier à la main ferait un test qui vérifie le fabricant plutôt que le
 * composant, et qui resterait vert si la règle de répartition changeait.
 */
const jour = (
  date: string,
  o: Partial<{
    ferie: boolean; weekEnd: boolean; conge: number;
    nomDuFerie: JourDeLaSemaine['nomDuFerie'];
    lignes: readonly ReturnType<typeof ligne>[];
  }> = {}
): JourDeLaSemaine => {
  const lignes = o.lignes ?? [];
  return {
    date: dateISO(date),
    ferie: o.ferie ?? o.nomDuFerie !== undefined,
    nomDuFerie: o.nomDuFerie ?? null,
    weekEnd: o.weekEnd ?? false,
    conge: o.conge ?? 0,
    prevu: lignes.reduce((s, l) => s + l.prevu, 0),
    retenu: lignes.reduce((s, l) => s + l.retenu, 0),
    parMission: lignes.map(({ positions: _p, ...l }) => l),
    creneaux: CRENEAUX.map((creneau) => ({
      creneau,
      occupants: lignes.flatMap((l) => {
        const occupe = creneauxOccupes(l.retenu, l.positions).find((c) => c.creneau === creneau);
        if (occupe === undefined) return [];
        const { positions: _p, ...reste } = l;
        return [{ ...reste, sur: occupe.sur }];
      })
    }))
  };
};

/** Une semaine ordinaire : lundi 6 au dimanche 12 juillet 2026. */
function semaine(modifications: Partial<Record<string, JourDeLaSemaine>> = {}) {
  const base = [
    jour('2026-07-06'), jour('2026-07-07'), jour('2026-07-08'),
    jour('2026-07-09'), jour('2026-07-10'),
    jour('2026-07-11', { weekEnd: true }), jour('2026-07-12', { weekEnd: true })
  ];
  const jours = base.map((j) => modifications[j.date] ?? j);
  const planning: PlanningSemaine = {
    lundi: dateISO('2026-07-06'),
    jours,
    totalPrevu: jours.reduce((s, j) => s + j.prevu, 0),
    totalRetenu: jours.reduce((s, j) => s + j.retenu, 0)
  };
  return planning;
}

const rendre = (planning: PlanningSemaine, etroit = false, aTrancher: string[] = []) => render(
  <VueSemaine
    planning={planning}
    aujourdhui={dateISO('2026-07-08')}
    lecture={lireLePlanning(faitsVides())}
    choisis={new Set()}
    aTrancher={new Set(aTrancher)}
    etroit={etroit}
  />
);
const bouton = (nom: RegExp): HTMLElement => screen.getByRole('button', { name: nom });
const du6 = (...lignes: ReturnType<typeof ligne>[]) => semaine({ '2026-07-06': jour('2026-07-06', { lignes }) });

describe('la journée au bureau', () => {
  /** Répéter client, mission et lieu matin ET après-midi d'une journée entière
      doublait le texte de la semaine sans rien apprendre. */
  it('se lit d’un seul bloc quand elle est d’un seul tenant', () => {
    rendre(du6(ligne({ nom: 'Studio Démo', description: 'Design system', lieu: 'sur_site' })));
    const b = bouton(/^lundi 6 juillet, Studio Démo, sur site$/u);
    expect(b.getAttribute('data-portee')).toBe('journee');
    expect(b.textContent).toBe('Studio DémoDesign systemSur site');
  });

  it('se coupe en deux, chaque client de son côté, quand elle est partagée', () => {
    rendre(du6(
      ligne({ nom: 'Client Un', retenu: 0.5, creneaux: ['matin'] }),
      ligne({ nom: 'Client Deux', retenu: 0.5, creneaux: ['apresMidi'] })
    ));
    const matin = bouton(/^lundi 6 juillet, matin, Client Un/u);
    const apresMidi = bouton(/^lundi 6 juillet, après-midi, Client Deux/u);
    expect(matin.getAttribute('data-portee')).toBe('matin');
    expect(apresMidi.getAttribute('data-portee')).toBe('apresMidi');
    expect(matin.textContent).not.toContain('Client Deux');
  });

  it('montre les deux clients d’un même créneau, et le total qui déborde', () => {
    rendre(du6(ligne({ nom: 'Client Un' }), ligne({ nom: 'Client Deux' })));
    expect(bouton(/^lundi 6 juillet, Client Un.*et Client Deux/u).textContent).toMatch(/Client Un.*Client Deux.*2.j posés/u);
  });

  it('laisse visible la moitié travaillée d’un jour à demi en congé', () => {
    rendre(semaine({
      '2026-07-06': jour('2026-07-06', { conge: 0.5, lignes: [ligne({ nom: 'Travaillé', retenu: 0.5, creneaux: ['apresMidi'] })] })
    }));
    expect(bouton(/^lundi 6 juillet, matin, congé$/u).textContent).toBe('Congé');
    expect(bouton(/^lundi 6 juillet, après-midi, Travaillé/u)).toBeTruthy();
  });

  /** Mercredi 8 est aujourd'hui : jeudi n'a pas encore de lieu à donner. */
  it('réclame le lieu d’un jour fait, et dit « prévu » de ce qui vient', () => {
    rendre(semaine({
      '2026-07-07': jour('2026-07-07', { lignes: [ligne()] }),
      '2026-07-09': jour('2026-07-09', { lignes: [ligne()] })
    }));
    expect(bouton(/^mardi 7 juillet/u).textContent).toContain('Lieu à préciser');
    expect(bouton(/^jeudi 9 juillet/u).textContent).toContain('Prévu');
  });

  it('dit « Libre » d’un jour ouvré, jamais d’un férié ni d’un week-end', () => {
    rendre(semaine({ '2026-07-07': jour('2026-07-07', { nomDuFerie: { nom: 'Fête nationale', court: '14 Juillet' } }) }));
    expect(bouton(/^lundi 6 juillet, libre$/u).textContent).toBe('Libre');
    expect(bouton(/^mardi 7 juillet, jour férié : Fête nationale$/u).textContent).toBe('Fête nationale');
    expect(bouton(/^samedi 11 juillet, week-end$/u).textContent).toBe('');
  });

  it('signale le jour posé en congé et travaillé', () => {
    rendre(du6(ligne()), false, ['2026-07-06']);
    expect(bouton(/^lundi 6 juillet.*à trancher$/u).textContent).toContain('À trancher');
  });

  /** Deux colonnes sur sept pour ne rien dire (lot 76). Une astreinte les rouvre. */
  it('resserre le week-end tant qu’il ne porte rien', () => {
    const colonnes = () => screen.getByRole('group').style.gridTemplateColumns.match(/72px/gu)?.length ?? 0;
    rendre(semaine());
    expect(colonnes()).toBe(2);
    cleanup();
    rendre(semaine({ '2026-07-11': jour('2026-07-11', { weekEnd: true, lignes: [ligne()] }) }));
    expect(colonnes()).toBe(1);
  });
});

describe('la semaine au téléphone', () => {
  it('donne une ligne par jour, et réunit le week-end libre', () => {
    rendre(semaine(), true);
    const jours = screen.getAllByRole('button');
    expect(jours).toHaveLength(7);
    expect(bouton(/^samedi 11 juillet/u).parentElement).toBe(bouton(/^dimanche 12 juillet/u).parentElement);
    expect(bouton(/^lundi 6 juillet/u).parentElement).not.toBe(bouton(/^samedi 11 juillet/u).parentElement);
  });

  it('écrit le matin et l’après-midi d’une journée partagée', () => {
    rendre(du6(
      ligne({ nom: 'Client Un', retenu: 0.5, creneaux: ['matin'] }),
      ligne({ nom: 'Client Deux', retenu: 0.5, creneaux: ['apresMidi'] })
    ), true);
    const t = bouton(/^lundi 6 juillet, matin Client Un/u).textContent;
    expect(t).toMatch(/Client Un.*matin.*Client Deux.*après-midi/su);
  });
});
