import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Mois, dateISO, euros } from '../domain/types';
import { recouvrementDe } from '../domain/calculs/recouvrement';
import { verifierConformite } from '../domain/calculs/livreRecettes';
import { commencerLeDemarrage, laisserOuverte, marquerRenseigne, neRienRappeler, reprendreLAnnee } from './ecritures.demarrage';
import { type Faits, faitsVides } from './schema';
import { motifRefusExterieur } from './schema.exterieur';
import { compteEnAttente, creditsLibres, moisAReprendre, periodesCloses, resteARenseigner } from './selecteurs.demarrage';
import { numeroSuivant } from './selecteurs.facture';
import { etatPilote } from './selecteurs.pilote';
import { aTraiter } from './selecteurs.aTraiter';
import { chargesDeLAnnee } from './selecteurs.analyse.charges';
import { vueClients } from './selecteurs.clients';
import { suivreAu } from './selecteurs.suivi';
import { useFaits } from './store';

const AUJOURDHUI = dateISO('2026-12-23');
const m = (x: string) => x as Mois;
const faits = () => useFaits.getState().faits;
const poser = (o: Partial<Faits> = {}, e: Partial<Faits['entreprise']> = {}) => {
  const v = faitsVides();
  useFaits.setState({
    faits: { ...v, entreprise: { ...v.entreprise, debutActivite: dateISO('2025-09-01'), urssafPeriodicite: 'trimestriel', ...e }, ...o },
    chargement: { phase: 'pret', migrationEffectuee: false }
  });
};
const total = (mois: string, ht: number | null, tva: number | null = 0) =>
  ({ mois: m(mois), horsTaxes: ht === null ? null : euros(ht), tva: tva === null ? null : euros(tva) });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-23T10:00:00Z')); poser(); });
afterEach(() => vi.useRealTimers());

describe('ce qui reste à renseigner', () => {
  it('ne s’ouvre que sur un dossier vide : un dossier en cours n’a rien à redire', () => {
    commencerLeDemarrage();
    expect(faits().aRenseigner).toBeUndefined();
    expect(resteARenseigner(faits())).toEqual([]);
    useFaits.setState({ faits: faitsVides() });
    commencerLeDemarrage();
    expect(resteARenseigner(faits())).toEqual(['entreprise', 'regime', 'mission', 'annee', 'foyer', 'iban']);
  });

  it('se vide par les faits, même saisis ailleurs', () => {
    poser({ aRenseigner: ['iban', 'foyer', 'vl'] });
    expect(resteARenseigner(faits())).toEqual(['vl', 'foyer', 'iban']);
    poser({ aRenseigner: ['iban', 'foyer', 'vl'] }, { iban: 'FR00', versementLiberatoire: true });
    expect(resteARenseigner(faits())).toEqual([]);
  });

  it('garde ouvert un « je ne sais pas », jusqu’à la réponse', () => {
    poser({ aRenseigner: ['regime', 'vl'] });
    marquerRenseigne('regime', 'vl');
    laisserOuverte('vl');
    expect(resteARenseigner(faits())).toEqual(['vl']);
    marquerRenseigne('vl');
    expect(faits().aRenseigner).toEqual([]);
  });

  it('se tait sur demande', () => {
    poser({ aRenseigner: ['iban'] });
    neRienRappeler();
    expect(resteARenseigner(faits())).toEqual([]);
  });

  it('refuse une liste fabriquée', () => {
    expect(motifRefusExterieur({ ...faitsVides(), aRenseigner: ['iban'] })).toBeNull();
    for (const x of ['iban', ['autre'], ['toString'], ['iban', 'iban'], [3]]) {
      expect(motifRefusExterieur({ ...faitsVides(), aRenseigner: x })).toMatch(/reste à renseigner/);
    }
  });
});

describe('reprendre l’année', () => {
  it('compte les totaux au chiffre d’affaires, sans écart au registre ni suite de numéros', () => {
    reprendreLAnnee({ totaux: [total('2026-01', 4000), total('2026-02', 3500.5), total('2026-03', 0), total('2026-04', null)], solde: null }, AUJOURDHUI);
    expect(faits().recettes.map((r) => [r.id, r.montant, r.encaisseeLe])).toEqual([
      ['reprise-2026-01', 4000, '2026-01-31'], ['reprise-2026-02', 3500.5, '2026-02-28']
    ]);
    expect(verifierConformite(faits().recettes)).toEqual([]);
    expect(numeroSuivant(faits(), { emiseLe: AUJOURDHUI })).toMatchObject({ statut: 'publie', valeur: '2026-001' });
  });

  it('se corrige sans doubler', () => {
    reprendreLAnnee({ totaux: [total('2026-01', 4000)], solde: null }, AUJOURDHUI);
    reprendreLAnnee({ totaux: [total('2026-01', 4200)], solde: null }, AUJOURDHUI);
    expect(faits().recettes.map((r) => r.montant)).toEqual([4200]);
  });

  /* Solde relevé le 10, total de décembre saisi le 23 : daté du 23, il s'ajoutait au solde qui le contenait. */
  it('ne recompte pas dans le solde le total du mois où il a été relevé', () => {
    reprendreLAnnee({ totaux: [total('2026-12', 3000)], solde: { montant: euros(5000), au: dateISO('2026-12-10') } }, AUJOURDHUI);
    expect(faits().recettes[0]?.encaisseeLe).toBe('2026-12-10');
    expect(etatPilote(faits()).tresorerie.solde).toBe(5000);
  });

  it('relie les lignes du relevé qui font exactement le total du mois', () => {
    const ligne = (id: string, date: string, montant: number) => ({
      id, date: dateISO(date), libelle: 'VIR DEMO', montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false
    }) as unknown as Faits['mouvementsBancaires'][number];
    poser({ mouvementsBancaires: [ligne('a', '2026-10-05', 1000), ligne('b', '2026-10-20', 500), ligne('c', '2026-11-05', 700)] });
    reprendreLAnnee({ totaux: [total('2026-10', 1500), total('2026-11', 600)], solde: null }, AUJOURDHUI);
    expect(creditsLibres(faits(), m('2026-10'))).toEqual([]);
    expect(creditsLibres(faits(), m('2026-11'))).toHaveLength(1);
    // Relié, le mois ne se réécrit plus : ses lignes désigneraient un autre total.
    reprendreLAnnee({ totaux: [total('2026-10', 9999)], solde: null }, AUJOURDHUI);
    expect(faits().recettes.find((r) => r.id === 'reprise-2026-10')?.montant).toBe(1500);
  });

  it('marque déclaré jusqu’à la période dite, à une date inconnue, et laisse la suite due', () => {
    expect(periodesCloses(faits(), AUJOURDHUI).map((p) => p.id)).toEqual(['2026-T3', '2026-T2', '2026-T1', '2025-T4', '2025-T3']);
    reprendreLAnnee({ totaux: [], solde: null, derniereDeclaree: '2026-T2' }, AUJOURDHUI);
    const d = faits().periodesDeclarees;
    expect(d.map((x) => x.periode).at(-1)).toBe('2026-06');
    expect(d.every((x) => x.nature === 'urssaf' && x.declareeLe === null)).toBe(true);
    reprendreLAnnee({ totaux: [], solde: null, derniereDeclaree: null }, AUJOURDHUI);
    expect(faits().periodesDeclarees).toEqual([]);
  });

  /* Déclaré le 5 décembre, prélevé le 31 : sans appel, ces cotisations se lisaient comme de l'argent à soi. */
  it('garde due la période déclarée dont le prélèvement est à venir', () => {
    poser({}, { urssafPeriodicite: 'mensuel' });
    reprendreLAnnee({ totaux: [total('2026-10', 1000), total('2026-11', 2000)], solde: null, derniereDeclaree: '2026-11' }, AUJOURDHUI);
    expect(faits().echeances).toHaveLength(1);
    expect(faits().echeances[0]).toMatchObject({ nature: 'urssaf', periode: '2026-11', payeeLe: null, echeanceLe: '2026-12-31' });
    expect(faits().echeances[0]?.montant).toBeGreaterThan(400);
  });

  it('sans réponse sur l’URSSAF, ne marque rien', () => {
    reprendreLAnnee({ totaux: [total('2026-01', 1)], solde: null }, AUJOURDHUI);
    expect(faits().periodesDeclarees).toEqual([]);
  });
});

it('sans réponse sur l’URSSAF, aucune période sans encaissement ne se dit en retard', () => {
  const enRetard = () => aTraiter(faits()).find((s) => s.id === 'periodes-a-declarer');
  poser({ aRenseigner: ['annee'] });
  expect(enRetard()).toBeUndefined();
  poser({ aRenseigner: [] });
  expect(enRetard()).toBeDefined();
});

it('le compte attend l’année, puis s’affiche', () => {
  poser({ aRenseigner: ['annee'] });
  expect(compteEnAttente(faits())).toBe(true);
  reprendreLAnnee({ totaux: [], solde: { montant: euros(100), au: AUJOURDHUI } }, AUJOURDHUI);
  expect(compteEnAttente(faits())).toBe(false);
});

it('ne propose ni les mois à venir, ni ceux d’avant l’activité', () => {
  expect(moisAReprendre(2025, dateISO('2025-09-01'), AUJOURDHUI)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12']);
  expect(moisAReprendre(2026, null, dateISO('2026-02-10'))).toEqual(['2026-01', '2026-02']);
});

/* Relevé en jouant le parcours : cinq totaux repris faisaient réclamer cinq modes
   de règlement, annoncer « payé en 0 jour » et compter un client de trop. */
it('les totaux repris ne réclament rien et ne se prennent pas pour un client', () => {
  poser({ aRenseigner: ['annee', 'foyer'] });
  reprendreLAnnee({ totaux: ['2026-01', '2026-02', '2026-03'].map((x) => total(x, 2000)), solde: null, derniereDeclaree: '2026-T3' }, AUJOURDHUI);
  const ids = aTraiter(faits()).map((s) => s.id);
  expect(ids).not.toContain('livre-recettes-incomplet');
  expect(ids).not.toContain('aucune-echeance');
  expect(ids).not.toContain('foyer-fiscal-incomplet');
  const v = vueClients(faits(), 2026);
  expect([...v.actifs, ...v.autres]).toEqual([]);
  expect(recouvrementDe(suivreAu(faits(), AUJOURDHUI)).delaiMedian).toBeNull();
});

it('dans l’Analyse, une période déclarée avant FREEL est payée ; seule la suivante est en retard', () => {
  poser({ aRenseigner: ['annee'] });
  reprendreLAnnee({ totaux: [total('2026-02', 2000), total('2026-08', 1000)], solde: null, derniereDeclaree: '2026-T2' }, AUJOURDHUI);
  const u = chargesDeLAnnee(faits(), 2026).charges.find((c) => c.cle === 'urssaf');
  expect(u?.paiements.map((p) => [p.obligation, p.etat])).toEqual([['urssaf-2026-T1', 'paye'], ['urssaf-2026-T3', 'en_retard']]);
});
