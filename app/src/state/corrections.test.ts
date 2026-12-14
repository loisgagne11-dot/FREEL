import { describe, expect, it } from 'vitest';
import { completerFaits, motifRefusExterieur } from './schema.migrations';
import { VERSION_SCHEMA, faitsVides } from './schema';
import { traceDe } from '../ui/components/Facturier.enregistrement';
import { dateISO, euros, mois } from '../domain/types';

const avec = (corrections: unknown) =>
  motifRefusExterieur({ ...faitsVides(), recettes: [{ id: 'x', corrections }] });

/**
 * LA TRACE VENUE D'AILLEURS (schéma 37). Une trace fabriquée s'afficherait
 * « était : … » sous la facture : un ancien numéro ou un ancien client
 * qu'aucune saisie n'a jamais porté.
 */
describe('la trace des corrections, à l’import', () => {
  it('accepte une trace bien formée', () => {
    expect(avec([{ le: '2026-09-10', avant: { numero: 'A-1', moisFacture: null, montant: 1000 } }])).toBeNull();
  });

  it.each([
    ['une liste qui n’en est pas une', { le: '2026-09-10', avant: {} }],
    ['une date illisible', [{ le: 'hier', avant: {} }]],
    ['un champ que « Corriger » ne touche pas', [{ le: '2026-09-10', avant: { encaisseeLe: '2026-09-01' } }]],
    ['un mois mal formé', [{ le: '2026-09-10', avant: { moisFacture: '2026-13' } }]],
    ['un numéro qui n’est pas un texte', [{ le: '2026-09-10', avant: { numero: 12 } }]]
  ])('refuse %s', (_cas, corrections) => {
    expect(avec(corrections)).toMatch(/trace de corrections illisible/);
  });

  /* Le champ est facultatif et absent avant : un dossier 36 se lit tel quel. */
  it('un dossier 36 se lit en 37 sans trace inventée', () => {
    const f = completerFaits({
      version: 36,
      recettes: [{ id: 'r', clientNom: 'A', libelle: 'B', montant: 1, emiseLe: '2026-07-31', encaisseeLe: null, modeReglement: null, numero: 'N' }]
    });
    expect(f.version).toBe(VERSION_SCHEMA);
    expect(f.recettes[0]?.corrections).toBeUndefined();
  });

  it('une trace déjà au dossier traverse la lecture', () => {
    const corrections = [{ le: '2026-09-10', avant: { numero: 'A-1' } }];
    const f = completerFaits({
      version: VERSION_SCHEMA,
      recettes: [{ id: 'r', clientNom: 'A', libelle: 'B', montant: 1, emiseLe: '2026-07-31', encaisseeLe: null, modeReglement: null, numero: 'N', corrections }]
    });
    expect(f.recettes[0]?.corrections).toEqual(corrections);
  });
});

describe('la trace, à l’écran', () => {
  const base = {
    id: 'r', clientNom: 'A', libelle: 'B', montant: euros(1), emiseLe: dateISO('2026-07-31'),
    encaisseeLe: null, modeReglement: null, numero: 'N'
  } as const;

  it('ne dit rien d’une facture jamais corrigée', () => {
    expect(traceDe(base)).toBeNull();
  });

  it('dit la dernière correction et ce qu’elle a remplacé', () => {
    const t = traceDe({ ...base, corrections: [
      { le: dateISO('2026-09-10'), avant: { numero: 'A-1' } },
      { le: dateISO('2026-09-11'), avant: { numero: 'A-2', moisFacture: mois('2026-06') } }
    ] });
    expect(t).toMatch(/^Corrigée le 11 sept\. 2026 \(2 corrections en tout\) — était : n° A-2, juin 2026\.$/u);
  });
});
