import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { completerFaitsCourants } from '../../state/schema';
import { tresorerieDouzeMois } from '../../state/selecteurs.tresorerie';
import { detailDeLaLigne } from './Tresorerie.lecture';

const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);

describe('la date d’une ligne du dû', () => {
  /*
   * La CA3 d'un achat hors de France n'a pas de jour tant que le nom manque :
   * la Trésorerie l'annonçait « 30 juin » (la fin du mois où le calendrier la
   * range), quand les Obligations disaient « date à préciser ». Une absence
   * changée en date — celle qu'on recopie dans son agenda.
   */
  it('dit le mois, pas un jour, quand la limite de la TVA est inconnue', () => {
    const t = tresorerieDouzeMois(DEMO, new Date('2026-06-10T09:00:00Z'));
    const tva = t.du.find((l) => l.cle === 'tva');
    expect(tva?.jourInconnu).toBe(true);
    expect(detailDeLaLigne(tva as NonNullable<typeof tva>, t.aujourdhui)).toBe('Sur un achat hors de France · en juin');
  });

  /* Le jour connu reste un jour : l'URSSAF du trimestre, le 31 juillet. */
  it('garde le jour quand la limite est connue', () => {
    const t = tresorerieDouzeMois(DEMO, new Date('2026-06-10T09:00:00Z'));
    const urssaf = t.du.find((l) => l.cle === 'urssaf');
    expect(urssaf?.jourInconnu).toBe(false);
    expect(detailDeLaLigne(urssaf as NonNullable<typeof urssaf>, t.aujourdhui)).toMatch(/à payer le 31 juillet$/u);
  });
});
