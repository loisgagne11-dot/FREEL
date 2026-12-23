/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type DateISO, type Mois, euros } from '../../domain/types';
import { completerFaits } from '../../state/schema.migrations';
import { tvaDueNonPortee } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { chargerJeu } from '../../test/jeu-d-essai';
import { OngletReste } from './Activite.analyse.reste';

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
  useFaits.setState({ faits: chargerJeu() });
});

const texte = (e: HTMLElement): string => (e.textContent ?? '').replace(/\s+/gu, ' ').trim();
/** L'onglet entier : la liste reçoit ses parts du bénéfice, elle ne se rend pas seule. */
const afficher = async (pas: 'exercice' | 'trimestre' = 'exercice', debut = '2026-01'): Promise<HTMLElement> => {
  render(<OngletReste periode={{ pas, debut: debut as Mois }} telephone={false} volet={null} onOuvrir={vi.fn()} />);
  return (await screen.findByRole('heading', { name: /^Où vont tes/u }, { timeout: 3000 })).closest('section') as HTMLElement;
};
const ouvrir = async (nom: RegExp): Promise<string> => {
  await userEvent.click(screen.getByRole('button', { name: nom }));
  return texte(screen.getByRole('dialog'));
};

it('dit le payé, le reste, et ce qui cloche sur chaque ligne', async () => {
  expect(texte(await afficher())).toContain('11 400 € payés sur 32 428 €, reste 20 945 €, 83 € payés en moins que le calcul');
  expect(screen.getByText('3 points à vérifier')).toBeTruthy();
  const lignes = screen.getAllByRole('listitem').map(texte);
  // De la plus grande part à la plus petite, puis la TVA, qui n'est pas dans le chiffre d'affaires.
  expect(lignes.map((l) => l.replace(/ [\d<].*/u, ''))).toEqual(['Bénéfice après impôt', 'Cotisations et CFP', 'Impôt sur le revenu', 'Dépenses', 'CFE', 'TVA']);
  expect(lignes[1]).toContain('8 356 € payés');
  expect(lignes[1]).toContain('4 598 € en retard');
  expect(lignes[2]).toContain('prochain le 27 sept. 2027');
  expect(lignes[4]).toContain('À confirmer');
});

it('ouvre le détail, et mène à l’endroit où agir', async () => {
  await afficher();
  const v = await ouvrir(/Cotisations et CFP/u);
  expect(v).toContain('83 € de moins que le calcul');
  expect(v).toContain('exactement ta CFP');
  const lien = within(screen.getByRole('dialog')).getByRole('link', { name: 'Ouvrir dans Obligations' });
  expect(lien.getAttribute('href')).toBe('#/obligations/urssaf-2026-T3');
});

it('le reste est l’écart des deux nombres lus, et l’automne n’est dit que de l’impôt', async () => {
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  useFaits.setState({ faits: completerFaits(JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8'))) });
  const t = texte(await afficher());
  expect(t).toContain('1 484 € payés sur 3 482 €, reste 1 998 €');
  // Au versement libératoire, l'échéance couvre les deux : la ligne le dit, sous son nom à elle.
  expect(t).toMatch(/Cotisations et CFP 2 953 €.*1 484 € payés sur 3 453 €, impôt compris/u);
  expect(t).not.toContain('automne');
});

it('un paiement sans période se lit au volet, avec le geste qui le règle', async () => {
  const f = chargerJeu();
  useFaits.setState({ faits: { ...f, echeances: [...f.echeances, {
    id: 'x', nature: 'urssaf', montant: euros(4598), echeanceLe: '2026-10-31' as DateISO, payeeLe: '2026-10-30' as DateISO, montantPaye: null, periode: null
  }] } });
  await afficher();
  expect(await ouvrir(/Cotisations et CFP/u)).toContain('payés, sans période');
  expect(within(screen.getByRole('dialog')).getByRole('link', { name: 'Choisir la période' }).getAttribute('href')).toBe('#/obligations');
});

it('la suite de l’année se détaille au clic, de la plus grande part à la plus petite', async () => {
  await afficher();
  expect(await ouvrir(/d’ici le 31 déc\./u)).toMatch(/Cotisations et CFP ?1 858 €.*TVA, encaissée en plus ?1 440 €.*Impôt sur le revenu ?1 020 €.*4 317 €/u);
});

/* Passer au trimestre faisait disparaître le retard de cotisations de l'écran. */
it('garde le payé de l’année et ce qui cloche sur un trimestre, sans le prêter aux parts du trimestre', async () => {
  const t = texte(await afficher('trimestre', '2026-07'));
  expect(t).toMatch(/Sur l’année 2026, impôts, cotisations et TVA : 11 400 € payés sur 32 428 €, reste 20 945 €, 83 € payés en moins que le calcul.*3 points à vérifier/u);
  expect(screen.getAllByRole('listitem').map(texte).join(' ')).not.toMatch(/payés|en retard/u);
});

/* La TVA due sur une facture payée sans elle est DANS le reçu : « en plus de ton
   chiffre d'affaires » était faux de cette part, et rien ne le disait. */
it('dit la TVA encore comptée dans le chiffre d’affaires, et se tait une fois fixée', async () => {
  const t = texte(await afficher());
  expect(t).toMatch(/2 000 € de TVA encore dans tes 72 480 €/u);
  expect(t).not.toMatch(/En plus de ton chiffre d’affaires/u);
  cleanup();
  const faits = useFaits.getState().faits;
  const due = tvaDueNonPortee(faits);
  useFaits.setState({ faits: { ...faits, recettes: faits.recettes.map((r) => (r.encaisseeLe !== null && due(r)
    ? { ...r, tvaEnDedans: { taux: 0.2, le: '2026-12-15' as DateISO } } : r)) } });
  const apres = texte(await afficher());
  expect(apres).toMatch(/Où vont tes 70 480 € HT encaissés/u);
  expect(apres).toMatch(/En plus de ton chiffre d’affaires, encaissée pour l’État/u);
  expect(apres).not.toMatch(/encore dans tes/u);
});
