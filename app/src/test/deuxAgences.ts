import { type DateISO, dateISO, euros } from '../domain/types';
import { type Faits, type Mission, faitsVides } from '../state/schema';

/**
 * Juin 2026, deux agences et un client en direct, tout fictif :
 *
 *   · Agence Démo : Client Final Démo (lundi, mardi : 10 j), Studio Exemple (jeudi : 4 j) ;
 *   · Régie Démo : Studio Exemple aussi (vendredi : 4 j) ;
 *   · Société Démo, en direct (mercredi : 4 j).
 *
 * Le même client final par deux agences est le cas qui fondait deux documents
 * en un : il vit ici pour que chaque test le rencontre.
 */
const mission = (id: string, clientNom: string, nom: string, parJour: Record<string, number>, tjm: number): Mission => ({
  id, clientId: null, clientNom, description: `Conseil ${id}`, tjm: euros(tjm),
  debut: dateISO('2026-06-01'), fin: dateISO('2026-06-30'), statut: 'active', facturation: 'commune',
  entites: [{
    id: `${id}-e`, nom, couleur: '#1f8b58', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{ du: dateISO('2026-06-01'), au: dateISO('2026-06-30'), parJour, tjm: null }],
    ajustements: {}
  }]
});

export const deuxAgences = (reste: Partial<Faits> = {}): Faits => ({
  ...faitsVides(),
  missions: [
    mission('m-final', 'Agence Démo', 'Client Final Démo', { lun: 1, mar: 1 }, 500),
    mission('m-studio', 'Agence Démo', 'Studio Exemple', { jeu: 1 }, 450),
    mission('m-regie', 'Régie Démo', 'Studio Exemple', { ven: 1 }, 400),
    mission('m-direct', 'Société Démo', 'Société Démo', { mer: 1 }, 600)
  ],
  ...reste
});

export const LUNDI_1: DateISO = dateISO('2026-06-01');
