/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { type Faits, type Mission, faitsVides } from '../../state/schema';
import { completerFaits } from '../../state/schema.migrations';
import { useFaits } from '../../state/store';
import { Activite } from './Activite';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });

/** Le 10 juin 2026, l'horloge des captures et de la maquette. */
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-06-10T09:00:00'));
  window.location.hash = '#/activite/missions';
});

const demonstration = (): Faits =>
  completerFaits(JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')));

const semer = (faits: Faits): void => { useFaits.setState({ faits }); };

const mission = (m: Partial<Mission> & { readonly id: string }): Mission => ({
  clientId: null, clientNom: 'Client Démo', description: `Mission ${m.id}`, tjm: euros(500),
  debut: dateISO('2026-06-01'), fin: dateISO('2026-09-30'), statut: 'active',
  joursCommandes: null, preavisFinJours: null, reconduction: null, probabilite: null,
  entites: [{ id: `${m.id}-co1`, nom: '', couleur: '', adresse: '', contact: '', email: '', telephone: '', rythmes: [], ajustements: {} }],
  ...m
});

async function ouvrirLOnglet() {
  render(<Activite />);
  await screen.findByRole('region', { name: 'Tes missions' });
  return userEvent.setup();
}

/** Un nombre du bandeau, et sa ligne dessous. */
const nombre = (nom: string): string =>
  screen.getByText(nom, { selector: '[aria-label="Tes missions"] > dl dt' }).parentElement?.textContent ?? '';
const ligneDe = (nom: string): HTMLElement =>
  screen.getByText(nom, { selector: '[data-mission] b' }).closest('button') as HTMLElement;
const fiche = (nom: string): HTMLElement => screen.getByRole('region', { name: `Fiche de ${nom}` });

const entite = (id: string, nom: string, rythmes: Mission['entites'][number]['rythmes']): Mission['entites'][number] =>
  ({ id, nom, couleur: '', adresse: '', contact: '', email: '', telephone: '', rythmes, ajustements: {} });
const plage = (du: string, au: string, parJour: Record<string, number>, tjm: number | null = null) =>
  ({ du: dateISO(du), au: dateISO(au), parJour, tjm: tjm === null ? null : euros(tjm) });

/**
 * Le bandeau répond à la question qu'on vient poser : combien reste-t-il à
 * produire, et jusqu'à quand le planning est-il rempli ? Le titre d'avant disait
 * « Couvert, sans date de fin » d'un planning vide en juillet.
 */
describe('le bandeau', () => {
  /* 32 commandés − 15,5 faits pour la refonte ; 4,5 planifiés d'ici le 30 juin
     pour l'identité, reconduite sans volume ; 3 − 0,5 pour la carte. Le
     prospect, 25 jours à 60 %, n'y est pas. */
  it('compte ce qui reste à produire, HT, sans le prospect', async () => {
    semer(demonstration());
    await ouvrirLOnglet();
    expect(nombre('Reste à produire')).toMatch(/11\s890\s€ HT\s*23,5 jours signés/u);
    expect(nombre('Prospects')).toMatch(/125 jours, non comptés/);
  });

  it('dit la prochaine fin de mission, et laquelle', async () => {
    semer(demonstration());
    await ouvrirLOnglet();
    expect(nombre('Prochaine fin de mission')).toMatch(/30 juin/);
  });

  it('s’arrête au dernier jour posé, pas à une mission sans date de fin', async () => {
    semer({ ...faitsVides(), missions: [mission({
      id: 'a', fin: null, entites: [entite('a1', '', [plage('2026-06-01', '2026-07-31', { lun: 1 })])]
    })] });
    await ouvrirLOnglet();
    // Le 27 juillet 2026 est le dernier lundi de la plage.
    expect(nombre('Planifié jusqu’au')).toMatch(/2[67] juillet|31 juillet/);
    expect(nombre('Prochaine fin de mission')).toMatch(/Aucune date1 mission sans date de fin/);
  });

  it('nomme la mission sans jour au planning, que son montant ne compte pas', async () => {
    semer({ ...faitsVides(), missions: [
      mission({ id: 'a', entites: [entite('a1', '', [plage('2026-06-01', '2026-09-30', { lun: 1 })])] }),
      mission({ id: 'b', fin: null })
    ] });
    await ouvrirLOnglet();
    expect(nombre('Reste à produire')).toMatch(/hors Mission b \(aucun jour au planning\)/);
  });

  it('ne promet rien quand seul un prospect court', async () => {
    semer({ ...faitsVides(), missions: [mission({ id: 'p', statut: 'prospect', joursCommandes: 25, probabilite: 90 })] });
    await ouvrirLOnglet();
    expect(nombre('Reste à produire')).toMatch(/—aucune mission signée/);
    expect(nombre('Planifié jusqu’au')).toMatch(/—aucun jour à venir/);
  });
});

describe('les mois d’une année', () => {
  /* La rangée du bas n'existe nulle part ailleurs en texte : la phrase la
     porte, pour qui ne voit pas le dessin. */
  it('se disent en une phrase : missions, prospect non compté, jours et occupation', async () => {
    semer(demonstration());
    await ouvrirLOnglet();
    const phrase = screen.getByRole('img', { name: /^Carnet de janvier 2026 à décembre 2026/ }).getAttribute('aria-label') ?? '';
    expect(phrase).toMatch(/trois missions signées, la dernière s’arrête le 31 juillet/);
    expect(phrase).toMatch(/un prospect de septembre à octobre, non compté/);
    // Lot 30 : le 11 juin est posé en congé ET corrigé en journée travaillée.
    // Le travail l'emporte : un seul congé retiré, 93 % et non 98 %.
    expect(phrase).toMatch(/juin 19,5[^,.]*93/);
    expect(phrase).toMatch(/juillet 7/);
  });

  const deuxAnnees = (): Faits => ({ ...faitsVides(), missions: [mission({
    id: 'a', debut: dateISO('2026-06-01'), fin: dateISO('2027-12-31'),
    entites: [entite('a1', '', [plage('2026-06-01', '2027-12-31', { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 })])]
  })] });
  const calcul = (annee: number) => screen.getByLabelText(`Le calcul de ${annee}`).textContent;

  it('vont de janvier à décembre, une année à la fois, sans sortir de ce qui existe', async () => {
    semer(deuxAnnees());
    const u = await ouvrirLOnglet();
    expect((screen.getByRole('button', { name: 'Année précédente' }) as HTMLButtonElement).disabled).toBe(true);
    await u.click(screen.getByRole('button', { name: 'Année suivante' }));
    expect(screen.getByRole('img', { name: /^Carnet de janvier 2027 à décembre 2027/ })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Année suivante' }) as HTMLButtonElement).disabled).toBe(true);
  });

  /* La question du 28/12 : « les 229 jours, c'est tout 2027 ou pas ? des congés sont retirés ou non ? » */
  it('écrivent le calcul qui mène des jours du planning à ceux de la fiche', async () => {
    semer(deuxAnnees());
    const u = await ouvrirLOnglet();
    expect(calcul(2026)).toMatch(/Déjà faits/);
    await u.click(screen.getByRole('button', { name: 'Année suivante' }));
    expect(calcul(2027)).toMatch(/Au planning254 jours.*Congés à poser− 25À produire en 2027229 jours.*HT$/u);
    expect(fiche('Mission a').textContent).toMatch(/2027229 jours/);
  });

  it('s’ouvrent en décembre sur l’année suivante, dès qu’elle a des jours', async () => {
    vi.setSystemTime(new Date('2026-12-28T12:00:00'));
    semer(deuxAnnees());
    await ouvrirLOnglet();
    expect(screen.getByRole('img', { name: /^Carnet de janvier 2027/ })).toBeTruthy();
    expect(fiche('Mission a').textContent).toMatch(/du 29 déc\. 2026 au 31 déc\. 2027/);
    expect(fiche('Mission a').textContent).toMatch(/Congés déjà retirés.*25 jours/);
    expect(fiche('Mission a').textContent).toMatch(/Depuis le début, le 1ᵉʳ juin 2026/);
  });

  /* Un volume commandé reste dû en entier : lui retirer des congés, ou lui
     donner les dates du seul planning, dirait autre chose que la commande. */
  it('ne parlent ni de congés ni de dates pour un volume commandé', async () => {
    semer(demonstration());
    const u = await ouvrirLOnglet();
    await u.click(ligneDe('Refonte du site'));
    expect(fiche('Refonte du site').textContent).toMatch(/sur la commande, moins les jours faits/);
    expect(fiche('Refonte du site').textContent).not.toMatch(/Congés déjà retirés/);
  });
});

describe('l’état de chaque mission, en mots', () => {
  it('annonce la fin dans son préavis, et la reconduction tacite', async () => {
    semer(demonstration());
    const u = await ouvrirLOnglet();
    expect(ligneDe('Refonte du site').textContent).toMatch(/Se termine le 31 juillet/);
    expect(ligneDe('Identité de marque').textContent).toMatch(/Se reconduit le 1ᵉʳ juillet/);
    // Sept jours de préavis : la carte & menus, qui finit dans vingt, ne s'annonce pas encore.
    expect(ligneDe('Carte & menus').textContent).toMatch(/En cours/);
    expect(ligneDe('Catalogue produits').textContent).toMatch(/60 % de chances/);
    await u.click(ligneDe('Refonte du site'));
    expect(fiche('Refonte du site').textContent).toMatch(/Se termine le 31 juillet, dans 51 jours\. C’est le moment/);
    expect(fiche('Refonte du site').textContent).toMatch(/15,5 sur 32 commandés/);
  });

  /* Le défaut qui a motivé la page : « Couvert, sans date de fin » et une barre
     pleine jusqu'au bout, alors que le planning s'arrêtait fin juillet. */
  it('dit quand le planning se vide avant la mission, et ouvre le rythme', async () => {
    semer({ ...faitsVides(), missions: [mission({
      id: 'a', fin: null, entites: [entite('a1', '', [plage('2026-06-01', '2026-07-31', { lun: 1, ven: 1 })])]
    })] });
    const u = await ouvrirLOnglet();
    expect(ligneDe('Mission a').textContent).toMatch(/Rien au planning après le 31 juillet/);
    await u.click(within(fiche('Mission a')).getByRole('button', { name: 'Prolonger le rythme' }));
    expect(await screen.findByRole('dialog', { name: 'Modifier la mission' })).toBeTruthy();
  });

  it('dit « à facturer » d’une mission dont le volume est atteint', async () => {
    semer({ ...faitsVides(), missions: [mission({
      id: 'c', joursCommandes: 2, tjm: euros(460), entites: [entite('c1', '', [plage('2026-06-01', '2026-09-30', { lun: 1 })])]
    })] });
    await ouvrirLOnglet();
    expect(ligneDe('Mission c').textContent).toMatch(/920\s€ HT à facturer/u);
    expect(within(fiche('Mission c')).getByRole('link', { name: 'Préparer la facture' })).toBeTruthy();
  });

  it('clôt une mission finie, d’un geste', async () => {
    semer({ ...faitsVides(), missions: [mission({
      id: 'a', debut: dateISO('2026-01-05'), fin: dateISO('2026-05-29')
    })] });
    const u = await ouvrirLOnglet();
    expect(ligneDe('Mission a').textContent).toMatch(/Finie le 29 mai, à clore/);
    await u.click(within(fiche('Mission a')).getByRole('button', { name: 'Clore la mission' }));
    expect(useFaits.getState().faits.missions[0]?.statut).toBe('terminee');
  });

  it('signe un prospect, dont la probabilité s’efface', async () => {
    semer({ ...faitsVides(), missions: [mission({ id: 'p', statut: 'prospect', probabilite: 60 })] });
    const u = await ouvrirLOnglet();
    await u.click(within(fiche('Mission p')).getByRole('button', { name: /La mission est signée/ }));
    expect(useFaits.getState().faits.missions[0]).toMatchObject({ statut: 'active', probabilite: null });
  });
});

describe('les missions rangées', () => {
  it('mettent en tête ce qui reste le plus à produire', async () => {
    semer(demonstration());
    await ouvrirLOnglet();
    expect([...document.querySelectorAll('[data-mission] b')].map((b) => b.textContent))
      .toEqual(['Refonte du site', 'Identité de marque', 'Carte & menus', 'Catalogue produits']);
  });

  it('replient les terminées et les perdues avec ce qu’elles ont facturé', async () => {
    semer(demonstration());
    const u = await ouvrirLOnglet();
    const pli = screen.getByRole('button', { name: /^Terminées et perdues/ });
    expect(pli.textContent).toMatch(/Terminées et perdues 2.*€HT facturés/u);
    expect(pli.getAttribute('aria-expanded')).toBe('false');
    await u.click(pli);
    expect(ligneDe('Lancement de marque').textContent).toMatch(/Terminée, tout est encaissé/);
    expect(ligneDe('Charte éditoriale').textContent).toMatch(/Perdue/);
  });

  it('ouvrent leur fiche, qui se retrouve à la même adresse', async () => {
    semer(demonstration());
    const u = await ouvrirLOnglet();
    await u.click(ligneDe('Carte & menus'));
    expect(fiche('Carte & menus')).toBeTruthy();
    expect(window.location.hash).toMatch(/^#\/activite\/missions-/);
    await u.click(within(fiche('Carte & menus')).getByRole('button', { name: 'Modifier' }));
    expect(await screen.findByRole('dialog', { name: 'Modifier la mission' })).toBeTruthy();
    expect((await screen.findByLabelText('Description') as HTMLInputElement).value).toBe('Carte & menus');
  });
});

/** Une mission, deux clients finaux, chacun ses périodes : la question de Loïs du 23/12. */
describe('plusieurs clients finaux dans une mission', () => {
  const deux = () => mission({ id: 'a', fin: null, entites: [
    entite('x', 'Studio Fictif', [plage('2026-06-01', '2026-07-31', { ven: 1 }, 540)]),
    entite('y', 'Atelier Fictif', [plage('2026-06-01', '2026-06-30', { lun: 1, mar: 1 }), plage('2026-07-01', '2026-08-31', { lun: 1 })])
  ] });

  it('montre chacun, ses périodes, son tarif et ce qu’il reste chez lui', async () => {
    semer({ ...faitsVides(), missions: [deux()] });
    await ouvrirLOnglet();
    const f = fiche('Mission a');
    const chez = (nom: string) => within(f).getByRole('heading', { name: nom === '' ? /./ : new RegExp(nom) }).closest('section') as HTMLElement;
    expect(chez('Studio Fictif').textContent).toMatch(/540\s€/u);
    expect(chez('Atelier Fictif').textContent).toMatch(/juil/);
    expect(f.textContent).toMatch(/Client facturé : Client Démo/);
  });
});

/** Au téléphone : une liste courte, la fiche au toucher, les mois à part. */
describe('au téléphone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: /max-width/.test(q), media: q, addEventListener() {}, removeEventListener() {}
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('ouvre la fiche à la place de la liste, et y revient', async () => {
    semer(demonstration());
    const u = await ouvrirLOnglet();
    expect(screen.queryByRole('region', { name: /^Fiche de/ })).toBeNull();
    expect(screen.queryByText('Prochaine fin de mission')).toBeNull();
    await u.click(ligneDe('Refonte du site'));
    expect(fiche('Refonte du site')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Refonte du site');
    expect(document.querySelector('[data-mission]')).toBeNull();
    await u.click(screen.getByRole('button', { name: /Toutes les missions/ }));
    expect(document.activeElement).toBe(ligneDe('Refonte du site'));
  });

  it('bascule de la liste aux mois', async () => {
    semer(demonstration());
    const u = await ouvrirLOnglet();
    expect(screen.queryByRole('img', { name: /^Carnet de/ })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Par mois' }));
    expect(screen.getByRole('img', { name: /^Carnet de janvier 2026/ })).toBeTruthy();
  });
});

/**
 * « Préparer la suite », depuis « à traiter » : l'adresse ouvre la mission
 * elle-même, puis redevient celle de l'onglet — un rechargement ne rouvre pas
 * un formulaire qu'on a fermé.
 */
describe('l’adresse d’une mission', () => {
  it('ouvre la mission qu’elle désigne, puis rend l’adresse de l’onglet', async () => {
    semer(demonstration());
    window.location.hash = '#/activite/mission-mis-refonte';
    render(<Activite />);
    expect(await screen.findByRole('dialog', { name: 'Modifier la mission' })).toBeTruthy();
    expect((await screen.findByLabelText('Description') as HTMLInputElement).value).toBe('Refonte du site');
    expect(window.location.hash).toBe('#/activite/missions');
  });
});

describe('le formulaire, ses quatre champs du carnet', () => {
  async function nouvelle() {
    semer({ ...faitsVides(), missions: [mission({ id: 'a' })] });
    const u = await ouvrirLOnglet();
    await u.click(screen.getByRole('button', { name: 'Ajouter une mission' }));
    await u.type(await screen.findByLabelText('Client'), 'Client Démo');
    return u;
  }
  const enregistree = () => useFaits.getState().faits.missions[1];

  it('enregistre un volume en demi-journées, et refuse ce qui ne s’y compte pas', async () => {
    const u = await nouvelle();
    await u.type(screen.getByLabelText('Jours commandés'), '12,3');
    await u.click(screen.getByRole('button', { name: 'Ajouter la mission' }));
    expect(screen.getByRole('alert').textContent).toMatch(/demi-journées/);
    expect(useFaits.getState().faits.missions).toHaveLength(1);

    await u.clear(screen.getByLabelText('Jours commandés'));
    await u.type(screen.getByLabelText('Jours commandés'), '12,5');
    await u.click(screen.getByRole('button', { name: 'Ajouter la mission' }));
    expect(enregistree()?.joursCommandes).toBe(12.5);
  });

  it('enregistre le préavis choisi, et la reconduction tacite avec sa période', async () => {
    const u = await nouvelle();
    await u.type(screen.getByLabelText(/Préavis de fin/), '30');
    await u.click(screen.getByRole('checkbox', { name: 'Reconduction tacite' }));
    await u.clear(screen.getByLabelText(/Par périodes de/));
    await u.type(screen.getByLabelText(/Par périodes de/), '3');
    await u.click(screen.getByRole('button', { name: 'Ajouter la mission' }));
    expect(enregistree()).toMatchObject({ preavisFinJours: 30, reconduction: { dureeMois: 3 } });
  });

  it('ne demande la probabilité qu’à un prospect', async () => {
    const u = await nouvelle();
    expect(screen.queryByLabelText(/Probabilité/)).toBeNull();
    await u.selectOptions(screen.getByLabelText('Statut'), 'prospect');
    await u.type(screen.getByLabelText(/Probabilité/), '40');
    await u.click(screen.getByRole('button', { name: 'Ajouter la mission' }));
    expect(enregistree()).toMatchObject({ statut: 'prospect', probabilite: 40 });
  });
});
