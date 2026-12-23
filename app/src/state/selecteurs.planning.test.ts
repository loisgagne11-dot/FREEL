import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, faitsVides } from './schema';
import { clientsDuMois, lieuPropose, lieuxDuMois, lieuxParDefaut } from './selecteurs.planning';

const JUIN = mois('2026-06');
const D = dateISO;

const mission = (nom: string, parJour: Record<string, number>, tjm: number, ajustements: Mission['entites'][number]['ajustements'] = {}): Mission => ({
  id: `m-${nom}`, clientId: null, clientNom: nom, description: 'Mission', tjm: euros(tjm),
  debut: D('2026-06-01'), fin: D('2026-06-30'), statut: 'active',
  entites: [{
    id: `e-${nom}`, nom, couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{ du: D('2026-06-01'), au: D('2026-06-30'), parJour, tjm: null }], ajustements
  }]
});
const faits = (missions: Mission[], reste: Partial<Faits> = {}): Faits => ({ ...faitsVides(), missions, ...reste });

describe('où les journées se sont passées', () => {
  /** Un jour à venir n'a pas encore de lieu à dire : le réclamer le 10 ferait
      choisir trois lundis qui n'ont pas eu lieu. */
  it('ne réclame que les jours déjà passés', () => {
    const l = lieuxDuMois(faits([mission('Alpha', { lun: 1 }, 500, { '2026-06-01': { quotite: 1, lieu: 'teletravail' } })]), JUIN, D('2026-06-10'));
    expect(l).toEqual({ teletravail: 1, surSite: 0, sansLieu: 4, sansLieuFaits: 1, datesSansLieu: ['2026-06-08'] });
  });

  it('se borne au destinataire demandé', () => {
    const f = faits([mission('Alpha', { lun: 1 }, 500), mission('Beta', { mar: 1 }, 500)]);
    expect(lieuxDuMois(f, JUIN, D('2026-06-30'), { clientFacture: 'Beta', destinataire: 'Beta' }).datesSansLieu).toEqual(['2026-06-02', '2026-06-09', '2026-06-16', '2026-06-23', '2026-06-30']);
    expect(lieuxDuMois(f, JUIN, D('2026-06-30')).sansLieu).toBe(10);
  });
});

describe('le lieu proposé', () => {
  it('reprend le dernier saisi, et n’en invente aucun', () => {
    const [entiteVide] = [mission('Alpha', { lun: 1 }, 500)];
    const f = faits([]);
    expect(lieuPropose(f, entiteVide, entiteVide.entites[0] as Mission['entites'][number])).toBeNull();
    const m = mission('Alpha', { lun: 1 }, 500, {
      '2026-06-15': { quotite: 1, lieu: 'sur_site' }, '2026-06-01': { quotite: 1, lieu: 'teletravail' }
    });
    expect(lieuPropose(f, m, m.entites[0] as Mission['entites'][number])).toBe('sur_site');
  });

  it('préfère le lieu que le client déclare, dans la grille aussi', () => {
    const m = mission('Alpha', { lun: 1 }, 500, { '2026-06-15': { quotite: 1, lieu: 'sur_site' } });
    const f = faits([m], { clients: [{ nom: 'Alpha', lieuParDefaut: 'teletravail' }] as unknown as Faits['clients'] });
    expect(lieuPropose(f, m, m.entites[0] as Mission['entites'][number])).toBe('teletravail');
    expect([...lieuxParDefaut(f).values()]).toEqual(['teletravail']);
  });
});

describe('ce que chaque client porte', () => {
  /** Règle de lecture de toute l'application : du plus grand au plus petit montant. */
  it('range les clients par montant, pas par nombre de jours', () => {
    const c = clientsDuMois(faits([mission('Beaucoup de jours', { lun: 1, mar: 1 }, 100), mission('Bien payé', { jeu: 1 }, 900)]), JUIN);
    expect(c.map((x) => [x.nom, x.jours, x.montant])).toEqual([['Bien payé', 4, 3600], ['Beaucoup de jours', 10, 1000]]);
  });
});
