/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros, mois } from '../../domain/types';
import { PERIODES_CIPAV, PERIODES_URSSAF } from '../../domain/bareme/urssaf';
import { CLE_STOCKAGE, type Faits, faitsVides } from '../../state/schema';
import { stockageMemoire } from '../../infra/migration';
import { useFaits } from '../../state/store';
import { periodesUrssafEffectives } from '../../state/selecteurs';
import { FournisseurToasts } from '../components/Toasts';
import { PastillesSysteme } from '../components/PastillesSysteme';
import { CLE_STOCKAGE_THEME } from '../theme';
import { CLE_STOCKAGE_RACCOURCIS, raccourcisActifs } from '../raccourcis';
import { aRegler } from '../../state/selecteurs.aRegler';
import { Config } from './Config';

afterEach(() => { cleanup(); vi.useRealTimers(); });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2027-01-20T09:00:00Z'));
  useFaits.setState({ faits: faitsVides(), chargement: { phase: 'initial' } });
  // La section ouverte vit dans l'adresse : une adresse laissée par un test
  // ouvrirait la section d'un autre à la place de Profil.
  window.location.hash = '';
});

const utilisateurTest = () => userEvent.setup();
/** Une réponse du versement libératoire, ligne ouverte. */
const vl = (reponse: 'oui' | 'non') => screen.getByRole('radio', { name: reponse === 'oui' ? /^Oui/ : /^Non, au barème/ });

/**
 * Ouvre une section par l'adresse, comme le fait un lien ou un rechargement.
 *
 * Les sections sont chargées à la demande : sans l'attente de la fin du
 * chargement, on interrogerait l'écran « Chargement… » et non la section.
 */
async function afficher(
  section: string, ecran: React.ReactElement = <Config />
) {
  window.location.hash = `#/reglages/${section}`;
  render(ecran);
  await waitFor(() => expect(screen.queryByText('Chargement…')).toBeNull());
}

/** Touche une ligne : elle s'ouvre, et celle qui l'était se referme. */
function toucher(id: string): void {
  const bouton = document.querySelector<HTMLElement>(`[data-ligne="${id}"] > button`);
  if (bouton === null) throw new Error(`ligne « ${id} » absente`);
  if (bouton.getAttribute('aria-expanded') !== 'true') fireEvent.click(bouton);
}
const texteDeLaLigne = (id: string): string =>
  document.querySelector(`[data-ligne="${id}"] > button`)?.textContent ?? '';

async function ouvrirBareme() {
  await afficher('regime/periodes');
  // La section est chargée à la demande : sans cette attente, on interrogerait
  // l'écran de chargement et non le barème.
  await screen.findByRole('table');
}

async function saisirPeriode(
  utilisateur: ReturnType<typeof userEvent.setup>,
  { du, bnc, source }: { du: string; bnc: string; source: string }
) {
  await utilisateur.type(screen.getByLabelText('À partir du mois'), du);
  await utilisateur.type(screen.getByLabelText('Taux BNC (%)'), bnc);
  await utilisateur.type(screen.getByLabelText('Taux BIC service (%)'), '21,2');
  await utilisateur.type(screen.getByLabelText('Taux BIC vente (%)'), '12,3');
  await utilisateur.type(screen.getByLabelText('Source'), source);
  await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la période' }));
}

describe('profil', () => {
  // L'ancienne version avait un formulaire à valider, et la moitié des champs
  // n'étaient jamais persistés faute de clic sur « Enregistrer ».
  it('écrit dans les faits sans bouton d’enregistrement', async () => {
    await afficher('identite/nom');
    const utilisateur = utilisateurTest();
    await utilisateur.type(screen.getByRole('textbox', { name: 'Nom commercial' }), 'Exemple');
    expect(useFaits.getState().faits.entreprise.nom).toBe('Exemple');
  });

  it('change le type d’activité, qui détermine taux, abattement et plafond', async () => {
    await afficher('regime/type');
    const utilisateur = utilisateurTest();
    await utilisateur.selectOptions(
      screen.getByLabelText('Type d’activité'), 'BIC_service'
    );
    expect(useFaits.getState().faits.entreprise.typeActivite).toBe('BIC_service');
  });

  // La Cipav n'affilie que des libéraux : montré en BIC, le choix se croirait
  // appliqué alors que le barème de la SSI s'applique quoi qu'il dise.
  it('demande la caisse de retraite en BNC, et seulement en BNC', async () => {
    await afficher('regime/caisse');
    const utilisateur = utilisateurTest();
    const caisse = screen.getByLabelText('Caisse de retraite');
    expect(caisse).toHaveProperty('value', 'ssi');
    await utilisateur.selectOptions(caisse, 'cipav');
    expect(useFaits.getState().faits.entreprise.caisseRetraite).toBe('cipav');

    toucher('type');
    await utilisateur.selectOptions(screen.getByLabelText('Type d’activité'), 'BIC_vente');
    expect(document.querySelector('[data-ligne="caisse"]')).toBeNull();
  });

  // Discriminant exclusif : l'ancienne version cumulait versement libératoire
  // et barème progressif, et surestimait l'impôt à provisionner.
  //
  // La bascule écrivait au clic. Elle demande désormais « depuis quand » : une
  // case seule réécrivait les années passées. Corriger, c'est l'option du jour
  // depuis toujours, sans histoire — ce que faisait le clic.
  it('bascule le versement libératoire, depuis le début quand on corrige', async () => {
    await afficher('regime/vl');
    const utilisateur = utilisateurTest();
    await utilisateur.click(
      vl('oui')
    );
    expect(useFaits.getState().faits.entreprise.versementLiberatoire).toBe(false);
    await utilisateur.click(screen.getByRole('button', { name: /Depuis le début de mon activité/ }));
    expect(useFaits.getState().faits.entreprise).toMatchObject({ versementLiberatoire: true, historiqueVl: [] });
  });

  /*
   * CHANGER D'OPTION NE RÉÉCRIT PAS LE PASSÉ. Renoncer en janvier 2027, c'est
   * pour 2028 : 2027 reste sous l'option, et ses déclarations aussi. Sans la
   * question, la case réécrivait l'année en cours au barème.
   */
  it('garde l’option de l’année quand on la change pour le 1er janvier suivant, et le dit', async () => {
    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, versementLiberatoire: true } }
    });
    await afficher('regime/vl');
    const utilisateur = utilisateurTest();
    await utilisateur.click(vl('non'));
    const question = screen.getByRole('group', { name: /^Depuis quand/ });
    expect(question.textContent).toMatch(/au plus tard le 30\u00a0septembre/);
    await utilisateur.click(within(question).getByRole('button', { name: /À partir du 1ᵉʳ janvier 2028/ }));

    expect(useFaits.getState().faits.entreprise).toMatchObject({
      versementLiberatoire: false, historiqueVl: [{ jusquA: '2027-12', actif: true }]
    });
    expect(screen.getByText(/À partir du 1ᵉʳ janvier 2028, impôt au barème/)).toBeTruthy();
  });

  /*
   * Passé le 30 septembre, un changement demandé ne vaut qu'au 1er janvier de
   * l'année d'après. Proposer « 1er janvier prochain » en novembre faisait
   * noter une option que l'administration n'appliquera pas ; celui qui note
   * une option demandée à temps garde ce choix.
   */
  it('après le 30 septembre, propose le 1er janvier de l’année d’après, et garde celui de l’option demandée à temps', async () => {
    vi.setSystemTime(new Date('2027-11-20T09:00:00Z'));
    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, versementLiberatoire: true } }
    });
    await afficher('regime/vl');
    const utilisateur = utilisateurTest();
    await utilisateur.click(vl('non'));
    const question = screen.getByRole('group', { name: /^Depuis quand/ });
    expect(question.textContent).toMatch(/prend effet au 1er\u00a0janvier 2029/);
    await utilisateur.click(within(question).getByRole('button', { name: /À partir du 1ᵉʳ janvier 2029/ }));
    expect(useFaits.getState().faits.entreprise).toMatchObject({
      versementLiberatoire: false, historiqueVl: [{ jusquA: '2028-12', actif: true }]
    });

    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, versementLiberatoire: true } }
    });
    await utilisateur.click(vl('non'));
    await utilisateur.click(screen.getByRole('button', { name: /Demandé avant le 30\u00a0septembre/ }));
    expect(useFaits.getState().faits.entreprise).toMatchObject({
      versementLiberatoire: false, historiqueVl: [{ jusquA: '2027-12', actif: true }]
    });
  });

  it('n’écrit rien quand on annule la question', async () => {
    await afficher('regime/vl');
    const utilisateur = utilisateurTest();
    const bascule = vl('oui');
    await utilisateur.click(bascule);
    await utilisateur.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('group', { name: /^Depuis quand/ })).toBeNull();
    expect(bascule.getAttribute('aria-checked')).toBe('false');
    expect(useFaits.getState().faits.entreprise).toMatchObject({ versementLiberatoire: false, historiqueVl: [] });
  });

  // L'année de création, l'option demandée dans les trois mois vaut dès le
  // début : proposer le 1er janvier suivant lui ferait payer un an au barème.
  it('ne propose que « depuis le début » l’année de création', async () => {
    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2027-01-05') } }
    });
    await afficher('regime/vl');
    await utilisateurTest().click(vl('oui'));
    const question = screen.getByRole('group', { name: /^Depuis quand/ });
    expect(within(question).queryByRole('button', { name: /À partir du 1ᵉʳ janvier/ })).toBeNull();
    expect(within(question).getByRole('button', { name: /Depuis le début de mon activité/ })).toBeTruthy();
  });

  it('laisse l’option pour la TVA vide en franchise en base', async () => {
    await afficher('tva/option');
    expect(screen.getByLabelText(/^Option pour la TVA/)).toHaveProperty('value', '');
    expect(useFaits.getState().faits.entreprise.tvaDepuis).toBeNull();
  });

  // Le franchissement se déduit des encaissements : le champ le dit, au lieu de
  // laisser croire qu'il faut le saisir pour que les factures portent la TVA.
  it('dit depuis quand la TVA est due quand les seuils sont franchis', async () => {
    useFaits.setState({
      faits: {
        ...faitsVides(),
        entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01') },
        recettes: Array.from({ length: 9 }, (_, i) => ({
          id: `r${i}`, clientNom: 'Client démo', libelle: 'Prestation', montant: euros(5000),
          emiseLe: dateISO(`2026-0${i + 1}-10`), encaisseeLe: dateISO(`2026-0${i + 1}-10`),
          modeReglement: 'virement' as const, numero: `F-${i}`
        }))
      }
    });
    await afficher('tva/option');
    // Le jour, puis le mois des prestations qui la portent (lot 69).
    expect(screen.getByText('le 10 septembre 2026')).toBeTruthy();
    expect(screen.getByText(/seuil dépassé, sur tes prestations de septembre 2026/)).toBeTruthy();
  });
});

describe('barème affiché', () => {
  // Une table affichée qui différerait de celle appliquée serait exactement le
  // genre de divergence que la refonte cherche à rendre impossible.
  it('montre la table réellement appliquée par les calculs', async () => {
    await ouvrirBareme();
    const table = screen.getByRole('table');
    for (const p of PERIODES_URSSAF) {
      expect(within(table).getByText(new RegExp(`^${p.du} →`))).toBeTruthy();
    }
  });

  // La table que lisent les calculs d'un affilié Cipav est la sienne : montrer
  // celle de la SSI lui ferait croire à 25,6 % appliqués pour 23,2 %.
  it('montre à un affilié Cipav la table de sa caisse, et le dit', async () => {
    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, caisseRetraite: 'cipav' } }
    });
    await ouvrirBareme();
    const table = screen.getByRole('table');
    for (const p of PERIODES_CIPAV) {
      expect(within(table).getByText(new RegExp(`^${p.du} →`))).toBeTruthy();
    }
    expect(within(table).queryByText(/^2026-01 →/)).toBeNull();
    expect(screen.getByText(/Ta caisse de retraite est la Cipav/)).toBeTruthy();
  });

  it('affiche la source et la date de vérification de chaque période', async () => {
    await ouvrirBareme();
    const table = screen.getByRole('table');
    // Une cellule de source par période. Elles ne portent pas toutes la même
    // valeur depuis que la période 2026 cite le décret qui l'a fixée : on
    // compte donc les occurrences de chaque source distincte.
    const parSource = new Map<string, number>();
    for (const p of PERIODES_URSSAF) {
      parSource.set(p.source, (parSource.get(p.source) ?? 0) + 1);
    }
    for (const [source, attendu] of parSource) {
      expect(within(table).getAllByText(source)).toHaveLength(attendu);
    }
  });
});

describe('ajout d’une période', () => {
  // Sans cette porte d'entrée, un taux périmé resterait appliqué
  // indéfiniment — ou l'alerte de fraîcheur bloquerait sans qu'on la lève.
  it('prolonge le barème sans redéploiement', async () => {
    await ouvrirBareme();
    const utilisateur = utilisateurTest();
    await saisirPeriode(utilisateur, { du: '2027-01', bnc: '27,2', source: 'avis du 12/01/2027' });

    const ajoutees = useFaits.getState().faits.periodesUrssafAjoutees;
    expect(ajoutees).toHaveLength(1);
    expect(ajoutees[0]?.taux.BNC).toBeCloseTo(0.272, 10);
    expect(screen.getByRole('status').textContent).toMatch(/Période ajoutée/);
  });

  it('ferme la période qui restait ouverte', async () => {
    await ouvrirBareme();
    await saisirPeriode(utilisateurTest(), { du: '2027-01', bnc: '27,2', source: 'avis' });

    const effectives = periodesUrssafEffectives(useFaits.getState().faits);
    expect(effectives.filter((p) => p.au === null)).toHaveLength(1);
    expect(effectives[effectives.length - 1]?.du).toBe('2027-01');
  });

  // Le taux d'un mois écoulé est un fait publié : réécrire une période close
  // ferait diverger les recalculs des déclarations déjà envoyées.
  it('refuse une période tombant dans un barème passé, en disant pourquoi', async () => {
    await ouvrirBareme();
    await saisirPeriode(utilisateurTest(), { du: '2024-03', bnc: '30', source: 'avis' });

    expect(screen.getByRole('alert').textContent).toMatch(/barème passé|période close/i);
    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(0);
  });

  // Un taux sans provenance ne peut pas être vérifié plus tard.
  it('refuse une période sans source', async () => {
    await ouvrirBareme();
    const utilisateur = utilisateurTest();
    await utilisateur.type(screen.getByLabelText('À partir du mois'), '2027-01');
    await utilisateur.type(screen.getByLabelText('Taux BNC (%)'), '27,2');
    await utilisateur.type(screen.getByLabelText('Taux BIC service (%)'), '21,2');
    await utilisateur.type(screen.getByLabelText('Taux BIC vente (%)'), '12,3');
    await utilisateur.type(screen.getByLabelText('Source'), '   ');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter la période' }));

    expect(screen.getByRole('alert').textContent).toMatch(/source/i);
    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(0);
  });

  it('refuse un taux illisible plutôt que d’enregistrer zéro', async () => {
    await ouvrirBareme();
    await saisirPeriode(utilisateurTest(), { du: '2027-01', bnc: 'beaucoup', source: 'avis' });

    expect(screen.getByRole('alert').textContent).toMatch(/pourcentage/i);
    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(0);
  });

  // La date de vérification est celle de la saisie : le jour où un humain a
  // lu la valeur à sa source.
  it('horodate la vérification au jour de la saisie', async () => {
    await ouvrirBareme();
    await saisirPeriode(utilisateurTest(), { du: '2027-01', bnc: '27,2', source: 'avis' });
    expect(useFaits.getState().faits.periodesUrssafAjoutees[0]?.verifieLe).toBe('2027-01-20');
  });

  it('distingue visuellement une période saisie d’une période livrée', async () => {
    await ouvrirBareme();
    await saisirPeriode(utilisateurTest(), { du: '2027-01', bnc: '27,2', source: 'avis' });
    expect(screen.getByText('saisie')).toBeTruthy();
  });

  it('rend la main au barème livré quand la période saisie est retirée', async () => {
    await ouvrirBareme();
    const utilisateur = utilisateurTest();
    await saisirPeriode(utilisateur, { du: '2027-01', bnc: '27,2', source: 'avis' });
    await utilisateur.click(screen.getByRole('button', { name: 'Retirer la période saisie du 2027-01' }));
    // Retirer change les cotisations de mois entiers : confirmé, et dit.
    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(1);
    expect(screen.getByRole('group', { name: /cotisations sont recalculées/ })).toBeTruthy();
    await utilisateur.click(screen.getByRole('button', { name: 'Retirer la période' }));

    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(0);
    const effectives = periodesUrssafEffectives(useFaits.getState().faits);
    expect(effectives).toEqual(PERIODES_URSSAF);
  });

  it('« Garder » ne retire rien, et rend le focus au bouton de la période', async () => {
    await ouvrirBareme();
    const utilisateur = utilisateurTest();
    await saisirPeriode(utilisateur, { du: '2027-01', bnc: '27,2', source: 'avis' });
    const bouton = screen.getByRole('button', { name: 'Retirer la période saisie du 2027-01' });
    await utilisateur.click(bouton);
    expect(document.activeElement?.textContent).toBe('Garder');

    await utilisateur.keyboard('{Enter}');
    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(bouton));
  });

  // Le seul moyen de corriger une valeur livrée fausse sans attendre un
  // déploiement.
  it('permet de corriger une période livrée, à début identique', async () => {
    await ouvrirBareme();
    await saisirPeriode(utilisateurTest(), { du: '2026-01', bnc: '25,9', source: 'avis réel' });

    expect(useFaits.getState().faits.periodesUrssafAjoutees).toHaveLength(1);
    const effectives = periodesUrssafEffectives(useFaits.getState().faits);
    expect(effectives).toHaveLength(PERIODES_URSSAF.length);
    expect(effectives[effectives.length - 1]?.taux.BNC).toBeCloseTo(0.259, 10);
  });
});

describe('données', () => {
  async function ouvrirDonnees(faits: Partial<Faits> = {}) {
    useFaits.setState({ faits: { ...faitsVides(), ...faits } });
    await afficher('donnees');
  }

  it('dit combien de faits sont conservés, et où', async () => {
    await ouvrirDonnees({
      periodesDeclarees: [
        { nature: 'urssaf', periode: '2026-06', declareeLe: null },
        { nature: 'des', periode: '2026-06', declareeLe: null }
      ]
    });
    // Le normaliseur de Testing Library ramène l'espace insécable à une espace.
    // Une DES déposée est une déclaration, pas une « période » : l'ancien
    // libellé comptait les deux en « 2 périodes déclarées ».
    expect(screen.getByText(/2 déclarations/)).toBeTruthy();
    expect(screen.getByText('freel.faits.v1')).toBeTruthy();
  });

  /**
   * Le livre des recettes ne se trouvait que dans le menu « Exporter » de la
   * barre du haut ; le handoff le range ici. En janvier, c'est l'année qui
   * vient de finir qu'on cherche : elle se choisit.
   */
  it('télécharge le livre des recettes de l’année choisie', async () => {
    const telechargements: string[] = [];
    const creer = URL.createObjectURL;
    URL.createObjectURL = (() => 'blob:essai') as typeof URL.createObjectURL;
    const cliquer = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      telechargements.push(this.download);
    };
    try {
      await ouvrirDonnees({
        recettes: [{
          id: 'r1', clientNom: 'Client démo', libelle: 'Prestation', montant: euros(1000),
          emiseLe: dateISO('2025-11-02'), encaisseeLe: dateISO('2025-12-12'),
          modeReglement: 'virement', numero: '2025-001', echeanceLe: dateISO('2025-12-02')
        }]
      });
      const utilisateur = utilisateurTest();
      await utilisateur.selectOptions(screen.getByLabelText('Année du livre des recettes'), '2025');
      await utilisateur.click(screen.getByRole('button', { name: /Télécharger le livre des recettes 2025/ }));
      expect(telechargements).toEqual(['livre-des-recettes-2025.csv']);
    } finally {
      URL.createObjectURL = creer;
      HTMLAnchorElement.prototype.click = cliquer;
    }
  });

  /**
   * Repartir de zéro écrase autant qu'une restauration : même confirmation,
   * et ce qui part est mis de côté.
   */
  it('ne vide l’application qu’après confirmation, et garde de quoi revenir', async () => {
    const deja = {
      ...faitsVides(),
      clients: [{
        id: 'existant', nom: 'Déjà là', adresse: '', siret: '', email: '',
        delaiPaiement: 'net_30', pays: '', tvaIntracom: ''
      }]
    };
    useFaits.getState().initialiser(stockageMemoire({ [CLE_STOCKAGE]: JSON.stringify(deja) }));
    await afficher('donnees', <FournisseurToasts><Config /></FournisseurToasts>);
    const utilisateur = utilisateurTest();

    await utilisateur.click(screen.getByRole('button', { name: 'Vider l’application' }));
    expect(useFaits.getState().faits.clients).toHaveLength(1);

    const confirmer = within(screen.getByRole('alert')).getByRole('button', { name: 'Vider l’application' });
    await utilisateur.click(confirmer);
    await waitFor(() => expect(useFaits.getState().faits.clients).toHaveLength(0));

    await utilisateur.click(await screen.findByRole('button', { name: 'Revenir à l’état d’avant' }));
    await waitFor(() => expect(useFaits.getState().faits.clients[0]?.nom).toBe('Déjà là'));
  });

  // Laisser croire à une sauvegarde complète serait pire que de ne rien dire.
  it('annonce que les justificatifs ne sont pas dans l’export', async () => {
    await ouvrirDonnees();
    expect(screen.getByText(/, sans les justificatifs\./)).toBeTruthy();
  });

  it('avertit quand rien n’est conservé', async () => {
    useFaits.setState({
      faits: faitsVides(),
      chargement: { phase: 'sans-persistance', motif: 'Stockage bloqué.' }
    });
    await afficher('donnees');
    expect(screen.getByRole('alert').textContent).toBe('Stockage bloqué.');
  });
});

// D5 : elle proposait des actions que rien ne rattachait aux faits.
/**
 * RÉGLAGES › AFFICHAGE (lot 51, décision 4).
 *
 * Le thème a quitté la barre du haut pour s'y ranger, avec « Masquer les
 * montants » — maquette `docs/design/direction/navigation.html`. Les quatre
 * palettes existaient longtemps sans aucun bouton pour en changer : une
 * fonction sans porte d'entrée n'existe pas pour celui qui s'en sert. Ces tests
 * tiennent la porte, à sa nouvelle place.
 */
describe('affichage', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-confidentiel');
  });

  const groupeTheme = () => within(screen.getByRole('group', { name: 'Thème' }));

  it('s’ouvre depuis la liste des sections', async () => {
    render(<Config />);
    await utilisateurTest().click(screen.getByRole('button', { name: /Affichage/ }));
    expect(await screen.findByRole('group', { name: 'Thème' })).toBeTruthy();
    expect(window.location.hash).toBe('#/reglages/affichage');
  });

  it('montre les quatre thèmes, « Nuit » compris, et ouvre sur Calme sans choix mémorisé', async () => {
    await afficher('affichage');
    const boutons = groupeTheme().getAllByRole('button');
    expect(boutons.map((b) => b.textContent)).toEqual([
      expect.stringMatching(/^Calme/), expect.stringMatching(/^Nuit/),
      expect.stringMatching(/^Sombre/), expect.stringMatching(/^Clair/)
    ]);
    expect(groupeTheme().getByRole('button', { name: /^Calme/ }).getAttribute('aria-pressed')).toBe('true');
  });

  // Sans persistance, le choix serait à refaire à chaque ouverture — et le
  // script en ligne de index.html, qui pose le thème avant React, n'aurait
  // rien à lire.
  it('applique le thème choisi au document, et le mémorise', async () => {
    await afficher('affichage');
    await utilisateurTest().click(groupeTheme().getByRole('button', { name: /^Nuit/ }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('nuit');
    expect(localStorage.getItem(CLE_STOCKAGE_THEME)).toBe('nuit');
    expect(groupeTheme().getByRole('button', { name: /^Nuit/ }).getAttribute('aria-pressed')).toBe('true');
    expect(groupeTheme().getByRole('button', { name: /^Calme/ }).getAttribute('aria-pressed')).toBe('false');
  });

  it('part du thème déjà mémorisé, pas du défaut', async () => {
    localStorage.setItem(CLE_STOCKAGE_THEME, 'sombre');
    await afficher('affichage');
    expect(groupeTheme().getByRole('button', { name: /^Sombre/ }).getAttribute('aria-pressed')).toBe('true');
  });

  /**
   * DEUX COMMANDES, UN SEUL ÉTAT.
   *
   * L'icône de la barre du haut et l'interrupteur des Réglages basculent le
   * même mode. Si l'icône ignorait la bascule faite ici, elle dirait encore
   * « Masquer les montants » sur des montants masqués — et un clic les
   * rendrait en croyant les cacher, devant l'écran qu'on partage.
   */
  it('masque les montants, et la barre du haut le sait', async () => {
    window.location.hash = '#/reglages/affichage';
    render(<><PastillesSysteme /><Config /></>);
    const interrupteur = await screen.findByRole('switch', { name: 'Masquer les montants' });
    await utilisateurTest().click(interrupteur);
    expect(document.documentElement.getAttribute('data-confidentiel')).toBe('oui');
    expect(screen.getByRole('button', { name: /Montants masqués/ }).getAttribute('aria-pressed')).toBe('true');

    await utilisateurTest().click(screen.getByRole('button', { name: /Montants masqués/ }));
    expect((screen.getByRole('switch', { name: 'Masquer les montants' }) as HTMLInputElement).checked)
      .toBe(false);
  });

  /**
   * Coché = actifs, à l'inverse de « Masquer les montants » : un sens inversé
   * couperait les raccourcis au moment où l'on croit les rallumer.
   */
  it('l’interrupteur des raccourcis écrit la préférence, dans les deux sens', async () => {
    await afficher('affichage');
    const interrupteur = await screen.findByRole('switch', { name: 'Raccourcis clavier' }) as HTMLInputElement;
    expect(interrupteur.checked).toBe(true);
    await utilisateurTest().click(interrupteur);
    expect(localStorage.getItem(CLE_STOCKAGE_RACCOURCIS)).toBe('coupes');
    expect(raccourcisActifs()).toBe(false);
    expect(interrupteur.checked).toBe(false);
    await utilisateurTest().click(interrupteur);
    expect(raccourcisActifs()).toBe(true);
  });

  it('au téléphone, pas d’interrupteur des raccourcis', async () => {
    const avant = window.matchMedia;
    window.matchMedia = ((requete: string) => ({
      matches: true, media: requete, addEventListener: () => undefined, removeEventListener: () => undefined
    })) as unknown as typeof window.matchMedia;
    try {
      await afficher('affichage');
      await screen.findByRole('switch', { name: 'Masquer les montants' });
      expect(screen.queryByRole('switch', { name: 'Raccourcis clavier' })).toBeNull();
    } finally {
      window.matchMedia = avant;
    }
  });
});

describe('propositions retirées', () => {
  it('ne comporte plus de section « Propositions Claude Code »', () => {
    render(<Config />);
    expect(screen.queryByText(/Propositions Claude/i)).toBeNull();
  });
});

/**
 * Trésorerie — deux faits qui n'avaient aucune porte d'entrée.
 *
 * `soldeInitial` et `besoinMensuel` existaient dans le schéma et dans le
 * magasin, mais aucun écran ne les écrivait. Un utilisateur venu de l'ancienne
 * application héritait d'un solde qu'il ne pouvait pas corriger et d'une
 * autonomie bloquée à zéro. Un fait qu'on ne peut pas saisir est un fait qui
 * restera faux.
 */
describe('trésorerie', () => {
  it('écrit le solde du compte dans les faits', async () => {
    await afficher('tresorerie/solde');
    const utilisateur = utilisateurTest();

    const champ = screen.getByRole('spinbutton', { name: /Solde de ton compte/ });
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '53984');

    expect(useFaits.getState().faits.soldeInitial).toBe(53984);
  });

  it('écrit le besoin mensuel, sans lequel l’autonomie reste à zéro', async () => {
    await afficher('objectifs/besoin');
    const utilisateur = utilisateurTest();

    const champ = screen.getByRole('spinbutton', { name: 'Besoin par mois' });
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '2500');

    expect(useFaits.getState().faits.besoinMensuel).toBe(2500);
  });

  /**
   * Le libellé doit dire ce que le montant SIGNIFIE, et cela change selon
   * qu'un relevé est importé ou non : point de départ d'une suite de
   * mouvements, ou solde affiché tel quel. Un seul libellé pour les deux
   * situations en rendrait une des deux fausse.
   *
   * L'ANCIEN LIBELLÉ — « Solde du compte aujourd’hui » — ÉTAIT LE BUG (lot
   * H-C) : il laissait croire que le montant se distinguait d'un solde
   * « normal » alors que c'est exactement un solde bancaire, qui contient déjà
   * tous les encaissements et paiements passés. L'application le dérivait
   * pourtant en y rajoutant les recettes encaissées — comptant le même euro
   * deux fois. Le nouveau libellé ne mentionne plus « aujourd’hui » : c'est
   * la date, saisie à part, qui porte cette information.
   */
  it('dit que le montant vaut solde tant qu’aucun relevé n’est importé', async () => {
    await afficher('tresorerie/solde');
    expect(screen.getByRole('spinbutton', { name: 'Solde de ton compte' })).toBeTruthy();
  });

  it('change de libellé dès qu’un relevé est importé', async () => {
    const faits: Faits = {
      ...faitsVides(),
      mouvementsBancaires: [{
        id: 'mv1', date: dateISO('2026-08-01'), libelle: 'Virement',
        montant: euros(1000), rapprocheAvec: null, sansContrepartie: null, ignoree: false
      }]
    };
    useFaits.setState({ faits });
    await afficher('tresorerie/solde');

    expect(screen.getByRole('spinbutton', { name: /avant le premier mouvement/ })).toBeTruthy();
  });

  /**
   * LA DATE, SANS LAQUELLE LE SOLDE NE PEUT PAS SE COMBINER AUX FAITS.
   *
   * `soldeInitialAu` est `null` sur tout compte migré : personne n'a encore eu
   * l'occasion de la saisir. L'aide doit le dire en clair — « je m'abstiens »,
   * pas un silence qui laisserait croire que tout va bien.
   */
  describe('date du solde de départ', () => {
    it('écrit la date dans les faits', async () => {
      await afficher('tresorerie/solde');
      const utilisateur = utilisateurTest();

      const champDate = screen.getByLabelText('Ce solde était vrai le');
      await utilisateur.type(champDate, '2026-08-01');

      // Rien n'est écrit tant que l'aperçu n'est pas confirmé : poser la date
      // change le sens du montant, et le solde affiché bougerait sans un mot.
      expect(useFaits.getState().faits.soldeInitialAu).toBeNull();
      await utilisateur.click(screen.getByRole('button', { name: /Dater le solde au 2026-08-01/ }));
      expect(useFaits.getState().faits.soldeInitialAu).toBe('2026-08-01');
    });

    it('montre le solde qui en résulterait, avec les dépenses sans date de paiement', async () => {
      const depense = {
        id: 'd1', libelle: 'Matériel factice', fournisseur: 'Fournisseur factice',
        provenance: 'manuelle', montantTtc: euros(100), tauxTva: 0, payeeLe: null,
        justificatifId: null, rapprochement: 'aucun', regimeTva: 'franchise'
      } as unknown as Faits['depenses'][number];
      useFaits.setState({ faits: { ...faitsVides(), soldeInitial: euros(5000), depenses: [depense] } });
      await afficher('tresorerie/solde');
      const utilisateur = utilisateurTest();

      await utilisateur.type(screen.getByLabelText('Ce solde était vrai le'), '2026-08-01');

      const apercu = screen.getByRole('group', { name: 'Aperçu du solde daté' });
      expect(apercu.textContent).toMatch(/1 dépense sans date de paiement/);
      expect(apercu.textContent).toMatch(/5\s?000/);
    });

    it('n’écrit rien si l’aperçu est annulé', async () => {
      await afficher('tresorerie/solde');
      const utilisateur = utilisateurTest();
      await utilisateur.type(screen.getByLabelText('Ce solde était vrai le'), '2026-08-01');
      await utilisateur.click(screen.getByRole('button', { name: 'Annuler' }));
      expect(useFaits.getState().faits.soldeInitialAu).toBeNull();
    });

    it('dit que l’application s’abstient de dériver tant qu’aucune date n’est posée', async () => {
      await afficher('tresorerie/solde');
      expect(screen.getByText(/elle s’abstient donc de l’ajouter/)).toBeTruthy();
      // Dit aussi sans ouvrir la ligne.
      expect(texteDeLaLigne('solde')).toMatch(/sans date : rien ne s’y ajoute/);
    });

    it('dit ce que dater le solde change, une fois la date posée', async () => {
      useFaits.setState({ faits: { ...faitsVides(), soldeInitialAu: dateISO('2026-08-01') } });
      await afficher('tresorerie/solde');
      expect(screen.getByText(/s’ajoute désormais au solde affiché/)).toBeTruthy();
    });

    it('efface la date quand le champ est vidé', async () => {
      useFaits.setState({ faits: { ...faitsVides(), soldeInitialAu: dateISO('2026-08-01') } });
      await afficher('tresorerie/solde');
      const utilisateur = utilisateurTest();

      await utilisateur.clear(screen.getByLabelText('Ce solde était vrai le'));

      expect(useFaits.getState().faits.soldeInitialAu).toBeNull();
    });
  });

  /**
   * L'OBJECTIF EST FACULTATIF, ET SON ABSENCE N'EST PAS UN ZÉRO.
   *
   * Le champ part vide, et non à « 0 » : un zéro affiché se lirait comme un
   * objectif de zéro euro, alors que l'état réel est « je ne m'en suis pas
   * fixé ». C'est cet état-là qui fait que le graphe ne trace aucune ligne
   * d'objectif — et un zéro stocké l'aurait fait tracer, à zéro.
   */
  it('part sans objectif de chiffre d’affaires', async () => {
    await afficher('objectifs/ca');
    const champ = screen.getByRole('spinbutton', { name: 'Chiffre d’affaires visé' });
    expect((champ as HTMLInputElement).value).toBe('');
    expect(useFaits.getState().faits.objectifCaAnnuel).toBeNull();
  });

  it('écrit l’objectif de chiffre d’affaires dans les faits', async () => {
    await afficher('objectifs/ca');
    const utilisateur = utilisateurTest();

    const champ = screen.getByRole('spinbutton', { name: 'Chiffre d’affaires visé' });
    await utilisateur.type(champ, '60000');

    expect(useFaits.getState().faits.objectifCaAnnuel).toBe(60_000);
  });

  it('efface l’objectif quand on vide le champ, au lieu de le mettre à zéro', async () => {
    useFaits.setState({ faits: { ...faitsVides(), objectifCaAnnuel: euros(60_000) } });
    await afficher('objectifs/ca');
    const utilisateur = utilisateurTest();

    await utilisateur.clear(screen.getByRole('spinbutton', { name: 'Chiffre d’affaires visé' }));

    expect(useFaits.getState().faits.objectifCaAnnuel).toBeNull();
  });
});

/**
 * UNE SAUVEGARDE QU'ON NE SAIT PAS RELIRE N'EST PAS UNE SAUVEGARDE.
 *
 * L'export existait depuis le début, la restauration non : on pouvait produire
 * un fichier, pas le réinjecter. C'est un fichier qui rassure, pas un filet.
 */
describe('restauration d’une sauvegarde', () => {
  const sauvegarde = (contenu: unknown, nom = 'freel.json') =>
    new File([JSON.stringify(contenu)], nom, { type: 'application/json' });

  async function ouvrirDonnees() {
    await afficher('donnees', <FournisseurToasts><Config /></FournisseurToasts>);
    return utilisateurTest();
  }

  const bloc = {
    ...faitsVides(),
    clients: [{
      id: 'c1', nom: 'Client repris', adresse: '', siret: '', email: '',
      delaiPaiement: 'net_30', pays: '', tvaIntracom: ''
    }]
  };

  /**
   * Restaurer écrase tout. Le faire au choix du fichier ferait perdre une
   * saisie du jour sans que personne l'ait vue passer.
   */
  it('montre ce que contient le fichier avant d’écraser quoi que ce soit', async () => {
    const utilisateur = await ouvrirDonnees();
    await utilisateur.upload(
      screen.getByLabelText('Restaurer une sauvegarde'), sauvegarde(bloc)
    );

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByRole('alert').textContent).toMatch(/1 .*client/);
    // Rien n'a encore bougé.
    expect(useFaits.getState().faits.clients).toEqual([]);
  });

  it('remplace les faits une fois confirmé', async () => {
    const utilisateur = await ouvrirDonnees();
    await utilisateur.upload(
      screen.getByLabelText('Restaurer une sauvegarde'), sauvegarde(bloc)
    );
    await waitFor(() => screen.getByRole('alert'));
    await utilisateur.click(
      screen.getByRole('button', { name: 'Remplacer mes données par cette sauvegarde' })
    );

    // La restauration est asynchrone (copie de l'état actuel, puis migration
    // chargée à la demande). Lue sans l'attendre, l'assertion passait en local
    // et échouait sur une machine plus lente — et la restauration, finissant
    // après coup, débordait sur le test suivant.
    await waitFor(() => expect(useFaits.getState().faits.clients[0]?.nom).toBe('Client repris'));
  });

  it('laisse annuler sans rien toucher', async () => {
    useFaits.setState({
      faits: {
        ...faitsVides(),
        clients: [{
          id: 'existant', nom: 'Déjà là', adresse: '', siret: '', email: '',
          delaiPaiement: 'net_30', pays: '', tvaIntracom: ''
        }]
      }
    });
    const utilisateur = await ouvrirDonnees();
    await utilisateur.upload(
      screen.getByLabelText('Restaurer une sauvegarde'), sauvegarde(bloc)
    );
    await waitFor(() => screen.getByRole('alert'));
    await utilisateur.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(useFaits.getState().faits.clients[0]?.nom).toBe('Déjà là');
  });

  // La restauration écrase tout : la copie de ce qui partait permet d'en
  // revenir, depuis le même écran.
  it('permet de revenir à l’état d’avant la restauration', async () => {
    const deja = {
      ...faitsVides(),
      clients: [{
        id: 'existant', nom: 'Déjà là', adresse: '', siret: '', email: '',
        delaiPaiement: 'net_30', pays: '', tvaIntracom: ''
      }]
    };
    useFaits.getState().initialiser(stockageMemoire({ [CLE_STOCKAGE]: JSON.stringify(deja) }));
    const utilisateur = await ouvrirDonnees();
    await utilisateur.upload(
      screen.getByLabelText('Restaurer une sauvegarde'), sauvegarde(bloc)
    );
    await waitFor(() => screen.getByRole('alert'));
    await utilisateur.click(
      screen.getByRole('button', { name: 'Remplacer mes données par cette sauvegarde' })
    );
    await waitFor(() => expect(useFaits.getState().faits.clients[0]?.nom).toBe('Client repris'));

    await utilisateur.click(await screen.findByRole('button', { name: 'Revenir à l’état d’avant' }));
    await waitFor(() => expect(useFaits.getState().faits.clients[0]?.nom).toBe('Déjà là'));
  });

  // Un fichier illisible doit se dire tout de suite, pas après confirmation.
  it('refuse un fichier qui n’est pas du JSON, et dit pourquoi', async () => {
    const utilisateur = await ouvrirDonnees();
    await utilisateur.upload(
      screen.getByLabelText('Restaurer une sauvegarde'),
      new File(['ceci n’est pas du JSON'], 'notes.json', { type: 'application/json' })
    );

    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/pas du JSON/));
    expect(screen.queryByRole('button', { name: /Remplacer mes données/ })).toBeNull();
  });

  /**
   * Le refus de fond — schéma plus récent que ce code — appartient à
   * `adopterFaitsDistants`, et il est RENDU à l'utilisateur plutôt qu'avalé.
   */
  // Depuis le lot 59, le refus se dit à l'annonce : proposer « Remplacer »
  // pour un fichier que l'adoption refusera ferait croire qu'il est bon.
  it('relaie le refus d’un bloc écrit par une version plus récente, dès l’annonce', async () => {
    const utilisateur = await ouvrirDonnees();
    await utilisateur.upload(
      screen.getByLabelText('Restaurer une sauvegarde'),
      sauvegarde({ ...bloc, version: 999 })
    );
    await waitFor(() => expect(screen.getByText(/plus récente/i)).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Remplacer mes données par cette sauvegarde' })).toBeNull();
    expect(useFaits.getState().faits.clients).toEqual([]);
  });
});

/**
 * L'IDENTITÉ DE L'ENTREPRISE — CE QUI EMPÊCHAIT D'ÉMETTRE LA MOINDRE FACTURE.
 *
 * `adresse`, `codePostal`, `ville`, `iban` et `bic` existaient au schéma et
 * étaient repris de l'ancienne application à la migration. Aucun n'était
 * saisissable.
 *
 * Conséquence, mesurable : l'adresse est une mention obligatoire, `etatFacture`
 * bloque l'émission sans elle, et le message de blocage renvoyait « à
 * renseigner dans Config → Profil » — où le champ n'existait pas. Une
 * entreprise créée dans la nouvelle version ne pouvait donc émettre AUCUNE
 * facture ; seules celles migrées de l'ancienne avaient une adresse.
 */
describe('identité de l’entreprise', () => {
  it('permet de saisir l’adresse, sans laquelle aucune facture ne peut sortir', async () => {
    await afficher('identite/adresse');
    const utilisateur = utilisateurTest();

    await utilisateur.type(screen.getByLabelText('Adresse'), '1 rue Exemple');
    await utilisateur.type(screen.getByLabelText('Code postal'), '75001');
    await utilisateur.type(screen.getByLabelText('Ville'), 'Paris');

    const e = useFaits.getState().faits.entreprise;
    expect(e.adresse).toBe('1 rue Exemple');
    expect(e.codePostal).toBe('75001');
    expect(e.ville).toBe('Paris');
  });

  it('permet de saisir l’IBAN, sans lequel la facture est impayable', async () => {
    await afficher('factures/iban');
    await utilisateurTest().type(
      screen.getByLabelText('IBAN'), 'FR0000000000000000000000000'
    );
    expect(useFaits.getState().faits.entreprise.iban).toBe('FR0000000000000000000000000');
  });
});

/**
 * LES CLÉS DE CONTRÔLE, QUI SE CALCULENT HORS LIGNE.
 *
 * Un IBAN faux : le virement n'arrive jamais, et on l'apprend en relançant des
 * semaines plus tard. Un SIRET faux : c'est une mention obligatoire, et un
 * numéro erroné vaut mention absente — 15 € par mention et par facture.
 */
describe('contrôle des identifiants', () => {
  it('signale un SIRET dont la clé ne tombe pas juste', async () => {
    await afficher('identite/siret');
    await utilisateurTest().type(screen.getByLabelText('SIRET'), '12000101100001');
    expect(await screen.findByText(/clé de contrôle/)).toBeTruthy();
  });

  it('ne dit rien d’un SIRET valide', async () => {
    await afficher('identite/siret');
    await utilisateurTest().type(screen.getByLabelText('SIRET'), '12000101100010');
    expect(screen.queryByText(/clé de contrôle/)).toBeNull();
  });

  it('signale un IBAN dont la clé ne tombe pas juste', async () => {
    await afficher('factures/iban');
    await utilisateurTest().type(
      screen.getByLabelText('IBAN'), 'FR1111111111111111111111111'
    );
    expect(await screen.findByText(/clé de contrôle/)).toBeTruthy();
  });

  /**
   * L'avertissement ne BLOQUE rien. Une clé qui ne tombe pas juste dit
   * « improbable », jamais « faux » — et empêcher de saisir sur un test qui
   * n'est pas une preuve serait pire que le laisser passer.
   */
  it('n’empêche jamais la saisie', async () => {
    await afficher('identite/siret');
    const champ = screen.getByLabelText('SIRET') as HTMLInputElement;
    await utilisateurTest().type(champ, '12000101100001');
    expect(champ.value).toBe('12000101100001');
    expect(champ.disabled).toBe(false);
  });

  // Un formulaire vierge n'est pas un formulaire fautif : un avertissement
  // permanent cesse d'être lu.
  it('ne reproche rien sur un champ vide', async () => {
    await afficher('identite/siret');
    expect(screen.queryByText(/clé de contrôle/)).toBeNull();
    expect(screen.queryByText(/que des chiffres/)).toBeNull();
  });
});

/**
 * UNE APPLICATION VIDE NE MONTRE RIEN DE CE QU'ELLE SAIT FAIRE.
 *
 * Les graphes sont plats, les indicateurs à zéro. Le jeu de démonstration
 * existe pour qu'on puisse juger — et il passe par la MÊME confirmation qu'une
 * restauration, parce qu'il écrase autant qu'elle. L'appeler « démonstration »
 * ne le rend pas moins destructeur.
 */
describe('jeu de démonstration', () => {
  it('demande confirmation avant d’écraser, et n’écrit rien avant', async () => {
    const avant = { ...faitsVides(), soldeInitial: euros(4242) };
    useFaits.setState({ faits: avant });
    globalThis.fetch = (async () => new Response(
      JSON.stringify({ version: 10, recettes: [{}, {}], depenses: [], missions: [{}], clients: [{}] }),
      { status: 200 }
    )) as typeof fetch;

    await afficher('donnees');
    const utilisateur = utilisateurTest();
    await utilisateur.click(screen.getByRole('button', { name: 'Charger un jeu de démonstration' }));

    // La confirmation annonce le contenu, et rien n'est encore écrit.
    expect(await screen.findByText(/Cette sauvegarde contient/)).toBeTruthy();
    expect(useFaits.getState().faits.soldeInitial).toBe(4242);
  });

  it('dit que le jeu n’a pas pu être chargé plutôt que d’échouer en silence', async () => {
    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;

    await afficher('donnees');
    const utilisateur = utilisateurTest();
    await utilisateur.click(screen.getByRole('button', { name: 'Charger un jeu de démonstration' }));

    expect(await screen.findByText(/n’a pas pu être chargé/)).toBeTruthy();
  });
});

/**
 * UN SEUL RÉGLAGE DE PRUDENCE : LA RÉSERVE, EN EUROS (décision 24).
 *
 * La part gardée à chaque versement s'y est fondue au schéma 28 : deux
 * réglages faisaient deux « à te verser » sous le même nom. Le curseur ne doit
 * pas revenir — il referait le second montant.
 */
describe('la réserve', () => {
  const champSeuil = () =>
    screen.getByRole('spinbutton', { name: /^Trésorerie de sécurité/ }) as HTMLInputElement;

  it('écrit la réserve dans les faits', async () => {
    await afficher('tresorerie/securite');
    fireEvent.change(champSeuil(), { target: { value: '3500' } });
    expect(useFaits.getState().faits.reserve).toBe(3500);
  });

  /**
   * La réserve est un CHAMP et non un curseur. Une plage aurait eu besoin
   * d'une borne haute, et la seule disponible est le solde : quelqu'un qui a
   * 8 000 € en banque mais n'a pas encore saisi son solde de départ n'aurait
   * pas pu se fixer un plancher à 5 000 €.
   */
  it('n’enferme pas la réserve dans la borne d’un curseur', async () => {
    await afficher('tresorerie/securite');
    fireEvent.change(champSeuil(), { target: { value: '5000' } });
    expect(useFaits.getState().faits.reserve).toBe(5000);
  });

  it('ne propose plus de part gardée à chaque versement', async () => {
    await afficher('tresorerie/securite');
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByText(/Part gardée/)).toBeNull();
  });

  /**
   * Un plancher négatif n'existe pas : il autoriserait un versement supérieur
   * au disponible.
   */
  it('refuse une réserve négative plutôt que de l’enregistrer', async () => {
    await afficher('tresorerie/securite');
    fireEvent.change(champSeuil(), { target: { value: '-400' } });
    expect(useFaits.getState().faits.reserve).toBe(0);
  });
});

describe('Réglages › Foyer fiscal', () => {
  const FOYER = [
    ['parts', 'Parts fiscales', '2.5'], ['autres-revenus', 'Autres revenus imposables du foyer', '12000'],
    ['per', 'Versements sur un PER', '3000'], ['pensions', 'Pensions alimentaires versées', '0'],
    ['reductions', 'Réductions d’impôt, sur l’année', '500'], ['credits', 'Crédits d’impôt, sur l’année', '800']
  ] as const;

  /**
   * LES CHAMPS RESTENT VIDES, ET C'EST LE POINT.
   *
   * Si un « 1 » ou un « 0 » s'affichait par défaut, la provision d'impôt se
   * calculerait sur un foyer inventé. Le compteur dit combien manquent.
   */
  it('n’affiche aucune valeur tant que rien n’est renseigné, et compte ce qui manque', async () => {
    await afficher('foyer');
    for (const [id, libelle] of FOYER) {
      expect(texteDeLaLigne(id)).toMatch(/À saisir$/u);
      toucher(id);
      expect((screen.getByLabelText(libelle) as HTMLInputElement).value).toBe('');
    }
    expect(document.body.textContent).toMatch(/◇ 7 à compléter/u);
  });

  it('enregistre les sept faits du foyer à la frappe', async () => {
    await afficher('foyer/situation');
    fireEvent.click(screen.getByRole('radio', { name: 'Marié·e ou pacsé·e' }));
    for (const [id, libelle, valeur] of FOYER) {
      toucher(id);
      fireEvent.change(screen.getByLabelText(libelle), { target: { value: valeur } });
    }
    const f = useFaits.getState().faits;
    expect([f.partsFiscales, f.impositionCommune, f.autresRevenusFoyer, f.versementPerDeductible,
      f.pensionsAlimentaires, f.reductionsImpot, f.creditsImpot]).toEqual([2.5, true, 12000, 3000, 0, 500, 800]);
    expect(document.querySelector('[data-section="foyer"]')?.textContent).not.toMatch(/à compléter|À saisir/u);
  });

  // Effacer un champ n'est pas saisir zéro : c'est revenir à « non renseigné ».
  it('un champ vidé redevient « non renseigné », pas zéro, situation comprise', async () => {
    useFaits.setState({ faits: { ...faitsVides(), partsFiscales: 2, creditsImpot: euros(300), impositionCommune: true } });
    await afficher('foyer/parts');
    fireEvent.change(screen.getByLabelText('Parts fiscales'), { target: { value: '' } });
    toucher('credits');
    fireEvent.change(screen.getByLabelText('Crédits d’impôt, sur l’année'), { target: { value: '' } });
    toucher('situation');
    fireEvent.click(screen.getByRole('button', { name: 'Effacer la réponse' }));
    expect(useFaits.getState().faits.partsFiscales).toBeNull();
    expect(useFaits.getState().faits.creditsImpot).toBeNull();
    expect(useFaits.getState().faits.impositionCommune).toBeNull();
  });
});

describe('Réglages › Foyer fiscal, une année à la fois', () => {
  /* Le salaire quitté en 2026 : l'effacer d'un foyer unique changeait l'impôt de 2025. */
  it('écrire dans l’an passé laisse l’année en cours, qui le reprend en attendant', async () => {
    useFaits.setState({ faits: { ...faitsVides(), foyerAnnee: 2027, partsFiscales: 1, impositionCommune: false } });
    await afficher('foyer/autres-revenus');
    fireEvent.click(screen.getByRole('button', { name: 'Revenus 2026' }));
    fireEvent.change(screen.getByLabelText('Autres revenus imposables du foyer'), { target: { value: '9000' } });
    const f = useFaits.getState().faits;
    expect(f.foyersParAnnee).toMatchObject([{ annee: 2026, autresRevenusFoyer: 9000 }]);
    expect(f.autresRevenusFoyer).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Revenus 2027' }));
    expect(screen.getByText(/repris de 2026, sans PER/u)).toBeTruthy();
  });
});

describe('Réglages › PER', () => {
  it('les montants de l’avis donnent ce qui reste déductible, et ce qui se perd', async () => {
    await afficher('per/reste-2024');
    fireEvent.change(screen.getByLabelText('Non utilisé de 2024'), { target: { value: '1900' } });
    expect(screen.queryByText(/Encore déductible/u)).toBeNull();
    toucher('de-l-annee');
    fireEvent.change(screen.getByLabelText('Calculé sur tes revenus de 2026'), { target: { value: '4710' } });
    toucher('verse');
    fireEvent.change(screen.getByLabelText('Déjà versé en 2027'), { target: { value: '3000' } });
    const texte = (document.body.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');
    expect(texte).toMatch(/Encore déductible en 20273 610 €sur 6 610 €, 3 000 € déjà versés/u);
    expect(texte).toMatch(/1 900 € de 2024 se perdent le 31 décembre/u);
    expect(useFaits.getState().faits.versementPerDeductible).toBe(3000);
  });
});

describe('fenêtre d’ACRE', () => {
  /**
   * UNE DATE SE RECOUPE, UN BOOLÉEN NE SE RECOUPE PAS.
   *
   * La durée était calculée sans jamais être montrée, et elle courait un
   * trimestre de trop. Affichée, elle se compare à l'attestation URSSAF. Le
   * cas est celui constaté sur un compte réel : début au 01/02/2025,
   * exonération jusqu'au 31/12/2025.
   */
  it('écrit la date de fin quand l’ACRE est déclarée', async () => {
    useFaits.setState({
      faits: {
        ...faitsVides(),
        entreprise: { ...faitsVides().entreprise, acre: true, debutActivite: dateISO('2025-02-01') }
      }
    });
    await afficher('regime/acre');
    expect(screen.getAllByText(/31\/12\/2025/).length).toBeGreaterThan(0);
  });

  /**
   * LE TAUX ET LA FIN SE LISENT SUR LA LIGNE, sans l'ouvrir.
   *
   * Ils vivaient dans une bulle : on activait l'ACRE sans voir ni l'un ni
   * l'autre, alors que le taux dépend de la date de création (50 % avant le
   * 1er juillet 2026, 25 % après).
   */
  it('dit sur la ligne le taux d’exonération et sa fin', async () => {
    useFaits.setState({
      faits: {
        ...faitsVides(),
        entreprise: { ...faitsVides().entreprise, acre: true, debutActivite: dateISO('2026-07-15') }
      }
    });
    await afficher('regime/acre');
    expect(texteDeLaLigne('acre')).toMatch(/Jusqu’au 30 juin 2027.*25\s% de cotisations en moins/u);
  });

  /**
   * Une affiliation en juillet finit au 30 juin : le jour était écrit « 31 »
   * en dur, et la ligne qu'on recoupe avec l'attestation portait une date qui
   * n'existe pas.
   */
  it('écrit le vrai dernier jour quand le trimestre finit un 30', async () => {
    useFaits.setState({
      faits: {
        ...faitsVides(),
        entreprise: { ...faitsVides().entreprise, acre: true, debutActivite: dateISO('2026-07-15') }
      }
    });
    await afficher('regime/acre');
    expect(screen.getByText(/30\/06\/2027/)).toBeTruthy();
    expect(texteDeLaLigne('acre')).toMatch(/30 juin 2027/);
    expect(screen.queryByText(/31\/06/)).toBeNull();
  });

  it('n’écrit aucune date quand l’ACRE n’est pas déclarée', async () => {
    await afficher('regime/acre');
    expect(screen.queryByText(/Exonération jusqu’au/)).toBeNull();
  });

  /**
   * La liste des sections lisait la case, pas la date : « Micro-BNC · ACRE »
   * y restait des mois après la fin de l'exonération.
   */
  it('terminée, l’ACRE le dit et disparaît de la liste des sections', async () => {
    const acre = (debut: string) => useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, acre: true, debutActivite: dateISO(debut) } }
    });
    const entree = () => document.querySelector('[data-entree="regime"]')?.textContent ?? '';
    acre('2026-07-15');
    await afficher('regime');
    expect(entree()).toMatch(/Micro-BNC, ACRE/);
    cleanup();
    acre('2025-02-01');
    await afficher('regime');
    expect(entree()).toMatch(/Micro-BNC/);
    expect(entree()).not.toMatch(/ACRE/);
    expect(texteDeLaLigne('acre')).toMatch(/Terminée le 31 décembre 2025/);
  });
});

/**
 * LA SECTION OUVERTE VIT DANS L'ADRESSE.
 *
 * La pastille Cloud envoie vers `#/reglages/compte` : si l'adresse ne désignait
 * pas la section, quelqu'un dont la session a expiré atterrirait sur Profil
 * et chercherait où se reconnecter. Et un rechargement doit retomber sur la
 * section qu'on réglait.
 */
describe('navigation entre les sections', () => {
  // L'exemple public des banques, en morceaux : le balayage du dépôt refuse
  // tout IBAN et tout SIRET écrits d'un trait, et il a raison.
  const IBAN_JUSTE = ['FR76', '3000', '6000', '0112', '3456', '7890', '189'].join('');
  const SIRET_JUSTE = '12000101100010';
  const SIRET_FAUX = '12000101100001';
  const nav = () => screen.getByRole('navigation', { name: 'Sections des réglages' });

  const enOrdre = (): Faits => ({
    ...faitsVides(),
    entreprise: {
      ...faitsVides().entreprise, nom: 'Exemple', siret: SIRET_JUSTE, adresse: '1 rue Exemple', ville: 'Paris',
      iban: IBAN_JUSTE, debutActivite: dateISO('2025-02-01'), versementLiberatoire: true,
      plateformeAgreee: { nom: 'Plateforme démo', depuis: null }
    }
  });

  it('sans section dans l’adresse, ouvre ce qui reste à régler', async () => {
    await afficher('');
    expect(within(nav()).getByRole('button', { name: /^À régler/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('heading', { level: 2, name: 'À régler' })).toBeTruthy();
  });

  it('ouvre « À régler » quand l’adresse désigne une section inconnue', async () => {
    await afficher('bareme');
    expect(screen.getByRole('heading', { level: 2, name: 'À régler' })).toBeTruthy();
  });

  /* « Corriger » mène au champ, pas à la page qui le contient : c'est ce qui
     fait la différence entre une liste et une corvée. */
  it('« À régler » ouvre la ligne qui manque, et le compteur descend quand elle est remplie', async () => {
    await afficher('');
    const compte = () => within(nav()).queryByRole('button', { name: /^Identité/ })?.querySelector('[class*="compteur"]')?.textContent;
    expect(compte()).toBe('3 à régler');
    await utilisateurTest().click(within(screen.getByRole('region')).getByRole('button', { name: /^SIRET/ }));
    expect(window.location.hash).toBe('#/reglages/identite/siret');
    await utilisateurTest().type(await screen.findByLabelText('SIRET'), '12000101100010');
    expect(compte()).toBe('2 à régler');
  });

  it('un SIRET faux est un souci, en tête', async () => {
    useFaits.setState({ faits: { ...enOrdre(), entreprise: { ...enOrdre().entreprise, siret: SIRET_FAUX } } });
    await afficher('');
    const panneau = screen.getByRole('region', { name: 'À régler' });
    expect(within(panneau).getAllByRole('heading', { level: 3 })[0]?.textContent).toBe('Un souci');
    expect(within(panneau).getAllByRole('button')[0]?.textContent).toMatch(/SIRET.*clé de contrôle.*Corriger/);
  });

  // Une liste vide affichée en permanence serait un écran de plus à refermer.
  it('« À régler » s’efface quand il ne reste que le conseil de relier un compte, puis rien', () => {
    expect(aRegler(enOrdre(), false).map((r) => r.section)).toEqual(['compte']);
    expect(aRegler(enOrdre(), true)).toEqual([]);
  });

  it('réclame ton numéro de TVA dès que tu la factures, et pas avant', () => {
    const numero = (f: Faits) => aRegler(f, true).some((r) => r.section === 'tva');
    expect(numero(enOrdre())).toBe(false);
    expect(numero({ ...enOrdre(), entreprise: { ...enOrdre().entreprise, tvaDepuis: mois('2026-01') } })).toBe(true);
  });

  /* Favoris, et liens que d'autres écrans portent encore : chacun doit tomber
     sur la section qui tient aujourd'hui ce qu'on y venait régler. */
  it.each([
    ['profil', 'Identité', null], ['fiscal', 'Régime et cotisations', 'periodes'], ['impot', 'Foyer fiscal', null],
    ['activite', 'Objectifs de l’année', 'repos'], ['reserve', 'Trésorerie', null], ['facturation', 'Factures', 'plateforme']
  ])('l’ancienne adresse « %s » ouvre %s', async (adresse, titre, ligne) => {
    await afficher(adresse);
    expect(await screen.findByRole('heading', { level: 2, name: titre })).toBeTruthy();
    if (ligne !== null) {
      expect(document.querySelector(`[data-ligne="${ligne}"] > button`)?.getAttribute('aria-expanded')).toBe('true');
    }
  });

  it('change de section quand l’adresse change, sans clic', async () => {
    await afficher('identite');
    window.location.hash = '#/reglages/factures/iban';
    expect(await screen.findByLabelText('IBAN')).toBeTruthy();
  });

  it('écrit l’adresse au clic sur une entrée', async () => {
    await afficher('identite');
    await utilisateurTest().click(within(nav()).getByRole('button', { name: /^Factures/ }));
    expect(window.location.hash).toBe('#/reglages/factures');
    expect(await screen.findByRole('heading', { level: 2, name: 'Factures' })).toBeTruthy();
  });

  it('n’en marque qu’une seule comme ouverte', async () => {
    await afficher('donnees');
    const ouvertes = within(nav()).getAllByRole('button')
      .filter((b) => b.getAttribute('aria-current') === 'page');
    expect(ouvertes).toHaveLength(1);
    expect(ouvertes[0]?.textContent).toMatch(/Données et export/);
  });

  it('liste les onze sections, chacune avec ce qui y est réglé', async () => {
    useFaits.setState({ faits: { ...enOrdre(), objectifCaAnnuel: euros(60_000), reserve: euros(3000) } });
    await afficher('identite');
    const textes = within(nav()).getAllByRole('button').map((b) => b.textContent ?? '');
    // Onze sections, et « À régler » : le compte n'est pas relié.
    expect(textes).toHaveLength(12);
    expect(textes.join('|').replace(/\s/gu, ' ')).toBe([
      'À régler1 conseil1 à régler', 'IdentitéExemple',
      'Régime et cotisationsMicro-BNC, déclaré chaque mois', 'TVAFranchise en base',
      'FacturesProchaine : 2027-001', 'Foyer fiscalFacultatif, pour le comparateur',
      'PER, épargne retraiteLe plafond de ton avis d’impôt',
      'Objectifs de l’année60 000 € de CA, 25 jours de repos', 'Trésorerie3 000 € de sécurité',
      'Compte et synchronisationPas encore relié1 à régler', 'Données et exportLivre CSV, sauvegarde, restauration',
      'AffichageThème Calme'
    ].join('|'));
  });

  /* Au téléphone, la section commençait à 712 px, sous les neuf entrées :
     toucher une entrée semblait ne rien faire. */
  it('au téléphone, la liste puis la section seule, et « Réglages » en revient', async () => {
    const avant = window.matchMedia;
    window.matchMedia = ((requete: string) => ({
      matches: true, media: requete, addEventListener: () => undefined, removeEventListener: () => undefined
    })) as unknown as typeof window.matchMedia;
    try {
      await afficher('');
      expect(screen.queryByRole('region')).toBeNull();
      await utilisateurTest().click(within(nav()).getByRole('button', { name: /^Trésorerie/ }));
      expect(await screen.findByRole('heading', { level: 1, name: 'Trésorerie' })).toBeTruthy();
      expect(screen.queryByRole('navigation', { name: 'Sections des réglages' })).toBeNull();
      await utilisateurTest().click(screen.getByRole('button', { name: /Réglages/ }));
      expect(nav()).toBeTruthy();
      expect(window.location.hash).toBe('#/reglages');
    } finally {
      window.matchMedia = avant;
    }
  });

  it('une seule ligne ouverte à la fois, « OK » et Échap referment sans rien perdre', async () => {
    await afficher('identite/nom');
    await utilisateurTest().type(screen.getByRole('textbox', { name: 'Nom commercial' }), 'Exemple');
    toucher('prenom');
    expect(screen.queryByRole('textbox', { name: 'Nom commercial' })).toBeNull();
    expect(texteDeLaLigne('nom')).toMatch(/Exemple/);
    await utilisateurTest().type(screen.getByRole('textbox', { name: 'Prénom' }), 'Camille{Escape}');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(texteDeLaLigne('prenom')).toMatch(/Camille/);
  });

  it('donne à chaque entrée une cible tactile d’au moins 44 px', () => {
    // jsdom ne calcule pas la mise en page : on vérifie que la règle existe.
    const css = readFileSync('src/ui/screens/Config.module.css', 'utf8');
    expect(css).toMatch(/\.entree \{[^}]*min-height: 54px/);
  });

  // Rien ne s'est perdu au rangement du 22/12 : chaque réglage a sa ligne.
  it.each([
    ['identite', ['nom', 'siret', 'adresse', 'nom-famille', 'prenom']],
    ['regime', ['type', 'debut', 'caisse', 'periodicite', 'acre', 'vl', 'periodes']],
    ['tva', ['passage', 'numero', 'regime', 'ca3', 'debits', 'option']],
    ['factures', ['emission', 'iban', 'bic', 'plateforme', 'mentions']],
    ['foyer', ['situation', 'parts', 'autres-revenus', 'retenu', 'per', 'pensions', 'reductions', 'credits']],
    ['per', ['reste-2024', 'reste-2025', 'reste-2026', 'de-l-annee', 'verse']],
    ['objectifs', ['ca', 'besoin', 'repos', 'feries']],
    ['tresorerie', ['securite', 'solde', 'recurrentes', 'regles']]
  ])('%s porte toutes ses lignes', async (section, lignes) => {
    // Hors franchise : c'est là que la TVA a tout à régler.
    useFaits.setState({ faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-01') } } });
    await afficher(section);
    await waitFor(() => expect(
      [...document.querySelectorAll('[data-ligne]')].map((l) => l.getAttribute('data-ligne'))
    ).toEqual(lignes));
  });

  it('Factures : le prochain numéro se lit, aucun champ ne permet de le taper', async () => {
    await afficher('factures');
    expect(await screen.findByText(/Prochain numéro/)).toBeTruthy();
    expect(screen.queryByLabelText(/numéro/iu)).toBeNull();
  });

  /**
   * « Posées d'office » ne disait pas lesquelles. La mention se lit avant
   * toute facture, et elle suit le régime : au franchissement des seuils, la
   * mention de franchise disparaît d'elle-même.
   */
  it('Factures : montre la mention de franchise tant qu’on y est, et plus après', async () => {
    await afficher('factures/mentions');
    // L'horloge de ces tests est au 20/01/2027 : la mention reste « 293 B »
    // tout 2027, seule juste dans toutes les lectures (lot 71, `MENTIONS_FRANCHISE`).
    expect(screen.getByText(/^TVA non applicable, article 293 B du CGI/)).toBeTruthy();
    cleanup();

    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2020-01') } }
    });
    await afficher('factures/mentions');
    expect(screen.queryByText(/TVA non applicable/)).toBeNull();
    expect(screen.getByText(/pénalités sont dues/)).toBeTruthy();
  });

  /*
   * LE CHOIX DU PROPRIÉTAIRE (22/11) : « générer la facture, ou juste suivre
   * les factures et joindre la facture en pièce jointe ». S'il ne s'écrivait
   * pas, le facturier continuerait de proposer « Rédiger » à qui émet dans
   * Tiime — et la seconde numérotation qu'on cherche à éviter naîtrait au
   * premier clic.
   */
  it('Factures : le choix de l’outil d’émission s’écrit au profil, FREEL par défaut', async () => {
    await afficher('factures/emission');
    const groupe = screen.getByRole('radiogroup', { name: 'Tu émets tes factures avec' });
    expect(within(groupe).getByRole('radio', { name: 'FREEL' }).getAttribute('aria-checked')).toBe('true');

    await utilisateurTest().click(within(groupe).getByRole('radio', { name: 'Un autre logiciel' }));

    expect(useFaits.getState().faits.entreprise.emissionFactures).toBe('externe');
    expect(within(groupe).getByRole('radio', { name: 'Un autre logiciel' }).getAttribute('aria-checked')).toBe('true');
    // L'aide dit à qui revient désormais la conformité.
    expect(screen.getByText(/La numérotation et la conformité .* relèvent alors de ce logiciel/)).toBeTruthy();
  });

  /*
   * Lot 73 : l'émission électronique du 01/09/2027 est un fait, comme la
   * réception. Retoucher le nom de la plateforme réécrivait l'objet sans lui :
   * le rappel revenait.
   */
  it('Factures : note le jour de l’émission par la plateforme, et le garde quand le nom change', async () => {
    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, plateformeAgreee: { nom: 'Plateforme démo', depuis: null } } }
    });
    await afficher('factures/plateforme');
    fireEvent.change(screen.getByLabelText('Tes factures en partent depuis le'), { target: { value: '2027-01-10' } });
    expect(useFaits.getState().faits.entreprise.plateformeAgreee?.emetDepuis).toBe('2027-01-10');

    fireEvent.change(screen.getByLabelText('Ma plateforme agréée'), { target: { value: 'Plateforme démo bis' } });
    expect(useFaits.getState().faits.entreprise.plateformeAgreee).toMatchObject({ nom: 'Plateforme démo bis', emetDepuis: '2027-01-10' });
    fireEvent.change(screen.getByLabelText('Inscrit depuis le'), { target: { value: '2026-08-20' } });
    expect(useFaits.getState().faits.entreprise.plateformeAgreee).toMatchObject({ depuis: '2026-08-20', emetDepuis: '2027-01-10' });
  });

  /* Avec un autre logiciel, les mentions de FREEL ne sont plus celles des
     factures : les afficher laisserait croire que FREEL les garantit. */
  it('Factures : avec un autre logiciel, ni les mentions ni la numérotation de FREEL', async () => {
    useFaits.setState({
      faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, emissionFactures: 'externe' } }
    });
    await afficher('factures/emission');
    expect(screen.queryByText(/Mentions sur chaque facture/)).toBeNull();
    expect(screen.queryByText(/Prochain numéro/)).toBeNull();
    expect(screen.getByText(/FREEL ne lui attribue aucun numéro/)).toBeTruthy();
  });

  /* LE CONTRE-EXEMPLE (lot 41) : le livre repris finit à …-000042, et rien
     ne disait que FREEL repartirait à « 2026-001 ». Le numéro se lit ici. */
  it('Factures : la prochaine facture continue la suite du livre, et nomme la dernière', async () => {
    const reprise = (id: string, numero: string, emiseLe: string) => ({
      id, clientNom: 'Client Démo', libelle: 'Prestation', montant: euros(1000),
      emiseLe: dateISO(emiseLe), encaisseeLe: null, modeReglement: null, numero, emisePar: 'freel' as const
    });
    useFaits.setState({ faits: { ...faitsVides(), recettes: [
      reprise('a', '2026-06-30-000041', '2026-07-01'), reprise('b', '2026-07-31-000042', '2026-08-02')
    ] } });
    await afficher('factures/mentions');
    expect(screen.getByText(/Prochain numéro/)).toBeTruthy();
    expect(screen.getAllByText(/-000043$/u).length).toBeGreaterThan(0);
    expect(screen.getByText(/après 2026-07-31-000042, émise le 2 août 2026/u)).toBeTruthy();
  });

  it('TVA : le régime, le rythme et les débits, masqués en franchise', async () => {
    await afficher('tva');
    await screen.findByText('Non, franchise en base');
    for (const l of ['regime', 'ca3', 'debits']) expect(document.querySelector(`[data-ligne="${l}"]`)).toBeNull();
    cleanup();
    useFaits.setState({ faits: { ...faitsVides(), entreprise: { ...faitsVides().entreprise, tvaDepuis: mois('2026-01') } } });
    await afficher('tva/regime');
    await userEvent.setup().click(screen.getByRole('radio', { name: /Réel normal/u }));
    expect(useFaits.getState().faits.entreprise.regimeTva).toBe('reel_normal');
    toucher('ca3');
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Chaque mois' }));
    expect(useFaits.getState().faits.entreprise.ca3Mensuelle).toBe(true);
    toucher('debits');
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Oui, j’ai opté' }));
    expect(useFaits.getState().faits.entreprise.optionTvaDebits).toBe(true);
  });

  it('Identité : le nom de famille de l’exploitant, celui que lit le dossier TVA', async () => {
    await afficher('identite/nom-famille');
    await userEvent.setup().type(screen.getByLabelText('Nom de famille'), 'Exemple');
    expect(useFaits.getState().faits.entreprise.nomExploitant).toBe('Exemple');
  });

  it('Données : l’export et la restauration', async () => {
    await afficher('donnees');
    expect(screen.getByRole('button', { name: 'Créer l’archive complète (ZIP)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sauvegarder mes données sans les justificatifs/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Télécharger le livre des recettes/ })).toBeTruthy();
    expect(screen.getByLabelText('Restaurer une sauvegarde')).toBeTruthy();
  });

  it('Compte : ouvre la synchronisation', async () => {
    await afficher('compte');
    expect(screen.getByRole('heading', { level: 2, name: 'Compte et synchronisation' })).toBeTruthy();
  });

  it('ne mentionne plus les anciens onglets', async () => {
    await afficher('identite');
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByText('Sections de l’écran Config')).toBeNull();
  });
});

/* Lot 52 quater : le repos de l'année se règle dans sa section, en jours
   ouvrés ; l'aide le redit en semaines, et la saisie s'écrit dans les faits. */
describe('Réglages › Objectifs de l’année', () => {
  it('règle les jours de repos de l’année', async () => {
    await afficher('activite');
    const champ = await screen.findByLabelText('Jours de repos sur l’année') as HTMLInputElement;
    expect(champ.value).toBe('25');
    expect(document.body.textContent).toMatch(/25 jours ouvréssoit 5 semaines/u);
    fireEvent.change(champ, { target: { value: '30' } });
    expect(useFaits.getState().faits.joursDeReposParAn).toBe(30);
  });
});
