/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dateISO, euros } from '../../domain/types';
import { type Faits, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Releve } from './Releve';

afterEach(cleanup);

beforeEach(() => {
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

const semer = (m: Partial<Faits> = {}): void => useFaits.setState({ faits: { ...faitsVides(), ...m } });

const CSV = 'Date;Libellé;Montant\n15/07/2026;PRLV ABONNEMENT;-120,00\n20/07/2026;FRAIS DE TENUE DE COMPTE;-4,50';
const OFX = 'OFXHEADER:100\r\nDATA:OFXSGML\r\nVERSION:102\r\nCHARSET:1252\r\n\r\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><ACCTID>ACCT-DEMO-0001</BANKACCTFROM><BANKTRANLIST>'
  + '<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260715<TRNAMT>-120.00<FITID>1<NAME>PRLV ABONNEMENT</STMTTRN>'
  + '<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260720<TRNAMT>-4,50<FITID>2<NAME>FRAIS DE TENUE DE COMPTE</STMTTRN>'
  + '</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
const fichier = (contenu: string, nom: string) => new File([contenu], nom);

describe('importer un relevé sur un compte', () => {
  it('crée le compte nommé au moment de l’import et y range les opérations', async () => {
    render(<Releve />);
    const u = userEvent.setup();
    await u.selectOptions(await screen.findByLabelText('Compte du relevé', undefined, { timeout: 5000 }), 'Nouveau compte…');
    await u.type(screen.getByLabelText('Nom du nouveau compte'), 'Compte pro démo');
    await u.upload(await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }), fichier(CSV, 'releve.csv'));
    await screen.findByText(/2 opération\(s\) ajoutée\(s\)/);
    const faits = useFaits.getState().faits;
    expect(faits.comptes).toHaveLength(1);
    expect(faits.comptes[0]?.libelle).toBe('Compte pro démo');
    expect(faits.mouvementsBancaires.every((m) => m.compteId === faits.comptes[0]?.id)).toBe(true);
  });

  it('un fichier refusé ne laisse pas de compte vide derrière lui', async () => {
    render(<Releve />);
    const u = userEvent.setup();
    await u.selectOptions(await screen.findByLabelText('Compte du relevé', undefined, { timeout: 5000 }), 'Nouveau compte…');
    await u.type(screen.getByLabelText('Nom du nouveau compte'), 'Compte pro démo');
    await u.upload(await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }), fichier('Colonne A;Colonne B\n1;2', 'x.csv'));
    await screen.findByText(/Aucune ligne de titres reconnue/);
    expect(useFaits.getState().faits.comptes).toEqual([]);
  });

  it('refuse un nom de compte vide ou déjà pris AVANT de lire le fichier', async () => {
    semer({ comptes: [{ id: 'cpt-a', libelle: 'Compte pro démo' }] });
    render(<Releve />);
    const u = userEvent.setup();
    await u.selectOptions(await screen.findByLabelText('Compte du relevé', undefined, { timeout: 5000 }), 'Nouveau compte…');
    await u.type(screen.getByLabelText('Nom du nouveau compte'), 'compte PRO démo');
    await u.upload(await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }), fichier(CSV, 'releve.csv'));
    await screen.findByText('Un compte porte déjà ce nom.');
    expect(useFaits.getState().faits.mouvementsBancaires).toHaveLength(0);
  });

  it('lit un fichier OFX par le même chemin, et le dit dans ce qu’il a compris', async () => {
    semer({ comptes: [{ id: 'cpt-a', libelle: 'Compte pro démo' }] });
    render(<Releve />);
    const u = userEvent.setup();
    await u.upload(await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }), fichier(OFX, 'releve.ofx'));
    await screen.findByText(/2 opération\(s\) ajoutée\(s\)/);
    expect(screen.getByText('Balise montant').nextSibling?.textContent).toBe('TRNAMT');
    // Un seul compte déclaré : il est préchoisi, et visible dans la liste.
    expect(useFaits.getState().faits.mouvementsBancaires.every((m) => m.compteId === 'cpt-a')).toBe(true);
  });

  it('réimporter, avec son compte, un relevé d’avant les comptes rattache sans dupliquer', async () => {
    const lignes = [
      { id: 'm1', date: '2026-07-15', libelle: 'PRLV ABONNEMENT', montant: -120, rapprocheAvec: null, sansContrepartie: null, ignoree: false },
      { id: 'm2', date: '2026-07-20', libelle: 'FRAIS DE TENUE DE COMPTE', montant: -4.5, rapprocheAvec: null, sansContrepartie: null, ignoree: false }
    ];
    semer({ comptes: [{ id: 'cpt-a', libelle: 'Compte pro démo' }], mouvementsBancaires: lignes as unknown as Faits['mouvementsBancaires'] });
    render(<Releve />);
    const u = userEvent.setup();
    await u.upload(await screen.findByLabelText(/Fichier du relevé/i, undefined, { timeout: 5000 }), fichier(CSV, 'releve.csv'));
    await screen.findByText(/dont 2 rattachée\(s\) au compte « Compte pro démo »/);
    const faits = useFaits.getState().faits;
    expect(faits.mouvementsBancaires).toHaveLength(2);
    expect(faits.mouvementsBancaires.every((m) => m.compteId === 'cpt-a')).toBe(true);
  });
});

describe('le filtre par compte du relevé', () => {
  it('ne montre que les opérations du compte choisi, et nomme le compte sur chaque ligne', async () => {
    const mv = (id: string, libelle: string, compteId: string | null) =>
      ({ id, date: '2026-07-15', libelle, montant: euros(-10), rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId });
    semer({
      comptes: [{ id: 'cpt-a', libelle: 'Compte pro démo' }, { id: 'cpt-b', libelle: 'Compte perso démo' }],
      mouvementsBancaires: [mv('1', 'LIGNE PRO', 'cpt-a'), mv('2', 'LIGNE PERSO', 'cpt-b'), mv('3', 'LIGNE LIBRE', null)] as unknown as Faits['mouvementsBancaires']
    });
    render(<Releve />);
    const u = userEvent.setup();
    expect(screen.getByText('LIGNE PRO')).toBeTruthy();
    expect(screen.getByText('LIGNE PERSO')).toBeTruthy();

    // Trois comptes au relevé : le nom distingue, il se dit.
    expect(screen.getByText('LIGNE PRO').closest('li')?.textContent).toMatch(/Compte pro démo/);
    const filtre = screen.getByRole('combobox', { name: 'Compte' });
    await u.selectOptions(filtre, 'Compte perso démo');
    await waitFor(() => expect(screen.queryByText('LIGNE PRO')).toBeNull());
    expect(screen.getByText('LIGNE PERSO')).toBeTruthy();
    expect(screen.queryByText('LIGNE LIBRE')).toBeNull();

    await u.selectOptions(filtre, 'Non précisé');
    expect(await screen.findByText('LIGNE LIBRE')).toBeTruthy();
    expect(screen.queryByText('LIGNE PERSO')).toBeNull();
  });

  it('n’offre aucun filtre tant qu’aucun compte n’est déclaré', () => {
    semer({ mouvementsBancaires: [{ id: '1', date: dateISO('2026-07-15'), libelle: 'X', montant: euros(-10), rapprocheAvec: null, sansContrepartie: null, ignoree: false }] });
    render(<Releve />);
    expect(screen.queryByRole('combobox', { name: 'Compte' })).toBeNull();
  });
});

describe('« Tes comptes » : renommer et retirer', () => {
  const COMPTES = [{ id: 'cpt-a', libelle: 'Compte pro démo' }, { id: 'cpt-b', libelle: 'Compte perso démo' }];
  const mvt = (id: string, compteId: string | null) => ({
    id, date: dateISO('2026-07-15'), libelle: `OP ${id}`, montant: euros(-10),
    rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId
  });

  const ouvrir = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: /^Tes comptes/ }));

  it('renomme sans toucher aux opérations', async () => {
    semer({ comptes: COMPTES, mouvementsBancaires: [mvt('m1', 'cpt-a')] });
    render(<Releve />);
    const u = userEvent.setup();
    await ouvrir(u);
    const champ = screen.getAllByLabelText('Nom du compte')[0] as HTMLInputElement;
    await u.clear(champ);
    await u.type(champ, 'Pro');
    await u.click(screen.getAllByRole('button', { name: 'Renommer' })[0] as HTMLElement);
    await waitFor(() => expect(useFaits.getState().faits.comptes[0]?.libelle).toBe('Pro'));
    expect(useFaits.getState().faits.mouvementsBancaires[0]?.compteId).toBe('cpt-a');
  });

  it('refuse le nom d’un autre compte et le dit', async () => {
    semer({ comptes: COMPTES });
    render(<Releve />);
    const u = userEvent.setup();
    await ouvrir(u);
    const champ = screen.getAllByLabelText('Nom du compte')[0] as HTMLInputElement;
    await u.clear(champ);
    await u.type(champ, 'compte perso démo');
    await u.click(screen.getAllByRole('button', { name: 'Renommer' })[0] as HTMLElement);
    expect((await screen.findByRole('alert')).textContent).toMatch(/déjà ce nom/);
  });

  it('le retrait dit ce que deviennent les opérations, puis les passe à « non précisé »', async () => {
    semer({ comptes: COMPTES, mouvementsBancaires: [mvt('m1', 'cpt-b'), mvt('m2', 'cpt-b'), mvt('m3', 'cpt-a')] });
    render(<Releve />);
    const u = userEvent.setup();
    await ouvrir(u);
    await u.click(screen.getByRole('button', { name: /Retirer « Compte perso démo »/ }));
    expect(screen.getByText(/2 opérations et 0 dépense de ce compte passent à « Non précisé »/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Retirer le compte' }));
    const f = useFaits.getState().faits;
    expect(f.comptes.map((c) => c.id)).toEqual(['cpt-a']);
    expect(f.mouvementsBancaires.map((m) => m.compteId ?? null)).toEqual([null, null, 'cpt-a']);
  });

  /* Un geste rare et lourd ne se tient pas à côté du geste courant : replié
     tant qu'on n'ouvre pas « Tes comptes », puis après les noms, jamais dessous. */
  it('« Retirer » est replié, puis se range après tous les noms', async () => {
    semer({ comptes: COMPTES });
    render(<Releve />);
    const u = userEvent.setup();
    expect(screen.queryByRole('button', { name: /^Retirer « / })).toBeNull();
    await ouvrir(u);
    const noms = screen.getByRole('region', { name: 'Tes comptes' }).textContent ?? '';
    expect(noms.indexOf('Retirer «')).toBeGreaterThan(noms.lastIndexOf('Renommer'));
  });

  it('un filtre posé sur un compte retiré retombe sur « Tous », sans liste vide silencieuse', async () => {
    semer({ comptes: COMPTES, mouvementsBancaires: [mvt('m1', 'cpt-b'), mvt('m2', 'cpt-a')] });
    render(<Releve />);
    const u = userEvent.setup();
    await u.selectOptions(screen.getByRole('combobox', { name: 'Compte' }), 'Compte perso démo');
    await waitFor(() => expect(screen.queryByText('OP m2')).toBeNull());
    await ouvrir(u);
    await u.click(screen.getByRole('button', { name: /Retirer « Compte perso démo »/ }));
    await u.click(screen.getByRole('button', { name: 'Retirer le compte' }));
    await waitFor(() => expect(screen.getByText('OP m2')).toBeTruthy());
    expect(screen.getByText('OP m1')).toBeTruthy();
  });
});
