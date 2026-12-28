/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { boutonDeLEtat, ouvrirLEtat, texteDeLEtat } from '../../test/unEtat';
import { dateISO, euros, mois, ratio } from '../../domain/types';
import { type Depense, type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { reglerLargeur } from '../../test/largeur';
import { Achats } from './Achats';

afterEach(cleanup);

// Le bureau : à la largeur de jsdom, la page montre la liste de la tablette.
beforeEach(() => { reglerLargeur(1440); });

function depense(m: Partial<Depense> = {}): Depense {
  return {
    id: 'd1', libelle: 'Abonnement', fournisseur: 'Fournisseur',
    provenance: 'france', montantTtc: euros(120), tauxTva: ratio(0.20),
    payeeLe: dateISO('2026-09-10'), justificatifId: null,
    rapprochement: 'en_attente', ...m
  };
}

/**
 * Sème le magasin sans passer par la persistance : les écrans se testent sur
 * des faits, pas sur un `localStorage` reconstitué.
 */
function semer(modifications: Partial<Faits> = {}): void {
  const base = faitsVides();
  useFaits.setState({
    faits: {
      ...base,
      entreprise: { ...base.entreprise, tvaDepuis: mois('2026-01') },
      ...modifications
    }
  });
}

beforeEach(() => semer());

// Les dépenses de test sont de septembre 2026 : l'écran s'ouvre sur le mois
// partagé par les écrans, pas sur « Tout ».
const MOIS_TEST = mois('2026-09');

function rendre(stockage = stockageMemoireJustificatifs()) {
  const rendu = render(<Achats stockage={stockage} mois={MOIS_TEST} />);
  return { ...rendu, stockage };
}

/** La ligne s'ouvre dessous ; le détail entier est derrière un bouton. */
async function ouvrirLeDetail(u: ReturnType<typeof userEvent.setup>, nom: RegExp): Promise<void> {
  await u.click(screen.getByRole('button', { name: nom }));
  await u.click(screen.getByRole('button', { name: 'Tout le détail' }));
  await screen.findByText('Fournisseur', { selector: 'dt' });
}

describe('ce que l’absence de pièce coûte', () => {
  // « Justificatif manquant » n'incite personne à chercher une facture ; un
  // montant, si. C'est toute la raison d'être de l'écran.
  it('chiffre la TVA non récupérable faute de pièce', () => {
    semer({ depenses: [depense()] });
    rendre();
    expect(texteDeLEtat('Il manque la pièce')).toMatch(/20,00.€ de TVA non récupérable sans elle/);
  });

  it('ne montre aucun avertissement quand toutes les pièces sont là', () => {
    semer({ depenses: [depense({ justificatifId: 'p1' })] });
    rendre();
    expect(screen.queryByText(/Il manque la pièce/)).toBeNull();
  });

  it('marque chaque ligne sans pièce, et dit pourquoi la TVA manque', () => {
    semer({ depenses: [depense()] });
    rendre();
    expect(screen.getByLabelText('Joindre la pièce, Fournisseur')).toBeTruthy();
    expect(screen.getByText(/20,00.€ avec la pièce/)).toBeTruthy();
  });
});

describe('dépôt d’une pièce', () => {
  it('conserve le fichier, le rattache, et la TVA devient récupérable', async () => {
    semer({ depenses: [depense()] });
    const { stockage } = rendre();
    const utilisateur = userEvent.setup();

    await ouvrirLeDetail(utilisateur, /Abonnement/);
    const champ = await screen.findByLabelText(/Déposer une pièce/i);
    await utilisateur.upload(
      champ,
      new File(['contenu de la facture'], 'facture.pdf', { type: 'application/pdf' })
    );

    // La pièce est réellement conservée, pas seulement annoncée.
    await waitFor(() => expect(stockage.contenu.size).toBe(1));
    const depenseFinale = useFaits.getState().faits.depenses[0];
    expect(depenseFinale?.justificatifId).not.toBeNull();
    await screen.findByText(/Pièce conservée : facture\.pdf/);
  });

  /**
   * Détacher fait perdre la TVA récupérable, et le fichier ne se rattache
   * qu'en le redéposant : un clic suffisait.
   */
  it('ne détache la pièce qu’après avoir dit la TVA qui part', async () => {
    semer({ depenses: [depense({ justificatifId: 'j1' })] });
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: /^Détacher/ }));

    expect(useFaits.getState().faits.depenses[0]?.justificatifId).toBe('j1');
    const confirmation = screen.getByRole('group', { name: /ne sera plus rattachée/ });
    expect(confirmation.textContent).toMatch(/20,00.*de TVA ne seront plus récupérables/su);
    await utilisateur.click(screen.getByRole('button', { name: 'Détacher la pièce' }));
    expect(useFaits.getState().faits.depenses[0]?.justificatifId).toBeNull();
  });

  // Un fichier refusé ne doit surtout pas rendre la TVA récupérable : c'est
  // exactement le `piece: true` sans fichier de l'ancienne version.
  it('refuse un format non accepté sans rien rattacher, et dit pourquoi', async () => {
    semer({ depenses: [depense()] });
    const { stockage } = rendre();
    // `applyAccept: false` reproduit ce que fait un utilisateur réel : le
    // filtre `accept` du sélecteur de fichiers se contourne d'un clic sur
    // « tous les fichiers ». Le contrôle qui compte est celui du domaine, pas
    // celui du sélecteur.
    const utilisateur = userEvent.setup({ applyAccept: false });

    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.upload(
      await screen.findByLabelText(/Déposer une pièce/i),
      new File(['<html>'], 'page.html', { type: 'text/html' })
    );

    await screen.findByText(/Format non accepté/);
    expect(stockage.contenu.size).toBe(0);
    expect(useFaits.getState().faits.depenses[0]?.justificatifId).toBeNull();
  });

  // C'est ce contrôle qui donne sa valeur à l'empreinte : la stocker sans
  // jamais la recalculer n'apporterait rien.
  it('sait dire qu’une pièce conservée est intacte', async () => {
    semer({ depenses: [depense()] });
    rendre();
    const utilisateur = userEvent.setup();

    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.upload(
      await screen.findByLabelText(/Déposer une pièce/i),
      new File(['abc'], 'facture.pdf', { type: 'application/pdf' })
    );
    await screen.findByText(/Pièce conservée : facture\.pdf/);

    await utilisateur.click(screen.getByRole('button', { name: /Vérifier l’intégrité/ }));
    await screen.findByText(/intacte depuis son dépôt/);
  });

  it('détecte une pièce altérée après son dépôt', async () => {
    semer({ depenses: [depense()] });
    const { stockage } = rendre();
    const utilisateur = userEvent.setup();

    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.upload(
      await screen.findByLabelText(/Déposer une pièce/i),
      new File(['abc'], 'facture.pdf', { type: 'application/pdf' })
    );
    await waitFor(() => expect(stockage.contenu.size).toBe(1));

    // Substitution du contenu sous le même identifiant.
    const [id, piece] = [...stockage.contenu.entries()][0] as [string, never];
    stockage.contenu.set(id, { ...(piece as object), contenu: new Blob(['falsifié']) } as never);

    await utilisateur.click(screen.getByRole('button', { name: /Vérifier l’intégrité/ }));
    await screen.findByText(/a été modifiée/);
  });
});

describe('franchise en base', () => {
  // L'ancienne application affichait « TVA déductible 760 € » à un utilisateur
  // en franchise, qui n'a droit à rien.
  it('n’annonce aucune TVA récupérable, ni aucune perte', () => {
    semer({
      entreprise: { ...faitsVides().entreprise, tvaDepuis: null },
      depenses: [depense({ justificatifId: 'p1' })]
    });
    rendre();
    expect(screen.queryByText('TVA récupérée')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'TVA' })).toBeNull();
    expect(screen.queryByText(/Il manque la pièce/)).toBeNull();
  });

  /**
   * F8, tranché le 6/12 (« comme l'audit ») : en franchise, l'écran ne parle
   * plus de TVA. « Une dépense sans pièce ne récupère pas sa TVA » était faux
   * pour qui n'en récupère aucune.
   */
  it('dit ce que les frais sont au micro, et retire tuile et colonne de TVA', () => {
    semer({
      entreprise: { ...faitsVides().entreprise, tvaDepuis: null },
      depenses: [depense({ justificatifId: null })]
    });
    rendre();
    expect(screen.getByText(/Au micro, tes frais ne se déduisent pas/)).toBeTruthy();
    expect(screen.queryByText(/ne récupère pas sa TVA/)).toBeNull();
    expect(screen.queryByText('TVA récupérée')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'TVA' })).toBeNull();
    // Une pièce manque : la tuile le dit ; le bandeau de TVA perdue ne compte
    // que la TVA qu'une pièce aurait rendue récupérable — aucune en franchise.
    expect(document.body.textContent).not.toContain('TVA non récupérable');
  });

  it('assujetti, garde le sous-titre, la tuile et la colonne de TVA', () => {
    semer({ depenses: [depense({ justificatifId: 'p1' })] });
    rendre();
    expect(screen.getByText(/ne récupère pas sa TVA/)).toBeTruthy();
    expect(screen.getByText('TVA récupérée')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'TVA' })).toBeTruthy();
  });
});

describe('achats hors de France', () => {
  it('annonce la TVA à autoliquider', () => {
    // En franchise seulement : un assujetti déduit la TVA qu'il autoliquide.
    // Ce test passait autrefois sur le libellé de la tuile « À autoliquider »,
    // affiché en permanence — sans jamais vérifier le bandeau.
    semer({
      entreprise: { ...faitsVides().entreprise, tvaDepuis: null },
      depenses: [depense({ provenance: 'ue', montantTtc: euros(120), tauxTva: ratio(0.2) })]
    });
    rendre();
    // Le bandeau seul : en franchise, la colonne « dont TVA » n'existe plus
    // (F8) ; le détail de la dépense redit ce qu'il faut autoliquider.
    expect(screen.getByText(/de TVA à autoliquider/i)).toBeTruthy();
  });
});

describe('rapprochement bancaire', () => {
  it('n’offre aucun réglage tant qu’aucun relevé n’est disponible', async () => {
    semer({ depenses: [depense()], mouvementsBancaires: [] });
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);

    expect(screen.getAllByText(/Aucun relevé bancaire/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Rapprochée' })).toBeNull();
  });

  it('devient corrigeable dès qu’un relevé est disponible', async () => {
    semer({
      depenses: [depense()],
      mouvementsBancaires: [{
        id: 'mvt-1', date: dateISO('2026-09-10'), libelle: 'PRLV',
        montant: euros(-999), rapprocheAvec: null, sansContrepartie: null, ignoree: false
      }]
    });
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);

    await utilisateur.click(screen.getByRole('button', { name: 'Rapprochée' }));
    expect(useFaits.getState().faits.depenses[0]?.rapprochement).toBe('rapproche');
  });
});

describe('saisie', () => {
  // Le taux est saisi, jamais supposé : l'ancienne version appliquait 20 % par
  // défaut, y compris sur des dépenses qui n'en portaient pas.
  it('enregistre une dépense sans pièce, et enchaîne sur le dépôt', async () => {
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter un achat' }));
    await utilisateur.type(await screen.findByLabelText('Libellé'), 'Train Paris-Lyon');
    await utilisateur.type(screen.getByLabelText('Montant TTC (€)'), '88');
    await utilisateur.clear(screen.getByLabelText('Taux de TVA (%)'));
    await utilisateur.type(screen.getByLabelText('Taux de TVA (%)'), '10');
    await utilisateur.click(screen.getByRole('button', { name: /Ajouter, puis déposer la pièce/ }));

    const enregistree = useFaits.getState().faits.depenses[0];
    expect(enregistree?.libelle).toBe('Train Paris-Lyon');
    expect(enregistree?.montantTtc).toBe(88);
    expect(enregistree?.tauxTva).toBeCloseTo(0.10, 10);
    // Une dépense naît sans pièce, et l'écran le dit tout de suite.
    expect(enregistree?.justificatifId).toBeNull();
    expect(await screen.findByLabelText(/Déposer une pièce/i)).toBeTruthy();
  });

  it('refuse un montant nul plutôt que d’enregistrer une ligne vide', async () => {
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter un achat' }));
    await utilisateur.type(screen.getByLabelText('Libellé'), 'Vide');
    await utilisateur.type(screen.getByLabelText('Montant TTC (€)'), '0');
    await utilisateur.click(screen.getByRole('button', { name: /Ajouter, puis déposer la pièce/ }));

    expect(screen.getByRole('alert').textContent).toMatch(/supérieur à zéro/);
    expect(useFaits.getState().faits.depenses).toHaveLength(0);
  });

  // Fabriquer une date plausible rattacherait la dépense à un exercice et à un
  // régime de TVA choisis au hasard.
  it('accepte une dépense sans date, et la signale', async () => {
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter un achat' }));
    await utilisateur.type(screen.getByLabelText('Libellé'), 'Sans date');
    await utilisateur.type(screen.getByLabelText('Montant TTC (€)'), '40');
    await utilisateur.click(screen.getByRole('button', { name: /Ajouter, puis déposer la pièce/ }));

    expect(useFaits.getState().faits.depenses[0]?.payeeLe).toBeNull();
    // Une dépense sans date n'appartient à aucun mois : on la retrouve dans
    // « Tout », et son panneau s'ouvre quand même à la création.
    await utilisateur.click(screen.getByRole('button', { name: 'Tout' }));
    expect(within(screen.getByRole('table')).getByText('Date à saisir')).toBeTruthy();
  });
});

describe('liste vide', () => {
  it('dit ce qui manque au lieu d’afficher un tableau vide', () => {
    rendre();
    expect(screen.getByText(/Aucun achat noté/)).toBeTruthy();
  });
});

/**
 * La barre de période.
 *
 * Le mois, le trimestre et l'année ne sont pas des commodités de tri : ce sont
 * les mailles dans lesquelles on déclare. « Tout » a une fonction précise —
 * une dépense sans date de paiement n'appartient à aucune période bornée, et
 * c'est là qu'on la retrouve pour la corriger.
 */
describe('période d’observation', () => {
  it('propose les quatre mailles', () => {
    semer();
    render(<Achats />);
    ['Mois', 'Trimestre', 'Année', 'Tout'].forEach((m) => {
      expect(screen.getByRole('button', { name: m })).toBeTruthy();
    });
  });

  // Naviguer dans un ensemble qui contient déjà tout ne mène nulle part : une
  // flèche inerte apprendrait que les flèches ne servent parfois à rien.
  it('n’offre pas de navigation sur « Tout »', async () => {
    semer();
    render(<Achats />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tout' }));
    expect(screen.queryByRole('button', { name: 'Période précédente' })).toBeNull();
  });

  /**
   * UNE SEULE COMMANDE DE PÉRIODE, DANS L'ÉCRAN (lot 51, décision 2).
   *
   * La barre du haut portait le mois, et la barre de période se taisait pour
   * ne pas montrer deux « ‹ juin 2026 › » qui pouvaient se contredire. La
   * barre du haut n'en porte plus : sans ses flèches, l'écran Achats n'aurait
   * plus eu AUCUN moyen de changer de mois.
   *
   * Et ses flèches déplacent LE mois de l'application, pas un décalage à elle :
   * un mois choisi ici doit être celui qu'on retrouve en passant au Pilote.
   */
  it('porte la navigation, et elle déplace le mois de toute l’application', async () => {
    semer();
    const onMois = vi.fn();
    render(<Achats mois={mois('2026-06')} onMois={onMois} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mois' }));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Période précédente' }));
    expect(onMois).toHaveBeenLastCalledWith('2026-05');
  });

  /**
   * Un pas de flèche vaut une maille : un mois de recul en « Trimestre »
   * tomberait deux fois sur trois dans le même trimestre — une flèche qui ne
   * fait rien.
   */
  it('recule d’un trimestre entier en maille « Trimestre », d’un an en « Année »', async () => {
    semer();
    const onMois = vi.fn();
    render(<Achats mois={mois('2026-06')} onMois={onMois} />);
    const utilisateur = userEvent.setup();
    await utilisateur.click(screen.getByRole('button', { name: 'Trimestre' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Période précédente' }));
    expect(onMois).toHaveBeenLastCalledWith('2026-03');
    await utilisateur.click(screen.getByRole('button', { name: 'Année' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Période suivante' }));
    expect(onMois).toHaveBeenLastCalledWith('2027-06');
  });
});

/**
 * CORRIGER SANS TOUT PERDRE.
 *
 * `modifierDepense` existait dans le magasin, aucun écran ne l'appelait : la
 * seule façon de rattraper une faute de saisie était de supprimer puis
 * ressaisir — ce qui détachait le justificatif déposé et remettait le
 * rapprochement à zéro. Autrement dit, corriger un libellé coûtait la pièce
 * justificative, qui est la seule chose ayant valeur probante.
 */
describe('corriger une dépense', () => {
  it('modifie la ligne sans en créer une seconde', async () => {
    semer({ depenses: [depense({ libelle: 'Abonnment' })] });
    rendre();
    const utilisateur = userEvent.setup();

    await ouvrirLeDetail(utilisateur, /Abonnment/);
    await utilisateur.click(screen.getByRole('button', { name: 'Corriger cette dépense' }));

    const champ = screen.getByLabelText('Libellé');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, 'Abonnement');
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer la correction' }));

    const depenses = useFaits.getState().faits.depenses;
    expect(depenses).toHaveLength(1);
    expect(depenses[0]?.libelle).toBe('Abonnement');
  });

  it('garde le justificatif attaché et l’état de rapprochement', async () => {
    semer({
      depenses: [depense({ justificatifId: 'j1', rapprochement: 'rapproche' })]
    });
    rendre();
    const utilisateur = userEvent.setup();

    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: 'Corriger cette dépense' }));
    const champ = screen.getByLabelText('Libellé');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, 'Autre libellé');
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer la correction' }));

    const d = useFaits.getState().faits.depenses[0];
    expect(d?.justificatifId).toBe('j1');
    expect(d?.rapprochement).toBe('rapproche');
  });

  it('ouvre le formulaire déjà rempli, plutôt que vierge', async () => {
    semer({ depenses: [depense({ libelle: 'Abonnement', montantTtc: euros(120) })] });
    rendre();
    const utilisateur = userEvent.setup();

    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: 'Corriger cette dépense' }));

    expect(screen.getByLabelText<HTMLInputElement>('Libellé').value).toBe('Abonnement');
    expect(screen.getByLabelText<HTMLInputElement>('Montant TTC (€)').value).toBe('120');
    expect(screen.getByLabelText<HTMLInputElement>('Taux de TVA (%)').value).toBe('20');
  });
});

/**
 * SUPPRIMER UNE DÉPENSE SE CONFIRME, ET DÉFAIT SON RAPPROCHEMENT.
 *
 * Un clic la retirait, et le mouvement du relevé qui lui était rapproché
 * restait « Rapprochée » à une écriture disparue : il sortait de la file à
 * traiter sans contrepartie au registre.
 */
describe('supprimer une dépense', () => {
  const rapprochee = () => ({
    depenses: [depense({ justificatifId: 'j1', rapprochement: 'rapproche' })],
    mouvementsBancaires: [{
      id: 'm1', date: dateISO('2026-09-10'), libelle: 'PRLV FOURNISSEUR', montant: euros(-120),
      rapprocheAvec: 'd1', sansContrepartie: null, ignoree: false
    }]
  });

  it('dit ce qui part et ce qui reste, et ne supprime qu’à la confirmation', async () => {
    semer(rapprochee());
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer cette dépense' }));

    expect(useFaits.getState().faits.depenses).toHaveLength(1);
    const confirmation = screen.getByRole('group', { name: /quitte le registre/ });
    expect(confirmation.textContent).toMatch(/120.*chez Fournisseur.*10 sept/su);
    expect(confirmation.textContent).toMatch(/opération du relevé qui lui était rapprochée revient à traiter/);
    expect(confirmation.textContent).toMatch(/pièce n’est pas effacée/);

    await utilisateur.click(within(confirmation).getByRole('button', { name: 'Supprimer la dépense' }));
    expect(useFaits.getState().faits.depenses).toHaveLength(0);
  });

  it('remet à traiter le mouvement qui lui était rapproché', async () => {
    semer(rapprochee());
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer cette dépense' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer la dépense' }));

    expect(useFaits.getState().faits.mouvementsBancaires[0]?.rapprocheAvec).toBeNull();
  });

  // En franchise, il n'y a pas de TVA déductible à perdre : la phrase ne
  // l'invente pas.
  it('ne parle de TVA déductible que s’il y en a', async () => {
    semer({ ...rapprochee(), entreprise: { ...faitsVides().entreprise, tvaDepuis: null } });
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer cette dépense' }));
    expect(screen.getByRole('group', { name: /quitte le registre/ }).textContent).not.toMatch(/TVA déductible/);
  });

  it('dit que la TVA déductible part avec la dépense, chez un redevable', async () => {
    semer(rapprochee());
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer cette dépense' }));
    expect(screen.getByRole('group', { name: /quitte le registre/ }).textContent).toMatch(/et sa TVA déductible avec elle/);
  });

  it('« Garder » ne supprime rien', async () => {
    semer(rapprochee());
    rendre();
    const utilisateur = userEvent.setup();
    await ouvrirLeDetail(utilisateur, /Abonnement/);
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer cette dépense' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Garder' }));

    expect(useFaits.getState().faits.depenses).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Supprimer cette dépense' })).toBeTruthy();
  });
});

/* ─────────────────────────────────────────────────────────────────────────
   Le mois partagé ancre la période de l'écran
   ───────────────────────────────────────────────────────────────────────── */

/**
 * LE MOIS ANCRE, IL NE FILTRE PAS.
 *
 * Avec l'ancre d'année, choisir « mars » ailleurs laissait Achats sur
 * décembre. Le mois choisi est LE mois de l'application.
 */
describe('le mois choisi ancre la période', () => {
  /* Sur le mois, la page s'ouvrait vide en décembre pendant qu'une pièce
     manquait depuis octobre (planche validée le 22/12). */
  it('ouvre sur l’année du mois choisi', () => {
    semer();
    render(<Achats mois={mois('2025-03')} />);
    expect(screen.getByRole('status').textContent).toBe('2025');
    expect(screen.getByRole('button', { name: 'Année' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('retombe sur l’année courante quand l’écran est monté seul', () => {
    semer();
    render(<Achats />);
    expect(screen.getByRole('status').textContent).toBe(String(new Date().getFullYear()));
  });

  /** Le mois partagé, déplacé sur un autre écran, déplace la période d'ici. */
  it('suit le mois partagé quand il change', async () => {
    semer();
    const rendu = render(<Achats mois={mois('2025-03')} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mois' }));
    rendu.rerender(<Achats mois={mois('2025-02')} />);
    expect(screen.getByRole('status').textContent).toMatch(/février 2025/i);
  });

  it('ne montre que les dépenses du mois choisi', async () => {
    semer({ depenses: [
      depense({ id: 'a', libelle: 'Ce mois', payeeLe: dateISO('2026-09-10') }),
      depense({ id: 'b', libelle: 'Autre mois', payeeLe: dateISO('2026-08-10') })
    ] });
    rendre();
    expect(screen.getByText('Autre mois')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mois' }));
    expect(screen.getByText('Ce mois')).toBeTruthy();
    expect(screen.queryByText('Autre mois')).toBeNull();
  });
});

/* ─────────────────────────────────────────────────────────────────────────
   Tuiles, rapprochement, registre
   ───────────────────────────────────────────────────────────────────────── */

const mouvement = (m: Partial<Faits['mouvementsBancaires'][number]> = {}) => ({
  id: 'm1', date: dateISO('2026-09-12'), libelle: 'PRLV GITHUB INC', montant: euros(-24),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...m
});

/** Chaque achat est dans un groupe, et un seul : l'ancien écran disait la même pièce quatre fois. */
describe('chiffres et groupes', () => {
  const sansPiece = () => screen.getByText('Sans pièce').parentElement?.textContent;

  it('compte les pièces manquantes, et dit quand tout est justifié', () => {
    semer({ depenses: [depense({ id: 'a' }), depense({ id: 'b' }), depense({ id: 'c', justificatifId: 'p' })] });
    rendre();
    expect(sansPiece()).toBe('Sans pièce2sur 3 achats');
    expect(within(ouvrirLEtat('Il manque la pièce')).getAllByLabelText(/^Joindre la pièce/)).toHaveLength(2);
    cleanup();
    semer({ depenses: [depense({ justificatifId: 'p1' })] });
    rendre();
    expect(sansPiece()).toBe('Sans pièce0tout est justifié');
    expect(boutonDeLEtat('C’est en ordre')).toBeTruthy();
  });

  it('un achat avec sa pièce, absent du relevé, est à vérifier et pas en ordre', () => {
    semer({ depenses: [depense({ justificatifId: 'p1' })], mouvementsBancaires: [mouvement()] });
    rendre();
    expect(boutonDeLEtat('À vérifier')).toBeTruthy();
    expect(boutonDeLEtat('C’est en ordre')).toBeNull();
  });

  // Hors de « Tout », un achat sans date disparaissait : ni compté, ni signalé sur la ligne.
  it('un achat sans date se voit dans toutes les périodes', async () => {
    semer({ depenses: [depense({ payeeLe: null })] });
    rendre();
    const g = ouvrirLEtat('Sans date de paiement');
    await userEvent.setup().click(within(g).getByRole('button', { name: 'Saisir la date' }));
    expect(screen.getByLabelText('Payée le')).toBeTruthy();
  });

  it('les paiements pas encore notés vont du plus récent au plus ancien', () => {
    semer({ mouvementsBancaires: [mouvement({ id: 'm1', date: dateISO('2026-03-02'), libelle: 'CB BISTROT ANCIEN' }), mouvement({ id: 'm2', date: dateISO('2026-05-02'), libelle: 'CB BISTROT RECENT' })] });
    rendre();
    const texte = ouvrirLEtat('Pas encore notés').textContent!;
    expect(texte.indexOf('RECENT')).toBeGreaterThan(-1);
    expect(texte.indexOf('RECENT')).toBeLessThan(texte.indexOf('ANCIEN'));
  });

  it('quitter un état garde son montant à l’écran', async () => {
    semer({ depenses: [depense({ id: 'a' }), depense({ id: 'b', justificatifId: 'p' })] });
    rendre();
    expect(screen.getByLabelText('Joindre la pièce, Fournisseur')).toBeTruthy();
    await userEvent.setup().click(boutonDeLEtat('C’est en ordre')!);
    expect(screen.queryByLabelText('Joindre la pièce, Fournisseur')).toBeNull();
    expect(boutonDeLEtat('Il manque la pièce')!.textContent).toMatch(/120,00.€ TTC/);
  });

  it('toucher une catégorie montre ses achats et ses mois ; les chiffres du haut gardent le tout', async () => {
    semer({ depenses: [
      depense({ id: 'a', categorie: 'Matériel', montantTtc: euros(900) }),
      depense({ id: 'b', categorie: 'Logiciels', montantTtc: euros(100) }),
      depense({ id: 'c', fournisseur: 'Vente Démo', libelle: '', montantTtc: euros(50) })
    ] });
    rendre();
    const u = userEvent.setup();
    const barres = await screen.findByRole('region', { name: 'Par catégorie' });
    expect(within(barres).getAllByRole('button').map((x) => x.textContent))
      .toEqual([expect.stringMatching(/^Matériel900.*86/), expect.stringMatching(/^Logiciels100.*10/), expect.stringMatching(/^À classer50.*5/)]);
    await u.click(within(barres).getByRole('button', { name: /^À classer/ }));
    expect(screen.getByText('TTC, 3 achats')).toBeTruthy();
    expect(within(screen.getByRole('table')).getAllByRole('combobox')).toHaveLength(1);
    expect(screen.getByText('rien ne dit ce que c’est')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Mois par mois' })).getByText(/^Septembre 2026/).textContent).toMatch(/: 50/);
    // Un second toucher rend tout.
    await u.click(within(barres).getByRole('button', { name: /^À classer/ }));
    expect(within(screen.getByRole('table')).getAllByRole('combobox')).toHaveLength(3);
  });

  it('changer la catégorie d’un achat reclasse ceux du même marchand jamais classés, et le dit', async () => {
    semer({ depenses: [
      depense({ id: 'a', fournisseur: 'Table Démo', libelle: '', payeeLe: dateISO('2026-09-10') }),
      depense({ id: 'b', fournisseur: 'Table Démo', libelle: '', montantTtc: euros(40), payeeLe: dateISO('2026-04-02') })
    ] });
    rendre();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Par catégorie' }));
    await u.selectOptions(screen.getAllByRole('combobox', { name: 'Catégorie, Table Démo' })[0]!, 'Restaurant');
    expect(screen.getAllByRole('combobox', { name: 'Catégorie, Table Démo' }).map((x) => (x as HTMLSelectElement).value)).toEqual(['Repas', 'Repas']);
    expect(screen.getByText('classé par toi')).toBeTruthy();
    expect(screen.getByText('comme ton achat du 10 sept.')).toBeTruthy();
    // Devinée, elle ne s'écrit pas : une supposition n'est pas une réponse.
    expect(useFaits.getState().faits.depenses.map((d) => d.categorie ?? null)).toEqual(['Repas', null]);
  });

  it('« SNCF » jamais classé : la page demande si c’est un billet avant de promettre sa TVA', async () => {
    semer({ depenses: [depense({ fournisseur: 'SNCF', libelle: 'Aller Lyon', justificatifId: 'p' })] });
    rendre();
    expect(boutonDeLEtat('À vérifier')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Oui, un billet' }));
    expect(useFaits.getState().faits.depenses[0]?.categorie).toBe('Billet de transport');
    expect(boutonDeLEtat('C’est en ordre')).toBeTruthy();
  });

  it('joint la pièce depuis la ligne, et dit le refus sur place', async () => {
    semer({ depenses: [depense()] });
    const { stockage } = rendre();
    const u = userEvent.setup({ applyAccept: false });
    await u.upload(screen.getByLabelText('Joindre la pièce, Fournisseur'), new File(['x'], 'p.html', { type: 'text/html' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Format non accepté/);
    await u.upload(screen.getByLabelText('Joindre la pièce, Fournisseur'), new File(['x'], 'p.pdf', { type: 'application/pdf' }));
    await waitFor(() => expect(stockage.contenu.size).toBe(1));
    await screen.findByRole('tabpanel', { name: 'C’est en ordre' });
  });
});

describe('rapprochement bancaire', () => {
  // Sans ce bloc, une opération du compte sans dépense restait invisible
  // dans l'écran des achats : la dépense oubliée n'était jamais saisie.
  it('crée la dépense depuis l’opération, pré-remplie, et la relie', async () => {
    semer({ mouvementsBancaires: [mouvement()] });
    window.location.hash = '#/achats';
    rendre();
    const utilisateur = userEvent.setup();

    await utilisateur.click(screen.getByRole('link', { name: 'Un achat, avec sa pièce' }));
    await waitFor(() => screen.getByLabelText('Fournisseur'));
    expect(screen.getByLabelText<HTMLInputElement>('Fournisseur').value).toBe('Github');
    expect(screen.getByLabelText<HTMLInputElement>('Montant TTC (€)').value).toBe('24');
    expect(screen.getByLabelText<HTMLInputElement>('Payée le').value).toBe('2026-09-12');

    await utilisateur.click(screen.getByRole('button', { name: /Créer et relier/ }));
    const faits = useFaits.getState().faits;
    expect(faits.depenses).toHaveLength(1);
    expect(faits.mouvementsBancaires[0]?.rapprocheAvec).toBe(faits.depenses[0]?.id);
    // Le détail s'ouvre, pas le formulaire une seconde fois.
    await screen.findByLabelText(/Déposer une pièce/);
    expect(screen.queryByRole('button', { name: /Créer et relier/ })).toBeNull();
    window.location.hash = '';
  });

  // L'adresse restait sur l'opération : le même lien, recliqué, ne changeait rien.
  it('fermer la saisie sans enregistrer permet de la rouvrir', async () => {
    semer({ mouvementsBancaires: [mouvement()] });
    window.location.hash = '#/achats/depense:m1';
    rendre();
    const u = userEvent.setup();
    await u.keyboard('{Escape}');
    expect(window.location.hash).toBe('#/achats');
    await waitFor(() => expect(screen.queryByLabelText('Fournisseur')).toBeNull());
    await u.click(screen.getByRole('link', { name: 'Un achat, avec sa pièce' }));
    await waitFor(() => screen.getByLabelText('Fournisseur'));
    window.location.hash = '';
  });

  /* Demandé le 14/12 : une sortie inconnue du relevé (un restaurant) ne
     pouvait devenir une dépense — pièce et TVA comprises — que d'ici. Le
     relevé y mène désormais, l'opération désignée par l'adresse. */
  it('ouvre la saisie préremplie et reliée depuis l’adresse du relevé', async () => {
    semer({ mouvementsBancaires: [mouvement()] });
    window.location.hash = '#/achats/depense:m1';
    rendre();
    expect(screen.getByLabelText<HTMLInputElement>('Montant TTC (€)').value).toBe('24');
    await userEvent.setup().click(screen.getByRole('button', { name: /Créer et relier/ }));
    const faits = useFaits.getState().faits;
    expect(faits.mouvementsBancaires[0]?.rapprocheAvec).toBe(faits.depenses[0]?.id);
    window.location.hash = '';
  });

  it('relie une dépense saisie à l’opération qui lui correspond', async () => {
    semer({
      depenses: [depense({ montantTtc: euros(24), payeeLe: dateISO('2026-09-12') })],
      mouvementsBancaires: [mouvement()]
    });
    rendre();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Oui, le relier' }));
    const faits = useFaits.getState().faits;
    expect(faits.mouvementsBancaires[0]?.rapprocheAvec).toBe('d1');
    expect(faits.depenses[0]?.rapprochement).toBe('rapproche');
  });

  it('renvoie à la Trésorerie les lignes qui ne sont pas des achats, sans les taire', async () => {
    semer({
      recettes: [{
        id: 'r1', clientNom: 'Client Fictif', libelle: 'Prestation', montant: euros(4160),
        emiseLe: dateISO('2026-08-20'), encaisseeLe: null, modeReglement: null, numero: 'F-023'
      }],
      mouvementsBancaires: [mouvement({ montant: euros(4160), libelle: 'VIR SEPA CLIENT' })]
    });
    rendre();
    // « Oui, l'encaisser » s'y donne : une seule page tranche une ligne du relevé.
    expect(screen.getByText(/1 autre ligne du relevé attend ta réponse/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Répondre dans Trésorerie/ }).getAttribute('href')).toBe('#/tresorerie/releve');
    expect(screen.queryByText(/Pas encore notés/)).toBeNull();
  });

  it('range une dépense « hors compte » : elle n’attend plus d’opération', async () => {
    semer({ depenses: [depense()], mouvementsBancaires: [mouvement({ montant: euros(-5) })] });
    rendre();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Hors compte' }));
    expect(useFaits.getState().faits.depenses[0]?.rapprochement).toBe('sans_banque');
  });

  it('n’apparaît pas sans relevé importé', () => {
    semer({ depenses: [depense()] });
    rendre();
    expect(screen.queryByText(/Pas encore notés/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hors compte' })).toBeNull();
  });
});

describe('registre en tableau', () => {
  it('marque les dépenses récurrentes d’un « ↻ » nommé', () => {
    semer({ depenses: [
      depense({ id: 'a', payeeLe: dateISO('2026-09-03') }),
      depense({ id: 'b', payeeLe: dateISO('2026-08-03') })
    ] });
    rendre();
    expect(screen.getAllByRole('img', { name: 'récurrente' })).toHaveLength(2);
    expect(screen.getByText('Ce qui revient', { selector: 'dt' }).parentElement?.textContent).toMatch(/^Ce qui revient240.€/);
  });

  // Vers Obligations, où vit le dossier de TVA depuis le lot 51 — et par la
  // nouvelle adresse, pas par une redirection.
  it('pointe le suivi de TVA vers #/obligations/tva', () => {
    semer({ depenses: [depense()] });
    rendre();
    expect(screen.getByRole('link', { name: 'Ta TVA' }).getAttribute('href'))
      .toBe('#/obligations/tva');
  });

  /* À 1 024 px, rail compris, la colonne « Achat » du tableau tombait à 28 px :
     une lettre par ligne. */
  it.each([[1024, 0], [1150, 1]])('à %i px, %i tableau', (largeur, tableaux) => {
    reglerLargeur(largeur);
    semer({ depenses: [depense()] });
    rendre();
    expect(screen.queryAllByRole('table')).toHaveLength(tableaux);
    expect(tableaux === 1 ? screen.getByLabelText('Joindre la pièce, Fournisseur') : screen.getByText('pièce à joindre')).toBeTruthy();
  });

  it('ouvre la dépense au clic sur sa ligne', async () => {
    semer({ depenses: [depense()] });
    rendre();
    const u = userEvent.setup();
    await u.click(screen.getByText('Abonnement'));
    const ligne = screen.getByRole('button', { name: /Abonnement/ });
    expect(ligne.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Pays du fournisseur')).toBeTruthy();
    await u.click(ligne);
    expect(screen.queryByText('Pays du fournisseur')).toBeNull();
  });
});

/** Lot 84 : « Repas pro, photo du ticket » et la case qui pose une règle, depuis le relevé. */
describe('un achat né d’une ligne du relevé', () => {
  const ligne = (libelle: string, montant: number): Faits['mouvementsBancaires'][number] => ({
    id: 'mv-1', date: dateISO('2026-07-19'), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false
  });
  const ouvrir = (hash: string, m: Faits['mouvementsBancaires'][number]): ReturnType<typeof userEvent.setup> => {
    useFaits.setState({ faits: { ...faitsVides(), mouvementsBancaires: [m] } });
    window.location.hash = hash;
    render(<Achats />);
    return userEvent.setup();
  };
  afterEach(() => { window.location.hash = ''; });

  it('le repas s’ouvre en « Repas », sans taux supposé, et ne propose pas de règle', async () => {
    const u = ouvrir('#/achats/repas:mv-1', ligne('CB BISTROT DEMO', -46.8));
    expect((screen.getByLabelText('Catégorie') as HTMLSelectElement).value).toBe('Repas');
    const tva = screen.getByLabelText('TVA du ticket (€)') as HTMLInputElement;
    expect(tva.value).toBe('');
    expect(screen.queryByLabelText('Taux de TVA (%)')).toBeNull();
    expect(screen.queryByLabelText(/la prochaine fois, le classer seul/)).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Créer et relier à l’opération' }));
    expect(screen.getByRole('alert').textContent).toMatch(/imprimée sur le ticket/);
    expect(useFaits.getState().faits.depenses).toHaveLength(0);
    await u.type(tva, '4,80');
    await u.click(screen.getByRole('button', { name: 'Créer et relier à l’opération' }));
    const { depenses, mouvementsBancaires } = useFaits.getState().faits;
    expect(depenses[0]).toMatchObject({ categorie: 'Repas', montantTtc: 46.8, justificatifId: null });
    expect(depenses[0]!.tauxTva).toBeCloseTo(4.8 / 42, 10);
    expect(mouvementsBancaires[0]?.rapprocheAvec).toBe(depenses[0]?.id);
  });

  it('« Ajouter la facture » du relevé ouvre le détail de l’achat, où elle se dépose', async () => {
    ouvrir('#/achats/depense:mv-1', ligne('PRLV EDITEUR DEMO', -42));
    cleanup();
    useFaits.setState({ faits: { ...useFaits.getState().faits, depenses: [{
      id: 'd-9', libelle: 'Éditeur démo', fournisseur: '', provenance: 'france', montantTtc: euros(42), tauxTva: ratio(0.2),
      payeeLe: dateISO('2026-07-15'), justificatifId: null, rapprochement: 'rapproche'
    }] } });
    window.location.hash = '#/achats/piece:d-9';
    render(<Achats />);
    const d = await screen.findByRole('dialog', { name: 'Éditeur démo' });
    await waitFor(() => expect(d.querySelector('input[type="file"]')).not.toBeNull(), { timeout: 5000 });
  });

  it('« chaque mois » fait de l’achat la première fois d’une dépense qui revient ; par défaut, rien', async () => {
    const u = ouvrir('#/achats/depense:mv-1', ligne('PRLV EDITEUR DEMO', -42));
    const revient = screen.getByLabelText('Cet achat revient') as HTMLSelectElement;
    expect(revient.value).toBe('');
    await u.selectOptions(revient, 'Chaque mois');
    await u.selectOptions(screen.getByLabelText('Catégorie'), 'Logiciels');
    await u.click(screen.getByRole('button', { name: 'Créer et relier à l’opération' }));
    const { depenses, depensesRecurrentes, reglesClassement } = useFaits.getState().faits;
    expect(depensesRecurrentes).toMatchObject([{ rythme: 'mois', montantTtc: 42, categorie: 'Logiciels', tauxTva: 0.2 }]);
    expect(depenses.map((d) => d.recurrenteId)).toEqual([depensesRecurrentes[0]?.id]);
    // Une seule notion : la règle qui classait un achat n'est plus posée à côté.
    expect(reglesClassement).toEqual([]);
  });

  it('dit le nom et l’adresse à écrire sur le ticket, à qui déduit la TVA seulement', async () => {
    const u = ouvrir('#/achats/depense', ligne('X', -1));
    await u.selectOptions(screen.getByLabelText('Catégorie'), 'Repas');
    expect((screen.getByLabelText('TVA du ticket (€)') as HTMLInputElement).value).toBe('');
    expect(screen.queryByText(/ton nom et ton adresse/)).toBeNull();
    cleanup();
    ouvrir('#/achats/repas:mv-1', ligne('CB BISTROT DEMO', -46.8));
    act(() => useFaits.setState({ faits: { ...useFaits.getState().faits, entreprise: { ...useFaits.getState().faits.entreprise, tvaDepuis: mois('2026-01') } } }));
    expect(screen.getByText(/ton nom et ton adresse/)).toBeTruthy();
  });
});
