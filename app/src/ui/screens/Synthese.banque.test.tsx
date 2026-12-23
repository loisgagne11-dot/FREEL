/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { texteDeLEtat } from '../../test/unEtat';
import { chargerJeu } from '../../test/jeu-d-essai';
import { CLE_STOCKAGE, faitsVides } from '../../state/schema';
import { motifRefusExterieur } from '../../state/schema.exterieur';
import { useFaits } from '../../state/store';
import { Synthese } from './Synthese';
import { Emprunter } from './Synthese.banque';
import { Partie } from './Synthese.part';
import { lireNombre } from './Synthese.saisie';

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
const dossier = (): string => lisible(document.querySelector('[data-dossier]') as Element);
const ecran = (): string => lisible(screen.getAllByRole('tabpanel')[0] as Element);
/** L'écran et le papier se chargent à part : on lit quand les deux sont là. */
const monter = async (vue: ReactElement) => {
  const rendu = render(vue);
  await waitFor(() => { expect(document.querySelector('[data-dossier]')).not.toBeNull(); });
  return rendu;
};
const saisir = (libelle: RegExp | string, valeur: string): void => {
  fireEvent.change(screen.getByLabelText(libelle), { target: { value: valeur } });
};

describe('le dossier imprimé, pour le banquier', () => {
  it('présente l’entreprise : nom, SIREN, régime, TVA, date', async () => {
    await monter(<Emprunter partie="emprunter" />);
    const t = dossier();
    expect(t).toMatch(/Entreprise Démo Indépendant SIREN 000 000 000 · code APE 70\.22Z/u);
    expect(t).toMatch(/Micro-entreprise, bénéfices non commerciaux \(BNC\), depuis le 1ᵉʳ avril 2025/u);
    expect(t).toMatch(/TVA : redevable depuis le 26 juin 2026 · impôt sur le revenu : barème progressif/u);
    expect(t).toMatch(/Dossier de financement 15 décembre 2026/u);
  });

  it('tient en trois pages, chacune numérotée et dite non certifiée', async () => {
    await monter(<Emprunter partie="situation" />);
    expect(document.querySelectorAll('[data-dossier] article')).toHaveLength(3);
    expect(dossier().match(/Document déclaratif, non certifié par un expert-comptable/gu)).toHaveLength(3);
  });

  /* Le dossier part chez un tiers : ni tutoiement, ni langue de l'outil, ni colonne « Pour toi ». */
  it('ne tutoie pas et ne parle pas la langue de l’outil', async () => {
    await monter(<Emprunter partie="projet" />);
    const t = dossier();
    expect(t).not.toMatch(/\b(tu|te|toi|ton|ta|tes)\b|\bt’/iu);
    expect(t).not.toMatch(/tenable|il te reste|◇|projeté|poursuivi|À régler|Pour toi/iu);
    expect(t).not.toMatch(/\bprovisions?\b|\bversables?\b|\bmatelas\b|reste à sortir/iu);
  });

  /* Demande du 22/12 : la capacité de rémunération mensuelle après impôt, en avant. */
  it('ouvre sur la capacité de rémunération, l’an passé et l’an prochain en regard', async () => {
    await monter(<Emprunter partie="emprunter" />);
    expect(dossier()).toMatch(/Capacité de rémunération, par mois 4 049 € bénéfice net moyen 2026, après impôt 2025, réalisé 2 386 € 2027, prévisionnel 4 423 €/u);
  });

  it('dit les vigilances que la banque verra de toute façon', async () => {
    await monter(<Emprunter partie="emprunter" />);
    expect(dossier()).toMatch(/Points de vigilance Déclaration en retard : URSSAF, T3 2026 97 % du chiffre d’affaires avec un client Moins de deux exercices complets Dépassement du plafond micro prévu en 2027/u);
  });
});

describe('les résultats', () => {
  it('rangent le compte de résultat en réalisé et prévisionnel, sans « projeté »', async () => {
    await monter(<Emprunter partie="resultats" />);
    expect(ecran()).toMatch(/2025 Réalisé 9 mois 2026 Réalisé au 15 décembre 2027 Prévisionnel 12 mois/u);
    expect(ecran()).toMatch(/Bénéfice après impôt 21 476 € 44 324 € 53 081 €/u);
    expect(ecran()).toMatch(/Hypothèses 2027 4 jours par semaine à 500 € 25 jours de congés/u);
  });

  /* « unité k€ pas indiqué » (22/12) : la valeur des barres sans son unité ne se lit pas. */
  it('écrit l’unité du graphe dans son cadre', async () => {
    await monter(<Emprunter partie="resultats" />);
    expect(ecran()).toMatch(/Réalisé, en k€ Prévisionnel, en k€/u);
  });
});

describe('le projet', () => {
  /* On n'invente pas un prix : la capacité se dit quand même. */
  it('dit la capacité sans prix, sur le revenu imposable divisé par les mois d’activité', async () => {
    await monter(<Emprunter partie="projet" />);
    expect(ecran()).toMatch(/Capacité d’emprunt ≈ 382 200 € à deux, sur 25 ans/u);
    expect(ecran()).toMatch(/Activité, imposable moyen 3 303 €/u);
    expect(ecran()).not.toMatch(/Prêt demandé/u);
    expect(ecran()).toMatch(/D’avril 2025 à novembre 2026, ÷ 20 mois/u);
  });

  it('part du prix jusqu’au taux d’endettement, et le porte au dossier', async () => {
    await monter(<Emprunter partie="projet" />);
    saisir(/Prix du bien/u, '270 000');
    saisir(/^Travaux/u, '10000');
    saisir(/Garantie/u, '4000');
    saisir(/^Apport/u, '35000');
    saisir(/Crédits en cours/u, '120');
    expect(ecran()).toMatch(/Prêt demandé 270 600 € 25 ans, apport de 35 000 € Mensualité 1 458 € 4,2 % assurance comprise Taux d’endettement 27 % 35 % au plus/u);
    expect(dossier()).toMatch(/Taux d’endettement de 27 %/u);
    expect(dossier()).toMatch(/Devis des travaux Tableau d’amortissement du crédit/u);
  });

  it('retient l’avis d’imposition seul quand on le choisit', async () => {
    await monter(<Emprunter partie="projet" />);
    fireEvent.click(screen.getByRole('radio', { name: /Avis d’imposition 2025/u }));
    expect(dossier()).toMatch(/Activité, imposable moyen 2 024 €/u);
  });

  /* Les saisies doivent passer d'un onglet à l'autre : le dossier partait sinon sans le projet. */
  it('garde le projet en changeant d’onglet', async () => {
    const { unmount } = await monter(<Emprunter partie="projet" />);
    saisir(/Prix du bien/u, '200000');
    unmount();
    await monter(<Emprunter partie="emprunter" />);
    expect(dossier()).toMatch(/Prix du bien 200 000 €/u);
  });

  /* Demande du 22/12 : « enregistrer ». Gardées en mémoire, les saisies s'effaçaient à la fermeture. */
  it('enregistre ce qui a été changé, et cela seulement', async () => {
    localStorage.setItem(CLE_STOCKAGE, JSON.stringify(chargerJeu()));
    useFaits.getState().initialiser();
    await monter(<Emprunter partie="projet" />);
    saisir(/Prix du bien/u, '200 000');
    fireEvent.click(screen.getByRole('radio', { name: /Avis d’imposition 2025/u }));
    const relu = JSON.parse(localStorage.getItem(CLE_STOCKAGE) ?? '{}') as { projetImmobilier?: unknown };
    expect(relu.projetImmobilier).toEqual({ prix: 200000, lecture: 'avis' });
    expect(motifRefusExterieur(relu)).toBeNull();
    // Rouvrir l'application, c'est repartir de ce qui est écrit.
    useFaits.setState({ faits: faitsVides() });
    useFaits.getState().initialiser();
    expect(useFaits.getState().faits.projetImmobilier).toEqual({ prix: 200000, lecture: 'avis' });
  });

  it('borne une saisie démesurée, que la restauration refuserait', async () => {
    await monter(<Emprunter partie="projet" />);
    saisir(/Prix du bien/u, '9999999999999');
    saisir(/Taux avec assurance/u, '420');
    expect(useFaits.getState().faits.projetImmobilier).toEqual({ prix: 100_000_000, tauxPourcent: 100 });
    expect(motifRefusExterieur(useFaits.getState().faits)).toBeNull();
  });

  it.each([
    [{ prix: '270000' }], [{ dureeAnnees: 0 }], [{ apport: -5 }], [{ lecture: 'autre' }], [{ inconnu: 1 }], [{ preavis: 'x'.repeat(61) }], [[]], [null]
  ])('refuse un projet fabriqué dans un fichier : %j', (projetImmobilier) => {
    expect(motifRefusExterieur({ ...chargerJeu(), projetImmobilier })).toMatch(/projet immobilier est illisible/u);
  });

  it('borne la durée à la règle du HCSF, et lit une saisie française', async () => {
    await monter(<Emprunter partie="projet" />);
    const duree = screen.getByLabelText(/Durée, 25 au plus/u) as HTMLInputElement;
    fireEvent.change(duree, { target: { value: '30' } });
    fireEvent.blur(duree);
    expect(duree.value).toBe('25');
    expect([lireNombre('4,2'), lireNombre('270 000'), lireNombre('-5'), lireNombre('')]).toEqual([4.2, 270000, null, null]);
  });

  /* « Modifier » s'ouvre tant qu'il manque un prix : relu à chaque rendu, ce choix le refermait au premier chiffre tapé. */
  it('laisse ouverte une partie que la saisie a changée', () => {
    const { rerender, container } = render(<Partie titre="Modifier" ouverte>saisie</Partie>);
    rerender(<Partie titre="Modifier" ouverte={false}>saisie</Partie>);
    expect(container.querySelector('details')?.open).toBe(true);
  });

  it('n’écrit dans le dossier que ce qui est renseigné du foyer', async () => {
    await monter(<Emprunter partie="projet" />);
    expect(dossier()).not.toMatch(/Loyer actuel|Expérience du métier|Préavis/u);
    saisir(/Préavis du contrat/u, '1 mois');
    expect(dossier()).toMatch(/Préavis 1 mois/u);
  });
});

describe('avant d’envoyer, pour toi', () => {
  it('nomme ce qu’il faut régler, ce qu’il faut savoir expliquer, et le calendrier', async () => {
    await monter(<Emprunter partie="emprunter" />);
    const t = ecran();
    // L'essentiel d'abord : les quatre sujets et leur nombre, puis le premier, ouvert.
    expect(t).toMatch(/À régler 1 À savoir expliquer 3 C’est bon 3 Calendrier/u);
    expect(t).toMatch(/URSSAF, T3 2026 En retard depuis le 31 octobre, 4 598 € Régler dans Obligations/u);
    expect(texteDeLEtat('À savoir expliquer')).toMatch(/3 Moins de deux exercices complets ?Deux ans le 1ᵉʳ avril 2027 ?Presque un seul client/u);
    expect(texteDeLEtat('Calendrier')).toMatch(/Avis d’imposition sur 2026, première année entière ?en 2027/u);
    expect(screen.getByRole('tab', { name: 'Synthèse 1' })).toBeTruthy();
  });

  it('demande le SIRET qui manque et le relevé trop vieux', async () => {
    const jeu = chargerJeu();
    useFaits.setState({ faits: { ...jeu, entreprise: { ...jeu.entreprise, siret: '' }, mouvementsBancaires: [] } });
    await monter(<Emprunter partie="emprunter" />);
    expect(ecran()).toMatch(/En-tête à compléter Il manque le SIRET\. Ouvrir Réglages/u);
    expect(ecran()).toMatch(/Aucun relevé importé/u);
  });
});

describe('l’accès depuis la Synthèse', () => {
  /* L'ancienne adresse vit dans des favoris. */
  it.each(['banque', 'emprunter'])('s’ouvre à l’adresse #/synthese/%s', async (route) => {
    window.location.hash = `#/synthese/${route}`;
    render(<Synthese />);
    expect((await screen.findAllByRole('heading', { name: 'Synthèse globale' })).length).toBeGreaterThan(0);
  });

  it('s’ouvre par son onglet, et exporte par le navigateur', async () => {
    const imprimer = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    window.location.hash = '#/synthese';
    render(<Synthese />);
    fireEvent.click(screen.getByRole('tab', { name: 'Emprunter' }));
    expect(window.location.hash).toBe('#/synthese/emprunter');
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter en PDF' }));
    expect(imprimer).toHaveBeenCalledOnce();
  });
});
