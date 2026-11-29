import { describe, expect, it } from 'vitest';
import { type DateISO, dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from './schema';
import { brouillonsDeFacture } from './selecteurs.brouillon';
import { facturesARattacher, lignesDeFacturation } from './selecteurs.lignes';

/** Du lundi au vendredi, à 500 € la journée, chez un seul client. */
const mission = (du: string, au: string): Mission => ({
  id: 'm1', clientId: null, clientNom: 'Client France', description: 'Mission A',
  tjm: euros(500), debut: dateISO(du), fin: dateISO(au), statut: 'active',
  entites: [{
    id: 'm1-co', nom: 'Client France', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{ du: dateISO(du), au: dateISO(au), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500) }],
    ajustements: {}
  }]
});

const facture = (p: Partial<Recette> & { readonly id: string; readonly emiseLe: DateISO }): Recette => ({
  clientNom: 'Client France', libelle: 'Prestation', montant: euros(1000),
  encaisseeLe: null, modeReglement: null, numero: `F-${p.id}`, ...p
});

const faits = (recettes: readonly Recette[] = [], du = '2026-06-01', au = '2026-12-31'): Faits =>
  ({ ...faitsVides(), missions: [mission(du, au)], recettes });

const le = (jour: string): Date => new Date(`${jour}T09:00:00`);

/** Les mois des lignes à émettre que « À faire » rappelle, le plus ancien d'abord. */
const aEmettre = (f: Faits, jour: string): readonly string[] =>
  lignesDeFacturation(f, le(jour)).aEmettre.map((l) => l.mois);

describe('les lignes à émettre', () => {
  /*
   * LA LISTE QUI MANQUAIT. Qui émet dans un autre logiciel n'a plus de geste
   * « émettre » dans FREEL : rien ne lui disait que juillet avait été travaillé
   * et qu'aucune facture n'en était arrivée ici — ni au reste à rentrer, ni aux
   * relances, ni au livre des recettes.
   */
  it('une ligne par mois passé travaillé sans facture, le plus ancien d’abord', () => {
    expect(aEmettre(faits(), '2026-10-14')).toEqual(['2026-06', '2026-07', '2026-08', '2026-09']);
  });

  /*
   * UN MOIS FACTURÉ SORT DE LA LISTE — le mois que la facture COUVRE. Celle
   * d'août, émise le 2 septembre : lue à son émission, elle aurait fait sortir
   * septembre, et août serait resté à émettre pour toujours.
   */
  it('une ligne couverte sort de « à émettre », et seulement elle', () => {
    const f = faits([facture({ id: 'r1', emiseLe: dateISO('2026-09-02'), moisFacture: mois('2026-08'), emisePar: 'externe' })]);
    expect(aEmettre(f, '2026-10-14')).toEqual(['2026-06', '2026-07', '2026-09']);
    const aout = lignesDeFacturation(f, le('2026-10-14')).lignes.find((l) => l.mois === '2026-08');
    expect(aout?.statut).toBe('emise');
  });

  /* La facture qui ne dit pas son mois — toute facture d'avant — couvre celui
     de son émission, comme « facture déjà émise » le lisait déjà. */
  it('une facture sans mois dit couvre celui de son émission', () => {
    const f = faits([facture({ id: 'r1', emiseLe: dateISO('2026-07-31') })]);
    expect(aEmettre(f, '2026-10-14')).toEqual(['2026-06', '2026-08', '2026-09']);
  });

  /* Une facture annulée ne facture plus rien : la compter sortirait le mois
     de la liste alors qu'il est à refacturer. */
  it('une facture annulée par un avoir rend sa ligne à émettre', () => {
    const f = faits([
      facture({ id: 'r1', emiseLe: dateISO('2026-09-02'), moisFacture: mois('2026-08') }),
      facture({ id: 'r1-annulation', emiseLe: dateISO('2026-09-02'), montant: euros(-1000), annuleEcriture: 'r1' })
    ]);
    expect(aEmettre(f, '2026-10-14')).toContain('2026-08');
  });

  /*
   * LE MOIS EN COURS, DÈS QU'IL N'Y RESTE PLUS RIEN À FAIRE. Le 31 octobre
   * 2026 est un samedi : la facture d'octobre s'émet le vendredi 30, et
   * attendre la fin du calendrier la ferait manquer ce jour-là.
   */
  it('compte le mois en cours le jour où sa dernière journée est faite, pas avant', () => {
    expect(aEmettre(faits(), '2026-10-29')).not.toContain('2026-10');
    expect(lignesDeFacturation(faits(), le('2026-10-29')).lignes.some((l) => l.mois === '2026-10')).toBe(false);
    expect(aEmettre(faits(), '2026-10-30')).toContain('2026-10');
  });

  /* Au-delà d'un an, ce n'est plus un oubli : c'est un historique à reprendre,
     et trois ans listés mois par mois noieraient les derniers. */
  it('ne remonte pas au-delà des douze derniers mois', () => {
    const f = faits([], '2024-01-01', '2026-12-31');
    const liste = aEmettre(f, '2026-10-14');
    expect(liste[0]).toBe('2025-10');
    expect(liste).toHaveLength(12);
  });

  /* Sans journée travaillée, rien n'est à facturer : la liste ne s'invente pas. */
  it('n’invente rien sans planning', () => {
    expect(lignesDeFacturation({ ...faitsVides() }, le('2026-10-14')).lignes).toEqual([]);
  });
});

describe('l’historique se range sur ses lignes', () => {
  /*
   * Hors de la fenêtre d'un an, une ligne sans facture ne naît pas ; une ligne
   * qui en porte une, si : c'est ainsi que les factures reprises apparaissent
   * déjà émises et encaissées, au lieu de s'entasser à part.
   */
  it('un mois ancien n’apparaît que s’il porte une facture', () => {
    // Une seconde mission, chez un autre payeur, travaillée le même mois ancien.
    const autre: Mission = { ...mission('2024-01-01', '2026-12-31'), id: 'm2', clientNom: 'Autre Client Démo' };
    const f: Faits = {
      ...faits([facture({ id: 'r1', emiseLe: dateISO('2024-03-29'), moisFacture: mois('2024-03'), encaisseeLe: dateISO('2024-04-20') })],
        '2024-01-01', '2026-12-31'),
      missions: [mission('2024-01-01', '2026-12-31'), autre]
    };
    const lignes = lignesDeFacturation(f, le('2026-10-14')).lignes;
    expect(lignes.find((l) => l.mois === '2024-03')?.statut).toBe('encaissee');
    // Sa facture fait naître la ligne de mars 2024 du payeur qui l'a reçue, pas celle de l'autre.
    expect(lignes.filter((l) => l.mois === '2024-03').map((l) => l.payeur)).toEqual(['Client France']);
    expect(lignes.some((l) => l.mois === '2024-02')).toBe(false);
  });

  /* Une facture émise en avance pour le mois en cours se voit sur sa ligne, avant même la fin du mois. */
  it('le mois en cours porte sa ligne dès qu’une facture la couvre', () => {
    const f = faits([facture({ id: 'r1', emiseLe: dateISO('2026-10-02'), moisFacture: mois('2026-10') })]);
    expect(lignesDeFacturation(f, le('2026-10-14')).lignes.some((l) => l.mois === '2026-10')).toBe(true);
    expect(aEmettre(f, '2026-10-14')).not.toContain('2026-10');
  });
});

describe('le montant d’une ligne', () => {
  /* Une seule valorisation du planning : la ligne et le brouillon du même mois disent le même nombre. */
  it('est celui du brouillon du même mois, au centime', () => {
    const ligne = lignesDeFacturation(faits(), le('2026-10-14')).lignes.find((l) => l.mois === '2026-07');
    const [b] = brouillonsDeFacture(faits(), mois('2026-07'));
    expect(ligne?.montant).toBe(b?.total);
    expect(ligne?.jours).toBe(22);
    expect(ligne?.nom).toBe('Mission A — juillet 2026');
  });
});

describe('l’écart se mesure aux tarifs du planning', () => {
  /*
   * LE TARIF DE LA PLAGE, PAS CELUI DE LA MISSION. La mission dit 450 €, la
   * plage 500 € : le planning valorise à 500 €, et un écart traduit en jours au
   * tarif de la mission tomberait à côté — 500 € d'écart y feraient « environ
   * 1 j » au lieu d'exactement un.
   */
  it('le tarif d’une ligne est celui qui valorise ses journées, et retombe sur son montant', () => {
    const f: Faits = { ...faits(), missions: [{ ...mission('2026-06-01', '2026-12-31'), tjm: euros(450) }] };
    const juin = lignesDeFacturation(f, le('2026-10-14')).lignes.find((l) => l.mois === '2026-06');
    expect(juin?.tarifs).toEqual([500]);
    expect(juin?.montant).toBe((juin?.jours ?? 0) * 500);
  });

  /*
   * UN TJM QUI CHANGE AU 16 JUILLET. Dix jours à 500 €, douze à 600 € : la
   * ligne a deux tarifs, et un écart de 600 € n'y fait ni une journée ni
   * douze onzièmes. Il se dit en euros seulement.
   */
  it('deux tarifs dans le mois : l’écart se dit en euros, sans jours', () => {
    const base = mission('2026-06-01', '2026-12-31');
    const entite = base.entites[0] as Mission['entites'][number];
    const deuxTarifs: Mission = {
      ...base,
      entites: [{
        ...entite,
        rythmes: [
          { ...(entite.rythmes[0] as Mission['entites'][number]['rythmes'][number]), au: dateISO('2026-07-15') },
          { du: dateISO('2026-07-16'), au: dateISO('2026-12-31'), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(600) }
        ]
      }]
    };
    const f: Faits = {
      ...faits([facture({ id: 'r1', emiseLe: dateISO('2026-07-31'), moisFacture: mois('2026-07'), montant: euros(12_800) })]),
      missions: [deuxTarifs]
    };
    const juillet = lignesDeFacturation(f, le('2026-10-14')).lignes.find((l) => l.mois === '2026-07');
    expect(juillet?.tarifs).toEqual([500, 600]);
    expect(juillet?.montant).toBe(10 * 500 + 12 * 600);
    expect(juillet?.ecart).toMatchObject({ montant: 600, enJours: null });
  });
});

describe('une facture déjà au livre, qui ne dit pas son mois', () => {
  /*
   * La facture de juillet émise le 3 août, d'avant le schéma 29 : elle couvre
   * août à défaut de mieux, et juillet reste à émettre. L'enregistrer de
   * nouveau en ferait un doublon sous un autre numéro.
   */
  it('se propose pour la ligne à émettre qui la précède', () => {
    const f = faits([facture({ id: 'r1', emiseLe: dateISO('2026-08-03') })]);
    const etat = lignesDeFacturation(f, le('2026-10-14'));
    const juillet = etat.lignes.find((l) => l.mois === '2026-07');
    if (juillet === undefined) throw new Error('juillet devrait attendre');
    expect(facturesARattacher(etat, juillet).map((r) => r.id)).toEqual(['r1']);
  });
});
