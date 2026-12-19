/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { chargerJeu } from '../../test/jeu-d-essai';
import { useFaits } from '../../state/store';
import { Synthese } from './Synthese';
import { SyntheseBanque, pasDeGraduation } from './Synthese.banque';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0));
  useFaits.setState({ faits: chargerJeu() });
});

/**
 * Le texte d'un élément, un blanc à la fin de chaque élément : `textContent`
 * colle le libellé d'une ligne à sa valeur (« Contratsans date de fin »), là
 * où l'écran les sépare par la mise en page.
 */
function lisible(el: Element): string {
  const morceaux: string[] = [];
  const parcourir = (n: Node): void => {
    if (n.nodeType === Node.TEXT_NODE) { morceaux.push(n.textContent ?? ''); return; }
    n.childNodes.forEach(parcourir);
    morceaux.push(' ');
  };
  parcourir(el);
  return morceaux.join('').replace(/\s+/gu, ' ').replace(/ ([.,)])/gu, '$1').trim();
}
const feuille = (): HTMLElement => screen.getByRole('article');
const panneau = (): HTMLElement => screen.getByRole('complementary', { name: 'Avant de l’envoyer' });

describe('la feuille, pour le banquier', () => {
  /* Imprimée, la Synthèse était anonyme : rien ne disait de quelle entreprise on parlait. */
  it('présente l’entreprise : nom, SIREN, régime, TVA, date de situation', () => {
    render(<SyntheseBanque />);
    const t = lisible(feuille());
    expect(t).toMatch(/Entreprise Démo Indépendant/u);
    expect(t).toMatch(/SIREN 000 000 000 · code APE 70\.22Z/u);
    expect(t).toMatch(/Micro-entreprise, bénéfices non commerciaux \(BNC\) · début d’activité le 1ᵉʳ avril 2025/u);
    expect(t).toMatch(/TVA : redevable depuis le 26 juin 2026/u);
    expect(t).toMatch(/Situation au 15 décembre 2026/u);
  });

  /*
   * La feuille part chez un tiers : ni tutoiement, ni mot de l'outil
   * (« tenable », « il te reste »), ni losange posé sur un chiffre réel, ni la
   * déclaration en retard — elle se règle avant d'imprimer, elle ne se montre pas.
   */
  it('ne tutoie pas, ne parle pas la langue de l’outil, et tait la déclaration en retard', () => {
    render(<SyntheseBanque />);
    const t = lisible(feuille());
    expect(t).not.toMatch(/\b(tu|te|toi|ton|ta|tes)\b|\bt’/iu);
    expect(t).not.toMatch(/tenable|de quoi tenir|il te reste|◇|estimé/iu);
    expect(t).not.toMatch(/déclaration/iu);
    // Les mots que la règle des cinq mots a retirés de l'application (`verifier-confidentialite`).
    expect(t).not.toMatch(/\bprovisions?\b|\bversables?\b|\bmatelas\b|reste à sortir/iu);
  });

  it('met en accent le revenu retenu : la moyenne des revenus imposables, l’année en cours projetée', () => {
    render(<SyntheseBanque />);
    const t = lisible(feuille());
    expect(t).toMatch(/Revenu retenu ≈ 2 950 € par mois : moyenne des revenus imposables 2025 et 2026 \(2026 projetée\)/u);
    expect(t).toMatch(/Mensualité au plus, 35 % du revenu 1 033 €/u);
  });

  it('imprime la lecture choisie : sur les seules années closes, 1 518 € par mois', () => {
    render(<SyntheseBanque />);
    fireEvent.click(screen.getByRole('radio', { name: /Années closes seulement/u }));
    const t = lisible(feuille());
    expect(t).toMatch(/Revenu retenu 1 518 € par mois : moyenne des revenus imposables 2025/u);
    expect(t).not.toMatch(/2 950/u);
  });

  /* Le carnet signé disait « 0 j · 0 € » pour une mission sans date de fin ; le planning en porte 115. */
  it('montre la mission en cours, sa hausse de tarif déjà posée et son planning', () => {
    render(<SyntheseBanque />);
    const t = lisible(feuille());
    expect(t).toMatch(/Tarif journalier 480 € HT, puis 500 € dès le 1ᵉʳ janvier 2027/u);
    expect(t).toMatch(/Contrat sans date de fin/u);
    expect(t).toMatch(/Planning, décembre 2026 à juin 2027 115 j · 57 190 € HT/u);
  });

  it('dit le régime de l’année en cours : à confirmer par l’avis d’imposition de l’année suivante', () => {
    render(<SyntheseBanque />);
    expect(lisible(feuille())).toMatch(/abattement forfaitaire de 34 % du régime micro\. L’année 2026 sera confirmée par l’avis d’imposition reçu en 2027\./u);
    expect(screen.getByRole('rowheader', { name: '2025 — année de création' })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: '2026 — projection au 31 décembre' })).toBeTruthy();
  });
});

describe('le panneau, pour toi', () => {
  it('nomme ce qu’il faut régler avant d’envoyer, et le calendrier qui change la réponse', () => {
    render(<SyntheseBanque />);
    const t = lisible(panneau());
    expect(t).toMatch(/1 déclaration en retard : à régulariser avant d’envoyer le dossier\. Obligations/u);
    expect(t).toMatch(/21 mois d’activité : beaucoup de banques attendent deux ans/u);
    expect(t).toMatch(/1ᵉʳ avril 2027 deux ans d’activité/u);
    expect(t).toMatch(/en 2027 l’avis d’imposition d’une année entière \(revenus 2026\)/u);
  });

  /* On ne choisit pas le taux d'une banque à sa place : sans saisie, pas de montant. */
  it('calcule le montant empruntable une fois le taux saisi, sur la durée du HCSF au plus', () => {
    render(<SyntheseBanque />);
    expect(lisible(feuille())).not.toMatch(/Montant empruntable/u);
    fireEvent.change(screen.getByLabelText('Taux du crédit, assurance comprise (%)'), { target: { value: '3,5' } });
    expect(lisible(feuille())).toMatch(/Montant empruntable, 25 ans à 3,50 % \d{3} \d{3} €/u);
    const duree = screen.getByLabelText('Durée (années, 25 au plus)');
    fireEvent.change(duree, { target: { value: '30' } });
    expect((duree as HTMLInputElement).value).toBe('25');
  });

  it('retire les crédits en cours de la mensualité au plus', () => {
    render(<SyntheseBanque />);
    fireEvent.change(screen.getByLabelText('Mensualités de crédit en cours (€ par mois)'), { target: { value: '300' } });
    expect(lisible(feuille())).toMatch(/Mensualités de crédit en cours 300 € Reste pour un nouveau crédit 733 €/u);
  });

  it('imprime par le navigateur', () => {
    const imprimer = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render(<SyntheseBanque />);
    const [premier] = screen.getAllByRole('button', { name: 'Imprimer ou enregistrer en PDF' });
    if (premier === undefined) throw new Error('aucun bouton');
    fireEvent.click(premier);
    expect(imprimer).toHaveBeenCalledOnce();
  });
});

describe('l’accès depuis la Synthèse', () => {
  it('s’ouvre à l’adresse #/synthese/banque', async () => {
    window.location.hash = '#/synthese/banque';
    render(<Synthese />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Version banque' })).toBeTruthy();
  });

  it('a un lien depuis la Synthèse', () => {
    window.location.hash = '#/synthese';
    render(<Synthese />);
    expect(screen.getByRole('link', { name: 'Version banque' }).getAttribute('href')).toBe('#/synthese/banque');
  });
});

describe('l’axe du graphe', () => {
  it('gradue au pas rond le plus proche du quart', () => {
    expect(pasDeGraduation(9600)).toBe(2500);
    expect(pasDeGraduation(7200)).toBe(2000);
    expect(pasDeGraduation(40000)).toBe(10000);
    expect(pasDeGraduation(0)).toBe(1);
  });
});
