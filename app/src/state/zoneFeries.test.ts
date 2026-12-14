import { describe, expect, it } from 'vitest';
import { joursFeries } from '../domain/calculs/calendrier';
import { type DateISO, dateISO, euros, type Mois } from '../domain/types';
import { type Faits, VERSION_SCHEMA, faitsVides, zoneFeriesDe } from './schema';
import { completerFaits, motifRefusExterieur } from './schema.migrations';
import { craDuMoisParMission } from './selecteurs.activite';
import { joursVises } from './selecteurs.activite.annee';
import { planningsDuMois } from './selecteurs.prevision';

/**
 * LIGNE 240 — LES FÉRIÉS DU RÉGLAGE, PARTOUT.
 *
 * Le calendrier savait l'Alsace-Moselle ; aucun réglage ne la choisissait, et
 * chaque lecteur prenait le calendrier général par défaut. Le Vendredi saint
 * s'y comptait facturable : au planning, au compte rendu, aux jours ouvrés du
 * TJM plancher. Un seul test pour les trois : c'est leur accord qui compte.
 */
const ANNEE = 2026;
const local = joursFeries(ANNEE, 'alsace_moselle').find((d) => !joursFeries(ANNEE, 'general').includes(d)
  && new Date(`${d}T00:00:00Z`).getUTCDay() % 6 !== 0) as DateISO;
const M = local.slice(0, 7) as Mois;

const faits = (zone?: 'general' | 'alsace_moselle'): Faits => ({
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, ...(zone === undefined ? {} : { zoneFeries: zone }) },
  missions: [{
    id: 'm', clientId: null, clientNom: 'Client fictif', description: 'Mission', tjm: euros(500),
    debut: dateISO(`${ANNEE}-01-01`), fin: null, statut: 'active',
    entites: [{
      id: 'e', nom: 'Client fictif', couleur: '', adresse: '', contact: '', email: '', telephone: '',
      rythmes: [{ du: dateISO(`${ANNEE}-01-01`), au: dateISO(`${ANNEE}-12-31`), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: null }],
      ajustements: {}
    }]
  }]
});

const retenu = (f: Faits): number =>
  planningsDuMois(f, M).flatMap((p) => p.planning).find((j) => j.date === local)?.retenu ?? 0;
const auCra = (f: Faits): boolean =>
  craDuMoisParMission(f, M).some((c) => c.cra.lignes.some((l) => l.date === local));

describe('les jours fériés d’Alsace-Moselle', () => {
  it('un férié local, en semaine, existe bien cette année-là', () => {
    expect(local).toMatch(/^2026-/);
  });

  it('sautés par le planning, le compte rendu et les jours ouvrés, et par eux seuls', () => {
    const general = faits();
    const alsace = faits('alsace_moselle');
    expect([retenu(general), auCra(general)]).toEqual([1, true]);
    expect([retenu(alsace), auCra(alsace)]).toEqual([0, false]);
    expect(joursVises(alsace, [M]).ouvres).toBe(joursVises(general, [M]).ouvres - 1);
  });
});

describe('le réglage, au schéma 37', () => {
  it('absent, le calendrier général', () => {
    expect(zoneFeriesDe(faitsVides())).toBe('general');
  });

  it('traverse la lecture d’un dossier 37 ; un dossier 36 se lit en général', () => {
    expect(zoneFeriesDe(completerFaits({ version: VERSION_SCHEMA, entreprise: { zoneFeries: 'alsace_moselle' } }))).toBe('alsace_moselle');
    expect(zoneFeriesDe(completerFaits({ version: 36, entreprise: {} }))).toBe('general');
  });

  it('refuse à l’import une zone inconnue', () => {
    expect(motifRefusExterieur({ ...faitsVides(), entreprise: { ...faitsVides().entreprise, zoneFeries: 'bretagne' } }))
      .toMatch(/zoneFeries/);
  });
});
