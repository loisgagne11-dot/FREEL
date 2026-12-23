import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import type { Echeance } from '../domain/calculs/provisions';
import { type Faits, VERSION_SCHEMA, faitsVides } from './schema';
import { motifRefusExterieur } from './schema.exterieur';
import { obligationsEntre } from './selecteurs.obligations';
import { etatPilote } from './selecteurs.pilote';
import { cfeAuDouzieme, cfeDueSansReference, cfeEstimee } from './selecteurs.cfe';

const avis = (id: string, le: string, montant: number): Echeance => ({
  id, nature: 'cfe', montant: euros(montant), echeanceLe: dateISO(le), payeeLe: null, montantPaye: null
});
const faits = (echeances: readonly Echeance[], debut = '2023-03-01'): Faits => ({
  ...faitsVides(), entreprise: { ...faitsVides().entreprise, debutActivite: dateISO(debut), versementLiberatoire: true },
  echeances
});
const le = (m: number, j = 10) => new Date(2026, m - 1, j, 12);
const avisPaye = { ...avis('c25', '2025-12-15', 600), payeeLe: dateISO('2025-12-15') };

describe('la CFE au douzième du dernier avis', () => {
  it('au mois m, m/12 de l’avis de l’an passé', () => {
    expect(cfeAuDouzieme(faits([avisPaye]), le(3))?.montant).toBe(150);
    expect(cfeAuDouzieme(faits([avisPaye]), le(6))?.montant).toBe(300);
  });

  /* Au 15 décembre, l'échéance : 100 % est de côté. */
  it('au 15 décembre, tout l’avis est de côté', () => {
    const c = cfeAuDouzieme(faits([avisPaye]), le(12, 15));
    expect(c?.montant).toBe(600);
    expect(c?.le).toBe('2026-12-15');
  });

  /* L'avis de l'année saisi est au volet 1 : le garder ici le compterait deux fois. */
  it('tombe à zéro une fois l’avis de l’année saisi : pas de double compte', () => {
    const f = faits([avisPaye, avis('c26', '2026-12-15', 640)]);
    expect(cfeAuDouzieme(f, le(11))).toBeNull();
    expect(etatPilote(f, f.echeances, le(11)).provisionsParNature.cfe).toBe(640);
  });

  it('entre dans le dû, nature CFE', () => {
    const f = faits([avisPaye]);
    expect(etatPilote(f, f.echeances, le(6)).provisionsParNature.cfe).toBe(300);
  });

  it('rien l’année de création, rien sans avis de référence', () => {
    expect(cfeAuDouzieme(faits([], '2026-02-01'), le(6))).toBeNull();
    expect(cfeAuDouzieme(faits([]), le(6))).toBeNull();
  });
});

/*
 * Lot 115. La deuxième année d'activité, aucun avis n'existe : la CFE restait à
 * zéro jusqu'en novembre, quand le simulateur en donnait déjà le montant.
 */
describe('la CFE estimée d’après la commune du siège', () => {
  const commune = { nom: 'Ville-Exemple', taux: 30, anneeTaux: 2025, anneeBases: 2026, grille: [500, 1000, 1500, 2000, 2500, 3000] };
  const siege = (plus: Partial<Faits> = {}, ville = 'Ville-Exemple'): Faits => {
    const f = faits([], '2025-04-01');
    return {
      ...f, entreprise: { ...f.entreprise, codePostal: '00000', ville },
      recettes: [{
        id: 'r', clientNom: 'Client', libelle: 'x', montant: euros(15_000), emiseLe: dateISO('2025-06-01'),
        encaisseeLe: dateISO('2025-06-30'), modeReglement: 'virement', numero: '1'
      }],
      communeCfe: { codePostal: '00000', ville: 'Ville-Exemple', commune }, ...plus
    };
  };

  // 15 000 € en neuf mois : 20 000 € sur douze, deuxième tranche. 1 000 × 30 % × 1,03.
  it('se provisionne au douzième dès janvier, au montant du simulateur', () => {
    expect(cfeEstimee(siege(), 2026)?.total).toBe(309);
    expect(cfeAuDouzieme(siege(), le(4))).toMatchObject({ montant: 103, reference: 309, commune: 'Ville-Exemple', le: '2026-12-15' });
    expect(etatPilote(siege(), [], le(4)).provisionsParNature.cfe).toBe(103);
    expect(cfeDueSansReference(siege(), le(4))).toBe(false);
  });

  it('l’obligation de décembre dit son montant estimé', () => {
    const o = obligationsEntre(siege(), dateISO('2026-01-01'), dateISO('2026-12-31'), dateISO('2026-04-10')).find((x) => x.nature === 'cfe' && x.paiement !== undefined);
    expect(o?.montant).toMatchObject({ statut: 'hypothese', valeur: 309 });
    expect(o?.detail).toContain('Ville-Exemple');
  });

  it('s’efface devant l’avis de l’année', () => {
    expect(cfeAuDouzieme(siege({ echeances: [avis('c26', '2026-12-15', 320)] }), le(12))).toBeNull();
  });

  it('un avis de l’an passé passe devant l’estimation', () => {
    expect(cfeAuDouzieme({ ...siege(), echeances: [avisPaye] }, le(6))).toMatchObject({ montant: 300, commune: null });
  });

  it('ne garde pas le taux d’une commune qu’on a quittée', () => {
    expect(cfeEstimee(siege({}, 'Autre-Ville'), 2026)).toBeNull();
    expect(cfeDueSansReference(siege({}, 'Autre-Ville'), le(4))).toBe(true);
  });

  it('rien sans base publiée, ni l’année de création', () => {
    expect(cfeEstimee(siege({ communeCfe: { codePostal: '00000', ville: 'Ville-Exemple', commune: { ...commune, grille: null } } }), 2026)).toBeNull();
    expect(cfeEstimee(siege(), 2025)).toBeNull();
  });

  it('un fichier au taux illisible est refusé', () => {
    const f = { ...siege(), version: VERSION_SCHEMA };
    expect(motifRefusExterieur(f)).toBeNull();
    for (const taux of ['30', 3000, null]) {
      expect(motifRefusExterieur({ ...f, communeCfe: { ...f.communeCfe, commune: { ...commune, taux } } })).toMatch(/commune/u);
    }
  });
});
