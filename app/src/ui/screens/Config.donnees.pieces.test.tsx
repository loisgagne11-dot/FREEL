// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { type Justificatif, empreinteDe, stockageMemoireJustificatifs } from '../../infra/justificatifs';
import { CLE_DERNIERE_ARCHIVE, CLE_PIECES_ARCHIVEES } from '../../infra/archive.derniere';
import { FournisseurToasts } from '../components/Toasts';
import { Donnees } from './Config.donnees';

/*
 * La suppression encadrée d'une pièce que plus rien ne désigne, vue de l'écran.
 * La règle elle-même est tenue dans `infra/justificatifs.test.ts` ; ici, ce que
 * l'écran en dit et en fait.
 */

async function orpheline(id: string): Promise<Justificatif> {
  const contenu = new Blob([id], { type: 'application/pdf' });
  return {
    id, nomFichier: `${id}.pdf`, typeMime: 'application/pdf', taille: contenu.size,
    empreinte: await empreinteDe(contenu),
    // Une date ANCIENNE : une pièce redéposée par une restauration la garde.
    deposeLe: '2020-01-01T10:00:00.000Z',
    fait: { nature: 'depense', id: 'dep-disparue' }, contenu
  };
}

const telecharges: string[] = [];
const creerUrl = URL.createObjectURL;
const cliquer = HTMLAnchorElement.prototype.click;

beforeEach(() => {
  telecharges.length = 0;
  URL.createObjectURL = (() => 'blob:essai') as typeof URL.createObjectURL;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { telecharges.push(this.download); };
  localStorage.removeItem(CLE_DERNIERE_ARCHIVE);
  localStorage.removeItem(CLE_PIECES_ARCHIVEES);
  useFaits.setState({ faits: faitsVides(), chargement: { phase: 'initial' } });
});

afterEach(() => {
  cleanup();
  URL.createObjectURL = creerUrl;
  HTMLAnchorElement.prototype.click = cliquer;
  vi.restoreAllMocks();
});

describe('supprimer une pièce que plus rien ne désigne', () => {
  it('refuse tant qu’aucune archive complète ne la contient — même déposée il y a des années', async () => {
    const stockage = stockageMemoireJustificatifs();
    await stockage.deposer(await orpheline('piece-a'));
    // Une date d'archive RÉCENTE ne suffit pas : ce n'est pas elle qui protège.
    localStorage.setItem(CLE_DERNIERE_ARCHIVE, new Date().toISOString());
    render(<FournisseurToasts><Donnees stockage={stockage} /></FournisseurToasts>);

    expect(await screen.findByText(/Archive d’abord/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Supprimer/ })).toBeNull();
  });

  it('après une archive complète, la supprime sur confirmation', async () => {
    const stockage = stockageMemoireJustificatifs();
    await stockage.deposer(await orpheline('piece-a'));
    render(<FournisseurToasts><Donnees stockage={stockage} /></FournisseurToasts>);
    const u = userEvent.setup();

    await u.click(await screen.findByRole('button', { name: 'Créer l’archive complète (ZIP)' }));
    await waitFor(() => expect(telecharges).toHaveLength(1));
    await u.click(await screen.findByRole('button', { name: /Supprimer/ }));
    expect(screen.getByText(/sera supprimée de cet appareil/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Supprimer la pièce' }));

    await waitFor(async () => expect(await stockage.lire('piece-a')).toBeNull());
  });

  it('une pièce encore désignée par sa dépense n’est pas proposée', async () => {
    const stockage = stockageMemoireJustificatifs();
    const p = { ...(await orpheline('piece-b')), fait: { nature: 'depense' as const, id: 'dep-1' } };
    await stockage.deposer(p);
    useFaits.setState({ faits: { ...faitsVides(), depenses: [{
      id: 'dep-1', libelle: 'Abonnement', fournisseur: 'Fournisseur démo', provenance: 'france',
      montantTtc: 89 as never, tauxTva: 0.2 as never, payeeLe: '2026-03-14' as never,
      justificatifId: 'piece-b', rapprochement: 'en_attente'
    }] } });
    render(<FournisseurToasts><Donnees stockage={stockage} /></FournisseurToasts>);
    await screen.findByRole('button', { name: 'Créer l’archive complète (ZIP)' });
    expect(screen.queryByText(/Pièces que plus rien ne désigne/)).toBeNull();
  });
});

describe('l’archive d’une année', () => {
  it('part en téléchargement sans compter comme une sauvegarde : ni date, ni pièces archivées', async () => {
    const stockage = stockageMemoireJustificatifs();
    useFaits.setState({ faits: { ...faitsVides(), depenses: [{
      id: 'dep-1', libelle: 'Abonnement', fournisseur: 'Fournisseur démo', provenance: 'france',
      montantTtc: 89 as never, tauxTva: 0.2 as never, payeeLe: '2026-03-14' as never,
      justificatifId: null, rapprochement: 'en_attente'
    }] } });
    render(<FournisseurToasts><Donnees stockage={stockage} /></FournisseurToasts>);
    const u = userEvent.setup();

    await u.click(await screen.findByRole('button', { name: 'Créer l’archive 2026' }));
    await waitFor(() => expect(telecharges).toHaveLength(1));
    expect(telecharges[0]).toMatch(/archive-annee-2026\.zip$/);
    expect(screen.getByText(/Non restaurable/)).toBeTruthy();
    expect(localStorage.getItem(CLE_DERNIERE_ARCHIVE)).toBeNull();
    expect(localStorage.getItem(CLE_PIECES_ARCHIVEES)).toBeNull();
  });
});
