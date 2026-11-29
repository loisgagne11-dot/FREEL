import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { decaler } from '../domain/calculs/calendrier';
import type { Rythme } from '../domain/calculs/planning';
import { type Faits, type Mission, type Recette, faitsVides } from '../state/schema';
import { useFaits } from '../state/store';
import { corrigerFacture, emettreSurLaLigne } from '../state/ecritures.lignes';
import { aTraiter } from '../state/selecteurs.aTraiter';
import { lignesDeFacturation } from '../state/selecteurs.lignes';

/**
 * LE CAS DU PROPRIÉTAIRE, REJOUÉ EN NOMS DE DÉMONSTRATION (28/11).
 *
 * Une mission facturée à un intermédiaire pour un client final ; une autre,
 * payée par une société de portage pour deux clients opérationnels. Les
 * factures reprises de l'ancienne version portent le nom du CLIENT FINAL, un
 * numéro `AAAA-MM-JJ-NNNNNN` daté de la fin du mois facturé, et une date
 * d'émission approximative — le premier du mois, ou celui du mois suivant.
 *
 * « Les mois en attente » cherchait les factures au nom du payeur : il ne les
 * voyait pas, annonçait des mois déjà facturés, et ils ont été enregistrés une
 * seconde fois depuis l'autre logiciel. Ce test dit ce qui ne doit plus
 * arriver : aucune ligne « à émettre » pour un mois facturé, et aucune seconde
 * facture possible sur une ligne couverte sans le dire.
 */

const LE_28_NOVEMBRE_2025 = new Date('2025-11-28T09:00:00');
const AUJOURDHUI = dateISO('2025-11-28');

const rythme = (parJour: Rythme['parJour']): Rythme => ({
  du: dateISO('2025-05-01'), au: dateISO('2026-12-31'), parJour, tjm: euros(500)
});

const entite = (id: string, nom: string, r: Rythme) => ({
  id, nom, couleur: '', adresse: '', contact: '', email: '', telephone: '', rythmes: [r], ajustements: {}
});

const VIA_INTERMEDIAIRE: Mission = {
  id: 'm-inter', clientId: null, clientNom: 'Intermédiaire Démo', description: 'Conseil, via l’intermédiaire',
  tjm: euros(500), debut: dateISO('2025-05-01'), fin: null, statut: 'active',
  entites: [entite('e-final', 'Client Final Démo', rythme({ lun: 1, mar: 1, mer: 1 }))]
};

const EN_PORTAGE: Mission = {
  id: 'm-portage', clientId: null, clientNom: 'Portage Démo', description: 'Développement, en portage',
  tjm: euros(500), debut: dateISO('2025-05-01'), fin: null, statut: 'active',
  entites: [
    entite('e-a', 'Entité Démo A', rythme({ jeu: 1 })),
    entite('e-b', 'Entité Démo B', rythme({ ven: 1 }))
  ]
};

/** Une reprise : au nom du client final, encaissée, sans mois dit. */
const reprise = (rang: number, finDuMois: string, emiseLe: string, clientNom: string): Recette => ({
  id: `reprise-${rang}`, clientNom, libelle: 'Prestation', montant: euros(5000),
  numero: `${finDuMois}-${String(rang).padStart(6, '0')}`,
  emiseLe: dateISO(emiseLe), echeanceLe: dateISO(emiseLe), envoyeeLe: null,
  // Réglée trois semaines plus tard : avant aujourd'hui, toutes.
  encaisseeLe: decaler(dateISO(emiseLe), 21),
  modeReglement: 'virement', emisePar: 'freel', moisFacture: null, lignes: null
});

const REPRISES: readonly Recette[] = [
  // Mai à octobre, au nom du client final, datées du premier du mois facturé.
  reprise(1, '2025-05-31', '2025-05-01', 'Client Final Démo'),
  reprise(2, '2025-06-30', '2025-06-01', 'Client Final Démo'),
  reprise(3, '2025-07-31', '2025-07-01', 'Client Final Démo'),
  reprise(4, '2025-08-31', '2025-08-01', 'Client Final Démo'),
  reprise(5, '2025-09-30', '2025-09-01', 'Client Final Démo'),
  reprise(6, '2025-10-31', '2025-10-01', 'Client Final Démo'),
  // Le portage, au nom d'une entité, datées de leur envoi — le premier du mois SUIVANT.
  reprise(7, '2025-08-31', '2025-09-01', 'Entité Démo A'),
  reprise(8, '2025-09-30', '2025-10-01', 'Entité Démo A'),
  reprise(9, '2025-10-31', '2025-11-01', 'Entité Démo A')
];

const DOSSIER: Faits = { ...faitsVides(), entreprise: { ...faitsVides().entreprise, emissionFactures: 'externe' },
  missions: [VIA_INTERMEDIAIRE, EN_PORTAGE], recettes: REPRISES };

beforeEach(() => {
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: DOSSIER });
});

const etat = () => lignesDeFacturation(useFaits.getState().faits, LE_28_NOVEMBRE_2025);

describe('les reprises du propriétaire, en noms de démonstration', () => {
  it('aucun mois déjà facturé n’est annoncé à émettre', () => {
    const aEmettre = etat().aEmettre.map((l) => `${l.mois} ${l.payeur}`);
    // Novembre est fini (le 28 est un vendredi) : ses deux lignes attendent, et
    // le portage de mai à juillet n'a jamais été facturé — seulement eux.
    expect(aEmettre).toEqual([
      '2025-05 Portage Démo', '2025-06 Portage Démo', '2025-07 Portage Démo',
      '2025-11 Intermédiaire Démo', '2025-11 Portage Démo'
    ]);
  });

  it('chaque reprise se range sur la ligne de son mois, émise et encaissée — aucune à part', () => {
    const e = etat();
    expect(e.sansLigne).toEqual([]);
    for (const r of REPRISES) {
      const ou = e.lignes.filter((l) => l.factures.some((f) => f.recette.id === r.id));
      expect(ou.map((l) => l.mois)).toEqual([r.numero.slice(0, 7)]);
      expect(ou[0]?.statut).toBe('encaissee');
    }
  });

  it('« À faire » ne rappelle que les mois qui attendent vraiment', () => {
    const sujets = aTraiter(useFaits.getState().faits, LE_28_NOVEMBRE_2025)
      .filter((s) => s.id.startsWith('facture-a-enregistrer-'));
    expect(sujets.map((s) => [s.id, s.nombre])).toEqual([
      ['facture-a-enregistrer-2025-05', 1], ['facture-a-enregistrer-2025-06', 1],
      ['facture-a-enregistrer-2025-07', 1], ['facture-a-enregistrer-2025-11', 2]
    ]);
  });

  it('aucune seconde facture ne s’écrit sur un mois couvert sans le dire', () => {
    for (const l of etat().lignes.filter((x) => x.statut !== 'a_emettre')) {
      const r = emettreSurLaLigne({
        cle: l.cle, complementaire: false, montant: l.montant, tvaCollectee: euros(0),
        numero: `TIIME-${l.mois}-${l.missionId}`, emiseLe: AUJOURDHUI, envoyeeLe: AUJOURDHUI, echeanceLe: AUJOURDHUI
      }, AUJOURDHUI);
      expect(r).toEqual({ motif: expect.stringMatching(/déjà facturé/) });
    }
    expect(useFaits.getState().faits.recettes).toHaveLength(REPRISES.length);
  });

  /* Le propriétaire n'a qu'à « Corriger » : le vrai numéro, la vraie date, le payeur. */
  it('corrigée — vrai numéro, vraie date, payeur —, une reprise reste sur sa ligne', () => {
    expect(corrigerFacture('reprise-9', {
      numero: 'F-2025-0012', emiseLe: dateISO('2025-10-31'), echeanceLe: dateISO('2025-11-30'),
      clientNom: 'Portage Démo', moisFacture: mois('2025-10'), montant: euros(5000)
    }, AUJOURDHUI)).toBeNull();
    const octobre = etat().lignes.find((l) => l.mois === '2025-10' && l.missionId === 'm-portage');
    expect(octobre?.factures.map((f) => f.recette.numero)).toEqual(['F-2025-0012']);
    expect(etat().aEmettre.some((l) => l.mois === '2025-10')).toBe(false);
  });
});
