/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { chargerJeu, faitsAu, le } from '../../test/jeu-d-essai';
import type { Faits } from '../../state/schema';
import { useFaits } from '../../state/store';
import { questionsDuReleve } from '../questionsDuReleve';
import { AFaire } from './Pilote.decisions';
import { Releve } from './Releve';

/* Le jeu d'essai au 30 novembre : un repas de 46,80 € et une assurance de 42 €. */
const novembre = faitsAu(chargerJeu(), le(2026, 11, 30));
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(le(2026, 11, 30)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const ligne = (id: string, montant: number, libelle: string): MouvementBancaire => ({
  ...novembre.mouvementsBancaires.find((m) => m.id === 'mv-repas-11')!, id, libelle, montant: euros(montant), date: dateISO('2026-11-20')
});
const avec = (...m: MouvementBancaire[]): Faits => ({ ...novembre, mouvementsBancaires: [...novembre.mouvementsBancaires, ...m] });
const texte = (e: Element): string => (e.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');

function poser(faits: Faits, onNombre?: (n: number | null) => void): void {
  useFaits.setState({ faits });
  render(<AFaire sujets={[]} aujourdhui={dateISO('2026-11-30')} onOuvrir={() => {}} onNombre={onNombre} />);
}

describe('« À trancher sur ton relevé », dans « À faire »', () => {
  it('cite chaque ligne, sa question et son montant, et mène au relevé', async () => {
    const onNombre = vi.fn();
    poser(novembre, onNombre);
    const g = await screen.findByRole('group', { name: 'À trancher sur ton relevé' });
    expect(texte(g)).toMatch(/^◇ À trancher sur ton relevé 1/u);
    expect(within(g).getAllByRole('listitem').map(texte)).toEqual(['Assurance Demo Ton assurance RC Pro ? -42,00 €']);
    // Le repas est rangé : il attend d'être rapproché, pas une réponse.
    expect(texte(screen.getByRole('group', { name: 'Reconnues, à rapprocher' }))).toMatch(/^◇ 1 ligne reconnue, à rapprocher/u);
    expect(within(g).getByRole('link', { name: /^Répondre/u }).getAttribute('href')).toBe('#/tresorerie/questions');
    // Une chose à faire, pas deux ; et « rien ne réclame ton attention » se tait.
    expect(onNombre).toHaveBeenLastCalledWith(1);
    expect(screen.queryByText(/Rien ne réclame/u)).toBeNull();
  });

  it('du plus grand montant au plus petit, trois au plus, le reste compté', async () => {
    poser(avec(ligne('a', -7.2, 'PRLV CLUB DEMO'), ligne('b', 1000, 'VIR INCONNU DEMO'), ligne('c', -18.9, 'PRLV ASSOCIATION DEMO'), ligne('d', -46.8, 'PRLV COTISATION DEMO')));
    const g = await screen.findByRole('group', { name: 'À trancher sur ton relevé' });
    expect(within(g).getAllByRole('listitem').map(texte)).toEqual([
      expect.stringMatching(/D’où vient cet argent \? \+1 000,00 €$/u), expect.stringMatching(/-46,80 €$/u), expect.stringMatching(/-42,00 €$/u), 'et 2 autres'
    ]);
  });

  /* « Indiquer qu'une facture a été payée et proposer de changer le statut en 1 clic » (propriétaire, 23/12). */
  it('une facture que le relevé montre payée se confirme d’un clic, et elle seule', async () => {
    const due = novembre.recettes.find((r) => r.id === 'rec-2026-011')!;
    const recue = { ...ligne('v', due.montant + (due.tvaCollectee ?? 0), `VIR SEPA RECU ${due.clientNom.toUpperCase()}`), date: dateISO('2026-11-30') };
    poser(avec(recue));
    const g = await screen.findByRole('group', { name: 'Payées d’après ton relevé' });
    expect(texte(g)).toMatch(/^● Payée d’après ton relevé 1Facture 2026-011 Agence Démo Conseil, reçu le 30 novembre, 8 640,00 € TTC/u);
    fireEvent.click(within(g).getByRole('button', { name: 'Marquer payée, Facture 2026-011' }));
    const { recettes, mouvementsBancaires, depenses } = useFaits.getState().faits;
    expect(recettes.find((r) => r.id === due.id)?.encaisseeLe).toBe('2026-11-30');
    expect(mouvementsBancaires.find((m) => m.id === 'v')?.rapprocheAvec).toBe(due.id);
    // Le repas rangé n'est pas parti avec : un clic sur une facture n'écrit que la facture.
    expect(depenses).toHaveLength(novembre.depenses.length);
    expect(texte(g)).toMatch(/Facture 2026-011 marquée payée\. Ça se défait dans ton relevé\./u);
  });

  it('un client dont le virement est au relevé ne se relance pas', async () => {
    const due = novembre.recettes.find((r) => r.id === 'rec-2026-011')!;
    const retard = { ...due, emiseLe: dateISO('2026-10-01'), echeanceLe: dateISO('2026-10-31') };
    const recue = ligne('v', due.montant + (due.tvaCollectee ?? 0), `VIR SEPA RECU ${due.clientNom.toUpperCase()}`);
    useFaits.setState({ faits: { ...avec(recue), recettes: novembre.recettes.map((r) => (r.id === due.id ? retard : r)) } });
    const sujet = { id: 'factures-en-retard', ecran: 'factures', gravite: 'retard', nombre: 1, donnees: { jours: 30, total: 8640, client: due.clientNom } };
    render(<AFaire sujets={[sujet] as never} aujourdhui={dateISO('2026-11-30')} onOuvrir={() => {}} />);
    expect(await screen.findByText(/2026-011, reçue d’après ton relevé/u)).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Vérifier/u }).getAttribute('href')).toBe('#/tresorerie/questions');
  });

  /* « Payer » la CFE le matin de son prélèvement : le débit attendait déjà au relevé, et on la payait deux fois. */
  it('une échéance dont le débit attend au relevé se vérifie, elle ne se paie pas', async () => {
    const decembre = chargerJeu();
    const cfe = decembre.echeances.find((e) => e.nature === 'cfe' && e.payeeLe === null)!;
    const sujet = { id: 'echeance-cfe', ecran: 'obligations', gravite: 'a_faire', nombre: 1,
      donnees: { jours: 0, enVigueur: false, intitule: 'CFE 2026', contexte: '', action: 'Payer', montant: cfe.montant, echeance: cfe.id } };
    const rendre = (f: Faits): void => {
      cleanup(); useFaits.setState({ faits: f });
      render(<AFaire sujets={[sujet] as never} aujourdhui={dateISO('2026-12-15')} onOuvrir={() => {}} />);
    };
    rendre(decembre);
    expect((await screen.findByRole('link', { name: /^Vérifier/u })).getAttribute('href')).toBe('#/tresorerie/questions');
    expect(screen.getByText(/déjà prélevée \? une ligne du même montant est sur ton relevé/u)).toBeTruthy();
    // Sans ce débit, il reste des questions au relevé, et la CFE est bien à payer.
    rendre({ ...decembre, mouvementsBancaires: decembre.mouvementsBancaires.filter((m) => m.montant !== -cfe.montant) });
    await screen.findByRole('group', { name: 'Reconnues, à rapprocher' });
    expect(screen.getByRole('link', { name: /^Payer/u })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Vérifier/u })).toBeNull();
  });

  it('disparaît quand tout est rapproché', () => {
    poser({ ...novembre, mouvementsBancaires: [] });
    expect(screen.queryByRole('group', { name: 'À trancher sur ton relevé' })).toBeNull();
    expect(screen.getByText(/Rien ne réclame/u)).toBeTruthy();
  });

  // Une seule liste : le Pilote annoncerait deux questions, et la page de réponse en poserait trois.
  it('pose les mêmes questions que le relevé', () => {
    useFaits.setState({ faits: novembre });
    render(<Releve entree="questions" />);
    const releve = within(screen.getByRole('region', { name: /^À vérifier/u }));
    for (const { question } of questionsDuReleve(novembre)) expect(releve.getByText(question)).toBeTruthy();
    expect(releve.getAllByRole('listitem')).toHaveLength(questionsDuReleve(novembre).length);
  });
});
