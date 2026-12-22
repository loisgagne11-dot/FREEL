/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type DateISO, dateISO, euros, mois } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Activite } from './Activite';

/**
 * L'onglet Planning, par les gestes de l'utilisateur.
 *
 * L'horloge est figée au mercredi 15 juillet 2026 : 23 jours de semaine, dont
 * le mardi 14 férié, soit 22 jours ouvrés.
 */
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-07-15T09:00:00Z'));
  semer();
  window.location.hash = '';
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const semer = (m: Partial<Faits> = {}): void => useFaits.setState({ faits: { ...faitsVides(), ...m } });
const entite = (e: Partial<Faits['missions'][number]['entites'][number]> = {}) => ({
  id: 'co1', nom: 'ClientA', couleur: '', adresse: '', contact: '', email: '', telephone: '', rythmes: [], ajustements: {}, ...e
});
const mission = (m: Partial<Faits['missions'][number]> = {}) => ({
  id: 'mis-1', clientId: null, clientNom: 'ClientA', description: 'Mission A', tjm: euros(400),
  debut: dateISO('2026-01-05'), fin: null, statut: 'active' as const, entites: [entite()], ...m
});
const rythme = (parJour: object, au = '2026-12-31') => [{ du: dateISO('2026-01-01'), au: dateISO(au), parJour, tjm: euros(400) }];
const SEMAINE = { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 0.5 };
const recette = (m: Partial<Faits['recettes'][number]> = {}) => ({
  id: 'rec-1', clientNom: 'ClientA', libelle: 'Facture', montant: euros(4000), emiseLe: dateISO('2026-07-10'),
  encaisseeLe: null, modeReglement: null, numero: '2026-001', ...m
});

/** Le jour d'une date, tel que l'attribut le désigne : son nom, lui, dit son état. */
const jour = (date: string, portee?: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(`[data-date="${date}"]${portee === undefined ? '' : `[data-portee="${portee}"]`}`);
  if (el === null) throw new Error(`${date} n’est pas à l’écran`);
  return el;
};
const panneau = () => screen.findByRole('region', { name: 'Jours choisis' });
const geste = async (nom: string | RegExp): Promise<void> => {
  await userEvent.click(within(await panneau()).getByRole('button', { name: nom }));
};
const ajustements = (m = 0, e = 0) => useFaits.getState().faits.missions[m]?.entites[e]?.ajustements ?? {};
/** Un des cinq nombres du mois, tout son texte. */
const nombre = (nom: string): string =>
  (within(screen.getByRole('region', { name: 'Le mois en chiffres' })).getByText(nom).parentElement?.textContent ?? '').replace(/\s+/gu, ' ');
const enSemaine = () => userEvent.click(screen.getByRole('button', { name: 'Semaine' }));

describe('les nombres du mois', () => {
  /** Un mois divisé par 20, une constante, donnait 95 % à qui avait travaillé tous les jours d'un mois de 19. */
  it('rapporte le travail aux jours réels du mois, férié nommé', () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite />);
    expect(nombre('Au planning')).toContain('19,5 j22 ouvrés, 1 férié, Fête nationale');
    expect(nombre('Occupation')).toContain('89 %sur 22 j');
    expect(nombre('CA du mois')).toContain('7 800 €');
  });

  /** Des journées déduites d'un montant sont une estimation : le même mot ferait passer l'une pour l'autre. */
  it('dit « équivalent-jours » et le réalisé quand le mois n’a pas de planning', () => {
    semer({ missions: [mission()], recettes: [recette()] });
    render(<Activite />);
    expect(nombre('Équivalent-jours')).toContain('10 j');
    expect(nombre('Occupation')).toContain('45 %');
    expect(nombre('CA du mois')).toContain('4 000 €HT, d’après tes factures');
    expect(screen.getByText(/Occupation estimée depuis les montants facturés/u)).toBeTruthy();
  });

  it('signale les recettes dont le tarif journalier est inconnu', () => {
    semer({ recettes: [recette()] });
    render(<Activite />);
    expect(screen.getByText(/1 recette du mois n’a pas de tarif journalier connu/u)).toBeTruthy();
  });

  /** Un mois entièrement pris en congé n'a pas une occupation de 0 % : il n'en a pas. */
  it('s’abstient quand aucun jour n’est à travailler', () => {
    semer({ conges: Array.from({ length: 31 }, (_, i) => ({ date: dateISO(`2026-07-${String(i + 1).padStart(2, '0')}`), quotite: 1 })) });
    render(<Activite />);
    expect(nombre('Occupation')).toContain('—');
    expect(nombre('Occupation')).not.toContain('0 %');
  });

  it('compte le télétravail sur les seuls jours précisés, et le dit', () => {
    semer({ missions: [mission({ entites: [entite({ ajustements: {
      '2026-07-01': { quotite: 1, lieu: 'teletravail' }, '2026-07-02': { quotite: 1, lieu: 'sur_site' }, '2026-07-03': { quotite: 1 }
    } })] })] });
    render(<Activite />);
    expect(nombre('Télétravail')).toContain('50 %1 j sur 2 j précisés');
  });

  it('donne les congés de l’année, et la part du mois', () => {
    semer({ conges: [
      { date: dateISO('2026-02-16'), quotite: 1 }, { date: dateISO('2026-07-20'), quotite: 0.5 }, { date: dateISO('2025-12-24'), quotite: 1 }
    ] });
    render(<Activite />);
    expect(nombre('Congés en 2026')).toContain('1,5 jdont 0,5 en juillet');
  });

  it('dit les jours en trop en rouge plutôt que de borner l’occupation à 100 %', () => {
    const lundi = (id: string) => mission({ id, entites: [entite({ id: `${id}e`, nom: id, ajustements: { '2026-07-13': { quotite: 1 } } })] });
    semer({ missions: [lundi('A'), lundi('B')] });
    render(<Activite />);
    expect(nombre('Occupation')).toContain('1 j en trop');
    expect(screen.getByText('En trop')).toBeTruthy();
  });

  /** « 15,5 j travaillés » le 15 décembre en annonçait 6,5 qui n'avaient pas eu lieu. */
  it('sépare ce qui est fait de ce qui est à venir', () => {
    semer({ missions: [mission({ entites: [entite({ ajustements: { '2026-07-06': { quotite: 1 }, '2026-07-15': { quotite: 0.5 }, '2026-07-20': { quotite: 1 } } })] })] });
    render(<Activite />);
    const part = (nom: string) => screen.getByText(nom).parentElement?.textContent;
    expect(part('Faits')).toMatch(/1,5\sj/u);
    expect(part('À venir')).toMatch(/1\sj/u);
  });
});

describe('la période', () => {
  const periode = () => screen.getAllByRole('status', { name: 'Période affichée' }).map((e) => e.textContent);

  it('s’ouvre sur le mois, et ses flèches passent l’année', async () => {
    render(<Activite />);
    expect(periode()).toEqual(['Juillet 2026']);
    for (let i = 0; i < 6; i += 1) await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(periode()).toEqual(['Janvier 2027']);
    await userEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(periode()).toEqual(['Décembre 2026']);
  });

  it('déplace le mois partagé par les écrans, pas un mois à elle', async () => {
    const onMois = vi.fn();
    render(<Activite mois={mois('2026-07')} onMois={onMois} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(onMois).toHaveBeenCalledWith('2026-06');
  });

  it('avance d’une semaine en vue semaine, et le mois ne suit que quand la semaine le quitte', async () => {
    render(<Activite />);
    await enSemaine();
    expect(periode()).toEqual(['Juillet 2026', 'Du 13 au 19 juillet']);
    const suivante = screen.getByRole('button', { name: 'Semaine suivante' });
    await userEvent.click(suivante); await userEvent.click(suivante);
    // Du 27 juillet au 2 août : la semaine touche encore juillet.
    expect(periode()).toEqual(['Juillet 2026', 'Du 27 juillet au 2 août']);
    await userEvent.click(suivante);
    expect(periode()).toEqual(['Août 2026', 'Du 3 au 9 août']);
  });

  it('remplit la semaine depuis le rythme, sans rien saisir', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite />);
    await enSemaine();
    // Lundi, mercredi, jeudi pleins, vendredi à mi-temps ; le mardi 14 est férié.
    expect(screen.getByText('3,5 j')).toBeTruthy();
    expect(screen.getByText(/au planning, 4 jours ouvrés/u)).toBeTruthy();
  });
});

describe('choisir des jours, puis dire ce qu’on y pose', () => {
  it('ne pose rien tant qu’aucun bouton n’est touché', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-20'));
    expect((await panneau()).textContent).toContain('Lundi 20 juillet');
    expect(ajustements()).toEqual({});
    await geste('Fermer');
    expect(screen.queryByRole('region', { name: 'Jours choisis' })).toBeNull();
  });

  /** Six jours « sur site » demandaient vingt-quatre gestes : ici un par jour, et un pour tous. */
  it('pose un lieu sur plusieurs jours d’un coup, et l’annule d’un coup', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite />);
    for (const d of ['2026-07-06', '2026-07-08', '2026-07-09']) await userEvent.click(jour(d));
    expect((await panneau()).textContent).toContain('3 jours choisis');
    await geste('Sur site');
    expect(Object.values(ajustements()).map((a) => a.lieu)).toEqual(['sur_site', 'sur_site', 'sur_site']);
    expect((await panneau()).textContent).toContain('3 jours sur site.');
    await geste('Annuler');
    expect(ajustements()).toEqual({});
  });

  it('défait aussi au clavier, mais pas depuis un champ de saisie', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-20'));
    await geste('ClientA');
    expect(ajustements()).toHaveProperty('2026-07-20');
    const champ = document.body.appendChild(document.createElement('input'));
    fireEvent.keyDown(champ, { key: 'z', ctrlKey: true });
    expect(ajustements()).toHaveProperty('2026-07-20');
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(ajustements()).toEqual({});
    champ.remove();
  });

  /** Après un geste, le jour suivant ouvre un nouveau choix : sinon on reposait la mission sur les précédents. */
  it('repart d’un nouveau choix après un geste posé', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-20'));
    await geste('ClientA');
    await userEvent.click(jour('2026-07-21'));
    await geste('Congé');
    expect(ajustements()['2026-07-20']?.quotite).toBe(1);
    expect(useFaits.getState().faits.conges).toEqual([{ date: '2026-07-21', quotite: 1 }]);
  });

  it('étend au clic avec Maj, en laissant de côté week-ends, fériés et congés', async () => {
    semer({ missions: [mission()], conges: [{ date: dateISO('2026-07-16'), quotite: 1 }] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-10'));
    fireEvent.click(jour('2026-07-17'), { shiftKey: true });
    const p = await panneau();
    // 10, 13, 15, 17 : ni le 11 et 12, ni le 14 férié, ni le 16 en congé.
    expect(p.textContent).toContain('4 jours choisis');
    expect(p.textContent).toContain('Laissés de côté : 2 jours de week-end, Fête nationale, 1 jour de congé.');
  });

  it('choisit tous les jours ouvrés du mois', async () => {
    render(<Activite />);
    await userEvent.click(jour('2026-07-20'));
    await geste('Choisir tous les jours ouvrés');
    expect((await panneau()).textContent).toContain('22 jours choisis');
  });

  /** Une astreinte existe : un jour chômé touché seul se pose. */
  it('pose une journée un jour férié touché seul', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-14'));
    expect((await panneau()).textContent).toContain('férié, Fête nationale');
    await geste('ClientA');
    expect(ajustements()['2026-07-14']?.quotite).toBe(1);
  });

  it('oublie le choix d’un mois qu’on ne voit plus', async () => {
    render(<Activite />);
    await userEvent.click(jour('2026-07-20'));
    await panneau();
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(screen.queryByRole('region', { name: 'Jours choisis' })).toBeNull();
  });
});

describe('les demi-journées', () => {
  /** « Demie » remplissait toujours le matin : retirer une matinée en gardant l'après-midi était impossible. */
  it('retire la moitié visée et laisse l’autre', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-13'));
    await geste('Matin');
    await geste('Libre');
    expect(ajustements()['2026-07-13']).toMatchObject({ quotite: 0.5, creneaux: ['apresMidi'] });
    // La journée est coupée : le panneau montre ses deux moitiés, chacune se choisit.
    const p = await panneau();
    expect(within(p).getByRole('button', { name: /^Après-midi\s*ClientA/u })).toBeTruthy();
    await geste(/^Après-midi\s*ClientA/u);
    await geste('Congé');
    expect(useFaits.getState().faits.conges).toEqual([{ date: '2026-07-13', quotite: 0.5 }]);
  });

  /** Une correction qui dit la même chose que le rythme ne le suivrait pas quand il change. */
  it('efface la correction quand la journée retombe sur le rythme', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-13'));
    await geste('Matin');
    await geste('Libre');
    await geste(/^Matin\s*Libre/u);
    await geste('ClientA');
    expect(ajustements()).toEqual({});
  });

  it('vise la moitié touchée en vue semaine', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite />);
    await enSemaine();
    await vi.waitFor(() => jour('2026-07-17', 'apresMidi'));
    await userEvent.click(jour('2026-07-17', 'apresMidi'));
    await geste('Congé');
    expect(useFaits.getState().faits.conges).toEqual([{ date: '2026-07-17', quotite: 0.5 }]);
  });
});

describe('à qui la journée', () => {
  const deux = () => [
    mission({ id: 'mis-1', entites: [entite({ id: 'a1', nom: 'ClientA', rythmes: rythme({ lun: 1 }) })] }),
    mission({ id: 'mis-2', clientNom: 'ClientB', description: 'Mission B', entites: [entite({ id: 'b1', nom: 'ClientB', rythmes: rythme({ lun: 1 }) })] })
  ];

  /** Deux rythmes le même lundi : deux journées sur une seule. La toucher et dire à qui elle est la rend juste. */
  it('retire la journée à celui qui la tenait quand on la donne à un autre', async () => {
    semer({ missions: deux() });
    render(<Activite />);
    await userEvent.click(jour('2026-07-13'));
    expect((await panneau()).textContent).toContain('Plus d’une journée posée le même jour');
    await geste('ClientB');
    expect(ajustements(0)['2026-07-13']?.quotite).toBe(0);
    expect(ajustements(1)['2026-07-13']).toBeUndefined();
  });

  /** Préciser où, sur des jours chez deux clients, ne donne pas les journées du second au premier. */
  it('précise le lieu sans changer qui travaille', async () => {
    semer({ missions: [deux()[0]!, mission({ id: 'mis-2', entites: [entite({ id: 'b1', nom: 'ClientB', rythmes: rythme({ mer: 1 }) })] })] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-13'));
    await userEvent.click(jour('2026-07-15'));
    await geste('Télétravail');
    expect(ajustements(0)).toEqual({ '2026-07-13': { quotite: 1, creneaux: ['matin', 'apresMidi'], lieu: 'teletravail' } });
    expect(ajustements(1)).toEqual({ '2026-07-15': { quotite: 1, creneaux: ['matin', 'apresMidi'], lieu: 'teletravail' } });
  });

  /** Sans elle, rien ne s'allumait et on croyait la journée à personne. */
  it('propose encore la mission terminée qui tient déjà le jour, et elle seule', async () => {
    semer({ missions: [{ ...deux()[0]!, statut: 'terminee' }, mission({ id: 'mis-2', entites: [entite({ id: 'b1', nom: 'ClientB' })] })] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-13'));
    expect(within(await panneau()).getByRole('button', { name: 'ClientA' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(jour('2026-07-13'));
    await userEvent.click(jour('2026-07-15'));
    expect(within(await panneau()).queryByRole('button', { name: 'ClientA' })).toBeNull();
  });

  /** Lui rendre une journée après son arrêt repousserait sa fin ; le compte rendu et la facture la compteraient. */
  it('ne propose plus un client arrêté pour un jour après son arrêt', async () => {
    semer({ missions: [mission({ entites: [
      entite({ id: 'fa', nom: 'Final A', rythmes: rythme({ mar: 1 }) }),
      entite({ id: 'fb', nom: 'Final B', rythmes: rythme({ lun: 1 }, '2026-07-16') })
    ] })] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-17'));
    expect(within(await panneau()).queryByRole('button', { name: 'Final B' })).toBeNull();
    await geste('Fermer');
    await userEvent.click(jour('2026-07-15'));
    expect(within(await panneau()).getByRole('button', { name: 'Final B' })).toBeTruthy();
  });

  /** Un lieu inventé fausserait la part de télétravail. */
  it('ne pose aucun lieu tant que rien ne le dit', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    await userEvent.click(jour('2026-07-20'));
    await geste('ClientA');
    expect(ajustements()['2026-07-20']).not.toHaveProperty('lieu');
  });

  it('dit quoi faire quand aucune mission n’est active', async () => {
    render(<Activite />);
    await userEvent.click(jour('2026-07-20'));
    expect((await panneau()).textContent).toContain('Aucune mission active');
  });
});

describe('remettre comme prévu', () => {
  const corrigee = () => semer({ missions: [mission({ entites: [entite({
    rythmes: rythme(SEMAINE), ajustements: { '2026-07-13': { quotite: 0 }, '2026-07-16': { quotite: 0.5 }, '2026-06-01': { quotite: 0 } }
  })] })] });

  it('n’apparaît que si un jour choisi porte une correction', async () => {
    corrigee();
    render(<Activite />);
    await userEvent.click(jour('2026-07-15'));
    expect(within(await panneau()).queryByRole('button', { name: 'Remettre comme prévu' })).toBeNull();
  });

  /** « Remettre comme prévu » n'est pas « mettre à zéro » : la journée redevient ce que le rythme prévoit. */
  it('rend au rythme les jours choisis, et eux seuls', async () => {
    corrigee();
    render(<Activite />);
    await enSemaine();
    await vi.waitFor(() => jour('2026-07-15'));
    await userEvent.click(jour('2026-07-15'));
    await geste('Choisir tous les jours ouvrés');
    await geste('Remettre comme prévu');
    expect(ajustements()).toEqual({ '2026-06-01': { quotite: 0 } });
    expect(jour('2026-07-13').getAttribute('aria-label')).toMatch(/ClientA/u);
  });
});

describe('par client, et pour boucler le mois', () => {
  const boucler = () => screen.findByRole('region', { name: /^Clients et clôture de/u });

  it('chiffre chaque client, du plus grand au plus petit, montants masquables', async () => {
    semer({ missions: [
      mission({ id: 'p', entites: [entite({ id: 'p1', nom: 'Petit', rythmes: rythme({ lun: 1 }) })] }),
      mission({ id: 'g', entites: [entite({ id: 'g1', nom: 'Grand', rythmes: rythme({ mer: 1, jeu: 1 }) })] })
    ] });
    render(<Activite />);
    const lignes = within(await boucler()).getAllByRole('listitem').slice(0, 2);
    expect(lignes.map((l) => l.textContent?.replace(/\s/gu, ' '))).toEqual([
      expect.stringContaining('Grand'), expect.stringContaining('Petit')
    ]);
    // Dix mercredis et jeudis à 400 €.
    expect(within(lignes[0]!).getByText('4 000 €').closest('[data-montant]')).toBeTruthy();
  });

  /** Un compte rendu vide s'envoie par erreur : le mois sans journée n'en propose pas. */
  it('ne propose ni compte rendu ni lieu à préciser sans journée', async () => {
    semer({ missions: [mission()] });
    render(<Activite />);
    const c = await boucler();
    expect(c.textContent).toContain('Aucune journée au planning de juillet 2026');
    expect(within(c).queryByRole('button', { name: 'Générer le CRA' })).toBeNull();
    expect(c.textContent).not.toContain('Lieu');
  });

  /** Ne réclame que les jours FAITS : le lieu d'un jour à venir n'est pas encore connu. */
  it('choisit d’un geste les jours faits sans lieu, et l’étape se referme quand ils sont dits', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme({ mer: 1 }) })] })] });
    render(<Activite />);
    const c = await boucler();
    // Les mercredis 1, 8 et 15 sont faits ; les 22 et 29, à venir.
    await userEvent.click(within(c).getByRole('button', { name: 'Choisir les 3 jours' }));
    await geste('Sur site');
    expect(Object.keys(ajustements())).toEqual(['2026-07-01', '2026-07-08', '2026-07-15'] satisfies string[] as unknown as DateISO[]);
    expect(within(await boucler()).queryByRole('button', { name: /^Choisir/u })).toBeNull();
  });

  it('nomme chaque jour en trop et le choisit pour le corriger', async () => {
    const lundi = (id: string) => mission({ id, entites: [entite({ id: `${id}e`, nom: id, ajustements: { '2026-07-13': { quotite: 1 } } })] });
    semer({ missions: [lundi('A'), lundi('B')] });
    render(<Activite />);
    const c = await boucler();
    expect(c.textContent).toContain('Lundi 13 juillet');
    await userEvent.click(within(c).getByRole('button', { name: 'Corriger' }));
    await geste('A');
    expect((await boucler()).textContent).not.toContain('Jours en trop');
  });

  it('mène au compte rendu du mois affiché', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite mois={mois('2026-05')} onMois={() => {}} />);
    await userEvent.click(within(await boucler()).getByRole('button', { name: 'Générer le CRA' }));
    expect(await screen.findByRole('heading', { name: 'Mai 2026' })).toBeTruthy();
  });

  /** L'écart, pas le total du planning : 7 800 € à côté de « à émettre » se lisait comme un montant entier à facturer. */
  it('dit ce qui reste à facturer, et mène aux factures', async () => {
    semer({ missions: [mission({ entites: [entite({ rythmes: rythme(SEMAINE) })] })] });
    render(<Activite />);
    const c = await boucler();
    expect(c.textContent?.replace(/\s/gu, ' ')).toContain('Factureà émettre fin juillet7 800 €');
    await userEvent.click(within(c).getByRole('button', { name: 'Préparer la facture' }));
    expect(window.location.hash).toBe('#/factures');
  });
});
