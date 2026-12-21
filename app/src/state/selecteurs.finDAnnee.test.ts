import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import type { Echeance } from '../domain/calculs/provisions';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { type Faits, type Recette, faitsVides } from './schema';
import { aTraiter } from './selecteurs.aTraiter';
import { finDAnnee } from './selecteurs.finDAnnee';
import { plafondDeLAnnee, seuilsDeLAnnee } from './selecteurs.tresorerie';

/* La liste de fin d'année (décision 40). Le jeu d'essai au 15 décembre 2026. */
const jeu = chargerJeu();
const JOUR = le(2026, 12, 15);

const avec = (modif: Partial<Faits>, entreprise: Partial<Faits['entreprise']> = {}): Faits =>
  ({ ...jeu, ...modif, entreprise: { ...jeu.entreprise, ...entreprise } });
const cfe = (m: Partial<Echeance> = {}): Echeance => ({
  id: 'cfe', nature: 'cfe', montant: euros(214), echeanceLe: dateISO('2026-12-15'), payeeLe: null, montantPaye: null, ...m
});
const sansCfe = jeu.echeances.filter((e) => e.nature !== 'cfe');

describe('la CFE', () => {
  const etat = (f: Faits, jour = JOUR) => finDAnnee(f, jour).cfe.etat;

  it('est à payer, puis payée, puis en retard, comme dans Obligations', () => {
    expect(etat(jeu)).toBe('a_payer');
    expect(etat(jeu, le(2026, 12, 16))).toBe('en_retard');
    const payee = avec({ echeances: [...sansCfe, cfe({ payeeLe: dateISO('2026-12-12') })] });
    expect(finDAnnee(payee, JOUR).cfe).toEqual({ etat: 'payee', payeeLe: '2026-12-12' });
  });

  it('dit le montant manquant quand l’avis n’est pas saisi', () => {
    expect(etat(avec({ echeances: sansCfe }))).toBe('montant_manquant');
  });

  // Créée dans l'année : hors CFE par la loi. Réclamer un avis qui n'arrivera
  // pas serait un faux retard.
  it('n’est pas due l’année de création', () => {
    expect(etat(avec({ echeances: sansCfe }, { debutActivite: dateISO('2026-03-01') }))).toBe('pas_due');
  });

  // La carte renvoie à « À faire » pour payer ou saisir : la ligne doit y être.
  it('est dans « À faire » chaque fois que la carte y renvoie', () => {
    for (const f of [jeu, avec({ echeances: sansCfe })]) {
      for (const jour of [le(2026, 12, 1), JOUR, le(2026, 12, 31)]) {
        const sujet = aTraiter(f, jour).find((s) => /cfe/u.test(s.id));
        expect(sujet?.gravite, jour.toISOString()).not.toBe('information');
        expect(sujet, jour.toISOString()).toBeDefined();
      }
    }
  });
});

describe('les factures en attente', () => {
  it('sépare ce qui échoit d’ici le 31 décembre de ce qui échoit après', () => {
    const { cetteAnnee, anneeSuivante } = finDAnnee(jeu, JOUR).factures;
    expect(cetteAnnee).toEqual({ nombre: 1, montant: 7200, seule: { client: 'Agence Démo Conseil', echeanceLe: '2026-12-31' } });
    expect(anneeSuivante).toEqual({ nombre: 1, montant: 1800, seule: { client: 'Société Démo Direct', echeanceLe: '2027-01-09' } });
  });

  // Les nombres de la Trésorerie et de l'Analyse, au même euro (invariant 4).
  it('donne la marge sous le plafond, encaissées en décembre ou en janvier', () => {
    const { marge, cetteAnnee } = finDAnnee(jeu, JOUR).factures;
    expect(marge).toEqual({ enDecembre: 3920, enJanvier: 11120 });
    const p = plafondDeLAnnee(jeu, JOUR);
    if (p.statut === 'refuse') throw new Error(p.motif);
    expect(marge?.enJanvier).toBe(p.valeur.plafond - p.valeur.encaisse);
    expect(cetteAnnee?.montant).toBe(seuilsDeLAnnee(jeu, JOUR).attenduFactures);
  });

  it('compte une facture en retard avec celles de l’année, et ne nomme plus personne à deux', () => {
    const retard: Recette = {
      ...(jeu.recettes.find((r) => r.id === 'rec-2026-011') as Recette),
      id: 'retard', numero: '2026-900', montant: euros(5000), emiseLe: dateISO('2026-10-31'), echeanceLe: dateISO('2026-11-30')
    };
    const { cetteAnnee, marge } = finDAnnee(avec({ recettes: [...jeu.recettes, retard] }), JOUR).factures;
    expect(cetteAnnee).toEqual({ nombre: 2, montant: 12200, seule: null });
    // Au-dessus du plafond si tout arrive en décembre.
    expect(marge).toEqual({ enDecembre: -1080, enJanvier: 11120 });
  });

  it('se tait sans facture en attente', () => {
    expect(finDAnnee(faitsVides(), JOUR).factures).toEqual({ cetteAnnee: null, anneeSuivante: null, marge: null });
  });
});

it('ne lit un versement PER que s’il est noté', () => {
  expect(finDAnnee(avec({ versementPerDeductible: null }), JOUR).per).toBeNull();
  expect(finDAnnee(avec({ versementPerDeductible: euros(0) }), JOUR).per).toBeNull();
  expect(finDAnnee(avec({ versementPerDeductible: euros(1500) }), JOUR).per).toBe(1500);
});

describe('les options', () => {
  const options = (f: Faits, jour = JOUR) => finDAnnee(f, jour).options;

  it('donne la prochaine date du versement libératoire et celle du réel', () => {
    const o = options(jeu);
    expect(o.vl).toBe(false);
    expect(o.vlChange).toBeNull();
    expect(o.vlOuverte).toEqual({ annee: 2028, limite: '2027-09-30' });
    expect(o.reel).toMatchObject({ statut: 'publie', valeur: '2027-05-20' });
  });

  it('s’abstient sur la date du réel quand elle n’est pas publiée', () => {
    expect(options(jeu, le(2027, 12, 15)).reel.statut).toBe('refuse');
  });

  it('lit un changement d’option déjà noté', () => {
    const f = avec({}, { versementLiberatoire: true, historiqueVl: [{ jusquA: '2026-12' as never, actif: false }] });
    expect(options(f)).toMatchObject({ vl: false, vlChange: { le: '2027-01', actif: true } });
  });

  it('ne parle de la TVA qu’en franchise', () => {
    expect(options(jeu).franchise).toBe(false);
    expect(options(faitsAu(jeu, le(2026, 3, 1))).franchise).toBe(true);
  });
});
