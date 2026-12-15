import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import type { EtatEtape, Etape, Obligation } from '../domain/calculs/obligations';
import { tauxEffortHcsf, verifierIntegriteHcsf } from '../domain/bareme/hcsf';
import { completerFaitsCourants } from './schema';
import { beneficeNetEntre, progressionSurLAnPasse } from './selecteurs.analyse';
import {
  etatDesDeclarations, porteLeLosange, repereHcsf, resultatParMoisEntier, synthese
} from './selecteurs.synthese';
import { valeurPubliee, valeurRefusee } from '../test/resolution';

/*
 * La Synthèse compose des sélecteurs existants ; ce qu'elle tient en propre,
 * ce sont quatre règles de justesse (avis critique du lot 70, points 5 et 6).
 * La démonstration commence le 1ᵉʳ octobre 2025, sous versement libératoire.
 */

const JUIN = new Date(2026, 5, 10, 12);
const DECEMBRE = new Date(2026, 11, 14, 12);
const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);

describe('le résultat ramené au mois', () => {
  /*
   * Au 10 juin, juin n'a ni ses encaissements ni ses dépenses. La maquette
   * divisait l'année à ce jour par six (3 013 €) : compter le mois entamé
   * dirait au banquier un revenu mensuel qui dépend du jour où il ouvre la page.
   */
  it('se divise par les seuls mois entiers — janvier à mai au 10 juin, jamais le mois entamé', () => {
    const r = valeurPubliee(resultatParMoisEntier(DEMO, mois('2026-01'), JUIN));
    expect([r.benefice.du, r.benefice.au, r.benefice.mois]).toEqual(['2026-01', '2026-05', 5]);
    const attendu = valeurPubliee(beneficeNetEntre(DEMO, mois('2026-01'), mois('2026-05'), JUIN));
    expect(r.parMois).toBeCloseTo(attendu.composition.benefice / 5, 6);
  });

  /* Le 10 janvier, aucun mois de l'année n'est fini : un « par mois » sur dix jours serait inventé. */
  it('s’abstient tant qu’aucun mois de la période n’est fini', () => {
    expect(valeurRefusee(resultatParMoisEntier(DEMO, mois('2026-01'), new Date(2026, 0, 10, 12))))
      .toMatch(/mois entier/u);
  });

  /* Les barres de « ce qui reste chaque mois » suivent la même règle : le mois en cours n'y est pas. */
  it('ne dessine que des mois finis, du début d’activité au mois dernier', () => {
    const s = synthese(DEMO, JUIN);
    expect(s.moisReels.map((m) => m.mois)).toEqual(
      ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05']
    );
  });
});

describe('le chiffre d’affaires de la page', () => {
  /* Une page qu'on montre à un banquier dit le même CA partout, hors taxes : les cartes, les barres, le résultat. */
  it('lit une seule assiette, hors taxes : la carte, les barres et le résultat de l’année tombent d’accord', () => {
    const s = synthese(DEMO, JUIN);
    const barres = s.caParMois.reduce((t, m) => t + m.encaisse, 0);
    expect(s.caADate).toBe(22720);
    expect(barres).toBe(s.caADate);
    expect(valeurPubliee(s.resteADate).composition.encaisse).toBe(s.caADate);
  });
});

describe('le losange ◇ d’un résultat mensuel', () => {
  /*
   * Au barème, l'impôt d'un mois est la part d'un impôt annuel : même publié,
   * le résultat ramené au mois est une répartition. Sans ◇, le banquier lirait
   * un fait là où l'application a réparti.
   */
  it('marque un résultat publié dont l’impôt est au barème, pas celui sous versement libératoire', () => {
    const r = valeurPubliee(resultatParMoisEntier(DEMO, mois('2026-01'), JUIN));
    const publie = (auBareme: boolean) => ({
      statut: 'publie' as const, valeur: { ...r, auBareme }, source: 'test', verifieLe: dateISO('2026-06-10')
    });
    expect(porteLeLosange(publie(true))).toBe(true);
    expect(porteLeLosange(publie(false))).toBe(false);
  });
});

describe('la comparaison avec l’an passé', () => {
  const periode = (encaisse: number, debutActivite: string | null) => ({
    du: dateISO('2025-01-01'), au: dateISO('2025-06-10'), encaisse: euros(encaisse), jours: 0,
    debutActivite: debutActivite === null ? null : dateISO(debutActivite)
  });

  /*
   * L'an passé d'un créateur commence en cours d'année : « + 300 % » comparerait
   * neuf mois à trois et se lirait comme une activité quadruplée.
   */
  it('ne donne pas de pourcentage quand l’an passé est une année de création', () => {
    expect(progressionSurLAnPasse({ cetteAnnee: periode(40000, null), anPasse: periode(10000, '2025-10-01') })).toBeNull();
    expect(progressionSurLAnPasse({ cetteAnnee: periode(11200, null), anPasse: periode(10000, null) })).toBeCloseTo(0.12, 9);
  });

  /* Sous douze mois d'activité, l'an passé à la même date n'existe pas : un refus, avec sa date. */
  it('est refusée sous douze mois d’activité, et dit quand elle viendra', () => {
    const s = synthese(DEMO, JUIN);
    expect(valeurRefusee(s.comparaison)).toMatch(/octobre 2026/u);
    expect(s.progression).toBeNull();
  });

  /* En décembre, la démonstration a quatorze mois : la comparaison se fait, mais 2025 est sa création. */
  it('se fait en décembre sur la démonstration, sans pourcentage : 2025 est l’année de création', () => {
    const s = synthese(DEMO, DECEMBRE);
    expect(valeurPubliee(s.comparaison).anPasse.debutActivite).toBe('2025-10-01');
    expect(s.progression).toBeNull();
  });
});

describe('le repère du HCSF', () => {
  /*
   * La règle porte sur les revenus AVANT impôt. Le bénéfice de l'Analyse est
   * après impôt : lui appliquer 35 % est l'erreur de la maquette (≈ 950 € pour
   * 2 710 € nets d'impôt). Sous versement libératoire, l'impôt est payé avec
   * l'URSSAF : la démonstration le rend visible.
   */
  it('s’applique au revenu avant impôt, jamais au résultat après impôt', () => {
    const s = synthese(DEMO, JUIN);
    const moyenne = valeurPubliee(s.moyenneReelle);
    const impot = moyenne.benefice.composition.impot ?? 0;
    expect(impot).toBeGreaterThan(0);
    const h = valeurPubliee(s.hcsf);
    expect(h.revenuAvantImpot).toBeCloseTo((moyenne.benefice.composition.benefice + impot) / moyenne.benefice.mois, 1);
    expect(h.mensualite).toBeCloseTo(h.revenuAvantImpot * 0.35, 1);
    expect(h.mensualite).toBeGreaterThan(moyenne.parMois * 0.35);
  });

  /* La banque retient les avis d'imposition et le revenu du foyer : le repère n'est jamais un fait. */
  it('reste une hypothèse, même sur un taux publié', () => {
    const s = synthese(DEMO, JUIN);
    const base = s.moyenneReelle;
    const publie = { statut: 'publie' as const, valeur: 0.35, source: 'test', verifieLe: dateISO('2026-01-01') };
    expect(repereHcsf(base, publie).statut).toBe('hypothese');
  });

  /* Le taux vit au barème, daté : avant 2022 la règle n'était pas contraignante, et le passé ne s'extrapole pas. */
  it('lit son taux au barème daté, et s’abstient avant la décision', () => {
    expect(valeurPubliee(tauxEffortHcsf(mois('2026-06')))).toBe(0.35);
    expect(tauxEffortHcsf(mois('2026-06')).statut).toBe('hypothese');
    expect(valeurRefusee(tauxEffortHcsf(mois('2021-06')))).toMatch(/HCSF/u);
    expect(verifierIntegriteHcsf()).toEqual([]);
  });
});

describe('« Déclarations à jour »', () => {
  const AUJ = dateISO('2026-06-10');
  const etape = (etat: EtatEtape, limite: 'connue' | 'inconnue' = 'connue'): Etape => ({
    limite: limite === 'connue'
      ? { statut: 'publie', valeur: dateISO('2026-04-30'), source: 'test', verifieLe: dateISO('2026-01-01') }
      : { statut: 'refuse', motif: 'nom à préciser' },
    mois: mois('2026-04'), ouverture: dateISO('2026-04-01'), faiteLe: null, etat, avance: null
  });
  const obligation = (declaration: Etape, dossier: Obligation['dossier'] = 'urssaf'): Obligation => ({
    id: `o-${Math.random()}`, nature: 'urssaf', dossier, libelle: 'URSSAF', detail: '', periode: '2026-T1',
    declaration, montant: null, saisies: []
  });

  /* Tout est fait : c'est la seule situation où la page l'affirme. */
  it('se dit quand chaque dossier est fait', () => {
    expect(etatDesDeclarations([obligation(etape('fait')), obligation(etape('a_venir'))], AUJ)).toEqual({ statut: 'a_jour' });
  });

  /*
   * Une étape `non_suivi` est passée avant que l'application ne sache la
   * noter : on ne sait pas. « À jour ✓ » montré à un banquier sur ce silence
   * serait une affirmation sans fondement.
   */
  it('se tait dès qu’un dossier s’abstient — non suivi, limite ou montant refusés', () => {
    expect(etatDesDeclarations([obligation(etape('fait')), obligation(etape('non_suivi'), 'tva')], AUJ)).toBeNull();
    expect(etatDesDeclarations([obligation(etape('a_faire', 'inconnue'), 'tva')], AUJ)).toBeNull();
    expect(etatDesDeclarations([{ ...obligation(etape('fait')), montant: { statut: 'refuse', motif: 'taux manquant' } }], AUJ)).toBeNull();
  });

  /*
   * « À jour » ne parle que de ce qui est échu. En juin, la CFE de décembre
   * sans avis ou une CA3 d'automne dont le jour reste à publier faisaient
   * taire la page : le banquier lisait un doute là où tout ce qui était dû
   * avait été fait. Un mois de limite déjà commencé, lui, peut être échu :
   * dans le doute, on se tait.
   */
  it('ne se tait pas pour une étape future dont la limite ou le montant s’abstiennent', () => {
    const future = (limite: 'connue' | 'inconnue'): Etape => ({
      ...etape('a_venir', limite),
      limite: limite === 'connue'
        ? { statut: 'publie', valeur: dateISO('2026-12-15'), source: 'test', verifieLe: dateISO('2026-01-01') }
        : { statut: 'refuse', motif: 'jour à publier' },
      mois: mois('2026-12')
    });
    expect(etatDesDeclarations([obligation(etape('fait')), obligation(future('inconnue'), 'tva')], AUJ)).toEqual({ statut: 'a_jour' });
    expect(etatDesDeclarations([obligation(etape('fait')), { ...obligation(future('connue'), 'cfe'), montant: { statut: 'refuse', motif: 'avis non reçu' } }], AUJ))
      .toEqual({ statut: 'a_jour' });
    expect(etatDesDeclarations([obligation({ ...etape('a_venir', 'inconnue'), mois: mois('2026-06') }, 'tva')], AUJ)).toBeNull();
  });

  /* Un retard est un fait : il se dit même quand un autre dossier s'abstient. */
  it('dit un retard, même à côté d’un dossier qui s’abstient', () => {
    expect(etatDesDeclarations([obligation(etape('en_retard')), obligation(etape('non_suivi'), 'tva')], AUJ))
      .toEqual({ statut: 'en_retard', nombre: 1 });
  });

  /* Une pièce à renouveler n'est pas une déclaration : son état ne fait ni taire ni dire « à jour ». */
  it('ne compte pas une pièce à renouveler parmi les déclarations', () => {
    expect(etatDesDeclarations([obligation(etape('fait')), obligation(etape('non_suivi'), 'piece')], AUJ)).toEqual({ statut: 'a_jour' });
  });

  /* La démonstration a des étapes d'avant le suivi : la page ne dit pas « à jour ». */
  it('se tait sur la démonstration au 10 juin', () => {
    expect(synthese(DEMO, JUIN).declarations).toBeNull();
  });
});
