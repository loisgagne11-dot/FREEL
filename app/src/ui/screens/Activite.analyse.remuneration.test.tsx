/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { mois } from '../../domain/types';
import { Remuneration } from './Activite.analyse.remuneration';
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

const capacite = async () =>
  (await screen.findByRole('heading', { name: 'Rémunération\u00a0: capacité et versé' })).closest('section') as HTMLElement;

/**
 * LA VUE ANNÉE : ON Y RELIT LE PASSÉ (lot 49) — et la capacité de versement y
 * vit, le versé lu à l'intérieur de la barre de capacité.
 */
describe('la vue Année', () => {
  it('porte les douze mois de l’année, même vides', async () => {
    poser();
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByText('janv.')).toBeTruthy();
    expect(within(carte).getByText('déc.')).toBeTruthy();
  });

  /* `capaciteDuMois` rend `verse: null` sur un mois à venir — jamais zéro, qui serait un constat. */
  it('ne prête aucun versé à un mois à venir', async () => {
    poser();
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByText('sept.').textContent).not.toContain('versés');
  });

  /*
   * Six mois à « −0,1 k€ » ne sont pas un diagnostic : un mois à venir où rien
   * n'est attendu s'abstient, et sa colonne reste en place.
   */
  it('s’abstient sur un mois à venir où rien n’est attendu, plutôt que d’afficher un négatif', async () => {
    poser();
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByText('sept.').textContent).toMatch(/Rien n’est encore attendu/);
    expect(within(carte).getByText('déc.')).toBeTruthy();
  });

  it('signale qu’aucun relevé n’est importé plutôt que de laisser lire zéro', async () => {
    poser();
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByText(/le versé est/).textContent).toContain('inconnu');
  });

  /*
   * LE VERSÉ SE LIT DANS LA BARRE DE CAPACITÉ (leçon du handoff) : deux
   * barres côte à côte laissent faire la comparaison de tête.
   */
  it('dessine le versé à l’intérieur de la barre de capacité', async () => {
    poser({
      mouvementsBancaires: [{
        id: 'v1', date: dateISO('2026-03-20'), libelle: 'VIR PERSO DEMO', montant: euros(-1_000),
        rapprocheAvec: null, sansContrepartie: 'remuneration', ignoree: false
      }]
    });
    const { container } = render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    await capacite();
    const verses = container.querySelectorAll('[class*="barreVerse"]');
    expect(verses).toHaveLength(1);
    expect(verses[0]?.parentElement?.className).toMatch(/barreCapacite/);
  });

  /* Au pas « mois » : la capacité du seul mois, et son flux — le constat
     d'un mois passé (`fluxDUnAutreMois`), sans écran depuis le lot 52 ter. */
  it('au pas Mois : la capacité du mois et le flux de ce mois-là', async () => {
    poser({ recettes: [recette('r1', '2026-03-10')] });
    render(<Remuneration periode={{ pas: 'mois', debut: mois('2026-03') }} />);
    const carte = await capacite();
    expect(within(carte).getByText('Période : mars 2026 · ce que chaque mois te permettait de te verser')).toBeTruthy();
    const flux = screen.getByRole('heading', { name: 'Flux de trésorerie, mars 2026' }).closest('section') as HTMLElement;
    expect(flux.textContent).toMatch(/Encaissé3\s000/u);
    expect(screen.queryByRole('heading', { name: /Ton disponible en/ })).toBeNull();
  });

  it('dit d’une année passée qu’elle est constatée en entier', async () => {
    poser({ recettes: [recette('r0', '2025-04-10')] });
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2025-01') }} />);
    await screen.findByRole('heading', { name: 'Ton disponible en 2025' });
    expect(screen.getByRole('img', { name: /^Ton disponible de janvier 2025 à décembre 2025, constaté/ })).toBeTruthy();
  });
});

const ligneReleve = (id: string, date: string, montant: number, libelle = 'LIBELLE FACTICE') => ({
  id, date: dateISO(date), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false
});

const ouvrirMars = async () => {
  await capacite();
  fireEvent.click(screen.getByRole('button', { name: /^Mars : / }));
  return (await screen.findByRole('dialog', { name: /^Versements de mars 2026/ })) as HTMLElement;
};

/*
 * « COMMENT J'INDIQUE PAR MOIS CE QUE JE ME SUIS VERSÉ ? » (propriétaire,
 * 14/12). Toucher un mois ouvre ses versements, la saisie quand aucun relevé
 * ne le couvre, et les débits du relevé à trancher.
 */
describe('le détail d’un mois de rémunération', () => {
  it('n’ouvre que les mois vécus : un mois à venir n’a rien à trancher', async () => {
    poser();
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(within(carte).getByText('mars').closest('button')).not.toBeNull();
    expect(within(carte).getByText('sept.').closest('button')).toBeNull();
  });

  /*
   * Saisi par-dessus un relevé qui le contient déjà, un versement compterait
   * deux fois — au versé et au solde. La saisie ne s'offre donc que hors relevé.
   */
  it('n’offre « Ajouter un versement » que sur un mois qu’aucun relevé ne couvre', async () => {
    poser({ mouvementsBancaires: [ligneReleve('l1', '2026-03-12', -40)] });
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const detail = await ouvrirMars();
    expect(within(detail).queryByRole('heading', { name: 'Ajouter un versement' })).toBeNull();
    expect(detail.textContent).toContain('Ton relevé couvre ce mois');
  });

  it('range un versement saisi dans le mois ouvert, pas au jour d’aujourd’hui', async () => {
    poser();
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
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
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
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
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const detail = await ouvrirMars();
    fireEvent.click(within(detail).getByRole('button', { name: /^C’est un versement à moi/ }));
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.sansContrepartie).toBeNull();
    fireEvent.click(within(detail).getByRole('button', { name: 'Remplacer ma saisie par cette ligne' }));
    const f = useFaits.getState().faits;
    expect(f.mouvementsDuCompte).toEqual([]);
    expect(f.mouvementsBancaires[0]?.sansContrepartie).toBe('remuneration');
  });

  it('dit la capacité moyenne et le versé moyen sous le graphe', async () => {
    poser({ mouvementsBancaires: [{ ...ligneReleve('v1', '2026-03-20', -1_000), sansContrepartie: 'remuneration' as const }] });
    render(<Remuneration periode={{ pas: 'exercice', debut: mois('2026-01') }} />);
    const carte = await capacite();
    expect(carte.textContent).toMatch(/Capacité moyenne.*sur 5 mois terminés/u);
    expect(carte.textContent).toMatch(/Versé moyen\s*1\s000\s€\s*sur 1 mois connu/u);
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
