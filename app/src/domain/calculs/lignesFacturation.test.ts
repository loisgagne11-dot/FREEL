import { describe, expect, it } from 'vitest';
import { type DateISO, type Mois, dateISO, euros, mois } from '../types';
import { decaler } from './calendrier';
import { suivre } from './facturier';
import {
  type NomsDeLaMission, type PartDuPlanning, type RecetteRangee,
  facturesARattacher, ordonnerLesLignes, repartirLesFactures
} from './lignesFacturation';

/*
 * Le cas du propriétaire, en noms de démonstration : une mission facturée à un
 * intermédiaire pour un client final, une autre à un second payeur pour deux
 * clients opérationnels.
 */
const INTERMEDIAIRE: NomsDeLaMission = { payeur: 'Intermédiaire Démo', entites: ['Client Final Démo'], facturerA: [] };
const PORTAGE: NomsDeLaMission = { payeur: 'Portage Démo', entites: ['Entité Démo A', 'Entité Démo B'], facturerA: [] };
const NOMS = new Map([['m-inter', INTERMEDIAIRE], ['m-portage', PORTAGE]]);

const part = (m: string, p: Partial<PartDuPlanning> = {}): PartDuPlanning => ({
  mois: mois(m), missionId: 'm-inter', mission: 'Conseil', payeur: 'Intermédiaire Démo',
  entite: 'Client Final Démo', jours: 20, montant: euros(10_000), ...p
});

const facture = (p: Partial<RecetteRangee> & { readonly id: string; readonly emiseLe: DateISO | null }): RecetteRangee => ({
  clientNom: 'Intermédiaire Démo', libelle: 'Prestation', montant: euros(10_000),
  encaisseeLe: null, numero: `F-${p.id}`, envoyeeLe: null, echeanceLe: null, ...p
});

const AUJOURDHUI = dateISO('2026-01-15');
const suivies = (r: readonly RecetteRangee[]) => suivre(r, (_, e) => decaler(e, 30), AUJOURDHUI);

const repartir = (parts: readonly PartDuPlanning[], recettes: readonly RecetteRangee[] = []) =>
  repartirLesFactures(parts, NOMS, suivies(recettes));

const ligneDe = (r: ReturnType<typeof repartir>, m: Mois, missionId = 'm-inter') => {
  const l = r.lignes.find((x) => x.mois === m && x.missionId === missionId);
  if (l === undefined) throw new Error(`aucune ligne ${m} pour ${missionId}`);
  return l;
};

describe('une facture couvre la ligne de son mois, sous l’un des noms de la mission', () => {
  /*
   * LE CONTRE-EXEMPLE. Les reprises portaient le nom du client final ; « Les
   * mois en attente » cherchait celles du payeur, ne les voyait pas, et a
   * annoncé des mois déjà facturés — qui ont été enregistrés une seconde fois.
   */
  it('une facture au nom du client final couvre la ligne de l’intermédiaire qui paie', () => {
    const r = repartir([part('2025-11')], [
      facture({ id: 'r1', clientNom: 'Client Final Démo', emiseLe: dateISO('2025-11-28'), moisFacture: mois('2025-11') })
    ]);
    const l = ligneDe(r, mois('2025-11'));
    expect(l.statut).not.toBe('a_emettre');
    expect(l.factures.map((f) => f.recette.id)).toEqual(['r1']);
    expect(r.sansLigne).toEqual([]);
  });

  /* « Agence » et « AGENCE » paient la même facture : une capitale ne fait pas un doublon. */
  it('se reconnaît sans la casse ni les blancs', () => {
    const r = repartir([part('2025-11')], [
      facture({ id: 'r1', clientNom: '  client final démo ', emiseLe: dateISO('2025-11-28'), moisFacture: mois('2025-11') })
    ]);
    expect(ligneDe(r, mois('2025-11')).factures).toHaveLength(1);
  });

  /*
   * LE MOIS DU NUMÉRO DE REPRISE. Datée de son envoi, le 2 décembre, la
   * facture de novembre aurait couvert décembre — et novembre serait resté
   * « à émettre », prêt à être enregistré une seconde fois.
   */
  it('une reprise sans mois dit se range au mois que porte son numéro, pas à celui de son envoi', () => {
    const r = repartir([part('2025-11'), part('2025-12')], [
      facture({ id: 'r7', clientNom: 'Client Final Démo', numero: '2025-11-30-000007', emiseLe: dateISO('2025-12-02') })
    ]);
    expect(ligneDe(r, mois('2025-11')).factures.map((f) => f.recette.id)).toEqual(['r7']);
    expect(ligneDe(r, mois('2025-12')).statut).toBe('a_emettre');
  });
});

describe('le statut d’une ligne se lit sur la facture qui la couvre', () => {
  /* Rien n'est stocké pour la ligne : le jour où la facture est réglée, la ligne l'est. */
  it('à émettre, puis à envoyer, envoyée, encaissée, en retard — sans rien écrire sur la ligne', () => {
    const cas: readonly [Partial<RecetteRangee>, string][] = [
      [{ envoyeeLe: null, echeanceLe: dateISO('2026-02-28') }, 'emise'],
      [{ envoyeeLe: dateISO('2026-01-02'), echeanceLe: dateISO('2026-02-28') }, 'envoyee'],
      [{ envoyeeLe: dateISO('2026-01-02'), encaisseeLe: dateISO('2026-01-10') }, 'encaissee'],
      [{ envoyeeLe: dateISO('2026-01-02'), echeanceLe: dateISO('2026-01-10') }, 'en_retard']
    ];
    expect(ligneDe(repartir([part('2025-12')]), mois('2025-12')).statut).toBe('a_emettre');
    for (const [p, statut] of cas) {
      const r = repartir([part('2025-12')], [facture({ id: 'r1', emiseLe: dateISO('2026-01-02'), moisFacture: mois('2025-12'), ...p })]);
      expect(ligneDe(r, mois('2025-12')).statut).toBe(statut);
    }
  });

  /* Une facture complémentaire en retard rend la ligne en retard : c'est le geste qui reste. */
  it('le plus pressant l’emporte quand une facture complémentaire s’ajoute', () => {
    const r = repartir([part('2025-12')], [
      facture({ id: 'r1', emiseLe: dateISO('2026-01-02'), moisFacture: mois('2025-12'), encaisseeLe: dateISO('2026-01-10') }),
      facture({ id: 'r2', emiseLe: dateISO('2026-01-02'), moisFacture: mois('2025-12'), echeanceLe: dateISO('2026-01-05') })
    ]);
    expect(ligneDe(r, mois('2025-12')).statut).toBe('en_retard');
  });
});

describe('une ligne par mois, par mission et par payeur', () => {
  /* Le payeur de l'un n'a pas reçu la facture de l'autre : chaque payeur attend la sienne. */
  it('deux payeurs le même mois font deux lignes, et la facture de l’un ne couvre pas l’autre', () => {
    const r = repartir([
      part('2025-11'),
      part('2025-11', { missionId: 'm-portage', mission: 'Développement', payeur: 'Portage Démo', entite: 'Entité Démo A' })
    ], [facture({ id: 'r1', emiseLe: dateISO('2025-11-28'), moisFacture: mois('2025-11') })]);
    expect(r.lignes).toHaveLength(2);
    expect(ligneDe(r, mois('2025-11')).statut).not.toBe('a_emettre');
    expect(ligneDe(r, mois('2025-11'), 'm-portage').statut).toBe('a_emettre');
  });

  /* Deux clients opérationnels payés par le même payeur : une facture, une ligne. */
  it('les clients opérationnels d’un même payeur tombent sur une seule ligne', () => {
    const r = repartir([
      part('2025-11', { missionId: 'm-portage', payeur: 'Portage Démo', entite: 'Entité Démo A', montant: euros(3000) }),
      part('2025-11', { missionId: 'm-portage', payeur: 'Portage Démo', entite: 'Entité Démo B', montant: euros(2000) })
    ], [facture({ id: 'r1', clientNom: 'Entité Démo B', emiseLe: dateISO('2025-11-28'), moisFacture: mois('2025-11') })]);
    const l = ligneDe(r, mois('2025-11'), 'm-portage');
    expect(r.lignes).toHaveLength(1);
    expect(l.montant).toBe(5000);
    expect(l.entites).toEqual(['Entité Démo A', 'Entité Démo B']);
    expect(l.factures).toHaveLength(1);
  });

  /*
   * LE PAYEUR D'ABORD. Le même client final, facturé en direct par une autre
   * mission : sa facture couvre la ligne où il est le payeur, pas celle de
   * l'intermédiaire — qui resterait sinon couverte par une facture qui n'est
   * pas la sienne, et ne serait jamais émise.
   */
  it('le payeur reconnu passe avant le client final d’une autre mission', () => {
    const noms = new Map([...NOMS, ['m-direct', { payeur: 'Client Final Démo', entites: ['Client Final Démo'], facturerA: [] }]]);
    const r = repartirLesFactures([
      part('2025-11'),
      part('2025-11', { missionId: 'm-direct', payeur: 'Client Final Démo' })
    ], noms, suivies([facture({ id: 'r1', clientNom: 'Client Final Démo', emiseLe: dateISO('2025-11-28'), moisFacture: mois('2025-11') })]));
    expect(ligneDe(r, mois('2025-11'), 'm-direct').factures).toHaveLength(1);
    expect(ligneDe(r, mois('2025-11')).statut).toBe('a_emettre');
  });

  /*
   * DEUX MISSIONS, UN PAYEUR : UNE FACTURE LES COUVRE TOUTES DEUX. On les
   * facture d'ordinaire en un seul document ; laisser la seconde « à émettre »
   * ferait enregistrer la même facture une deuxième fois.
   */
  it('une facture au payeur couvre toutes ses missions du mois', () => {
    const noms = new Map([...NOMS, ['m-autre', INTERMEDIAIRE]]);
    const r = repartirLesFactures([part('2025-11'), part('2025-11', { missionId: 'm-autre', mission: 'Audit' })],
      noms, suivies([facture({ id: 'r1', emiseLe: dateISO('2025-11-28'), moisFacture: mois('2025-11') })]));
    expect(r.lignes.every((l) => l.statut !== 'a_emettre')).toBe(true);
  });

  /* Zéro jour n'est pas une facture à zéro euro : c'est une facture qui n'a pas lieu d'être. */
  it('un mois sans journée ne fait pas de ligne', () => {
    expect(repartir([part('2025-11', { jours: 0, montant: euros(0) })]).lignes).toEqual([]);
  });
});

describe('le nom de la ligne est celui de FREEL', () => {
  /* « Prestation » ou un libellé recopié de l'autre logiciel ne disent pas quel mois a été facturé. */
  it('la mission et le mois, quoi que porte la facture', () => {
    const r = repartir([part('2025-05')], [
      facture({ id: 'r1', libelle: 'Prestation', emiseLe: dateISO('2025-05-01'), moisFacture: mois('2025-05') })
    ]);
    expect(ligneDe(r, mois('2025-05')).nom).toBe('Conseil — mai 2025');
  });
});

describe('rien ne disparaît', () => {
  /*
   * Une facture annulée ne facture plus rien : la compter laisserait le mois
   * couvert alors qu'il est à refacturer. Elle et son avoir restent pourtant
   * sur la ligne, visibles : le registre les garde toutes deux.
   */
  it('une facture annulée rend sa ligne à émettre, et reste visible sur elle avec son avoir', () => {
    const r = repartir([part('2025-11')], [
      facture({ id: 'r1', emiseLe: dateISO('2025-11-28'), moisFacture: mois('2025-11') }),
      facture({ id: 'r1-annulation', emiseLe: dateISO('2025-11-28'), montant: euros(-10_000), annuleEcriture: 'r1' })
    ]);
    const l = ligneDe(r, mois('2025-11'));
    expect(l.statut).toBe('a_emettre');
    expect(l.annulees.map((f) => f.recette.id)).toEqual(['r1', 'r1-annulation']);
    expect(r.sansLigne).toEqual([]);
  });

  /* Une facture qui disparaît de l'écran compte pourtant au chiffre d'affaires : c'est elle qu'on cherchera. */
  it('une facture qu’aucune ligne ne reconnaît, et un brouillon, sont montrés à part', () => {
    const r = repartir([part('2025-11')], [
      facture({ id: 'inconnu', clientNom: 'Client Inconnu Démo', emiseLe: dateISO('2025-11-28') }),
      facture({ id: 'hors-planning', emiseLe: dateISO('2025-08-28') }),
      facture({ id: 'brouillon', emiseLe: null })
    ]);
    expect(r.sansLigne.map((f) => f.recette.id)).toEqual(['inconnu', 'hors-planning', 'brouillon']);
  });
});

describe('l’ordre de la liste', () => {
  /* « À émettre » attend un geste avant que rien d'autre ne suive : le noyer parmi les mois encaissés le ferait oublier. */
  it('ce qui reste à émettre d’abord, puis la plus récente en tête', () => {
    const r = repartir([part('2025-10'), part('2025-11'), part('2025-12')], [
      facture({ id: 'r12', emiseLe: dateISO('2026-01-02'), moisFacture: mois('2025-12') }),
      facture({ id: 'r10', emiseLe: dateISO('2025-10-31'), moisFacture: mois('2025-10') })
    ]);
    expect(ordonnerLesLignes(r.lignes).map((l) => l.mois)).toEqual(['2025-11', '2025-12', '2025-10']);
  });
});

describe('une facture au livre qui ne dit pas son mois', () => {
  /*
   * La facture de mai émise le 4 juin, d'avant le schéma 29 : elle couvre juin
   * à défaut de mieux, et mai attend. L'enregistrer de nouveau en ferait un
   * doublon sous un autre numéro : on la propose sur la ligne de mai.
   */
  it('se propose à la ligne à émettre du mois qui précède son émission', () => {
    const f = suivies([facture({ id: 'r1', clientNom: 'Client Final Démo', emiseLe: dateISO('2025-12-04') })]);
    const r = repartirLesFactures([part('2025-11')], NOMS, f);
    expect(facturesARattacher(ligneDe(r, mois('2025-11')), INTERMEDIAIRE, f).map((x) => x.id)).toEqual(['r1']);
  });

  /* Une facture qui dit son mois — en clair ou par son numéro — ne se déplace pas d'un clic. */
  it('ne propose ni une facture au mois dit, ni une reprise numérotée, ni une facture annulée', () => {
    const f = suivies([
      facture({ id: 'dite', emiseLe: dateISO('2025-12-04'), moisFacture: mois('2025-12') }),
      facture({ id: 'reprise', numero: '2025-12-31-000009', emiseLe: dateISO('2025-12-04') }),
      facture({ id: 'annulee', emiseLe: dateISO('2025-12-05') }),
      facture({ id: 'annulee-annulation', emiseLe: dateISO('2025-12-05'), montant: euros(-10_000), annuleEcriture: 'annulee' })
    ]);
    const r = repartirLesFactures([part('2025-11')], NOMS, f);
    expect(facturesARattacher(ligneDe(r, mois('2025-11')), INTERMEDIAIRE, f)).toEqual([]);
  });
});
