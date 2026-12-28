import { describe, expect, it } from 'vitest';
import type { DateISO, Mois } from '../domain/types';
import { euros } from '../domain/types';
import { chargerJeu } from '../test/jeu-d-essai';
import type { ClientOperationnel, Faits, Mission, Recette } from './schema';
import { poidsParClientEntre } from './selecteurs.activite';
import { encaisseParClientFinal } from './selecteurs.clientsFinaux';

const LE = new Date('2026-12-15T09:00:00Z');
const JEU = chargerJeu();
const lire = (faits: Faits, client: string | null = null) => encaisseParClientFinal(faits, '2026-01' as Mois, '2026-12' as Mois, client, LE);
const somme = (l: readonly { readonly montant: number }[]): number => Math.round(l.reduce((t, x) => t + x.montant, 0) * 100) / 100;

/** L'agence du jeu, un second client final le mercredi et le jeudi, à son propre tarif. */
function aDeuxClients(tjmB: number): Faits {
  const missions = JEU.missions.map((m): Mission => {
    const e = m.entites[0];
    if (m.id !== 'mis-agence' || e === undefined) return m;
    const rythmes = (parJour: Record<string, number>, tjm: number) => e.rythmes.map((r) => ({ ...r, parJour, tjm: euros(tjm) }));
    const a: ClientOperationnel = { ...e, nom: 'Client Final A', ajustements: {}, rythmes: rythmes({ lun: 1, mar: 1 }, 480) };
    const b: ClientOperationnel = { ...e, id: 'ent-b', nom: 'Client Final B', ajustements: {}, rythmes: rythmes({ mer: 1, jeu: 1 }, tjmB) };
    return { ...m, entites: [a, b] };
  });
  return { ...JEU, missions };
}

describe('l’encaissé par client final', () => {
  it('fait au centime l’encaissé des clients facturés', () => {
    for (const faits of [JEU, aDeuxClients(480), aDeuxClients(777)]) {
      expect(somme(lire(faits))).toBe(somme(poidsParClientEntre(faits, '2026-01' as Mois, '2026-12' as Mois)));
      expect(lire(faits).reduce((t, x) => t + x.part, 0)).toBeCloseTo(1, 6);
    }
  });

  /* Peser les jours et non leur valeur fait tomber ce test : la part de B n'y bouge plus. */
  it('partage une facture d’agence à la valeur des jours, pas à leur nombre', () => {
    const b = (tjm: number) => lire(aDeuxClients(tjm)).find((x) => x.nom === 'Client Final B');
    expect(b(480)?.part).toBeGreaterThan(0.4);
    expect(b(960)?.montant ?? 0).toBeGreaterThan((b(480)?.montant ?? 0) * 1.25);
    expect(b(480)?.clientFacture).toBe('Agence Démo Conseil');
  });

  /* 2 400 € à 600 € : la facture du 12 mai paie quatre jours, un seul tombait en mai. */
  it('compte les jours que le montant paie, pas ceux du mois de la facture', () => {
    expect(lire(JEU).map((x) => [x.nom, x.montant, x.jours])).toEqual([['Client Final Démo', 70_080, 146], ['Société Démo Direct', 2_400, 4]]);
  });

  it('se restreint à un client facturé', () => {
    const l = lire(aDeuxClients(480), 'agence démo conseil');
    expect(l.map((x) => x.nom).sort()).toEqual(['Client Final A', 'Client Final B']);
    expect(l.reduce((t, x) => t + x.part, 0)).toBeCloseTo(1, 6);
  });

  it('ne devine pas chez qui : sans planning, l’agence reste non répartie et le direct garde son client', () => {
    const missions = JEU.missions.map((m) => ({ ...m, entites: m.entites.map((e) => ({ ...e, rythmes: [], ajustements: {} })) }));
    const l = lire({ ...JEU, missions });
    expect(l.map((x) => [x.nom, x.clientFacture, x.jours])).toEqual([[null, 'Agence Démo Conseil', 0], ['Société Démo Direct', null, 0]]);
  });

  it('retire à un client l’avoir de sa propre facture', () => {
    const faits = aDeuxClients(480);
    const f = faits.recettes.find((r) => r.numero === '2026-004');
    if (f === undefined) throw new Error('le jeu a la facture 2026-004');
    const avoir: Recette = { ...f, id: 'avoir', numero: 'DEMO-AVOIR', montant: euros(-f.montant), annuleEcriture: f.id, emiseLe: '2026-06-01' as DateISO, encaisseeLe: '2026-06-01' as DateISO };
    const avant = lire(faits); const apres = lire({ ...faits, recettes: [...faits.recettes, avoir] });
    expect(somme(avant) - somme(apres)).toBeCloseTo(f.montant, 2);
    expect(apres.some((x) => x.montant < 0)).toBe(false);
  });
});
