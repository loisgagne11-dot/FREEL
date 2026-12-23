import { beforeEach, describe, expect, it } from 'vitest';
import { type Mois, dateISO, euros, mois } from '../domain/types';
import { formuler } from '../domain/calculs/aTraiter.libelles';
import { ecritureDAnnulation } from '../domain/calculs/ecritureRecette';
import { type Client, type Faits, type Recette, faitsVides } from './schema';
import { useFaits } from './store';
import { corrigerFacture } from './ecritures.lignes';
import { fixerTvaACharge } from './ecritures.tvaACharge';
import { noterTvaNonDue, revenirSurTvaNonDue } from './ecritures.tvaNonDue';
import { aTraiter } from './selecteurs.aTraiter';
import { origineDuPassage } from './selecteurs.passageTva';
import { seuilsDeLAnnee } from './selecteurs.tresorerie';
import { caEncaisseAnnee, debutTvaLe, encaissementsRecus, tvaDueNonPortee, tvaSupposeeDesEncaissementsSansTva } from './selecteurs';

/* Valeurs fictives, celles de la planche `tva-due-ou-pas` : 43 500 € encaissés
   le 12 septembre 2026, seuil majoré à 41 250 €. */
const r = (id: string, le: string, montant: number, o: Partial<Recette> = {}): Recette => ({
  id, clientNom: 'Atelier Exemple', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(le), encaisseeLe: dateISO(le), modeReglement: 'virement', numero: `F-${id}`, ...o
});
const client = (nom: string, pays: string): Client =>
  ({ id: nom, nom, adresse: '', siret: '', email: '', delaiPaiement: 'net_30', pays, tvaIntracom: '' });
const LIGNES = [
  ['01-15', 4800], ['02-15', 4800], ['03-16', 5100], ['04-15', 4800], ['05-15', 4500], ['06-15', 5100],
  ['07-15', 5400], ['08-18', 4200], ['09-12', 4800]
] as const;
const base: Faits = {
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2024-03-03') },
  clients: [client('Atelier Exemple', ''), client('Studio Belge Exemple', 'BE')],
  recettes: [
    ...LIGNES.map(([j, m], i) => r(`e${i + 1}`, `2026-${j}`, m, { moisFacture: `2026-${j.slice(0, 2)}` as Mois, tvaCollectee: euros(0) })),
    r('doute', '2026-09-30', 3600, { encaisseeLe: dateISO('2026-10-28') })
  ]
};
// La facture du 12 septembre porte août : c'est elle qui fait dépasser, elle n'en doit pas.
const faits: Faits = { ...base, recettes: base.recettes.map((x) => (x.id === 'e9' ? { ...x, moisFacture: mois('2026-08') } : x)) };
const DECEMBRE = new Date('2026-12-15T10:00:00');
const actuel = (): Faits => useFaits.getState().faits;
const sienne = (): Recette => actuel().recettes.find((x) => x.id === 'doute') as Recette;
const alerte = (f: Faits) => aTraiter(f, DECEMBRE).find((s) => s.id === 'tva-a-regulariser');

describe('« la TVA n’était pas due »', () => {
  beforeEach(() => useFaits.setState({ faits }));

  it('un travail terminé la veille du passage lève l’alerte et la provision, sans toucher au chiffre d’affaires', () => {
    expect(alerte(faits)?.nombre).toBe(1);
    expect(tvaSupposeeDesEncaissementsSansTva(faits)).toBeCloseTo(600, 2);
    expect(noterTvaNonDue('doute', { raison: 'acheve', acheveLe: dateISO('2026-09-11') })).toBeNull();
    expect(alerte(actuel())).toBeUndefined();
    expect(tvaSupposeeDesEncaissementsSansTva(actuel())).toBe(0);
    expect(caEncaisseAnnee(actuel(), 2026)).toBe(caEncaisseAnnee(faits, 2026));
    expect(debutTvaLe(actuel())).toBe('2026-09-12');
  });

  it('refuse le jour même du passage, et n’écrit rien', () => {
    expect(noterTvaNonDue('doute', { raison: 'acheve', acheveLe: dateISO('2026-09-12') })).toMatch(/elle est due sur ce travail/u);
    expect(actuel()).toBe(faits);
  });

  it('au mois, août lève l’alerte et septembre non : le mois du passage est taxé en entier', () => {
    expect(noterTvaNonDue('doute', { raison: 'mois', mois: mois('2026-09') })).toMatch(/n’est pas avant ton passage/u);
    expect(noterTvaNonDue('doute', { raison: 'mois', mois: mois('2026-08') })).toBeNull();
    expect(alerte(actuel())).toBeUndefined();
  });

  it('refuse une réponse vide ou une date qui n’existe pas', () => {
    expect(noterTvaNonDue('doute', { raison: 'exoneree', texte: '  ' })).toMatch(/texte qui exonère/u);
    expect(noterTvaNonDue('doute', { raison: 'acheve', acheveLe: '2026-02-31' as never })).toMatch(/jour où le travail/u);
    expect(noterTvaNonDue('doute', { raison: 'mois', mois: '' as never })).toMatch(/mois du travail/u);
    expect(actuel()).toBe(faits);
  });

  it('se reprend à l’identique', () => {
    noterTvaNonDue('doute', { raison: 'exoneree', texte: 'CGI, art. 261, 4-4° a' });
    expect(alerte(actuel())).toBeUndefined();
    expect(revenirSurTvaNonDue('doute')).toBeNull();
    expect(actuel().recettes).toEqual(faits.recettes);
    expect(alerte(actuel())?.nombre).toBe(1);
  });

  it('un encaissement corrigé qui avance le passage fait revenir l’alerte : la réponse est un fait, pas un silence', () => {
    noterTvaNonDue('doute', { raison: 'acheve', acheveLe: dateISO('2026-09-04') });
    const f = { ...actuel(), recettes: [...actuel().recettes, r('oubliee', '2026-07-20', 8000, { moisFacture: mois('2026-07'), tvaCollectee: euros(1600) })] };
    expect(debutTvaLe(f)).toBe('2026-07-20');
    expect(tvaDueNonPortee(f)(sienne())).toBe(true);
  });

  it('hors de France, le pays s’écrit sur la fiche ; sans fiche ou en France, refus', () => {
    expect(noterTvaNonDue('doute', { raison: 'hors_france', pays: 'fr' })).toMatch(/la TVA y est due/u);
    expect(noterTvaNonDue('doute', { raison: 'hors_france', pays: 'B' })).toMatch(/deux lettres/u);
    useFaits.setState({ faits: { ...faits, clients: [] } });
    expect(noterTvaNonDue('doute', { raison: 'hors_france', pays: 'BE' })).toMatch(/pas de fiche/u);
    useFaits.setState({ faits });
    expect(noterTvaNonDue('doute', { raison: 'hors_france', pays: 'be' })).toBeNull();
    expect(actuel().clients[0]?.pays).toBe('BE');
    expect(sienne().tvaNonDue ?? null).toBeNull();
  });

  it('dite non due, « à ta charge » se refuse', () => {
    noterTvaNonDue('doute', { raison: 'mois', mois: mois('2026-08') });
    expect(fixerTvaACharge('doute')).toMatch(/ne doit pas de TVA/u);
  });

  it('le mois facturé corrigé ensuite l’emporte sur la réponse', () => {
    useFaits.setState({ faits: { ...faits, recettes: faits.recettes.map((x) => (x.id === 'doute' ? { ...x, emisePar: 'externe' as const } : x)) } });
    noterTvaNonDue('doute', { raison: 'mois', mois: mois('2026-08') });
    const s = sienne();
    expect(corrigerFacture('doute', {
      numero: s.numero, emiseLe: dateISO('2026-09-30'), echeanceLe: dateISO('2026-10-30'), clientNom: s.clientNom,
      moisFacture: mois('2026-10'), montant: s.montant
    }, dateISO('2026-12-15'))).toBeNull();
    expect(alerte(actuel())?.nombre).toBe(1);
  });

  it('l’avoir d’une facture exonérée ne fait pas baisser le cumul du seuil', () => {
    noterTvaNonDue('doute', { raison: 'exoneree', texte: 'CGI, art. 261' });
    const somme = (f: Faits) => encaissementsRecus(f).reduce((t, x) => t + x.montant, 0);
    const avoir = ecritureDAnnulation(sienne(), dateISO('2026-11-02'), 'avoir');
    expect(somme({ ...actuel(), recettes: [...actuel().recettes, avoir] })).toBe(somme(actuel()));
  });
});

describe('le seuil de TVA ne compte que les opérations situées en France', () => {
  const belge = r('be', '2026-05-20', 9000, { clientNom: 'Studio Belge Exemple', tvaCollectee: euros(0) });
  const f: Faits = { ...faits, recettes: [...faits.recettes, belge] };

  it('9 000 € facturés en Belgique n’avancent pas le passage', () => {
    expect(debutTvaLe(f)).toBe('2026-09-12');
    // En France, les mêmes 9 000 € l'auraient avancé à juillet.
    expect(debutTvaLe({ ...f, clients: [] })).toBe('2026-07-15');
  });

  it('le plafond micro les compte, les seuils de TVA non, encaissé comme attendu', () => {
    const attendue = { ...r('be2', '2026-12-01', 2000, { clientNom: 'Studio Belge Exemple' }), encaisseeLe: null, echeanceLe: dateISO('2026-12-20') };
    const l = seuilsDeLAnnee({ ...f, recettes: [...f.recettes, attendue] }, DECEMBRE).lignes;
    const de = (nom: string) => l.find((x) => x.nom === nom);
    expect([de('plafond')?.encaisse, de('plafond')?.projete]).toEqual([56100, 58100]);
    expect([de('majore')?.encaisse, de('majore')?.projete]).toEqual([47100, 47100]);
  });

  it('l’alerte « seuil de TVA » non plus', () => {
    const debut = { ...f, recettes: f.recettes.filter((x) => x.encaisseeLe !== null && x.encaisseeLe < '2026-08-01') };
    // 34 500 € en France, 43 500 € en tout : le majoré n'est pas franchi.
    const seuil = (g: Faits) => aTraiter(g, new Date('2026-07-31T10:00:00')).find((s) => s.id === 'seuil-tva');
    expect(seuil(debut)?.donnees['franchi'] ?? false).toBe(false);
  });
});

describe('d’où vient la date du passage', () => {
  it('majoré : les lignes jusqu’à celle qui dépasse, et leur cumul', () => {
    const o = origineDuPassage(faits)?.franchissement;
    expect(o).toMatchObject({ due: '2026-09-12', le: '2026-09-12', seuil: 'majore', cumul: 43500, prorata: false });
    expect(o?.encaissements.map((e) => e.cumul)).toEqual([4800, 9600, 14700, 19500, 24000, 29100, 34500, 38700, 43500]);
    expect(o?.encaissements.filter((e) => e.depasse !== null).map((e) => [e.le, e.depasse]))
      .toEqual([['2026-08-18', 'base'], ['2026-09-12', 'majore']]);
  });

  it('seuil de base : le dépassement d’août rend la TVA due au 1er janvier suivant', () => {
    const f = { ...faits, recettes: faits.recettes.slice(0, 8) };
    expect(origineDuPassage(f)?.franchissement).toMatchObject({ due: '2027-01-01', le: '2026-08-18', annee: 2026, seuil: 'base', cumul: 38700 });
  });

  it('l’année de création : les seuils réduits aux jours d’activité', () => {
    const f = { ...faits, entreprise: { ...faits.entreprise, debutActivite: dateISO('2026-01-15') } };
    const o = origineDuPassage(f)?.franchissement;
    expect(o?.prorata).toBe(true);
    expect(o?.seuils.majore).toBe(Math.round(41250 * 351 / 365));
  });

  it('dit ce qui n’est pas compté, et l’option quand elle décide', () => {
    const f = { ...faits, recettes: [...faits.recettes, r('be', '2026-05-20', 1500, { clientNom: 'Studio Belge Exemple' })] };
    expect(origineDuPassage(f)).toMatchObject({ option: null, horsSeuil: 1500 });
    const opte = { ...f, entreprise: { ...f.entreprise, tvaDepuis: mois('2026-03') } };
    expect(origineDuPassage(opte)?.option).toBe('2026-03');
    expect(origineDuPassage({ ...faits, recettes: [] })).toBeNull();
  });
});

describe('l’alerte pose la question', () => {
  it('dit le jour du passage, et que le mois du travail est deviné', () => {
    const s = alerte(faits);
    const t = s === undefined ? null : formuler(s);
    expect(t).toEqual({
      intitule: '1 facture payée sans TVA, à vérifier', action: 'Vérifier',
      contexte: 'TVA due depuis le 12 septembre 2026. Le mois du travail n’est pas noté sur cette facture : s’il est d’avant, tu ne dois rien. Ouvre la facture pour répondre.'
    });
  });
});
