/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { DateISO, Mois } from '../../domain/types';
import type { MoisDeTresorerie } from '../../state/selecteurs.tresorerie';
import { CourbeDuDisponible } from './Tresorerie.graphe';

afterEach(cleanup);

/* Douze mois fictifs : trois constatés, puis une descente jusqu'à la réserve
   en mai — le point bas qu'amène le versement tenable. */
const MOIS: Mois[] = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10',
  '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05'] as Mois[];
const mois = MOIS.map((m, i) => ({
  mois: m, nature: i < 3 ? 'constate' : 'prevu', disponible: i === MOIS.length - 1 ? 2_474 : 4_000 + 1_000 * (i % 5),
  solde: 10_000
})) as unknown as MoisDeTresorerie[];

function etiquettes(largeur: number): string[] {
  const { container } = render(
    <CourbeDuDisponible mois={mois} reserve={2_470} pointBas={{ mois: '2027-05' as Mois, montant: 2_474 }}
      aujourdhui={{ date: '2026-06-10' as DateISO, mois: '2026-06' as Mois, disponible: 8_000, solde: 10_000 }}
      si={null} largeur={largeur} confidentiel={false} libelleSi={null} />
  );
  return [...container.querySelectorAll('text')].map((t) => (t.textContent ?? '').replace(/\s+/gu, ' '));
}

describe('les étiquettes de la réserve et du point bas', () => {
  /*
   * Au téléphone, les deux étiquettes partagent la ligne de la réserve et se
   * touchaient. La maquette téléphone tranche : la réserve garde son montant,
   * le point bas perd le sien (« point bas en mai »). L'inverse retirait de la
   * courbe le seul montant qui y est un réglage de l'utilisateur.
   */
  it('au téléphone, la réserve garde son montant et le point bas perd le sien', () => {
    const t = etiquettes(320);
    expect(t).toContain('sécurité 2 470 €');
    expect(t).toContain('point bas en mai');
  });

  it('au bureau, les deux gardent leur montant', () => {
    const t = etiquettes(1076);
    expect(t).toContain('sécurité 2 470 €');
    expect(t).toContain('point bas · 2 474 € en mai');
  });
});
