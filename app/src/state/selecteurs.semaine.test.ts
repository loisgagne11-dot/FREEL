import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from './schema';
import { lundiAMontrer, semaineDuPilote } from './selecteurs.semaine';

/* Valeurs et noms fictifs. Mercredi 10 juin 2026. */
const MERCREDI = dateISO('2026-06-10');

function recette(m: Partial<Recette> = {}): Recette {
  return {
    id: 'r', clientNom: 'Client démo', libelle: 'Prestation', montant: euros(1000),
    emiseLe: dateISO('2026-05-12'), encaisseeLe: null, modeReglement: null,
    numero: '2026-001', echeanceLe: dateISO('2026-06-11'), ...m
  };
}

function mission(nom: string, parJour: Record<string, number>): Mission {
  return {
    id: `m-${nom}`, clientId: null, clientNom: nom, description: 'Mission',
    tjm: euros(500), debut: dateISO('2026-05-01'), fin: dateISO('2026-07-31'), statut: 'active',
    entites: [{
      id: `e-${nom}`, nom, couleur: '#1f8b58', adresse: '', contact: '', email: '', telephone: '',
      rythmes: [{ du: dateISO('2026-05-01'), au: dateISO('2026-07-31'), parJour, tjm: null }],
      ajustements: {}
    }]
  };
}

const faits = (m: Partial<Faits>): Faits => ({ ...faitsVides(), ...m });

describe('la semaine du Pilote', () => {
  it('va du lundi au vendredi de la semaine en cours, et passe à la suivante le week-end', () => {
    expect(lundiAMontrer(MERCREDI)).toBe('2026-06-08');
    expect(lundiAMontrer(dateISO('2026-06-12'))).toBe('2026-06-08');
    expect(lundiAMontrer(dateISO('2026-06-13'))).toBe('2026-06-15');
    expect(lundiAMontrer(dateISO('2026-06-14'))).toBe('2026-06-15');
  });

  it('lit le planning, les congés et les jours passés', () => {
    const s = semaineDuPilote(faits({
      missions: [mission('Studio Alpha', { lun: 1, mar: 1, mer: 1 }), mission('Atelier Beta', { jeu: 0.5 })],
      conges: [{ date: dateISO('2026-06-12'), quotite: 1 }]
    }), MERCREDI);
    expect(s.jours.map((j) => j.travail.map((t) => `${t.client}:${t.quotite}`).join(','))).toEqual([
      'Studio Alpha:1', 'Studio Alpha:1', 'Studio Alpha:1', 'Atelier Beta:0.5', ''
    ]);
    expect(s.jours[4]?.conge).toBe(1);
    expect(s.jours.map((j) => j.passe)).toEqual([true, true, false, false, false]);
    expect(s.jours[2]?.aujourdhui).toBe(true);
  });

  it('marque un jour férié, même sur une semaine à cheval sur deux mois', () => {
    // Lundi de Pentecôte 2026 : 25 mai ; semaine du 25 au 29 mai.
    const s = semaineDuPilote(faits({}), dateISO('2026-05-26'));
    expect(s.jours[0]?.ferie).toBe(true);
    const cheval = semaineDuPilote(faits({ missions: [mission('Studio Alpha', { lun: 1, ven: 1 })] }), dateISO('2026-06-29'));
    expect(cheval.vendredi).toBe('2026-07-03');
    expect(cheval.jours[4]?.travail).toHaveLength(1);
  });

  /**
   * Ce qui doit arriver sur le compte cette semaine : les échéances de la
   * semaine. Une facture déjà en retard n'y est pas — elle est dans « À faire ».
   */
  it('additionne les factures dont l’échéance tombe dans la semaine, sans les retards', () => {
    const s = semaineDuPilote(faits({
      recettes: [
        recette({ id: 'jeudi', numero: '2026-001', echeanceLe: dateISO('2026-06-11'), montant: euros(2400) }),
        recette({ id: 'retard', numero: '2026-002', echeanceLe: dateISO('2026-06-08'), montant: euros(500) }),
        recette({ id: 'apres', numero: '2026-003', echeanceLe: dateISO('2026-06-15'), montant: euros(700) }),
        recette({ id: 'payee', numero: '2026-004', echeanceLe: dateISO('2026-06-12'), encaisseeLe: dateISO('2026-06-09'), modeReglement: 'virement' })
      ]
    }), MERCREDI);
    expect(s.attendues.map((f) => f.recette.id)).toEqual(['jeudi']);
    expect(s.attendu).toBe(2400);
  });

  /**
   * Une échéance du samedi ou du dimanche compte dans la semaine. Bornée au
   * vendredi, elle n'aurait été attendue dans aucune : le lundi suivant, elle
   * est déjà en retard.
   */
  it('compte une échéance du week-end, dans la semaine courante comme le week-end même', () => {
    const r = [
      recette({ id: 'samedi', numero: '2026-001', echeanceLe: dateISO('2026-06-13'), montant: euros(800) }),
      recette({ id: 'dimanche', numero: '2026-002', echeanceLe: dateISO('2026-06-14'), montant: euros(200) })
    ];
    expect(semaineDuPilote(faits({ recettes: r }), MERCREDI).attendu).toBe(1000);
    // Le samedi, la case montre la semaine qui vient : l'échéance du jour et
    // celle du lendemain n'en restent pas moins attendues.
    const samedi = semaineDuPilote(faits({ recettes: r }), dateISO('2026-06-13'));
    expect(samedi.lundi).toBe('2026-06-15');
    expect(samedi.attendues.map((f) => f.recette.id)).toEqual(['samedi', 'dimanche']);
  });
});
