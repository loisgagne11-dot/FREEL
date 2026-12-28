/** @vitest-environment jsdom */

import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { type Mois, mois } from '../../domain/types';
import type { Periode } from '../../state/selecteurs.periode';
import { OngletVersements } from './Activite.analyse.versements';
import { DisponibleDeLAnnee } from './Activite.analyse.remuneration';
import { DetailDuMois } from './Activite.analyse.remuneration.mois';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
});

const recette = (id: string, le: string, montant = 3_000) => ({
  id, clientNom: 'Client d’essai', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(le), encaisseeLe: dateISO(le), modeReglement: 'virement' as const, numero: id
});

function poser(m: Partial<Faits> = {}): void {
  useFaits.setState({
    faits: {
      ...faitsVides(), soldeInitial: euros(10_000), soldeInitialAu: dateISO('2025-01-01'),
      recettes: [recette('r1', '2026-03-10')], ...m
    } as Faits
  });
}

/** L'onglet « Ce que tu te verses », ses volets joués par le vrai détail du mois. */
function Versements({ periode }: { readonly periode: Periode }) {
  const [m, setM] = useState<Mois | null>(null);
  return (
    <>
      <OngletVersements periode={periode} telephone={false} onOuvrir={(cle, x) => { if (cle === 'versements' && x !== undefined) setM(x); }} />
      {m !== null && <DetailDuMois m={m} onFermer={() => setM(null)} />}
    </>
  );
}
const capacite = async () =>
  (await screen.findByRole('heading', { name: /^Ce que tu pouvais te verser/u })).closest('section') as HTMLElement;
/** Le graphe, dit en toutes lettres. */
const phrase = (carte: HTMLElement): string => (within(carte).getByRole('img').getAttribute('aria-label') ?? '').replace(/\s/gu, ' ');

/**
 * « Versable et versé » : ce que chaque mois te laissait une fois tout payé, le
 * versé lu à l'intérieur de sa barre (leçon du handoff, lot 49).
 */
describe('le versable et le versé', () => {
  it('porte les douze mois de l’année, même vides', async () => {
    // Une activité d'avant l'année : sans elle, l'exercice commence au premier mois vécu.
    poser({ recettes: [recette('r0', '2025-11-10'), recette('r1', '2026-03-10')] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByText('janv.')).toBeTruthy();
    expect(within(carte).getByText('déc.')).toBeTruthy();
  });

  /* `capaciteDuMois` rend `verse: null` sur un mois à venir — jamais zéro, qui
     serait un constat. Et un mois à venir où rien n'est attendu s'abstient :
     six mois à « −0,1 k€ » ne sont pas un diagnostic. */
  it('ne prête aucun versé à un mois à venir, et s’abstient quand rien n’est attendu', async () => {
    poser();
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const septembre = phrase(await capacite()).split(' ; ').find((x) => x.startsWith('septembre')) ?? '';
    expect(septembre).not.toContain('versés');
    expect(septembre).toMatch(/Rien n’est encore attendu/u);
  });

  it('signale qu’aucun relevé n’est importé plutôt que de laisser lire zéro', async () => {
    poser();
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    expect(within(await capacite()).getByText(/le versé est/).textContent).toContain('inconnu');
  });

  /* Ce qui dépasse le versable se voit, et se chiffre : confondu dans le vert,
     un mois à +1 000 € passait pour un mois ordinaire. */
  it('dessine le versé dans la barre du versable, et hachure ce qui dépasse', async () => {
    const versement = (montant: number) => ({
      id: 'v1', date: dateISO('2026-03-20'), libelle: 'VIR PERSO DEMO', montant: euros(montant),
      rapprocheAvec: null, sansContrepartie: 'remuneration' as const, ignoree: false
    });
    poser({ mouvementsBancaires: [versement(-1_000)] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const dessous = await capacite();
    expect(dessous.querySelectorAll('svg [class*="audela"]')).toHaveLength(0);
    expect(phrase(dessous)).toMatch(/mars : [\d ]+ € versables, 1 000 € versés(?! *, au-delà)/u);
    cleanup();
    poser({ mouvementsBancaires: [versement(-5_000)] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const audela = await capacite();
    expect(audela.querySelectorAll('svg [class*="audela"]')).toHaveLength(1);
    expect(phrase(audela)).toMatch(/mars : [\d ]+ € versables, 5 000 € versés, en trop/u);
  });

  it('dit avant impôt quand le foyer fiscal manque, sans l’inventer', async () => {
    poser();
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByText('Versable avant impôt, en moyenne')).toBeTruthy();
    expect(carte.textContent).toMatch(/◇ Avant impôt/u);
  });
});

/** Les entrées et les sorties, et leur balance. */
describe('la balance', () => {
  const balance = async () => (await screen.findByRole('heading', { name: /^Ce qui entre et ce qui sort/ })).closest('section') as HTMLElement;
  const texte = (e: HTMLElement): string => (e.textContent ?? '').replace(/\s+/gu, ' ');

  it('l’écrit en toutes lettres pour le dernier mois fini, et en cumul à la demande', async () => {
    poser({ mouvementsBancaires: [
      { ...ligneReleve('v1', '2026-03-20', -1_000), sansContrepartie: 'remuneration' as const },
      { ...ligneReleve('v2', '2026-05-20', -500), sansContrepartie: 'remuneration' as const }
    ] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const c = await balance();
    expect(texte(c)).toMatch(/Mai ?balance −500 €.*Versé sur ton compte perso ?−500 €/u);
    fireEvent.click(within(c).getByRole('button', { name: 'Cumulé' }));
    expect(texte(c)).toMatch(/Depuis mars ?balance \+1 500 €/u);
  });

  /* 76 224 € TTC passaient pour le chiffre d'affaires, à côté de 79 680 € au
     simulateur (28/12) : le total se dit TTC, et nomme le CA qu'il contient. */
  it('dit les entrées TTC, et le chiffre d’affaires HT et la TVA dedans', async () => {
    poser({ recettes: useFaits.getState().faits.recettes.map((r) => ({ ...r, tvaCollectee: euros(Number(r.montant) / 5) })) });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const c = await balance();
    fireEvent.click(within(c).getByRole('button', { name: 'Cumulé' }));
    expect(texte(c)).toMatch(/Entré, TTC ?dont [\d ]+ € de CA HT encaissé et [\d ]+ € de TVA/u);
  });

  /* Une ligne pas encore nommée peut être une échéance déjà comptée : la
     soustraire la compterait deux fois. Elle se dit à part, et s'ouvre. */
  it('laisse les lignes à classer hors de la balance, et les dit', async () => {
    poser({ mouvementsBancaires: [ligneReleve('l1', '2026-05-12', -47)] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    expect(texte(await balance())).toMatch(/Mai ?balance 0 €/u);
    fireEvent.click(screen.getByRole('button', { name: /^Relevé à classer 1 ligne ◇ Répondre, 47\s€\s*hors de la balance/u }));
    expect(await screen.findByRole('dialog', { name: /mai 2026/ })).toBeTruthy();
  });
});

/** Deux volets : le disponible de l'année, et le flux d'un mois passé. */
describe('les volets de la trésorerie', () => {
  it('dit d’une année passée qu’elle est constatée en entier', async () => {
    poser({ recettes: [recette('r0', '2025-04-10')] });
    render(<DisponibleDeLAnnee annee={2025} />);
    expect(await screen.findByRole('img', { name: /^Ton disponible de janvier 2025 à décembre 2025, constaté/ })).toBeTruthy();
  });
});

const ligneReleve = (id: string, date: string, montant: number, libelle = 'LIBELLE FACTICE') => ({
  id, date: dateISO(date), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false
});

const ouvrirMars = async () => {
  await capacite();
  fireEvent.click(screen.getByRole('button', { name: /^mars : / }));
  return (await screen.findByRole('dialog', { name: /^Versable et versé, mars 2026/ })) as HTMLElement;
};

/*
 * « COMMENT J'INDIQUE PAR MOIS CE QUE JE ME SUIS VERSÉ ? » (propriétaire,
 * 14/12). Toucher un mois ouvre ses versements, la saisie quand aucun relevé
 * ne le couvre, et les débits du relevé à trancher.
 */
describe('le détail d’un mois de rémunération', () => {
  it('n’ouvre que les mois vécus : un mois à venir n’a rien à trancher', async () => {
    poser();
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByRole('button', { name: /^mars : / })).toBeTruthy();
    expect(within(carte).queryByRole('button', { name: /^septembre : / })).toBeNull();
  });

  /*
   * Saisi par-dessus un relevé qui le contient déjà, un versement compterait
   * deux fois — au versé et au solde. La saisie ne s'offre donc que hors relevé.
   */
  it('n’offre « Ajouter un versement » que sur un mois qu’aucun relevé ne couvre', async () => {
    poser({ mouvementsBancaires: [ligneReleve('l1', '2026-03-12', -40)] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const detail = await ouvrirMars();
    expect(within(detail).queryByRole('heading', { name: 'Ajouter un versement' })).toBeNull();
    expect(detail.textContent).toContain('Ton relevé couvre ce mois');
  });

  it('range un versement saisi dans le mois ouvert, pas au jour d’aujourd’hui', async () => {
    poser();
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const detail = await ouvrirMars();
    fireEvent.change(within(detail).getByLabelText('Montant'), { target: { value: '1500' } });
    fireEvent.click(within(detail).getByRole('button', { name: 'Ajouter ce versement' }));
    expect(useFaits.getState().faits.mouvementsDuCompte).toMatchObject([
      { date: '2026-03-31', nature: 'versementASoi', montant: -1500 }
    ]);
  });

  /* Ne rien deviner du libellé : aucun geste précoché, les deux proposés à chaque débit. */
  it('propose chaque débit non tranché, sans rien décider à la place de l’utilisateur', async () => {
    poser({ mouvementsBancaires: [ligneReleve('l1', '2026-03-12', -700, 'VIR <b>PERSO</b>')] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const detail = await ouvrirMars();
    // Le libellé d'un tiers se lit en texte, jamais en balises.
    expect(within(detail).getByText('VIR <b>PERSO</b>')).toBeTruthy();
    fireEvent.click(within(detail).getByRole('button', { name: /^Versement à moi, impôt compris/ }));
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.sansContrepartie).toBeNull();
    fireEvent.change(within(detail).getByLabelText('Part pour l’impôt'), { target: { value: '200' } });
    fireEvent.click(within(detail).getByRole('button', { name: 'Enregistrer' }));
    expect(useFaits.getState().faits.mouvementsBancaires[0]).toMatchObject({ sansContrepartie: 'remuneration', impot: { montant: 200, exercice: 2026 } });
    expect(within(detail).getByText(/en plus,.*d’impôt \(revenus de 2026\)/u)).toBeTruthy();
  });

  /*
   * Marquer « versement à moi » une ligne qu'une saisie annonçait déjà la
   * compterait deux fois : on propose de remplacer la saisie, sans le faire seul.
   */
  it('propose de remplacer une saisie de même montant à cinq jours au plus, et la remplace', async () => {
    poser({
      mouvementsBancaires: [ligneReleve('l1', '2026-03-31', -2_300)],
      mouvementsDuCompte: [{ id: 's1', date: dateISO('2026-03-28'), montant: euros(-2_300), nature: 'versementASoi', libelle: '' }]
    });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const detail = await ouvrirMars();
    fireEvent.click(within(detail).getByRole('button', { name: /^C’est un versement à moi/ }));
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.sansContrepartie).toBeNull();
    fireEvent.click(within(detail).getByRole('button', { name: 'Remplacer ma saisie par cette ligne' }));
    const f = useFaits.getState().faits;
    expect(f.mouvementsDuCompte).toEqual([]);
    expect(f.mouvementsBancaires[0]?.sansContrepartie).toBe('remuneration');
  });

  it('dit le versable et le versé moyens, et sur combien de mois quand ils diffèrent', async () => {
    poser({ mouvementsBancaires: [{ ...ligneReleve('v1', '2026-03-20', -1_000), sansContrepartie: 'remuneration' as const }] });
    render(<Versements periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(carte.textContent).toMatch(/Versable.*, en moyenne.*Versé, en moyenne/u);
    // Deux moyennes de mois différents : leur écart ne dirait rien, il se tait.
    expect(carte.textContent).not.toMatch(/Laissé/u);
    expect(carte.textContent).toMatch(/Versé, en moyenne1\s000\s€\s*sur 1 mois connu/u);
  });

  /* Un prélèvement URSSAF pointé « versement à moi » comptait deux fois : dans
     le versé et dans l'échéance. */
  it('demande si le débit est l’échéance de même montant, avant de le compter versé', async () => {
    poser({
      echeances: [{
        id: 'ech', nature: 'urssaf', montant: euros(1_200), echeanceLe: dateISO('2026-04-30'),
        payeeLe: null, montantPaye: null, periode: null
      }],
      mouvementsBancaires: [{
        id: 'mv', date: dateISO('2026-04-30'), libelle: 'PRLV DEMO', montant: euros(-1_200),
        rapprocheAvec: null, sansContrepartie: null, ignoree: false
      }]
    });
    render(<DetailDuMois m={mois('2026-04')} onFermer={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /^C’est un versement à moi/ }));
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.sansContrepartie).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'C’est cette échéance' }));
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.rapprocheAvec).toBe('ech');
    expect(useFaits.getState().faits.echeances[0]?.payeeLe).toBe('2026-04-30');
  });
});
