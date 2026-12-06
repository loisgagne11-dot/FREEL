import { describe, expect, it } from 'vitest';
import { mois } from '../types';
import { adresseValable, courrielDuCra, lienMailto } from './courrielCra';

const BASE = { mois: mois('2026-05'), destinataire: 'Studio Exemple', adresse: 'compta@exemple.test', emetteur: 'Camille Test', jours: 18.5 };

describe('courriel du compte rendu', () => {
  it('vouvoie le client et dit le mois et les jours', () => {
    const c = courrielDuCra(BASE);
    expect(c.a).toBe('compta@exemple.test');
    expect(c.objet).toBe('Compte rendu d’activité — mai 2026 — Camille Test');
    expect(c.corps).toContain('Vous trouverez en pièce jointe le compte rendu d’activité de mai 2026 : 18,5 jours.');
    expect(c.corps).not.toMatch(/\btu\b|\bte\b|\bton\b/i);
  });

  it('laisse le destinataire vide pour le document tous clients', () => {
    expect(courrielDuCra({ ...BASE, destinataire: null }).a).toBe('');
  });

  /** Une adresse saisie ou importée est hostile : elle ne doit pas ajouter un destinataire caché au lien. */
  it('refuse une adresse qui changerait le sens du lien', () => {
    expect(adresseValable('a@b.fr?bcc=tiers@x.fr')).toBe('');
    expect(adresseValable('a@b.fr&cc=x@y.fr')).toBe('');
    expect(adresseValable('deux mots@b.fr')).toBe('');
    expect(adresseValable('  compta@exemple.test ')).toBe('compta@exemple.test');
    const lien = lienMailto(courrielDuCra({ ...BASE, adresse: 'a@b.fr?bcc=tiers@x.fr' }));
    expect(lien.startsWith('mailto:?subject=')).toBe(true);
    expect(lien).not.toContain('bcc');
  });

  it('encode l’objet et le corps, retours à la ligne en CRLF', () => {
    const lien = lienMailto(courrielDuCra(BASE));
    expect(lien.startsWith('mailto:compta@exemple.test?subject=Compte%20rendu')).toBe(true);
    expect(lien).toContain('%0D%0A');
    expect(lien.split('?').length).toBe(2);
    expect(lien.split('&').length).toBe(2);
  });
});
