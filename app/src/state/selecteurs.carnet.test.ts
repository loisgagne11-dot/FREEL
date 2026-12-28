import { describe, expect, it } from 'vitest';
import { type DateISO, dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, type Recette, faitsVides } from './schema';
import { craDuMoisParMission } from './selecteurs.activite';
import { douzeMois, etatDuCarnet, totalDeLAnnee } from './selecteurs.carnet';

/** Midi, heure locale : `dateDuJour` lit l'horloge du poste. */
const LE_10_JUIN = new Date('2026-06-10T12:00:00');

const SEMAINE_PLEINE = { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 } as const;

const mission = (m: Partial<Mission> & { readonly id: string }, parJour: Record<string, number> = SEMAINE_PLEINE,
  ajustements: Mission['entites'][number]['ajustements'] = {}): Mission => ({
  clientId: null, clientNom: `Client ${m.id}`, description: `Mission ${m.id}`, tjm: euros(500),
  debut: dateISO('2026-06-01'), fin: dateISO('2026-06-30'), statut: 'active',
  joursCommandes: null, preavisFinJours: null, reconduction: null, probabilite: null,
  ...m,
  entites: m.entites ?? [{
    id: `${m.id}-co1`, nom: '', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{
      du: m.debut ?? dateISO('2026-06-01'), au: m.fin ?? dateISO('2026-12-31'), parJour, tjm: null
    }],
    ajustements
  }]
});

const faits = (missions: readonly Mission[], o: Partial<Faits> = {}): Faits => ({ ...faitsVides(), missions, ...o });
const ligne = (f: Faits, id: string) => etatDuCarnet(f, LE_10_JUIN).lignes.find((l) => l.mission.id === id);

/**
 * Les jours faits se lisent sur le planning — le même que celui du CRA et de
 * la facture du mois. Un second compte finirait par dire 28,5 jours faits sur
 * la liste et 27 sur le compte rendu envoyé au client.
 */
describe('les jours faits d’une mission', () => {
  it('sont ceux du planning jusqu’à aujourd’hui inclus, ajustements, demi-journées et congés compris', () => {
    // Du lundi 1er au mercredi 10 juin : huit jours ouvrés. Le 3, une
    // demi-journée ; le 9, un congé posé.
    const f = faits([mission({ id: 'a' }, SEMAINE_PLEINE, { '2026-06-03': { quotite: 0.5 } })],
      { conges: [{ date: dateISO('2026-06-09'), quotite: 1 }] });
    expect(ligne(f, 'a')?.joursFaits).toBe(6.5);
  });

  it('disent, pour un mois clos, exactement ce que dit le compte rendu', () => {
    const m = mission({ id: 'a', debut: dateISO('2026-05-01'), fin: dateISO('2026-05-31') }, { lun: 1, mer: 0.5 },
      { '2026-05-20': { quotite: 1 } });
    const cra = craDuMoisParMission(faits([m]), mois('2026-05'))[0]?.cra.totalJours;
    expect(ligne(faits([m]), 'a')?.joursFaits).toBe(cra);
  });

  it('n’existent pas pour un prospect', () => {
    expect(ligne(faits([mission({ id: 'p', statut: 'prospect', joursCommandes: 25 })]), 'p')?.joursFaits).toBeNull();
  });
});

describe('le carnet signé, sur les faits', () => {
  /* Un prospect — même avec un rythme, un volume, une probabilité — n'entre
     ni dans les jours, ni dans les euros, ni dans les jours signés par mois. */
  it('ne compte jamais un prospect', () => {
    const signee = mission({ id: 'a', joursCommandes: 20 });
    const seule = etatDuCarnet(faits([signee]), LE_10_JUIN);
    const avecProspect = etatDuCarnet(faits([signee, mission({
      id: 'p', statut: 'prospect', joursCommandes: 25, probabilite: 90,
      debut: dateISO('2026-06-01'), fin: dateISO('2026-12-31')
    })]), LE_10_JUIN);
    expect(avecProspect.carnet).toEqual(seule.carnet);
    expect(avecProspect.joursSignes.slice(0, 1)).toEqual(seule.joursSignes.slice(0, 1));
  });

  it('prend le volume commandé quand il est connu, le planning restant sinon', () => {
    // Huit jours faits au 10 juin ; quatorze ouvrés encore jusqu'au 30.
    const f = faits([mission({ id: 'v', joursCommandes: 20 }), mission({ id: 'p' })]);
    expect(ligne(f, 'v')?.reste).toMatchObject({ statut: 'publie', valeur: 12 });
    expect(ligne(f, 'p')?.reste).toMatchObject({ statut: 'publie', valeur: 14 });
    expect(etatDuCarnet(f, LE_10_JUIN).carnet).toMatchObject({ jours: 26, euros: 13000 });
  });

  it('compte une mission sans fin par son planning, douze mois au plus', () => {
    const ouverte = mission({ id: 'o', fin: null });
    const longue = mission({ id: 'l', debut: dateISO('2028-01-03'), fin: dateISO('2028-01-07') });
    const sansBout = { ...ouverte, entites: ouverte.entites.map((e) => ({ ...e, rythmes: e.rythmes.map((r) => ({ ...r, au: dateISO('2029-12-31') })) })) };
    const seule = etatDuCarnet(faits([sansBout]), LE_10_JUIN).carnet.jours;
    expect(seule).toBeGreaterThan(200);
    // Une autre mission, finissant en 2028, n'allonge pas celle-ci : cinq jours de plus au mieux, pas trois cents.
    const deux = etatDuCarnet(faits([sansBout, longue]), LE_10_JUIN).carnet.jours;
    expect(deux - seule).toBeGreaterThan(4);
    expect(deux - seule).toBeLessThanOrEqual(5);
  });

  /* Le propriétaire, 23/12 : « les jours de travail effectif ». 254 jours ouvrés annoncés
     pour 2027, dont vingt-cinq de vacances que personne ne vendra. */
  it('retire les congés de Réglages encore à poser : 229 jours pour une année pleine, pas 254', () => {
    const m = mission({ id: 'a', debut: dateISO('2027-01-01'), fin: dateISO('2027-12-31') });
    const lePremier = new Date(2026, 11, 31, 12);
    const jours = (o: Partial<Faits> = {}) => etatDuCarnet(faits([m], o), lePremier).carnet.jours;
    expect(jours({ joursDeReposParAn: 0 })).toBe(254);
    expect(jours({ joursDeReposParAn: 25 })).toBeCloseTo(229, 6);
    // Un congé posé consomme le nombre : cinq jours posés ne se retirent pas deux fois.
    const conges = ['02', '03', '04', '05', '06'].map((j) => ({ date: dateISO(`2027-08-${j}`), quotite: 1 }));
    expect(Math.abs(jours({ joursDeReposParAn: 25, conges }) - 229)).toBeLessThan(0.5);
  });

  it('un volume commandé reste dû en entier', () => {
    const m = mission({ id: 'v', debut: dateISO('2027-01-01'), fin: dateISO('2027-12-31'), joursCommandes: 60 });
    const e = etatDuCarnet(faits([m]), new Date(2026, 11, 31, 12));
    expect(e.carnet).toMatchObject({ jours: 60, euros: 30_000 });
    // Ce qui est posé chez le client final reste entier lui aussi.
    expect(e.lignes[0]?.parClient[0]?.jours).toBe(254);
  });

  it('valorise chaque jour au tarif de sa date', () => {
    const m = mission({ id: 'h' });
    const hausse = { ...m, entites: m.entites.map((e) => ({ ...e, rythmes: [
      { du: dateISO('2026-06-01'), au: dateISO('2026-06-19'), parJour: SEMAINE_PLEINE, tjm: null },
      { du: dateISO('2026-06-20'), au: dateISO('2026-06-30'), parJour: SEMAINE_PLEINE, tjm: euros(600) }
    ] })) };
    // Sept jours à 500 €, sept à 600 €.
    expect(etatDuCarnet(faits([hausse]), LE_10_JUIN).carnet).toMatchObject({ jours: 14, euros: 7700 });
  });

  it('dit « sans date de fin » d’une mission sans volume, ni fin, ni planning', () => {
    const f = faits([mission({ id: 'o', fin: null, entites: [] })]);
    expect(ligne(f, 'o')?.reste).toEqual({ statut: 'refuse', motif: 'sans date de fin' });
    expect(etatDuCarnet(f, LE_10_JUIN).carnet).toMatchObject({ jours: 0, sansFinFixee: ['Mission o'] });
    expect(etatDuCarnet(f, LE_10_JUIN).visibilite).toMatchObject({ type: 'sans_fin' });
  });
});

/**
 * La rangée « Jours signés » : le mois courant compte en entier — c'est
 * l'occupation du mois qu'on lit en regard —, les suivants au planning.
 */
describe('les jours signés par mois', () => {
  it('comptent le mois courant entier, puis zéro tant qu’un contrat court, puis rien', () => {
    const f = faits([
      mission({ id: 'a', fin: dateISO('2026-07-31') }, { lun: 1, mar: 1 }),
      mission({ id: 'p', statut: 'prospect', debut: dateISO('2026-09-01'), fin: dateISO('2026-09-30') })
    ]);
    const e = etatDuCarnet(f, LE_10_JUIN);
    expect(e.mois[0]).toBe('2026-06');
    // Juin : cinq lundis, cinq mardis ; juillet : quatre et quatre, moins le
    // mardi 14, férié.
    expect(e.joursSignes.slice(0, 5)).toEqual([10, 7, 0, 0, null]);
  });

  /* Le mois courant se lit en regard de la tuile d'occupation : une mission
     terminée le 5 juin a bien travaillé en juin, et les deux nombres doivent
     être le même. */
  it('disent pour le mois courant les jours de l’occupation, mission terminée dans le mois comprise', () => {
    const f = faits([
      mission({ id: 'a', fin: dateISO('2026-07-31') }, { lun: 1 }),
      mission({ id: 't', statut: 'terminee', fin: dateISO('2026-06-05') }, { jeu: 1, ven: 1 })
    ]);
    const e = etatDuCarnet(f, LE_10_JUIN);
    expect(e.joursSignes[0]).toBe(7);
    expect(e.joursSignes[0]).toBe(douzeMois(f, mois('2026-06'), e.aujourdhui)[0]?.jours);
  });
});

/** Seule une mission achevée a quelque chose « à facturer ». */
describe('ce qui attend sa facture', () => {
  const facture = (montant: number, emiseLe: DateISO): Recette => ({
    id: `r-${emiseLe}`, clientNom: 'Client c', libelle: 'Prestation', montant: euros(montant),
    emiseLe, encaisseeLe: null, modeReglement: null, numero: `F-${emiseLe}`
  });

  it('se dit sur une mission dont le volume est atteint, moins ce qui est déjà facturé', () => {
    const m = mission({ id: 'c', joursCommandes: 3 }, { lun: 1 }); // lundis 1er et 8 : 2 jours
    const atteint = mission({ id: 'c', joursCommandes: 2 }, { lun: 1 });
    expect(ligne(faits([m]), 'c')?.etat).toMatchObject({ type: 'fin_annoncee' });
    expect(ligne(faits([atteint]), 'c')?.etat).toEqual({ type: 'a_facturer', montant: 1000 });
    expect(ligne(faits([atteint], { recettes: [facture(400, dateISO('2026-06-08'))] }), 'c')?.aFacturer).toBe(600);
  });
});

/**
 * JUSQU'OÙ LE PLANNING EST REMPLI (décision 62).
 *
 * « Couvert, sans date de fin » était vrai du contrat et faux du travail : le
 * rythme s'arrêtait en juin et rien ne le montrait. Le dernier jour posé, et les
 * suites de jours d'où la barre tire son plein, le disent.
 */
describe('ce qui est au planning', () => {
  const plage = (du: string, au: string, parJour: Record<string, number>, tjm: number | null = null) =>
    ({ du: dateISO(du), au: dateISO(au), parJour, tjm: tjm === null ? null : euros(tjm) });
  const chez = (id: string, nom: string, rythmes: Mission['entites'][number]['rythmes']): Mission['entites'][number] =>
    ({ id, nom, couleur: '', adresse: '', contact: '', email: '', telephone: '', rythmes, ajustements: {} });

  it('s’arrête au dernier jour posé, même quand la mission n’a pas de fin', () => {
    const f = faits([mission({ id: 'a', fin: null, entites: [chez('x', '', [plage('2026-06-01', '2026-08-31', { mar: 1 })])] })]);
    // Le 25 août est le dernier mardi de la plage.
    expect(ligne(f, 'a')?.dernierJour).toBe('2026-08-25');
    expect(etatDuCarnet(f, LE_10_JUIN).dernierJour).toBe('2026-08-25');
  });

  it('ne compte pas un prospect dans « planifié jusqu’au »', () => {
    const f = faits([mission({ id: 'p', statut: 'prospect', fin: dateISO('2026-09-30') })]);
    expect(etatDuCarnet(f, LE_10_JUIN).dernierJour).toBeNull();
  });

  /* Close avant l'heure, elle garde son rythme : rien n'y sera travaillé. */
  it('ni une mission terminée avant sa fin', () => {
    const f = faits([mission({ id: 't', statut: 'terminee', fin: dateISO('2026-09-30') })]);
    expect(etatDuCarnet(f, LE_10_JUIN).dernierJour).toBeNull();
  });

  it('coupe la barre au mois sans aucun jour', () => {
    const f = faits([mission({ id: 'a', fin: null, entites: [chez('x', '', [
      plage('2026-06-01', '2026-06-30', { lun: 1 }), plage('2026-09-01', '2026-10-31', { lun: 1 })
    ])] })]);
    expect(ligne(f, 'a')?.suites.map((s) => [s.du.slice(0, 7), s.au.slice(0, 7)]))
      .toEqual([['2026-06', '2026-06'], ['2026-09', '2026-10']]);
  });

  /* Deux clients finaux dans une mission, chacun son tarif : leurs parts font
     le reste de la mission, au centime. */
  it('répartit ce qui reste à produire entre les clients finaux, chacun à son tarif', () => {
    const l = ligne(faits([mission({ id: 'a', entites: [
      chez('x', 'Atelier Fictif', [plage('2026-06-01', '2026-06-30', { lun: 1 })]),
      chez('y', 'Studio Fictif', [plage('2026-06-01', '2026-06-30', { ven: 1 }, 600)])
    ] })]), 'a');
    // Après le 10 juin : lundis 15, 22, 29 ; vendredis 12, 19, 26.
    expect(l?.parClient.map((c) => [c.entite.nom, c.jours, c.valeur]))
      .toEqual([['Atelier Fictif', 3, 1500], ['Studio Fictif', 3, 1800]]);
    expect(l?.valeurDuReste).toBe(3300);
  });
});

describe('les douze mois', () => {
  it('disent les jours et l’occupation de chaque mois, puis rien au-delà des contrats', () => {
    const f = faits([mission({ id: 'a', fin: dateISO('2026-07-31') }, { lun: 1, mar: 1 })]);
    const m = douzeMois(f, mois('2026-06'), dateISO('2026-06-10'));
    expect(m).toHaveLength(12);
    expect(m.slice(0, 3).map((x) => x.jours)).toEqual([10, 7, null]);
    // Dix jours sur les vingt-deux ouvrés de juin 2026.
    expect(m[0]?.occupation).toBeCloseTo(10 / 22);
    expect(m[2]?.occupation).toBeNull();
  });
});

describe('ce qu’ont facturé les missions closes', () => {
  /* Deux missions closes du même client en même temps : la facture relève des
     deux, et l'additionner par ligne la compterait deux fois. */
  it('compte une fois une facture partagée entre deux missions', () => {
    const close = (id: string) => mission({ id, clientNom: 'Client commun', statut: 'terminee', debut: dateISO('2026-03-01'), fin: dateISO('2026-03-31') });
    const r: Recette = {
      id: 'r1', clientNom: 'Client commun', libelle: 'Prestation', montant: euros(2400), emiseLe: dateISO('2026-03-31'),
      encaisseeLe: null, modeReglement: null, numero: 'F-1'
    };
    const e = etatDuCarnet(faits([close('a'), close('b')], { recettes: [r] }), LE_10_JUIN);
    expect(e.lignes.map((l) => l.facture)).toEqual([2400, 2400]);
    expect(e.factureDesCloses).toBe(2400);
  });
});

/**
 * « 229 jours » : tout 2027 ou pas, congés retirés ou non ? La carte disait 254
 * et la fiche 229, sans un mot entre les deux (28/12).
 */
describe('le calcul d’une année', () => {
  const LE_28_DECEMBRE = new Date('2026-12-28T12:00:00');
  const longue = (o: Partial<Mission> = {}) => mission({ id: 'a', fin: dateISO('2027-12-31'), ...o });
  const planning2027 = (o: Partial<Mission> = {}) => longue({ entites: [{
    id: 'e', nom: '', couleur: '', adresse: '', contact: '', email: '', telephone: '', ajustements: {},
    rythmes: [{ du: dateISO('2026-06-01'), au: dateISO('2027-12-31'), parJour: SEMAINE_PLEINE, tjm: null }]
  }], ...o });
  const total = (f: Faits, annee: string, quand = LE_28_DECEMBRE) => {
    const e = etatDuCarnet(f, quand);
    return { e, t: totalDeLAnnee(e, douzeMois(f, mois(`${annee}-01`), e.aujourdhui)) };
  };
  const conges = (jours: readonly string[]) => jours.map((d) => ({ date: dateISO(d), quotite: 1 }));

  it('va de 254 jours au planning à 229 à produire, congés de Réglages retirés', () => {
    const { t, e } = total(faits([planning2027()]), '2027');
    expect(t).toMatchObject({ annee: 2027, planning: 254, faits: 0 });
    expect(t.congesAPoser).toBeCloseTo(25);
    expect(t.aProduire).toBeCloseTo(229);
    expect(t.valeur).toBeCloseTo(114_500);
    expect(t.horsCompte).toBeCloseTo(0);
    // La fiche : les mêmes jours, plus les trois qui restent en décembre.
    expect(e.lignes[0]?.parAnnee.map((a) => [a.annee, Math.round(a.jours), a.du, a.au]))
      .toEqual([[2026, 3, '2026-12-29', '2026-12-31'], [2027, 229, '2027-01-04', '2027-12-31']]);
  });

  it('sépare les jours faits de ceux qui restent dans l’année en cours', () => {
    const { t } = total(faits([planning2027()]), '2026');
    expect(t.aProduire).toBe(3);
    expect(t.faits).toBe(t.planning - 3);
  });

  /* Dix jours posés en août : ils sont déjà hors du planning, il en reste quinze
     à retirer. Le mois d'août, compté comme si rien n'y était posé, n'en
     retirait que 14,4 — et l'année finissait à 229,6. */
  it('ne retire pas deux fois un congé posé, et retire tous les autres', () => {
    const poses = ['02', '03', '04', '05', '06', '09', '10', '11', '12', '13'].map((j) => `2027-08-${j}`);
    const { t, e } = total(faits([planning2027()], { conges: conges(poses) }), '2027');
    expect(t.planning).toBe(244);
    expect(t.congesAPoser).toBeCloseTo(15);
    expect(t.aProduire).toBeCloseTo(229);
    expect(e.lignes[0]?.parAnnee[1]?.congesPoses).toBe(10);
  });

  /* Sans date de fin, le reste s'arrête à douze mois : décembre 2027 est au
     planning et n'est pas compté. Sans cette part, il passait pour « déjà fait ». */
  it('dit ce qui n’est pas compté d’une mission sans date de fin', () => {
    const { t, e } = total(faits([planning2027({ fin: null })]), '2027');
    expect(t.faits).toBe(0);
    expect(t.horsCompte).toBeCloseTo(23);
    expect(e.lignes[0]?.parAnnee.at(-1)?.au).toBe('2027-11-30');
  });

  it('a pour dernier nombre la somme des fiches', () => {
    const f = faits([planning2027(), mission({ id: 'b', fin: dateISO('2027-03-31') }, { lun: 1 }), mission({ id: 'p', statut: 'prospect' })]);
    const { e } = total(f, '2027');
    const reste = e.lignes.reduce((s, l) => s + (l.reste?.statut === 'publie' ? l.reste.valeur : 0), 0);
    expect(e.lignes.flatMap((l) => l.parAnnee).reduce((s, a) => s + a.jours, 0)).toBeCloseTo(reste);
  });
});
