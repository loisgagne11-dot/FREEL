import { describe, expect, it } from 'vitest';
import { type DateISO, dateISO, euros } from '../domain/types';
import { type Faits, faitsVides } from './schema';
import { motifRefusExterieur } from './schema.exterieur';
import { detailDuSolde, solde } from './selecteurs';
import { paiementsAbsents } from './selecteurs.absentes';
import { etatPilote } from './selecteurs.pilote';
import { verificationDuSolde } from './selecteurs.reglages';
import { faitsAu } from './selecteurs.tresorerie';

type Ligne = Faits['mouvementsBancaires'][number];
const ligne = (id: string, date: string, montant: number, extra: Partial<Ligne> = {}): Ligne => ({
  id, date: dateISO(date), libelle: 'LIGNE FACTICE', montant: euros(montant),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...extra
});
const depense = (id: string, payeeLe: string, montantTtc: number, extra = {}): Faits['depenses'][number] => ({
  id, libelle: `Dépense ${id}`, fournisseur: 'Demo', provenance: 'france', montantTtc: euros(montantTtc), tauxTva: 0.2,
  payeeLe: dateISO(payeeLe), justificatifId: null, rapprochement: 'en_attente', ...extra
} as unknown as Faits['depenses'][number]);
const recette = (id: string, encaisseeLe: string, montant: number): Faits['recettes'][number] => ({
  id, clientNom: 'Demo', libelle: 'Mission', montant: euros(montant), tvaCollectee: euros(0), emiseLe: dateISO('2026-03-01'),
  encaisseeLe: dateISO(encaisseeLe), modeReglement: 'virement', numero: id, relancesLe: []
} as unknown as Faits['recettes'][number]);
const base = (extra: Partial<Faits>): Faits => ({
  ...faitsVides(), soldeInitial: euros(5000), soldeInitialAu: dateISO('2026-03-01'), ...extra
});
/** Un relevé d'une ligne par mois environ, du 5 mars au 30 mai : il couvre tout le printemps. */
const RELEVE = [ligne('a', '2026-03-05', -10), ligne('b', '2026-04-02', -10), ligne('c', '2026-05-01', -10), ligne('d', '2026-05-30', -10)];

describe('le solde, là où le relevé couvre', () => {
  it('répondre à une ligne ne bouge pas le total', () => {
    const f = base({ mouvementsBancaires: RELEVE });
    const repondu = { ...f, mouvementsBancaires: RELEVE.map((m) => ({ ...m, sansContrepartie: 'autre' as const })) };
    expect(solde(f)).toBe(4960);
    expect(solde(repondu)).toBe(4960);
  });

  it('une dépense notée payée et jamais passée en banque ne le baisse plus, et se nomme', () => {
    const f = base({ mouvementsBancaires: RELEVE, depenses: [depense('x', '2026-04-10', 60)] });
    expect(solde(f)).toBe(4960);
    expect(paiementsAbsents(f)).toMatchObject([{ id: 'x', genre: 'depense', montant: 60 }]);
  });

  it('un paiement noté trop près de la fin du relevé compte encore : il n’a pas eu le temps de passer', () => {
    const a = (le: string): number => solde(base({ mouvementsBancaires: RELEVE, depenses: [depense('x', le, 60)] }));
    expect(a('2026-05-23')).toBe(4960);
    expect(a('2026-05-24')).toBe(4900);
    expect(a('2026-06-10')).toBe(4900);
  });

  it('une ligne sans réponse du montant exact compte à la place du fait, jamais en plus', () => {
    const f = base({ mouvementsBancaires: [...RELEVE, ligne('e', '2026-06-02', -60)], depenses: [depense('x', '2026-06-01', 60)] });
    expect(solde(f)).toBe(4900);
    expect(paiementsAbsents(f)).toEqual([]);
  });

  /* Importer janvier puis novembre faisait disparaître tout ce qui était noté entre les deux. */
  it('dans un trou de plus d’un mois, les faits comptent', () => {
    const f = base({ mouvementsBancaires: [ligne('a', '2026-03-05', -10), ligne('z', '2026-07-20', -10)], depenses: [depense('x', '2026-05-10', 60)] });
    expect(solde(f)).toBe(4920);
    expect(verificationDuSolde(f)?.freel).toBe(4920);
    expect(paiementsAbsents(f)).toEqual([]);
  });

  it('un compte sans relevé n’a rien à montrer : sa dépense compte', () => {
    const f = base({ mouvementsBancaires: RELEVE.map((m) => ({ ...m, compteId: 'pro' })), depenses: [depense('x', '2026-04-10', 60, { compteId: 'autre' })] });
    expect(solde(f)).toBe(4900);
    expect(solde({ ...f, mouvementsBancaires: [...f.mouvementsBancaires, ligne('n', '2026-05-15', -10)] })).toBe(4890);
    expect(solde({ ...f, mouvementsBancaires: RELEVE })).toBe(4960);
  });

  /* Coupé fin avril, le relevé ne sait plus que la dépense du 28 n'est jamais passée :
     elle baissait avril, puis remontait mai. */
  it('un mois passé, relu, garde les absents du relevé entier', () => {
    const f = base({ mouvementsBancaires: RELEVE, depenses: [depense('x', '2026-04-28', 60)] });
    expect(solde(faitsAu(f, dateISO('2026-04-30')))).toBe(4980);
  });

  it('un mouvement noté plus tard ne baisse pas un mois déjà clos', () => {
    const f = base({ mouvementsDuCompte: [{ id: 'v', date: dateISO('2026-08-02'), montant: euros(-500), nature: 'versementASoi', libelle: '' }] });
    expect(solde(faitsAu(f, dateISO('2026-05-31')))).toBe(5000);
  });
});

describe('une rentrée sans réponse', () => {
  const LE = new Date(2026, 5, 10, 12);
  const pilote = (f: Faits) => etatPilote(f, f.echeances, LE).tresorerie;

  /* 12 000 € d'une facture pas encore confirmée portent la TVA et les cotisations. */
  it('entre dans le solde, mais pas dans ce que tu peux te verser', () => {
    const avant = pilote(base({ mouvementsBancaires: RELEVE }));
    const apres = pilote(base({ mouvementsBancaires: [...RELEVE, ligne('v', '2026-06-01', 12_000)] }));
    expect(apres.solde).toBe(avant.solde + 12_000);
    expect(apres.sansReponse).toBe(12_000);
    expect(apres.versable).toBe(avant.versable);
  });

  it('n’attend pas quand une facture déjà notée payée l’explique', () => {
    const f = base({ mouvementsBancaires: [...RELEVE, ligne('v', '2026-06-01', 3_000)], recettes: [recette('F-1', '2026-06-01', 3_000)] });
    expect(detailDuSolde(f).releve.sansReponse).toBe(0);
    expect(solde(f)).toBe(7_960);
  });
});

describe('le solde face à la banque', () => {
  const constate = (montant: number, le: string = '2026-05-30') => ({ soldeConstate: { le: le as DateISO, montant: euros(montant) } });

  it('s’abstient sans relevé, sans date de départ, et avec les relevés de deux comptes', () => {
    expect(verificationDuSolde(base({}))).toBeNull();
    expect(verificationDuSolde(base({ soldeInitialAu: null, mouvementsBancaires: RELEVE }))).toBeNull();
    expect(verificationDuSolde(base({ mouvementsBancaires: [ligne('a', '2026-02-20', -10)] }))).toBeNull();
    expect(verificationDuSolde(base({ mouvementsBancaires: RELEVE.map((m, i) => ({ ...m, compteId: i === 0 ? 'a' : 'b' })) }))).toBeNull();
  });

  it('dit égal, l’écart au centime, ou à vérifier quand une ligne plus récente est arrivée', () => {
    expect(verificationDuSolde(base({ mouvementsBancaires: RELEVE, ...constate(4960) }))).toMatchObject({ etat: 'egal', ecart: 0 });
    expect(verificationDuSolde(base({ mouvementsBancaires: RELEVE, ...constate(4840) }))).toMatchObject({ etat: 'ecart', ecart: 120 });
    expect(verificationDuSolde(base({ mouvementsBancaires: RELEVE, ...constate(4960, '2026-05-01') }))?.etat).toBe('a_verifier');
  });

  it('compte ce que la banque a vu partir et que tu as écarté', () => {
    const f = base({ mouvementsBancaires: [...RELEVE, ligne('livret', '2026-05-02', -2_000, { ignoree: true })] });
    expect(solde(f)).toBe(4960);
    expect(verificationDuSolde(f)).toMatchObject({ freel: 2960, horsSolde: -2000 });
  });

  it('ne compte pas ce que tu as noté depuis la dernière ligne', () => {
    expect(verificationDuSolde(base({ mouvementsBancaires: RELEVE, depenses: [depense('x', '2026-06-10', 60)] }))?.freel).toBe(4960);
  });

  it('nomme le plus long silence du relevé', () => {
    expect(verificationDuSolde(base({ mouvementsBancaires: RELEVE }))?.silence).toEqual({ du: '2026-04-03', au: '2026-04-30' });
    const serre = ['2026-03-10', '2026-03-20', '2026-03-30'].map((d) => ligne(d, d, -1));
    expect(verificationDuSolde(base({ mouvementsBancaires: serre }))?.silence).toBeNull();
  });

  it('un dossier au solde illisible est refusé, un solde négatif accepté', () => {
    const f = JSON.parse(JSON.stringify(base({ mouvementsBancaires: RELEVE, ...constate(-12.5) })));
    expect(motifRefusExterieur(f)).toBeNull();
    expect(motifRefusExterieur({ ...f, soldeConstate: { le: 'hier', montant: 3 } })).toMatch(/solde lu sur ta banque/);
  });
});
