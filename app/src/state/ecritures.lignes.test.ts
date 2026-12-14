import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from './schema';
import { useFaits } from './store';
import { ajouterRecette, annulerRecette, rattacherAuMois } from './ecritures.recettes';
import { type SaisieCorrection, type SaisieEmission, corrigerFacture, emettreSurLaLigne } from './ecritures.lignes';
import { lignesDeFacturation } from './selecteurs.lignes';
import { numeroSuivant, reediterFacture } from './selecteurs.facture';

const AUJOURDHUI = dateISO('2026-09-10');

/** Une mission via un intermédiaire, chez un client final, du lundi au vendredi. */
const MISSION: Mission = {
  id: 'm1', clientId: null, clientNom: 'Intermédiaire Démo', description: 'Conseil',
  tjm: euros(500), debut: dateISO('2026-01-01'), fin: dateISO('2026-12-31'), statut: 'active',
  entites: [{
    id: 'm1-co', nom: 'Client Final Démo', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{ du: dateISO('2026-01-01'), au: dateISO('2026-12-31'), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500) }],
    ajustements: {}
  }]
};

function semer(recettes: readonly Recette[] = []): void {
  const f: Faits = { ...faitsVides(), missions: [MISSION], recettes };
  useFaits.setState({ faits: f });
}

beforeEach(() => {
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  semer();
});

const recettes = (): readonly Recette[] => useFaits.getState().faits.recettes;

/** La ligne d'un mois, telle que l'écran la montre ce jour-là. */
const ligne = (m: string) => {
  const l = lignesDeFacturation(useFaits.getState().faits, new Date(`${AUJOURDHUI}T09:00:00`)).lignes
    .find((x) => x.mois === m);
  if (l === undefined) throw new Error(`aucune ligne pour ${m}`);
  return l;
};

const saisie = (p: Partial<SaisieEmission> = {}): SaisieEmission => ({
  cle: ligne('2026-08').cle, complementaire: false, montant: euros(10_500),
  tvaCollectee: euros(0), numero: 'F-2026-0042', emiseLe: dateISO('2026-09-02'),
  envoyeeLe: dateISO('2026-09-02'), echeanceLe: dateISO('2026-10-31'),
  ...p
});

describe('émettre une ligne : la facture de l’autre logiciel entre au suivi', () => {
  /* Le payeur, le mois et le nom sont ceux de la ligne : rien ne se ressaisit,
     et c'est ce qui la range à coup sûr sur la ligne d'où l'on part. */
  it('porte au suivi la facture, au payeur et au mois de la ligne, sous le nom de FREEL', () => {
    const r = emettreSurLaLigne(saisie(), AUJOURDHUI);
    expect('id' in r).toBe(true);
    expect(recettes()[0]).toMatchObject({
      clientNom: 'Intermédiaire Démo', libelle: 'Conseil — août 2026', moisFacture: '2026-08',
      numero: 'F-2026-0042', emiseLe: '2026-09-02', envoyeeLe: '2026-09-02', echeanceLe: '2026-10-31',
      emisePar: 'externe', lignes: null, encaisseeLe: null, justificatifId: null
    });
    expect(ligne('2026-08').statut).toBe('envoyee');
  });

  /*
   * UNE LIGNE, UNE FACTURE. Des mois déjà facturés ont été enregistrés une
   * seconde fois, sous un autre numéro : l'unicité du numéro n'y voyait rien.
   * La seconde facture d'un mois ne s'écrit que si on le dit.
   */
  it('refuse une seconde facture sur une ligne couverte, sauf complémentaire dite', () => {
    emettreSurLaLigne(saisie(), AUJOURDHUI);
    const doublon = emettreSurLaLigne(saisie({ numero: 'F-2026-0043' }), AUJOURDHUI);
    expect(doublon).toEqual({ motif: expect.stringMatching(/déjà facturé \(F-2026-0042\)/) });
    expect(recettes()).toHaveLength(1);

    const complement = emettreSurLaLigne(saisie({ numero: 'F-2026-0043', complementaire: true, montant: euros(500) }), AUJOURDHUI);
    expect('id' in complement).toBe(true);
    expect(ligne('2026-08').factures).toHaveLength(2);
  });

  /* Le volet ouvert sur une ligne que le planning a fait disparaître ne doit pas écrire une facture orpheline. */
  it('refuse une ligne qui n’existe plus', () => {
    expect(emettreSurLaLigne(saisie({ cle: '2026-08·m-supprimee·intermédiaire démo' }), AUJOURDHUI))
      .toEqual({ motif: expect.stringMatching(/n’existe plus/) });
    expect(recettes()).toHaveLength(0);
  });

  /*
   * UNE SEULE SUITE, QUEL QUE SOIT LE LOGICIEL (décision du propriétaire,
   * 5/12). L'émission sur la ligne ne donne aucun numéro : elle inscrit celui
   * de Tiime. Mais ce numéro-là fait la suite, et la prochaine facture que
   * FREEL produirait le continue — au lieu de repartir de « 2026-002 », une
   * seconde numérotation chez le même client.
   */
  it('n’attribue aucun numéro, et la suite continue la dernière facture de l’autre logiciel', () => {
    ajouterRecette({
      clientNom: 'Intermédiaire Démo', libelle: 'Prestation', montant: euros(1000),
      emiseLe: dateISO('2026-03-31'), encaisseeLe: null, modeReglement: null
    });
    emettreSurLaLigne(saisie(), AUJOURDHUI);
    emettreSurLaLigne(saisie({ cle: ligne('2026-07').cle, numero: 'F-2026-0043' }), AUJOURDHUI);
    expect(recettes().map((r) => r.numero)).toEqual(['2026-001', 'F-2026-0042', 'F-2026-0043']);
    expect(numeroSuivant(useFaits.getState().faits, { emiseLe: dateISO('2026-09-10') }))
      .toMatchObject({ valeur: 'F-2026-0044' });
  });

  /* Sans numéro, le livre des recettes ne renverrait à aucune pièce — et FREEL
     n'en inventera pas un : ce serait celui de sa propre suite. */
  it('exige le numéro de l’autre logiciel, et n’en attribue jamais', () => {
    expect(emettreSurLaLigne(saisie({ numero: '  ' }), AUJOURDHUI)).toEqual({ motif: expect.stringMatching(/numéro/) });
    expect(recettes()).toHaveLength(0);
  });

  /* Une pièce, une écriture : un numéro saisi deux fois compterait deux fois le chiffre d'affaires. */
  it('refuse un numéro déjà au livre, sans la casse ni les blancs', () => {
    emettreSurLaLigne(saisie(), AUJOURDHUI);
    const doublon = emettreSurLaLigne(saisie({ cle: ligne('2026-07').cle, numero: ' f-2026-0042' }), AUJOURDHUI);
    expect(doublon).toEqual({ motif: expect.stringMatching(/déjà au livre/) });
    expect(recettes()).toHaveLength(1);
  });

  it('tient les dates : pas d’émission à venir, pas d’envoi avant l’émission, pas d’échéance avant elle', () => {
    expect(emettreSurLaLigne(saisie({ emiseLe: dateISO('2026-09-11') }), AUJOURDHUI))
      .toEqual({ motif: expect.stringMatching(/à venir/) });
    expect(emettreSurLaLigne(saisie({ envoyeeLe: dateISO('2026-09-01') }), AUJOURDHUI))
      .toEqual({ motif: expect.stringMatching(/date d’envoi/) });
    expect(emettreSurLaLigne(saisie({ echeanceLe: dateISO('2026-09-01') }), AUJOURDHUI))
      .toEqual({ motif: expect.stringMatching(/échéance/) });
    expect(recettes()).toHaveLength(0);
  });

  /* « Pas encore envoyée » est une réponse : la ligne attendra « Envoyée le… ». */
  it('accepte une facture pas encore partie', () => {
    emettreSurLaLigne(saisie({ envoyeeLe: null }), AUJOURDHUI);
    expect(recettes()[0]?.envoyeeLe).toBeNull();
    expect(ligne('2026-08').statut).toBe('emise');
  });

  /* Rééditer une facture de l'autre logiciel produirait, sous son numéro, un
     document que le client n'a jamais reçu : un faux. */
  it('ne se réédite pas : FREEL n’en a pas le document', () => {
    emettreSurLaLigne(saisie(), AUJOURDHUI);
    const r = reediterFacture(useFaits.getState().faits, 'F-2026-0042');
    expect(r).toEqual({ cas: 'impossible', motif: expect.stringMatching(/émise dans ton logiciel/) });
  });
});

/** Une reprise de l'ancienne version : au nom du client final, datée du premier du mois. */
const reprise = (p: Partial<Recette> = {}): Recette => ({
  id: 'rep-07', clientNom: 'Client Final Démo', libelle: 'Prestation', montant: euros(11_000),
  numero: '2026-07-31-000007', emiseLe: dateISO('2026-07-01'), echeanceLe: dateISO('2026-07-31'),
  envoyeeLe: null, encaisseeLe: dateISO('2026-08-20'), modeReglement: 'virement', emisePar: 'freel', moisFacture: null,
  ...p
});

const correction = (p: Partial<SaisieCorrection> = {}): SaisieCorrection => ({
  numero: 'F-2026-0031', emiseLe: dateISO('2026-07-31'), echeanceLe: dateISO('2026-08-30'),
  clientNom: 'Intermédiaire Démo', moisFacture: mois('2026-07'), montant: euros(11_000), ...p
});

describe('corriger une facture recopiée', () => {
  /*
   * LE MIROIR SE CORRIGE. La reprise porte un numéro et une date
   * approximatifs ; la vraie facture, émise dans l'autre logiciel, en a
   * d'autres. Corrigée, elle devient celle de l'autre logiciel : FREEL ne la
   * reconstruira plus sous un numéro qui n'est pas le sien.
   */
  it('corrige le numéro, la date, le payeur et le mois d’une reprise, qui reste sur sa ligne', () => {
    semer([reprise()]);
    expect(ligne('2026-07').factures.map((f) => f.recette.id)).toEqual(['rep-07']);
    expect(corrigerFacture('rep-07', correction(), AUJOURDHUI)).toBeNull();
    expect(recettes()[0]).toMatchObject({
      numero: 'F-2026-0031', emiseLe: '2026-07-31', echeanceLe: '2026-08-30', clientNom: 'Intermédiaire Démo',
      moisFacture: '2026-07', emisePar: 'externe', montant: 11_000, encaisseeLe: '2026-08-20'
    });
    expect(ligne('2026-07').factures.map((f) => f.recette.id)).toEqual(['rep-07']);
  });

  /*
   * LE MOIS EST ÉCRIT EN CLAIR. Sans lui, la reprise renumérotée perdrait le
   * mois que portait son ancien numéro, et datée du 2 août, glisserait sur
   * août : juillet redeviendrait « à émettre », prêt pour un doublon.
   */
  it('une reprise redatée au mois suivant reste sur la ligne de son mois', () => {
    semer([reprise({ encaisseeLe: null })]);
    corrigerFacture('rep-07', correction({ emiseLe: dateISO('2026-08-02'), echeanceLe: dateISO('2026-09-01') }), AUJOURDHUI);
    expect(ligne('2026-07').statut).not.toBe('a_emettre');
    expect(ligne('2026-08').statut).toBe('a_emettre');
  });

  /* Un numéro de la suite de FREEL est imprimé sur un document reçu : le changer le rendrait libre. */
  it('refuse une facture numérotée par FREEL dans sa suite', () => {
    semer([reprise({ numero: '2026-007' })]);
    expect(corrigerFacture('rep-07', correction(), AUJOURDHUI)).toMatch(/numérotée par FREEL/);
    expect(recettes()[0]?.numero).toBe('2026-007');
  });

  /* Une facture qui serait émise après avoir été réglée : le livre la signalerait comme une anomalie. */
  it('refuse une émission postérieure au règlement, et un numéro déjà au livre', () => {
    semer([reprise(), reprise({ id: 'autre', numero: 'F-2026-0031', moisFacture: mois('2026-06') })]);
    expect(corrigerFacture('rep-07', correction({ numero: 'F-2026-0099', emiseLe: dateISO('2026-08-25'), echeanceLe: dateISO('2026-09-25') }), AUJOURDHUI))
      .toMatch(/réglée avant/);
    expect(corrigerFacture('rep-07', correction(), AUJOURDHUI)).toMatch(/déjà au livre/);
  });

  /* Le doublon par un autre chemin : ranger une facture sur une ligne qu'une autre couvre déjà. */
  it('refuse de faire couvrir une ligne déjà couverte par une autre facture', () => {
    semer([reprise(), reprise({ id: 'juin', numero: '2026-06-30-000006', emiseLe: dateISO('2026-06-01') })]);
    expect(corrigerFacture('juin', correction({ numero: 'F-2026-0030', emiseLe: dateISO('2026-06-30'), echeanceLe: dateISO('2026-07-30') }), AUJOURDHUI))
      .toMatch(/juillet 2026 est déjà couverte \(2026-07-31-000007\)/);
    expect(recettes().find((r) => r.id === 'juin')?.moisFacture).toBeNull();
  });

  /*
   * LA FAUTE DE SAISIE QUE L'ÉCART MONTRE. Juillet compte 22 journées à 500 € ;
   * la facture a été recopiée à 11 500 €. Corrigée à 11 000 €, l'écart se
   * referme — et la TVA suit le montant, au lieu de garder celle de 11 500 €.
   */
  it('corrige le montant d’une facture pas encore encaissée, et l’écart avec le planning se referme', () => {
    semer([reprise({ encaisseeLe: null, modeReglement: null, montant: euros(11_500), tvaCollectee: euros(2300) })]);
    expect(ligne('2026-07').ecart?.montant).toBe(500);
    expect(corrigerFacture('rep-07', correction({ tvaCollectee: euros(2200) }), AUJOURDHUI)).toBeNull();
    expect(recettes()[0]).toMatchObject({ montant: 11_000, tvaCollectee: 2200 });
    expect(ligne('2026-07').ecart?.montant).toBe(0);
  });

  /*
   * ENCAISSÉE, SON MONTANT EST AU LIVRE. Le livre des recettes se tient en ajout
   * seul, et le trimestre qui la porte est peut-être déjà déclaré : réécrire le
   * montant changerait un chiffre d'affaires déposé sans que rien ne le dise.
   * Son numéro et ses dates, eux, restent ceux du miroir, et se corrigent.
   */
  it('refuse de toucher au montant ou à la TVA d’une facture encaissée', () => {
    semer([reprise({ montant: euros(11_500), tvaCollectee: euros(0) })]);
    expect(corrigerFacture('rep-07', correction(), AUJOURDHUI)).toMatch(/encaissée.*ajout seul/);
    expect(corrigerFacture('rep-07', correction({ montant: euros(11_500), tvaCollectee: euros(2300) }), AUJOURDHUI))
      .toMatch(/encaissée/);
    expect(recettes()[0]).toMatchObject({ montant: 11_500, tvaCollectee: 0, numero: '2026-07-31-000007' });
    expect(corrigerFacture('rep-07', correction({ montant: euros(11_500) }), AUJOURDHUI)).toBeNull();
    expect(recettes()[0]).toMatchObject({ montant: 11_500, numero: 'F-2026-0031' });
  });

  /* Corriger un numéro ne doit pas inventer la TVA d'une reprise qui ne la disait pas. */
  it('laisse inconnue la TVA d’une reprise quand ni le montant ni le taux ne changent', () => {
    semer([reprise({ encaisseeLe: null, modeReglement: null })]);
    expect(corrigerFacture('rep-07', correction(), AUJOURDHUI)).toBeNull();
    expect(recettes()[0]?.tvaCollectee).toBeUndefined();
    expect(corrigerFacture('rep-07', correction({ montant: euros(0) }), AUJOURDHUI)).toMatch(/montant hors taxes/);
  });

  /* Une facture annulée n'est plus qu'une trace ; son avoir la suit. */
  it('refuse un avoir et la facture qu’il annule', () => {
    semer([reprise({ encaisseeLe: null })]);
    annulerRecette('rep-07', AUJOURDHUI);
    expect(corrigerFacture('rep-07', correction(), AUJOURDHUI)).toMatch(/annulée par un avoir/);
    expect(corrigerFacture('rep-07-annulation', correction(), AUJOURDHUI)).toMatch(/avoir/);
  });
});

/**
 * LIGNE 242 — LA TRACE DE CE QUI A ÉTÉ CORRIGÉ (schéma 37).
 *
 * « Corriger » remplaçait l'ancienne valeur sans rien garder : un numéro ou
 * un mois recopiés de travers devenaient introuvables une fois corrigés —
 * justement ce qu'on cherche quand le relevé de l'autre logiciel ne colle plus.
 */
describe('la trace des corrections', () => {
  it('garde la date et les seules valeurs remplacées', () => {
    semer([reprise()]);
    expect(corrigerFacture('rep-07', correction(), AUJOURDHUI)).toBeNull();
    expect(recettes()[0]?.corrections).toEqual([{
      le: AUJOURDHUI,
      avant: {
        numero: '2026-07-31-000007', emiseLe: '2026-07-01', echeanceLe: '2026-07-31',
        clientNom: 'Client Final Démo', moisFacture: null
      }
    }]);
  });

  it('ajoute une seconde correction après la première, sans la réécrire', () => {
    semer([reprise()]);
    corrigerFacture('rep-07', correction(), AUJOURDHUI);
    expect(corrigerFacture('rep-07', correction({ numero: 'F-2026-0032' }), dateISO('2026-09-11'))).toBeNull();
    expect(recettes()[0]?.corrections?.map((c) => [c.le, c.avant])).toEqual([
      [AUJOURDHUI, expect.objectContaining({ numero: '2026-07-31-000007' })],
      ['2026-09-11', { numero: 'F-2026-0031' }]
    ]);
  });

  it('une correction qui ne change rien ne laisse aucune trace', () => {
    semer([reprise()]);
    corrigerFacture('rep-07', correction(), AUJOURDHUI);
    corrigerFacture('rep-07', correction(), dateISO('2026-09-11'));
    expect(recettes()[0]?.corrections).toHaveLength(1);
  });
});

describe('dire le mois d’une facture déjà au livre', () => {
  it('pose le mois, sans toucher au reste de la facture', () => {
    const id = ajouterRecette({
      clientNom: 'Client France', libelle: 'Prestation', montant: euros(1000),
      emiseLe: dateISO('2026-08-03'), encaisseeLe: null, modeReglement: null
    });
    expect(rattacherAuMois(id, mois('2026-07'))).toBeNull();
    expect(recettes()[0]).toMatchObject({ moisFacture: '2026-07', numero: '2026-001', montant: 1000 });
  });

  /* Un avoir suit la facture qu'il annule : lui donner un mois en ferait une
     facture de ce mois-là, et la ligne se croirait couverte par un avoir. */
  it('refuse un avoir et un brouillon', () => {
    const id = ajouterRecette({
      clientNom: 'Client France', libelle: 'Prestation', montant: euros(1000),
      emiseLe: dateISO('2026-08-03'), encaisseeLe: null, modeReglement: null
    });
    annulerRecette(id, dateISO('2026-08-10'));
    expect(rattacherAuMois(`${id}-annulation`, mois('2026-07'))).toMatch(/avoir/);
    const brouillon = ajouterRecette({
      clientNom: 'Client France', libelle: 'Prestation', montant: euros(1000),
      emiseLe: null, encaisseeLe: null, modeReglement: null
    });
    expect(rattacherAuMois(brouillon, mois('2026-07'))).toMatch(/brouillon/);
  });
});
