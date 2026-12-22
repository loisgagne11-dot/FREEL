/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type DateISO, type Mois, dateISO, euros, mois } from '../../domain/types';
import { type Faits, type Mission, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { relirePdf, titreDuPdf } from '../../test/lirePdf';
import { FournisseurToasts } from '../components/Toasts';
import { DocumentDuMois } from './Activite.compteRendu.document';
import { OngletComptesRendus } from './Activite.compteRendu';
import { ouvrirMessagerie } from '../../infra/messagerie';

vi.mock('../../infra/messagerie', () => ({ ouvrirMessagerie: vi.fn() }));

afterEach(cleanup);

/** Les espaces insécables d'`Intl` ne se distinguent pas à l'œil. */
const lisible = (t: string | null): string => (t ?? '').replace(/[  ]/g, ' ');

function mission(nom: string, parJour: Record<string, number>, m: Partial<Mission> = {}): Mission {
  return {
    id: `m-${nom}`, clientId: null, clientNom: nom, description: 'Mission',
    tjm: euros(500), debut: dateISO('2026-06-01'), fin: dateISO('2026-06-30'),
    statut: 'active',
    entites: [{
      id: `e-${nom}`, nom, couleur: '#1f8b58',
      adresse: '', contact: '', email: '', telephone: '',
      rythmes: [{ du: dateISO('2026-06-01'), au: dateISO('2026-06-30'), parJour, tjm: null }],
      ajustements: {}
    }],
    ...m
  };
}

function semer(modifications: Partial<Faits> = {}): void {
  const base = faitsVides();
  useFaits.setState({
    faits: {
      ...base,
      entreprise: { ...base.entreprise, nom: 'Studio Témoin', ville: 'Ailleurs' },
      ...modifications
    }
  });
}

beforeEach(() => semer());

/** Le document de juin, avec le choix du destinataire que tient l'onglet. */
function DocumentDeJuin({ preciser = () => {} }: { preciser?: (m: Mois, d: readonly DateISO[]) => void }) {
  const [client, setClient] = useState<string | null>('');
  return <DocumentDuMois mois={mois('2026-06')} client={client} onClient={setClient} onPreciser={preciser} onRetour={null} />;
}
const rendre = () => render(<FournisseurToasts><DocumentDeJuin /></FournisseurToasts>);
const rendreLOnglet = (moisVise: Mois | null = null, ouvrir = false) => render(
  <FournisseurToasts><OngletComptesRendus annee={2026} moisVise={moisVise} ouvrir={ouvrir} onPreciser={() => {}} /></FournisseurToasts>
);

describe('ce que le générateur lit', () => {
  it('rend un document sans aucun montant', () => {
    semer({ missions: [mission('Client Alpha', { lun: 1, mar: 1 })] });
    rendre();

    const papier = document.querySelector('[data-papier]') as HTMLElement;
    // La règle du document : un CRA qui porte un prix se renégocie au lieu de
    // se signer. Ni euro, ni TJM, nulle part.
    expect(lisible(papier.textContent)).not.toMatch(/€/);
    expect(lisible(papier.textContent)).toMatch(/aucun montant/i);
  });

  it('groupe les journées par semaine, avec leur rang dans le mois', () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendre();

    const papier = document.querySelector('[data-papier]') as HTMLElement;
    // Juin 2026 commence un lundi : cinq lundis, donc cinq semaines.
    expect(within(papier).getByText('Semaine 1')).toBeTruthy();
    expect(within(papier).getByText('Semaine 5')).toBeTruthy();
  });

  it('totalise le mois en jours', () => {
    semer({ missions: [mission('Client Alpha', { lun: 1, mar: 0.5 })] });
    rendre();

    const papier = document.querySelector('[data-papier]') as HTMLElement;
    // Juin 2026 : 5 lundis et 5 mardis → 5 + 2,5 = 7,5 jours.
    const total = within(papier).getByText(/Grand total/).closest('tr') as HTMLElement;
    expect(lisible(total.textContent)).toMatch(/7,5 j/);
  });

  it('dit qu’il n’y a rien à documenter plutôt que de rendre un document vide', () => {
    rendre();
    expect(screen.getByText(/Aucune journée travaillée sur ce mois/)).toBeTruthy();
  });
});

/*
 * LE CLOISONNEMENT ENTRE CLIENTS EST LA PROPRIÉTÉ CRITIQUE DE CET ÉCRAN.
 *
 * Un client qui découvre sur son propre CRA le volume consacré à son
 * concurrent ne le prend jamais bien — et c'est un document qu'on lui demande
 * de signer.
 */
/*
 * LA LISTE DIT CE QUI RESTE À ENVOYER, ET N'ATTESTE RIEN D'AVANCE.
 *
 * Le rythme remplit le planning : juillet porte déjà des journées au mois de
 * juin. Sans borne, le générateur s'ouvrait sur le CRA de juillet — et c'est
 * la CAPTURE qui l'a montré, pas un test : rien n'y était faux, seulement
 * prématuré.
 */
describe('la liste des comptes rendus', () => {
  const sur = (nom: string, ...periodes: [string, string][]): Mission => {
    const m = mission(nom, { lun: 1 });
    return { ...m, entites: m.entites.map((e) => ({ ...e, rythmes: periodes.map(([du, au]) => ({ du: dateISO(du), au: dateISO(au), parJour: { lun: 1 }, tjm: null })) })) };
  };
  const groupe = (nom: string): HTMLElement | null =>
    screen.queryAllByText(nom, { selector: 'summary b' })[0]?.closest('details') ?? null;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-15T09:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('s’ouvre sur le plus récent à envoyer, jamais sur un mois à venir', () => {
    semer({ missions: [sur('Client Alpha', ['2026-05-01', '2026-06-30'], ['2026-12-01', '2026-12-31'])] });
    rendreLOnglet();
    expect(screen.getByRole('heading', { level: 2, name: 'Juin 2026' })).toBeTruthy();
    expect(within(groupe('À envoyer') as HTMLElement).getAllByRole('button').map((b) => b.querySelector('b')?.textContent))
      .toEqual(['Juin', 'Mai']);
    // Le regarder reste permis : c'est le réclamer qui ne l'est pas.
    expect(within(groupe('À venir') as HTMLElement).getByText('Décembre')).toBeTruthy();
  });

  it('range chaque mois d’après les dates de son suivi', () => {
    const pas = { archiveLe: null, destinataire: 'Client Alpha' };
    semer({
      missions: [sur('Client Alpha', ['2026-04-01', '2026-08-31'])],
      suiviCra: [
        { ...pas, mois: mois('2026-04'), envoyeLe: dateISO('2026-05-02'), valideLe: dateISO('2026-05-04') },
        { ...pas, mois: mois('2026-07'), envoyeLe: dateISO('2026-08-01'), valideLe: null }
      ]
    });
    rendreLOnglet();
    expect(within(groupe('Validés') as HTMLElement).getByText(/^validé le 4 mai$/u)).toBeTruthy();
    expect(within(groupe('Tu attends la validation') as HTMLElement).getByText(/^envoyé le 1 août$/u)).toBeTruthy();
    expect(within(groupe('En cours') as HTMLElement).getByText('Août')).toBeTruthy();
    expect(within(groupe('À envoyer') as HTMLElement).getByText(/^2 mois$/u)).toBeTruthy();
  });

  it('replie les plus anciens au-delà de trois, et les rend d’un geste', async () => {
    semer({ missions: [sur('Client Alpha', ['2026-01-01', '2026-07-31'])] });
    rendreLOnglet();
    const lignes = () => within(groupe('À envoyer') as HTMLElement).getAllByRole('listitem').length;
    expect(lignes()).toBe(3);
    await userEvent.click(screen.getByRole('button', { name: 'Voir les 4 plus anciens' }));
    expect(lignes()).toBe(7);
  });

  it('donne une ligne par client, et ouvre le document qu’on touche', async () => {
    semer({ missions: [mission('Client Alpha', { lun: 1, mar: 1 }), mission('Client Beta', { jeu: 1 })] });
    rendreLOnglet();
    expect(screen.getByText('1 mois, 2 documents')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /^Juin\s*Client Beta/u }));
    expect((screen.getByLabelText('Destinataire') as HTMLSelectElement).value).toBe('Client Beta');
  });

  it('change d’année', async () => {
    semer({ missions: [sur('Client Alpha', ['2025-03-01', '2025-03-31'])] });
    rendreLOnglet();
    await userEvent.click(screen.getByRole('button', { name: 'Année précédente' }));
    expect(screen.getByRole('status', { name: 'Année affichée' }).textContent).toBe('2025');
    expect(within(groupe('À envoyer') as HTMLElement).getByText('Mars')).toBeTruthy();
  });

  /** Au téléphone, une vue à la fois : la liste, ou le document. */
  it('au téléphone, va de la liste au document et en revient', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener() {}, removeEventListener() {} }));
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendreLOnglet();
    expect(screen.queryByRole('heading', { name: 'Juin 2026' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Juin/u }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Juin 2026' }));
    await userEvent.click(screen.getByRole('button', { name: /Tous les mois/u }));
    expect(screen.getByRole('heading', { name: 'Comptes rendus' })).toBeTruthy();
    vi.unstubAllGlobals();
  });
});

describe('un document par client qui signe', () => {
  const deux = {
    missions: [
      mission('Client Alpha', { lun: 1, mar: 1 }),
      mission('Client Beta', { jeu: 1 })
    ]
  };

  // Le destinataire par défaut est le client le plus occupé : Alpha (lundi et
  // mardi) devant Beta (le jeudi seul).
  it('n’expose jamais l’autre client sur le document du premier', () => {
    semer(deux);
    rendre();

    const papier = document.querySelector('[data-papier]') as HTMLElement;
    expect(lisible(papier.textContent)).toMatch(/Client Alpha/);
    expect(lisible(papier.textContent)).not.toMatch(/Client Beta/);
  });

  it('avertit avant de produire le récapitulatif tous clients', async () => {
    semer(deux);
    rendre();

    await userEvent.selectOptions(
      screen.getByLabelText(/Destinataire/),
      screen.getByRole('option', { name: /Tous clients/ })
    );
    expect(screen.getByText(/expose à chaque client le volume consacré aux autres/))
      .toBeTruthy();
  });

  it('ne propose pas « tous clients » quand il n’y a qu’un client', () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendre();
    expect(screen.queryByLabelText('Destinataire')).toBeNull();
    expect(screen.getByText('Pour Client Alpha')).toBeTruthy();
  });
});

/*
 * LA VENTILATION PAR LIEU S'ABSTIENT PLUTÔT QUE DE DEVINER.
 *
 * Une mission facturée « sur site » qui ne l'a pas été se conteste : ranger
 * une journée sans lieu dans « télétravail » ferait signer au client une
 * répartition que personne n'a constatée.
 */
describe('le lieu, quand on le connaît', () => {
  it('cache les colonnes de lieu quand aucune journée n’en porte', () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendre();

    const papier = document.querySelector('[data-papier]') as HTMLElement;
    expect(within(papier).queryByText('Télétrav.')).toBeNull();
    expect(within(papier).getByText('Total')).toBeTruthy();
  });

  it('ventile et signale la part sans lieu dès qu’une journée est renseignée', () => {
    const m = mission('Client Alpha', { lun: 1 });
    semer({
      missions: [{
        ...m,
        entites: [{
          ...m.entites[0] as (typeof m.entites)[number],
          ajustements: {
            '2026-06-01': { quotite: 1, creneaux: ['matin', 'apresMidi'], lieu: 'sur_site' }
          }
        }]
      }]
    });
    rendre();

    const papier = document.querySelector('[data-papier]') as HTMLElement;
    expect(within(papier).getByText('Sur site')).toBeTruthy();
    // Les quatre autres lundis n'ont pas de lieu : ils comptent au total sans
    // être rangés, et le document le DIT.
    expect(lisible(papier.textContent)).toMatch(/sans lieu/);
  });
});

describe('« Préciser » ramène au planning', () => {
  /** Les seuls jours de CE client : choisir ceux des autres avec aurait posé
      un même lieu sur des journées dont ce document ne parle pas. */
  it('emporte les jours sans lieu du destinataire, et d’eux seuls', async () => {
    semer({ missions: [mission('Client Alpha', { lun: 1, mar: 1 }), mission('Client Beta', { jeu: 1 })] });
    const preciser = vi.fn();
    render(<FournisseurToasts><DocumentDeJuin preciser={preciser} /></FournisseurToasts>);
    await userEvent.selectOptions(screen.getByLabelText('Destinataire'), 'Client Beta');
    await userEvent.click(screen.getByRole('button', { name: /^Préciser/u }));
    expect(preciser).toHaveBeenCalledWith('2026-06', ['2026-06-04', '2026-06-11', '2026-06-18', '2026-06-25']);
  });
});

describe('la phrase de tâches', () => {
  it('s’enregistre dans les faits, pour ne pas être retapée au mois suivant', async () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendre();

    const zones = screen.getAllByLabelText(/Tâches accomplies/);
    await userEvent.type(zones[0] as HTMLElement, 'Recette');

    const notes = useFaits.getState().faits.notesCra;
    expect(notes).toHaveLength(1);
    expect(notes[0]?.semaine).toBe('2026-06-01');
    expect(notes[0]?.destinataire).toBe('Client Alpha');
  });

  it('n’enregistre pas une note vide', async () => {
    semer({
      missions: [mission('Client Alpha', { lun: 1 })],
      notesCra: [{ semaine: dateISO('2026-06-01'), destinataire: 'Client Alpha', texte: 'A' }]
    });
    rendre();

    const zones = screen.getAllByLabelText(/Tâches accomplies/);
    await userEvent.clear(zones[0] as HTMLElement);
    expect(useFaits.getState().faits.notesCra).toHaveLength(0);
  });

  it('porte la phrase sur le document', () => {
    semer({
      missions: [mission('Client Alpha', { lun: 1 })],
      notesCra: [{
        semaine: dateISO('2026-06-01'), destinataire: 'Client Alpha',
        texte: 'Cadrage et recette'
      }]
    });
    rendre();

    const papier = document.querySelector('[data-papier]') as HTMLElement;
    expect(lisible(papier.textContent)).toMatch(/Tâches — Cadrage et recette/);
  });

  /*
   * Les notes d'un client ne suivent PAS sur le document d'un autre : elles
   * décrivent un travail qui ne le concerne pas.
   */
  it('ne montre pas la note d’un client sur le document d’un autre', async () => {
    semer({
      missions: [
        mission('Client Alpha', { lun: 1 }),
        mission('Client Beta', { jeu: 1 })
      ],
      notesCra: [{
        semaine: dateISO('2026-06-01'), destinataire: 'Client Alpha',
        texte: 'Cadrage et recette'
      }]
    });
    rendre();

    // Le destinataire par défaut est le plus occupé — ici « Atelier Exemple
    // Deux » n'a que les jeudis, donc c'est Studio qui sort. On bascule.
    await userEvent.selectOptions(
      screen.getByLabelText(/Destinataire/), 'Client Beta'
    );
    const papier = document.querySelector('[data-papier]') as HTMLElement;
    expect(lisible(papier.textContent)).not.toMatch(/Cadrage et recette/);
  });
});

/*
 * LE CRA SORT EN PDF.
 *
 * Demandé par le propriétaire le 27/11 : le fichier HTML qu'on téléchargeait
 * ne s'ouvrait proprement que dans un navigateur, et un client attend un PDF
 * qu'il signe et archive. L'ancien test vérifiait ce fichier HTML ; il n'a
 * plus d'objet, le bouton n'existe plus.
 */
describe('sortir le document', () => {
  /* Les deux méthodes seulement, jamais le constructeur : remplacer `URL`
     entier cassait l'import différé du module PDF (« URL is not a
     constructor »), et l'écran affichait son message d'échec. */
  const origine = { creer: URL.createObjectURL, revoquer: URL.revokeObjectURL };
  afterEach(() => {
    URL.createObjectURL = origine.creer;
    URL.revokeObjectURL = origine.revoquer;
    vi.restoreAllMocks();
  });

  it('télécharge un PDF nommé par le mois et le client, qui porte ce que l’aperçu montre', async () => {
    semer({
      missions: [mission('Client Alpha', { lun: 1 }), mission('Client Beta', { jeu: 1 })],
      notesCra: [
        { semaine: dateISO('2026-06-01'), destinataire: 'Client Alpha', texte: 'Cadrage et recette' },
        { semaine: dateISO('2026-06-01'), destinataire: 'Client Beta', texte: 'Note de Beta' }
      ]
    });
    let fichier: Blob | null = null;
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => { fichier = b as Blob; return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    const noms: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      noms.push(this.download);
    });

    rendre();
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger le PDF' }));
    // Le module du PDF arrive au clic, et Vitest le transforme à ce
    // moment-là : la seconde d'attente par défaut n'y suffit pas toujours.
    expect(await screen.findByText('CRA_2026-06_Client-Alpha.pdf téléchargé', {}, { timeout: 4000 }))
      .toBeTruthy();

    expect(noms).toEqual(['CRA_2026-06_Client-Alpha.pdf']);
    const pdf = fichier as Blob | null;
    expect(pdf?.type).toBe('application/pdf');
    const relu = relirePdf(new Uint8Array(await (pdf as Blob).arrayBuffer()));
    expect(titreDuPdf(relu)).toBe('Compte-rendu d’activité — juin 2026 — Client Alpha');
    const textes = relu.pages.flat().map((t) => t.texte);
    // La note du client qui signe, jamais celle de l'autre : le PDF lit le
    // modèle de l'aperçu, cloisonnement compris.
    expect(textes).toContain('Tâches — Cadrage et recette');
    expect(textes.join(' ')).not.toMatch(/Beta/);
  });

  /**
   * Lot 44 : FREEL n'expédie rien. Sans menu de partage (bureau), le PDF se
   * télécharge et un courriel prêt s'ouvre, adressé au client opérationnel —
   * celui qui signe —, et qui vouvoie.
   */
  it('envoie par courriel : PDF téléchargé et courriel prêt, adressé à qui signe', async () => {
    const m = mission('Client Alpha', { lun: 1 });
    const entite = m.entites[0];
    if (entite === undefined) throw new Error('entité');
    semer({ missions: [{ ...m, entites: [{ ...entite, email: 'signe@exemple.test' }] }] });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const noms: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      noms.push(this.download);
    });

    rendre();
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer par courriel' }));
    expect(await screen.findByText(/joins-le au courriel qui s’ouvre/, {}, { timeout: 4000 })).toBeTruthy();

    expect(noms).toEqual(['CRA_2026-06_Client-Alpha.pdf']);
    const lien = vi.mocked(ouvrirMessagerie).mock.calls.at(-1)?.[0] ?? '';
    expect(lien.startsWith('mailto:signe@exemple.test?subject=')).toBe(true);
    expect(decodeURIComponent(lien)).toContain('Vous trouverez en pièce jointe le compte rendu d’activité de juin 2026');
  });

  it('n’offre plus de fichier HTML, et garde l’impression', () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendre();
    expect(screen.queryByRole('button', { name: 'Télécharger' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Imprimer' })).toBeTruthy();
  });
});

describe('le suivi du compte rendu', () => {
  const etape = () => document.querySelector('[aria-current="step"]')?.textContent;

  it('avance par une DATE : le libellé affiché se lit des dates enregistrées', async () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendre();

    expect(etape()).toBe('À envoyer');
    await userEvent.click(screen.getByRole('button', { name: 'Marquer comme envoyé' }));
    const suivi = useFaits.getState().faits.suiviCra;
    expect(suivi).toHaveLength(1);
    expect(suivi[0]).toMatchObject({ destinataire: 'Client Alpha', valideLe: null, archiveLe: null });
    expect(suivi[0]?.envoyeLe).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(etape()).toMatch(/^Envoyéle /u);
  });

  it('« Annuler » défait la dernière étape et redescend le libellé', async () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 })] });
    rendre();
    await userEvent.click(screen.getByRole('button', { name: 'Marquer comme envoyé' }));
    await userEvent.click(screen.getByRole('button', { name: 'Marquer comme validé' }));
    expect(etape()).toMatch(/^Validéle /u);
    await userEvent.click(screen.getByRole('button', { name: 'Annuler la validation' }));
    expect(etape()).toMatch(/^Envoyéle /u);
    expect(useFaits.getState().faits.suiviCra[0]?.valideLe).toBeNull();
  });

  it('n’est pas proposé pour le récapitulatif « tous clients », qui ne part chez personne', async () => {
    semer({ missions: [mission('Client Alpha', { lun: 1 }), mission('Client Bêta', { mar: 1 })] });
    rendre();
    expect(screen.getByRole('list', { name: 'Suivi de ce compte rendu' })).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText('Destinataire'), '\u0000tous');
    expect(screen.queryByRole('list', { name: 'Suivi de ce compte rendu' })).toBeNull();
  });
});
