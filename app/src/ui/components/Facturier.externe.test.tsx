/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { type Client, type Faits, type Mission, type Recette, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { numeroSuivant } from '../../state/selecteurs.facture';
import { stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { FournisseurToasts } from './Toasts';
import { Facturier } from './Facturier';
import { ouvrirLesDetails } from '../../test/ouvrirDetails';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-08-13T09:00:00Z'));
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

const CLIENT: Client = {
  id: 'c1', nom: 'Client France', adresse: '2 rue Exemple', siret: '',
  email: '', delaiPaiement: 'net_30', pays: 'FR', tvaIntracom: ''
};

/** Du lundi au vendredi depuis janvier, à 500 € : le planning du propriétaire, en factice. */
const MISSION: Mission = {
  id: 'm1', clientId: null, clientNom: 'Client France', description: 'Mission A',
  tjm: euros(500), debut: dateISO('2026-01-01'), fin: dateISO('2026-12-31'), statut: 'active',
  entites: [{
    id: 'm1-co', nom: 'Client France', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{
      du: dateISO('2026-01-01'), au: dateISO('2026-12-31'),
      parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500)
    }],
    ajustements: {}
  }]
};

/** La même mission, facturée à un intermédiaire pour un client final. */
const VIA_INTERMEDIAIRE: Mission = {
  ...MISSION, clientNom: 'Intermédiaire Démo',
  entites: [{ ...(MISSION.entites[0] as Mission['entites'][number]), nom: 'Client Final Démo' }]
};

const facture = (p: Partial<Recette> & { readonly id: string }): Recette => ({
  clientNom: 'Client France', libelle: 'Prestation', montant: euros(1000),
  emiseLe: dateISO('2026-08-01'), encaisseeLe: null, modeReglement: null, numero: '2026-001', ...p
});

function semer(recettes: readonly Recette[] = [], emissionFactures: 'freel' | 'externe' = 'externe', mission = MISSION): void {
  const f: Faits = {
    ...faitsVides(),
    entreprise: { ...faitsVides().entreprise, emissionFactures },
    clients: [CLIENT], missions: [mission], recettes
  };
  useFaits.setState({ faits: f });
}

function rendre(stockage = stockageMemoireJustificatifs(), onRevoir?: (n: string) => void) {
  render(
    <FournisseurToasts>
      <Facturier onNouvelle={() => { /* le mode FREEL, testé ailleurs */ }} stockage={stockage}
        {...(onRevoir === undefined ? {} : { onRevoir })} />
    </FournisseurToasts>
  );
  ouvrirLesDetails();
  return stockage;
}

const recettes = (): readonly Recette[] => useFaits.getState().faits.recettes;

/** Le texte d'un élément, les espaces insécables du format français ramenés à des espaces. */
const texte = (e: Element): string => (e.textContent ?? '').replace(/[\u202f\u00a0]/gu, ' ');

/** Les mois qu'il reste à facturer, par le nom de leur bouton. */
const aFacturer = () => screen.queryAllByRole('button', { name: /^Émise : / }).map((b) => b.getAttribute('aria-label') ?? '');

/** La rangée de la facture d'un numéro, dans la liste, détail ouvert. */
const rangee = async (numero: string): Promise<HTMLElement> => {
  await screen.findByRole('heading', { name: 'Factures émises' });
  ouvrirLesDetails();
  return (await screen.findByRole('button', { name: `Masquer le détail de la facture ${numero}` })).closest('li') as HTMLElement;
};

/** Déplie les mois à facturer : trois seulement se montrent d'abord. */
const tousLesMois = async () => {
  await screen.findAllByRole('button', { name: /^Émise : / });
  const voir = screen.queryByRole('button', { name: /^Voir les \d+ mois à facturer/ });
  if (voir !== null) fireEvent.click(voir);
};

/** Ouvre « Émise » sur la ligne de juillet et rend le volet. */
async function emettreJuillet(utilisateur = userEvent.setup()) {
  await tousLesMois();
  await utilisateur.click(await screen.findByRole('button', { name: 'Émise : Mission A — juillet 2026, Client France' }));
  return screen.findByRole('dialog', { name: 'Facture émise' });
}

describe('avec un autre logiciel, la liste est celle des lignes', () => {
  /*
   * PAS DE « RÉDIGER », PAS DE FACTURE ORPHELINE. Le propriétaire émet ailleurs :
   * « Émettre » ferait naître une seconde numérotation, et « Enregistrer une
   * facture » sans ligne créait une recette rattachée à rien — c'est par elle
   * que des mois facturés ont paru à facturer.
   */
  it('une ligne par mois travaillé, à émettre, sans rien proposer de rédiger ni de recopier sans ligne', async () => {
    semer();
    rendre();

    expect(await screen.findByRole('heading', { name: /^À facturer/ })).toBeTruthy();
    // Trois mois d'abord, les autres au toucher : sept lignes repoussaient la liste.
    await screen.findAllByRole('button', { name: /^Émise : / });
    expect(aFacturer()).toHaveLength(3);
    await tousLesMois();
    expect(aFacturer()).toHaveLength(7);
    expect(aFacturer()).toContain('Émise : Mission A — juillet 2026, Client France');
    expect(screen.queryByRole('button', { name: 'Enregistrer une facture' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Émettre' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Rédiger/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nouvelle facture' })).toBeNull();
  });

  /*
   * LE MONTANT EST CELUI DU PLANNING (22/11), LE PAYEUR ET LE MOIS CEUX DE LA
   * LIGNE. Les ressaisir, c'était la facture au nom d'un autre client ou d'un
   * autre mois, que la ligne ne reconnaîtrait plus.
   */
  it('le volet « Émise » reprend la ligne, son payeur et le montant du planning', async () => {
    semer();
    rendre();
    const volet = await emettreJuillet();
    expect(await within(volet).findByText('Mission A — juillet 2026 — Client France')).toBeTruthy();
    expect(within(volet).queryByLabelText('Client')).toBeNull();
    // Vingt-deux journées — le 14 juillet est férié — à 500 €.
    expect((within(volet).getByLabelText('Montant HT') as HTMLInputElement).value).toBe('11000');
    expect(within(volet).getByText(/Pas de TVA : tu es en franchise en base/)).toBeTruthy();
    expect((within(volet).getByLabelText('Le même jour') as HTMLInputElement).checked).toBe(true);
  });

  /*
   * UNE LIGNE ÉMISE N'EST PLUS À ÉMETTRE, ET AUCUN NUMÉRO DE FREEL N'EST PRIS.
   * Sur la ligne, la facture prend la suite : son envoi, son règlement, son PDF.
   */
  it('émise, la facture entre au suivi sur sa ligne, au payeur et au mois de la ligne', async () => {
    semer();
    rendre();
    const utilisateur = userEvent.setup();
    const volet = await emettreJuillet(utilisateur);
    await utilisateur.type(await within(volet).findByLabelText('Numéro de la facture'), 'F-2026-0042');
    await utilisateur.click(within(volet).getByRole('button', { name: 'Enregistrer la facture' }));

    await waitFor(() => expect(recettes()).toHaveLength(1));
    expect(recettes()[0]).toMatchObject({
      numero: 'F-2026-0042', clientNom: 'Client France', libelle: 'Mission A — juillet 2026',
      emisePar: 'externe', moisFacture: '2026-07', montant: 11000,
      tvaCollectee: 0, emiseLe: '2026-08-13', envoyeeLe: '2026-08-13', lignes: null
    });
    // Aucun numéro n'est attribué, mais celui de Tiime fait la suite : la
    // prochaine facture de FREEL le continuerait (décision du 5/12).
    expect(numeroSuivant(useFaits.getState().faits, { emiseLe: dateISO('2026-08-13') }))
      .toMatchObject({ valeur: 'F-2026-0043' });
    await screen.findByText(/aucun numéro de FREEL n’a été pris/);

    // Le lien avec la mission est écrit, et plus seulement deviné par le nom.
    expect(recettes()[0]?.missionIds).toEqual(['m1']);
    const juillet = await rangee('F-2026-0042');
    expect(texte(juillet)).toMatch(/^juil\.juillet 2026Mission A/);
    // Envoyée : le règlement est l'action visible ; la pièce est dans le détail.
    expect(within(juillet).getByRole('button', { name: 'Noter le paiement' })).toBeTruthy();
    expect(within(juillet).getByRole('button', { name: 'Joindre le PDF' })).toBeTruthy();
    expect(within(juillet).getByRole('button', { name: 'Corriger la facture' })).toBeTruthy();
    // Elle entre au reste à rentrer comme une facture de FREEL : c'est tout
    // l'intérêt de l'enregistrer.
    expect(texte(screen.getByRole('region', { name: 'Tu attends le paiement' }))).toMatch(/1 facture, rien en retard11 000 €/);
    await tousLesMois();
    expect(aFacturer()).toHaveLength(6);
  });

  /* Une seconde facture ne naît jamais par défaut : le geste la nomme, le volet dit ce qu'elle ajoute. */
  it('une facture complémentaire se demande, et le volet dit qu’elle s’ajoute à la première', async () => {
    semer([facture({ id: 'r1', numero: 'F-2026-0042', emisePar: 'externe', moisFacture: mois('2026-07'), emiseLe: dateISO('2026-08-03') })]);
    rendre();
    const juillet = await rangee('F-2026-0042');
    await userEvent.click(within(juillet).getByRole('button', { name: 'Ajouter une facture complémentaire pour ce mois' }));
    const volet = await screen.findByRole('dialog', { name: 'Facture complémentaire' });
    expect(await within(volet).findByText(/déjà couvert par F-2026-0042/)).toBeTruthy();
    expect((within(volet).getByLabelText('Montant HT') as HTMLInputElement).value).toBe('');
  });

  /* La pièce passe par le dépôt des justificatifs : empreinte, rattachement. */
  it('joint le PDF déposé, par le même stockage que les justificatifs', async () => {
    semer();
    const stockage = rendre();
    const utilisateur = userEvent.setup();
    const volet = await emettreJuillet(utilisateur);
    await utilisateur.type(await within(volet).findByLabelText('Numéro de la facture'), 'F-2026-0043');
    await utilisateur.upload(within(volet).getByLabelText('La facture en PDF'),
      new File(['%PDF-1.4 facture factice'], 'facture-juillet.pdf', { type: 'application/pdf' }));
    await utilisateur.click(within(volet).getByRole('button', { name: 'Enregistrer la facture' }));

    await waitFor(() => expect(stockage.contenu.size).toBe(1));
    const [piece] = [...stockage.contenu.values()];
    const r = recettes()[0];
    expect(piece?.fait).toEqual({ nature: 'recette', id: r?.id });
    await waitFor(() => expect(recettes()[0]?.justificatifId).toBe(piece?.id));
  });

  /* Ce qui vient d'un fichier est hostile : le contrôle du dépôt s'applique
     AVANT d'écrire la facture, pour qu'aucune ne reste sans la pièce choisie. */
  it('refuse d’emblée un fichier que le dépôt refuserait', async () => {
    semer();
    rendre();
    const utilisateur = userEvent.setup({ applyAccept: false });
    const volet = await emettreJuillet(utilisateur);
    await utilisateur.upload(await within(volet).findByLabelText('La facture en PDF'),
      new File(['<script>alert(1)</script>'], 'facture.html', { type: 'text/html' }));
    expect(within(volet).getByRole('alert').textContent).toMatch(/Format non accepté/);
  });
});

describe('les factures déjà au livre, sur leurs lignes', () => {
  /*
   * LE CONTRE-EXEMPLE, À L'ÉCRAN. La reprise porte le nom du client final ; la
   * mission est facturée à l'intermédiaire. Elle se range sur sa ligne, et dit
   * le nom qu'elle porte — au lieu d'annoncer juillet « à émettre ».
   */
  it('une reprise au nom du client final se range sur la ligne de l’intermédiaire, et se corrige', async () => {
    semer([facture({
      id: 'rep-07', clientNom: 'Client Final Démo', numero: '2026-07-31-000007', emiseLe: dateISO('2026-07-01'),
      echeanceLe: dateISO('2026-07-31'), encaisseeLe: dateISO('2026-07-20'), modeReglement: 'virement', montant: euros(11_000)
    })], 'externe', VIA_INTERMEDIAIRE);
    rendre();
    const juillet = await rangee('2026-07-31-000007');
    expect(juillet.closest('section')?.getAttribute('aria-label')).toBe('C’est réglé');
    await tousLesMois();
    expect(aFacturer().some((n) => n.includes('juillet'))).toBe(false);
    // Elle porte le nom du client final ; qui la paie se dit au détail.
    expect(texte(juillet)).toMatch(/Mission A, Client Final Démo/);
    expect(within(juillet).getByText('Client facturé').parentElement?.textContent).toMatch(/Intermédiaire Démo/);

    const utilisateur = userEvent.setup();
    await utilisateur.click(within(juillet).getByRole('button', { name: 'Corriger la facture' }));
    const volet = await screen.findByRole('dialog', { name: 'Corriger la facture' });
    const numero = await within(volet).findByLabelText('Numéro de la facture');
    await utilisateur.clear(numero);
    await utilisateur.type(numero, 'F-2026-0031');
    const payeur = within(volet).getByLabelText('Client facturé');
    expect(within(volet).getByText(/Le client facturé de cette ligne est Intermédiaire Démo/)).toBeTruthy();
    await utilisateur.clear(payeur);
    await utilisateur.type(payeur, 'Intermédiaire Démo');
    await utilisateur.click(within(volet).getByRole('button', { name: 'Enregistrer la correction' }));

    await waitFor(() => expect(recettes()[0]).toMatchObject({
      numero: 'F-2026-0031', clientNom: 'Intermédiaire Démo', moisFacture: '2026-07', emisePar: 'externe'
    }));
    // Au nom du payeur désormais, elle dit chez qui le travail est fait.
    const corrigee = await rangee('F-2026-0031');
    expect(within(corrigee).getByText('Chez').parentElement?.textContent).toMatch(/Client Final Démo/);
  });

  /* Un numéro de la suite de FREEL est imprimé sur un document reçu : « Corriger » ne s'offre pas. */
  it('une facture de la suite de FREEL ne propose pas « Corriger », mais « Revoir la facture »', async () => {
    semer([facture({ id: 'r1', numero: '2026-007', emiseLe: dateISO('2026-07-31') })]);
    rendre(stockageMemoireJustificatifs(), () => undefined);
    const juillet = await rangee('2026-007');
    expect(within(juillet).queryByRole('button', { name: 'Corriger la facture' })).toBeNull();
    expect(within(juillet).getByRole('button', { name: 'Revoir la facture' })).toBeTruthy();
  });

  /*
   * « REVOIR » SEULEMENT POUR UNE FACTURE DE FREEL. Rouvrir une facture de
   * l'autre logiciel reconstruirait, sous son numéro, un document que le
   * client n'a jamais reçu.
   */
  it('n’offre « Revoir la facture » qu’à une facture produite par FREEL', async () => {
    semer([
      facture({ id: 'r1', numero: '2026-001', emiseLe: dateISO('2026-06-30') }),
      facture({ id: 'r2', numero: 'F-2026-0042', emisePar: 'externe', moisFacture: mois('2026-05'), emiseLe: dateISO('2026-06-01') })
    ]);
    rendre(stockageMemoireJustificatifs(), () => undefined);
    expect(await screen.findAllByRole('button', { name: 'Revoir la facture' })).toHaveLength(1);
    const mai = await rangee('F-2026-0042');
    expect(within(mai).getByText('émis dans ton logiciel')).toBeTruthy();
    expect(within(mai).queryByRole('button', { name: 'Revoir la facture' })).toBeNull();
  });

  /* Une facture qui ne trouve pas sa ligne compte pourtant au chiffre d'affaires : elle reste visible. */
  it('une facture qu’aucune ligne ne reconnaît se montre « Sans mission », et se corrige', async () => {
    semer([facture({ id: 'r1', clientNom: 'Client Inconnu Démo', numero: 'F-2026-0050', emisePar: 'externe', emiseLe: dateISO('2026-07-31') })]);
    rendre();
    const seule = await rangee('F-2026-0050');
    expect(within(seule).getByText('Mission').parentElement?.textContent).toMatch(/aucune ne la reconnaît/);
    expect(within(seule).getByRole('button', { name: 'Corriger la facture' })).toBeTruthy();
  });

  /*
   * UNE FACTURE D'AVANT LE SCHÉMA 29, QUI NE DIT PAS SON MOIS. Celle de juillet
   * émise le 3 août couvrait août, et juillet restait « à émettre » — prêt
   * pour un doublon sous un autre numéro. On la désigne, et juillet est couvert.
   */
  it('rattache à son mois une facture déjà au livre qui ne le disait pas', async () => {
    semer([facture({ id: 'r1', numero: '2026-007', emiseLe: dateISO('2026-08-03') })]);
    rendre();
    await tousLesMois();
    await userEvent.click(await screen.findByRole('button', { name: 'C’est la 2026-007, émise le 3 août 2026' }));

    expect(recettes()[0]?.moisFacture).toBe('2026-07');
    await waitFor(() => expect(aFacturer().some((n) => n.includes('juillet'))).toBe(false));
  });
});

describe('l’écart entre la facture et le planning', () => {
  /* Juillet compte 22 journées à 500 € ; la facture en a recopié 23. */
  const recopieeAvecUneJourneeDeTrop = (p: Partial<Recette> = {}) => facture({
    id: 'r1', numero: 'F-2026-0042', emisePar: 'externe', moisFacture: mois('2026-07'),
    emiseLe: dateISO('2026-08-03'), montant: euros(11_500), tvaCollectee: euros(0), ...p
  });

  /*
   * LE CAS DU 29/11, À L'ÉCRAN. L'écart d'une journée ne se voyait qu'en
   * comparant deux nombres à l'œil. La ligne le dit en mots, avec
   * l'équivalent en jours ; les deux montants sont au détail.
   */
  it('une ligne couverte qui s’écarte du planning le dit, avec ses deux montants et l’écart en jours', async () => {
    semer([recopieeAvecUneJourneeDeTrop()]);
    rendre();
    const juillet = await rangee('F-2026-0042');
    expect(texte(juillet)).toContain('500 € de plus que le planning, soit 1 j');
    expect(texte(juillet)).toContain('11 500 € hors taxes');
    expect(texte(within(juillet).getByText('Au planning').parentElement as HTMLElement)).toBe('Au planning 11 000 €, 22 j');
    // Avec les soucis, comptée comme telle, et non dans l'attente.
    expect(texte(screen.getByRole('region', { name: 'Un souci' }))).toMatch(/1 facture différente du planning11 500 €/);
  });

  /* Une ligne juste ne dit rien : un signal sur chaque ligne n'en serait plus un. */
  it('une ligne dont la facture dit le planning ne porte aucun signal', async () => {
    semer([recopieeAvecUneJourneeDeTrop({ montant: euros(11_000) })]);
    rendre();
    expect(texte(await rangee('F-2026-0042'))).not.toMatch(/que le planning/);
    expect(screen.queryByRole('region', { name: 'Un souci' })).toBeNull();
  });

  /*
   * DEUX GESTES, PARCE QU'IL N'Y A QUE DEUX ERREURS. Le planning, ouvert sur CE
   * mois ; la facture, dans son volet. Aucun bouton « hors planning » : il
   * n'aurait fait que taire l'écart.
   */
  it('propose de voir le planning du mois, ou de corriger la facture — rien d’autre', async () => {
    semer([recopieeAvecUneJourneeDeTrop()]);
    rendre();
    const juillet = await rangee('F-2026-0042');
    const lien = within(juillet).getByRole('link', { name: 'Voir le planning de juillet 2026' });
    expect(lien.getAttribute('href')).toBe('#/activite/planning-2026-07');
    expect(within(juillet).getByRole('button', { name: 'Corriger la facture' })).toBeTruthy();
    expect(within(juillet).queryByRole('button', { name: /hors planning/i })).toBeNull();
  });

  /*
   * LA FAUTE DE SAISIE SE CORRIGE ICI. Le volet ouvert depuis l'écart rappelle
   * le planning de la ligne ; le bon montant dit, la TVA suit le régime — en
   * franchise, aucune —, et la ligne cesse de signaler un écart.
   */
  it('corrigée depuis l’écart, la facture prend le bon montant et la ligne ne signale plus rien', async () => {
    semer([recopieeAvecUneJourneeDeTrop()]);
    rendre();
    const utilisateur = userEvent.setup();
    const juillet = await rangee('F-2026-0042');
    await utilisateur.click(within(juillet).getByRole('button', { name: 'Corriger la facture' }));
    const volet = await screen.findByRole('dialog', { name: 'Corriger la facture' });
    expect(await within(volet).findByText(/une facture réellement\s+fausse se corrige là-bas, par un avoir/)).toBeTruthy();
    expect(texte(within(volet).getByText(/Au planning de la ligne/))).toContain('22 j pour 11 000 €');
    expect(within(volet).getByText(/Pas de TVA : tu es en franchise en base/)).toBeTruthy();
    const champ = within(volet).getByLabelText('Montant HT');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '11000');
    await utilisateur.click(within(volet).getByRole('button', { name: 'Enregistrer la correction' }));

    await waitFor(() => expect(recettes()[0]).toMatchObject({ montant: 11_000, tvaCollectee: 0 }));
    await waitFor(() => expect(document.body.textContent).not.toMatch(/que le planning/));
  });

  /*
   * LA TVA SUIT LE MONTANT, AU TAUX QUE PORTAIT LA FACTURE. En TVA française,
   * corriger le hors-taxes et garder l'ancienne TVA ferait un document
   * incohérent : 11 000 € HT portant les 2 300 € de TVA de 11 500 €.
   */
  it('hors franchise, la TVA se recalcule au taux de la facture quand le montant change', async () => {
    semer([recopieeAvecUneJourneeDeTrop({ tvaCollectee: euros(2300) })]);
    useFaits.setState((e) => ({
      faits: { ...e.faits, entreprise: { ...e.faits.entreprise, tvaDepuis: mois('2026-01') } }
    }));
    rendre();
    const utilisateur = userEvent.setup();
    await utilisateur.click(within(await rangee('F-2026-0042')).getByRole('button', { name: 'Corriger la facture' }));
    const volet = await screen.findByRole('dialog', { name: 'Corriger la facture' });
    expect((await within(volet).findByLabelText('TVA') as HTMLSelectElement).value).toBe('0.2');
    const champ = within(volet).getByLabelText('Montant HT');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '11000');
    expect(texte(within(volet).getByText(/de TVA,/))).toContain('2 200 € de TVA, 13 200 € TTC');
    await utilisateur.click(within(volet).getByRole('button', { name: 'Enregistrer la correction' }));
    await waitFor(() => expect(recettes()[0]).toMatchObject({ montant: 11_000, tvaCollectee: 2200 }));
  });

  /* Encaissée, la facture est au livre : le volet ne propose pas un champ qu'il refuserait. */
  it('n’offre pas de corriger le montant d’une facture encaissée, et dit le chemin de l’avoir', async () => {
    semer([recopieeAvecUneJourneeDeTrop({ encaisseeLe: dateISO('2026-08-10'), modeReglement: 'virement' })]);
    rendre();
    const juillet = await rangee('F-2026-0042');
    await userEvent.click(within(juillet).getByRole('button', { name: 'Corriger la facture' }));
    const volet = await screen.findByRole('dialog', { name: 'Corriger la facture' });
    expect(await within(volet).findByText(/son montant ne se corrige plus ici/)).toBeTruthy();
    expect(within(volet).queryByLabelText('Montant HT')).toBeNull();
  });

  /* Le mois juste reste à sa place : seul celui qui s'écarte est un souci. */
  it('compte les factures qui s’écartent, et elles seules, parmi les soucis', async () => {
    semer([
      recopieeAvecUneJourneeDeTrop({ envoyeeLe: dateISO('2026-08-03') }),
      facture({ id: 'r2', numero: 'F-2026-0035', emisePar: 'externe', moisFacture: mois('2026-06'),
        emiseLe: dateISO('2026-08-01'), envoyeeLe: dateISO('2026-08-01'), montant: euros(11_000) })
    ]);
    rendre();
    await rangee('F-2026-0042');
    const region = (n: string) => within(screen.getByRole('region', { name: n }));
    expect(region('Un souci').getAllByRole('listitem')).toHaveLength(1);
    expect(region('Tu attends le paiement').getAllByRole('listitem')).toHaveLength(1);
  });
});

/* Un seul montant à la fois : un retard qui s'écarte aussi du planning reste un retard. */
it('dit le retard avant l’écart, et compte la facture une seule fois', async () => {
  semer([facture({ id: 'r-mai', numero: 'F-2026-0020', emisePar: 'externe', moisFacture: mois('2026-05'),
    emiseLe: dateISO('2026-06-01'), envoyeeLe: dateISO('2026-06-01'), echeanceLe: dateISO('2026-07-01'), montant: euros(1000) })]);
  rendre();
  expect(texte(await rangee('F-2026-0020'))).toMatch(/43 jours de retard/);
  expect(texte(screen.getByRole('region', { name: 'Un souci' }))).toMatch(/1 en retard, 1 000 €1 différente du planning1 000 €/);
});

/* Avec FREEL, rien ne change : le brouillon du mois propose d'émettre. */
describe('avec FREEL', () => {
  it('le brouillon du mois reste, sans lignes', () => {
    semer([], 'freel');
    rendre();
    expect(screen.getByLabelText('Mois facturé').textContent).toMatch(/août 2026/i);
    expect(screen.queryByRole('button', { name: /^Émise : / })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nouvelle facture' })).toBeTruthy();
  });
});
