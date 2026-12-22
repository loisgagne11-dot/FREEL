import { describe, expect, it } from 'vitest';
import { dateISO, euros } from '../types';
import {
  CA_SANS_COTISATION_MINIMUM,
  acompteCfe, cfeDue, montantCfe, declaration1447C, paiementCfe, regimeCfe
} from './cfe';
import { fourchetteBaseCfe, revalorisationBaseCfe } from './cfe.base';

/**
 * LA CHARGE QUE L'APPLICATION IGNORAIT.
 *
 * La CFE est annuelle, payable au 15 décembre, et invisible avant novembre.
 * Quelqu'un qui se verse tout son disponible en octobre se verse la CFE de
 * décembre — l'erreur qui va dans le sens dangereux.
 *
 * Ce module porte les RÈGLES, jamais les montants : la base minimum est fixée
 * par la commune, le taux voté par elle, et seul l'avis les porte. L'ancienne
 * application affichait un montant tiré d'une grille en dur que l'audit
 * comptable a jugée non conforme — c'est précisément ce qu'on ne refait pas.
 */
describe('régime CFE', () => {
  const creation = dateISO('2024-03-15');

  // Art. 1478 II du CGI. C'est une exonération totale, pas un abattement.
  it('exonère entièrement l’année de création', () => {
    expect(regimeCfe(creation, 2024, euros(40000))).toEqual({ type: 'exonere-creation' });
    expect(cfeDue(regimeCfe(creation, 2024, euros(40000)))).toBe(false);
  });

  /*
   * La première année imposée n'est PAS à moitié prix : la base minimum
   * remplace entière celle du local une fois celle-ci réduite
   * (BOI-IF-CFE-20-20-40-10, § 180). L'application divisait l'avis par deux.
   */
  it('met la première année d’imposition au droit commun', () => {
    expect(regimeCfe(creation, 2025, euros(40000))).toEqual({ type: 'droit-commun' });
    expect(regimeCfe(creation, 2025, null)).toEqual({ type: 'droit-commun' });
  });

  it('applique le droit commun à partir de la deuxième année d’imposition', () => {
    expect(regimeCfe(creation, 2026, euros(40000))).toEqual({ type: 'droit-commun' });
  });

  // La référence est alors l'année de création, ramenée à douze mois.
  it('dispense la première année d’imposition sous 5 000 € de référence', () => {
    expect(cfeDue(regimeCfe(creation, 2025, euros(3000)))).toBe(false);
  });

  it('fait primer l’exonération de création sur tout le reste', () => {
    expect(regimeCfe(creation, 2024, euros(0))).toEqual({ type: 'exonere-creation' });
  });
});

describe('seuil de cotisation minimum', () => {
  const ancienne = dateISO('2015-01-01');

  it('dispense de cotisation minimum au plus 5 000 € de recettes', () => {
    const r = regimeCfe(ancienne, 2026, CA_SANS_COTISATION_MINIMUM);
    expect(r).toEqual({ type: 'sous-le-seuil-de-cotisation-minimum' });
    expect(cfeDue(r)).toBe(false);
  });

  /** C'est un seuil de dispense, pas un abattement : un euro au-dessus et tout est dû. */
  it('rend la cotisation due dès le premier euro au-dessus', () => {
    const r = regimeCfe(ancienne, 2026, euros(5001));
    expect(r).toEqual({ type: 'droit-commun' });
    expect(cfeDue(r)).toBe(true);
  });

  /**
   * LE PIÈGE. Une entreprise trop jeune pour avoir un N−2 n'a pas « 0 € de
   * recettes en N−2 » : elle n'a pas de N−2. Traiter l'absence comme un zéro
   * la dispenserait à tort, et son disponible serait surestimé.
   */
  it('ne dispense pas une entreprise dont le chiffre de référence est inconnu', () => {
    const r = regimeCfe(ancienne, 2026, null);
    expect(r).toEqual({ type: 'droit-commun' });
  });

  // Sans date de début connue, on ne peut affirmer aucune exonération liée à
  // l'ancienneté : le droit commun est la position prudente.
  it('retient le droit commun quand la date de début est inconnue', () => {
    expect(regimeCfe(null, 2026, euros(40000))).toEqual({ type: 'droit-commun' });
  });
});

describe('montant, à partir de l’avis', () => {
  it('multiplie la base par le taux, et ajoute 3 % de frais de gestion', () => {
    expect(montantCfe(euros(832), 0.25)).toEqual({ cotisation: 208, fraisDeGestion: 6, total: 214 });
  });

  // Trois arrondis séparés donnaient des lignes dont la somme n'était pas le total.
  it('arrondit à l’euro, et ses lignes font toujours le total', () => {
    for (let base = 250; base < 2600; base += 37) {
      const m = montantCfe(euros(base), 0.2673);
      expect(Number.isInteger(m.total)).toBe(true);
      expect(m.cotisation + m.fraisDeGestion).toBe(m.total);
    }
  });
});

describe('fourchette nationale de la base minimum', () => {
  it('suit la tranche du chiffre d’affaires de référence, borne comprise', () => {
    expect(fourchetteBaseCfe(2026, euros(10000))).toEqual({ min: 250, max: 597 });
    expect(fourchetteBaseCfe(2026, euros(10001))?.max).toBe(1194);
    expect(fourchetteBaseCfe(2026, euros(36800))?.max).toBe(2509);
    expect(fourchetteBaseCfe(2027, euros(36800))).toEqual({ min: 254, max: 2552 });
  });

  it('se tait pour une année qui n’est pas saisie, au lieu de reconduire', () => {
    expect(fourchetteBaseCfe(2028, euros(36800))).toBeNull();
    expect(revalorisationBaseCfe(2028)).toBeNull();
    expect(revalorisationBaseCfe(2027)).toBe(0.017);
  });
});

describe('calendrier', () => {
  it('date le paiement au 15 décembre', () => {
    expect(paiementCfe(2026).date).toBe('2026-12-15');
  });

  /**
   * Le préavis vaut 75 jours, soit début octobre. Ce n'est pas un réglage
   * esthétique : l'avis ne paraît qu'en novembre, et provisionner suppose de
   * savoir AVANT qu'il y aura quelque chose à payer.
   */
  it('prévient assez tôt pour qu’il reste de quoi provisionner', () => {
    expect(paiementCfe(2026).preavisJours).toBeGreaterThanOrEqual(60);
  });

  it('appelle un acompte au 15 juin au-delà de 3 000 € l’an passé', () => {
    const a = acompteCfe(2026, euros(3200));
    expect(a?.date).toBe('2026-06-15');
    expect(a?.intitule).toMatch(/50 %/);
  });

  /** Annoncer un acompte non dû ferait provisionner deux fois la même CFE. */
  it('n’appelle aucun acompte en dessous du seuil', () => {
    expect(acompteCfe(2026, euros(2999))).toBeNull();
  });

  it('appelle l’acompte pile au seuil', () => {
    expect(acompteCfe(2026, euros(3000))).not.toBeNull();
  });

  /**
   * CGI ann. IV art. 199-0 : une date de paiement qui tombe un samedi, un
   * dimanche ou un férié est prorogée au premier jour ouvrable suivant. Sans
   * le report, la CFE de 2029 passait en retard le lundi 17 décembre — jour
   * où elle est encore payable — et le rappel annonçait une majoration qui
   * n'existe pas.
   */
  it('reporte au lundi un 15 décembre qui tombe un samedi, et le dit dans l’intitulé', () => {
    expect(paiementCfe(2029).date).toBe('2029-12-17');
    expect(paiementCfe(2029).intitule).toMatch(/17 décembre/);
  });

  it('reporte au lundi un acompte du 15 juin qui tombe un dimanche', () => {
    expect(acompteCfe(2025, euros(3000))?.date).toBe('2025-06-16');
    expect(acompteCfe(2031, euros(3000))?.date).toBe('2031-06-16');
  });
});

/**
 * LA FORMALITÉ QUI N'ÉTAIT MODÉLISÉE NULLE PART.
 *
 * La 1447-C établit la base d'imposition (CGI 1477). Elle est due avant le
 * 1er janvier suivant la création. L'exonération de l'année de création tient
 * à la loi (CGI 1478 II), pas au dépôt : la phrase qui disait le contraire
 * n'avait pas de source (lot 67).
 */
describe('déclaration initiale 1447-C', () => {
  it('échoit le 31 décembre de l’année de création', () => {
    const d = declaration1447C(dateISO('2026-04-02'), 2026);
    expect(d?.date).toBe('2026-12-31');
    expect(d?.intitule).toMatch(/1447-C/);
  });

  /**
   * Hors de l'année de création, elle disparaît. Une échéance passée qui reste
   * affichée devient un reproche permanent, et on cesse de lire les autres.
   */
  it('ne se rappelle pas les années suivantes', () => {
    expect(declaration1447C(dateISO('2024-04-02'), 2026)).toBeNull();
  });

  it('ne se rappelle pas avant la création', () => {
    expect(declaration1447C(dateISO('2027-01-10'), 2026)).toBeNull();
  });

  it('ne s’invente pas sans date de début', () => {
    expect(declaration1447C(null, 2026)).toBeNull();
  });

  /* Le 31/12/2028 est un dimanche et le 1ᵉʳ janvier férié : sans le report,
     la déclaration d'une entreprise créée en 2028 se dirait en retard le
     mardi 2 janvier, jour où elle se dépose encore. */
  it('se reporte au premier jour ouvré quand le 31 décembre ne l’est pas', () => {
    const d = declaration1447C(dateISO('2028-03-01'), 2028);
    expect(d?.date).toBe('2029-01-02');
    expect(d?.intitule).toMatch(/2 janvier 2029/);
    expect(declaration1447C(dateISO('2026-04-02'), 2026)?.intitule).toMatch(/31 décembre 2026/);
  });
});
