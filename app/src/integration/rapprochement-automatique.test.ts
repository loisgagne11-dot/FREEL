import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { libelleLisible } from '../domain/calculs/banque.libelle';
import { cleDeLibelle } from '../domain/calculs/banque.regles';
import { dateISO, euros } from '../domain/types';
import { encaisserAvecSaTva, rapprocherLesSures } from '../state/ecritures.rangement';
import type { Faits } from '../state/schema';
import { fournisseurDepuisLibelle } from '../state/selecteurs.achats.suivi';
import { echeancesDuComptePro, tvaDueNonPortee } from '../state/selecteurs';
import { type Rangement, rangements } from '../state/selecteurs.rangement';
import { verificationDuSolde } from '../state/selecteurs.reglages';
import { useFaits } from '../state/store';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';

/**
 * Un an de relevé dont presque tout était déjà noté (propriétaire, 23/12) : cent
 * lignes sur cent vingt attendaient encore. Chaque cas ci-dessous en vient,
 * montants et noms changés.
 */
const MAINTENANT = le(2026, 12, 15);
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(MAINTENANT); });
afterEach(() => vi.useRealTimers());

let n = 0;
const ligne = (date: string, libelle: string, montant: number): MouvementBancaire => ({
  id: `l${++n}`, date: dateISO(date), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId: null
});
const base = (plus: Partial<Faits> = {}): Faits => ({
  ...faitsAu(chargerJeu(), MAINTENANT), reglesClassement: [], regroupements: [], recettes: [], depenses: [], depensesRecurrentes: [], echeances: [], mouvementsDuCompte: [], mouvementsBancaires: [], ...plus
});
const facture = (id: string, numero: string, montant: number, emiseLe: string, plus: Partial<Faits['recettes'][number]> = {}): Faits['recettes'][number] => ({
  ...faitsAu(chargerJeu(), MAINTENANT).recettes[0]!, id, clientNom: 'Atelier Demo', numero, libelle: '', montant: euros(montant), tvaCollectee: euros(0), emiseLe: dateISO(emiseLe),
  encaisseeLe: null, modeReglement: null, annuleEcriture: null, ...plus
} as Faits['recettes'][number]);
const echeance = (id: string, nature: 'urssaf' | 'impot' | 'cfe', montant: number, echeanceLe: string, payeeLe: string | null): Faits['echeances'][number] => ({
  id, nature, montant: euros(montant), echeanceLe: dateISO(echeanceLe), payeeLe: payeeLe === null ? null : dateISO(payeeLe), montantPaye: null, periode: null, exercice: 2026
} as Faits['echeances'][number]);
const dit = (r: Rangement | undefined): string => (r === undefined ? 'absente' : `${r.rubrique ?? '?'} · ${r.ecritures.map((e) => e.id).join('+') || r.nom}${r.doute === null ? '' : ` · ${r.doute}`}`);
const lire = (f: Faits): readonly string[] => rangements(f, MAINTENANT).map(dit);
const poser = (f: Faits): Faits => { useFaits.setState({ faits: f }); return f; };
const faits = (): Faits => useFaits.getState().faits;

describe('ce qui est déjà noté passe devant ce qui reste dû', () => {
  it('un virement noté sur la facture de novembre ne paie pas celle de décembre, du même montant', () => {
    const f = base({
      recettes: [facture('due', '2026-902', 900, '2026-11-01'), facture('notee', '2026-901', 900, '2026-11-03', { encaisseeLe: dateISO('2026-12-04') })],
      mouvementsBancaires: [ligne('2026-12-04', 'VIR RECU ATELIER DEMO', 900)]
    });
    expect(lire(f)).toEqual(['rentree · notee']);
  });

  it('une cotisation prélevée à l’euro retrouve son paiement noté au centime, et prend le montant de la banque', () => {
    poser(base({ echeances: [echeance('u', 'urssaf', 411.6, '2026-10-31', '2026-10-31')], mouvementsBancaires: [ligne('2026-11-02', 'PRLV URSSAF DEMO', -412)] }));
    expect(lire(faits())).toEqual(['urssaf · u']);
    expect(rapprocherLesSures()).toBe(1);
    expect(faits().echeances[0]).toMatchObject({ montant: 411.6, montantPaye: 412, payeeLe: '2026-10-31' });
  });

  it('un paiement noté, au centime et le même jour, ne se redemande pas quand le libellé ne le nomme pas', () => {
    const f = base({ echeances: [echeance('i', 'impot', 150, '2026-11-15', '2026-11-15')], mouvementsBancaires: [ligne('2026-11-16', 'PRLV INCONNU DEMO', -150)] });
    expect(lire(f)).toEqual(['impot · i']);
    // Encore due, elle se demande : la dire payée l'écrirait.
    expect(lire({ ...f, echeances: [echeance('i', 'impot', 150, '2026-11-15', null)] })).toEqual(['impot · i · echeance_en_face']);
  });

  it('une estimation ne cède qu’à un montant proche', () => {
    const jeu = faitsAu(chargerJeu(), MAINTENANT);
    const f = { ...jeu, reglesClassement: [], regroupements: [], mouvementsBancaires: [ligne('2026-12-14', 'PRLV URSSAF DEMO', -9999)] };
    expect(rangements(f, MAINTENANT)[0]?.doute).not.toBeNull();
  });
});

describe('l’acompte d’impôt payé depuis le compte personnel', () => {
  const virements = [ligne('2026-09-10', 'VIR VERS COMPTE PERSONNEL DEMO', -3000), ligne('2026-10-10', 'VIR VERS COMPTE PERSONNEL DEMO', -3000), ligne('2026-11-20', 'VIR VERS COMPTE PERSONNEL DEMO', -2000)];

  it('est pris dans le dernier virement qui le précède : il ne sort pas deux fois du solde', () => {
    const f = base({ echeances: [echeance('ac', 'impot', 150, '2026-10-15', '2026-10-15')], mouvementsBancaires: virements });
    expect(rangements(f, MAINTENANT).map((r) => r.partage?.impot ?? null)).toEqual([null, 150, null]);
    poser(f);
    expect(rapprocherLesSures()).toBe(3);
    expect(faits().mouvementsBancaires.map((m) => m.impot?.montant ?? null)).toEqual([null, 150, null]);
  });

  it('ne se déduit de rien quand le relevé montre le prélèvement', () => {
    const f = base({ echeances: [echeance('ac', 'impot', 150, '2026-10-15', '2026-10-15')], mouvementsBancaires: [...virements, ligne('2026-10-15', 'PRLV DGFIP IMPOT', -150)] });
    expect(rangements(f, MAINTENANT).map((r) => r.partage?.impot ?? null)).toEqual([null, null, null, null]);
  });

  it('l’acompte suivant, pas encore payé, reste provisionné ici', () => {
    const f = base({
      echeances: [echeance('ac1', 'impot', 150, '2026-10-15', '2026-10-15'), echeance('ac2', 'impot', 150, '2026-12-15', null)],
      mouvementsBancaires: [{ ...virements[1]!, sansContrepartie: 'remuneration', impot: { montant: euros(150), exercice: 2026 } }]
    });
    expect(echeancesDuComptePro(f).map((e) => e.id)).toEqual(['ac2']);
  });
});

describe('à l’import et à l’ouverture', () => {
  it('écrit ce qui est sûr, jamais une facture encore due, et le doute attend', () => {
    poser(base({
      recettes: [facture('due', '2026-902', 900, '2026-11-01')],
      mouvementsBancaires: [ligne('2026-12-01', 'FRAIS DE TENUE DE COMPTE', -5), ligne('2026-12-02', 'VIR RECU ATELIER DEMO', 900), ligne('2026-12-03', 'PRLV MYSTERE DEMO', -70)]
    }));
    expect(rapprocherLesSures()).toBe(1);
    expect(faits().mouvementsBancaires.map(estATraiter)).toEqual([false, true, true]);
    expect(faits().recettes[0]?.encaisseeLe).toBeNull();
    expect(rapprocherLesSures()).toBe(0);
  });
});

describe('une facture notée sans TVA, payée avec', () => {
  const poseSansTva = (recu: number): Faits => {
    const jeu = faitsAu(chargerJeu(), MAINTENANT);
    const modele = jeu.recettes.find((r) => r.encaisseeLe !== null && tvaDueNonPortee(jeu)({ ...r, tvaCollectee: null } as never))!;
    const { tvaCollectee: _, ...sans } = modele;
    return poser({ ...jeu, reglesClassement: [], regroupements: [], recettes: jeu.recettes.map((r) => (r.id === modele.id ? { ...sans, id: 'sans', montant: euros(1000) } as Faits['recettes'][number] : r)), mouvementsBancaires: [ligne(modele.encaisseeLe!, 'VIR RECU DEMO', recu)] });
  };

  it('se reconnaît à ses 20 % de plus, et la réponse ajoute sa TVA', () => {
    const f = poseSansTva(1200);
    expect(rangements(f, MAINTENANT)[0]?.doute).toBe('tva_absente');
    expect(encaisserAvecSaTva(f.mouvementsBancaires[0]!.id, 'sans')).toBeNull();
    expect(faits().recettes.find((r) => r.id === 'sans')).toMatchObject({ montant: 1000, tvaCollectee: 200 });
    expect(faits().mouvementsBancaires[0]?.rapprocheAvec).toBe('sans');
  });

  it('un autre montant n’en dit rien', () => {
    expect(rangements(poseSansTva(1150), MAINTENANT)[0]?.doute).toBe('sans_facture');
  });
});

describe('les libellés de la banque', () => {
  it.each([
    ['Incoming transfer from ATELIER DEMO (DE00000000000000000000)', 'Virement de ATELIER DEMO'],
    ['Outgoing transfer for Compte Demo', 'Virement à Compte Demo'],
    ['Sepa Direct Debit transfer to ASSURANCE DEMO ASSURANCE DEMO', 'Prélèvement ASSURANCE DEMO'],
    ['Interest payment for payout collection 01234567-89ab-cdef-0123-456789abcdef', 'Intérêts'],
    ['PRLV SEPA MUTUELLE DEMO', 'PRLV SEPA MUTUELLE DEMO']
  ])('« %s » se lit « %s »', (brut, lu) => { expect(libelleLisible(brut)).toBe(lu); });

  it('le même payeur a la même clé, écrit une fois ou deux, et son nom perd la référence', () => {
    expect(cleDeLibelle('ASSURANCE DEMO ASSURANCE DEMO')).toBe(cleDeLibelle('ASSURANCE DEMO'));
    expect(fournisseurDepuisLibelle('CAFE DEMO 1234567')).toBe('Cafe Demo');
  });
});

describe('le solde face à la banque', () => {
  it('une ligne d’avant le solde de départ n’y entre pas une seconde fois, les suivantes si', () => {
    const f = base({ soldeInitial: euros(40), soldeInitialAu: dateISO('2026-03-03'), mouvementsBancaires: [ligne('2026-02-12', 'VIR RECU DEMO', 10), ligne('2026-04-02', 'PRLV DEMO', -500)] });
    expect(verificationDuSolde(f)?.freel).toBe(-460);
  });
});
