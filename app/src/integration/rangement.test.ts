import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { dateISO, euros } from '../domain/types';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { confirmerTaux, attacherJustificatif } from '../state/ecritures.achats';
import { enregistrerLesRangees, noterAutreDepense, reprendreLesLignes, tauxPresume } from '../state/ecritures.rangement';
import type { Faits } from '../state/schema';
import { type Rangement, rangements } from '../state/selecteurs.rangement';
import { etatAchats } from '../state/selecteurs.achats';
import { useFaits } from '../state/store';

/** Le jeu d'essai au 15 décembre, sans aucune ligne au relevé : chaque test pose les siennes. */
const MAINTENANT = le(2026, 12, 15);
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(MAINTENANT); });
afterEach(() => vi.useRealTimers());

let n = 0;
const ligne = (date: string, libelle: string, montant: number, plus: Partial<MouvementBancaire> = {}): MouvementBancaire => ({
  id: `l${++n}`, date: dateISO(date), libelle, montant: euros(montant), rapprocheAvec: null, sansContrepartie: null, ignoree: false, compteId: null, ...plus
});
const base = (): Faits => ({ ...faitsAu(chargerJeu(), MAINTENANT), reglesClassement: [], regroupements: [], mouvementsBancaires: [] });
const facture = (id: string, client: string, numero: string, montant: number, emiseLe: string): Faits['recettes'][number] => ({
  ...base().recettes[0]!, id, clientNom: client, numero, libelle: '', montant: euros(montant), tvaCollectee: euros(0), emiseLe: dateISO(emiseLe),
  encaisseeLe: null, modeReglement: null, annuleEcriture: null
} as Faits['recettes'][number]);
const lire = (faits: Faits): readonly Rangement[] => rangements(faits, MAINTENANT);
const dit = (r: Rangement | undefined): string => (r === undefined ? 'absente' : `${r.rubrique ?? '?'} · ${r.nom}${r.doute === null ? '' : ` · ${r.doute}`}`);
const poser = (faits: Faits): void => useFaits.setState({ faits });
const faits = (): Faits => useFaits.getState().faits;

describe('les rentrées : la première facture due de ce montant', () => {
  const deux = (): Faits => ({
    ...base(), recettes: [facture('f2', 'Atelier Demo', '2026-902', 1500, '2026-11-20'), facture('f1', 'Atelier Demo', '2026-901', 1500, '2026-10-20')]
  });
  it('va à la plus ancienne, puis à la suivante, et ne sert pas deux fois', () => {
    const f = { ...deux(), mouvementsBancaires: [ligne('2026-12-10', 'VIR RECU ATELIER DEMO', 1500), ligne('2026-12-01', 'VIR RECU ATELIER DEMO', 1500), ligne('2026-12-12', 'VIR RECU ATELIER DEMO', 1500)] };
    expect(lire(f).map(dit)).toEqual(['rentree · 2026-901', 'rentree · 2026-902', '? · Recu Atelier Demo · sans_facture']);
  });

  it('deux clients au même montant : le nom tranche, sinon on demande', () => {
    const f = (libelle: string): Faits => ({
      ...base(), recettes: [facture('f1', 'Atelier Demo', '2026-901', 1500, '2026-10-20'), facture('f2', 'Fabrique Exemple', '2026-902', 1500, '2026-11-20')],
      mouvementsBancaires: [ligne('2026-12-10', libelle, 1500)]
    });
    expect(dit(lire(f('VIR RECU FABRIQUE'))[0])).toBe('rentree · 2026-902');
    expect(lire(f('VIR RECU 4512'))[0]?.doute).toBe('deux_clients');
  });

  it('une facture émise après le virement ne peut pas être celle qu’il règle', () => {
    const f = { ...base(), recettes: [facture('f1', 'Atelier Demo', '2026-901', 1500, '2026-12-12')], mouvementsBancaires: [ligne('2026-12-10', 'VIR RECU ATELIER DEMO', 1500)] };
    expect(lire(f)[0]?.doute).toBe('sans_facture');
  });

  it('« Marquer payée » n’enregistre qu’elle, à la date du virement', () => {
    const a = ligne('2026-12-01', 'VIR RECU ATELIER DEMO', 1500);
    const b = ligne('2026-12-10', 'VIR RECU ATELIER DEMO', 1500);
    poser({ ...deux(), mouvementsBancaires: [a, b] });
    expect(enregistrerLesRangees(new Set([a.id]))).toMatchObject({ lignes: 1, factures: 1, refus: [] });
    expect(faits().recettes.map((r) => [r.numero, r.encaisseeLe, r.modeReglement])).toEqual([['2026-902', null, null], ['2026-901', '2026-12-01', 'virement']]);
    expect(faits().mouvementsBancaires.map(estATraiter)).toEqual([false, true]);
  });
});

describe('les prélèvements publics', () => {
  const avec = (...m: MouvementBancaire[]): Faits => ({ ...base(), mouvementsBancaires: m });
  const cfe = (f: Faits) => f.echeances.find((e) => e.nature === 'cfe' && e.payeeLe === null)!;

  it('la CFE nommée garde son échéance, même quand un virement du même montant la précède', () => {
    const m = cfe(base()).montant;
    const f = avec(ligne('2026-12-14', 'VIR INCONNU DEMO', -m), ligne('2026-12-15', 'PRLV DGFIP CFE', -m));
    expect(lire(f).map(dit)).toEqual(['? · Inconnu Demo · premiere_fois', expect.stringMatching(/^cfe · [^·]+$/u)]);
  });

  it('sans la ligne qui la nomme, le virement de ce montant se demande au lieu de se ranger ailleurs', () => {
    expect(lire(avec(ligne('2026-12-14', 'VIR INCONNU DEMO', -cfe(base()).montant)))[0]?.doute).toBe('echeance_en_face');
  });

  it('« PRLV DGFIP » d’un montant inconnu : TVA, impôt ou CFE, à toi de dire', () => {
    expect(dit(lire(avec(ligne('2026-12-14', 'PRLV DGFIP DEMO', -512)))[0])).toBe('? · Dgfip Demo · quelle_dette');
  });

  it('enregistrée, l’échéance est payée au montant prélevé ; reprise, elle redevient due et se redemande', () => {
    const e = cfe(base());
    const l = ligne('2026-12-15', 'PRLV DGFIP CFE', -e.montant - 1);
    poser(avec(l));
    expect(enregistrerLesRangees()).toMatchObject({ lignes: 1, echeances: 1 });
    expect(faits().echeances.find((x) => x.id === e.id)).toMatchObject({ payeeLe: '2026-12-15', montantPaye: e.montant + 1 });
    expect(reprendreLesLignes([l.id])).toBeNull();
    expect(faits().echeances.find((x) => x.id === e.id)?.payeeLe).toBeNull();
    expect(lire(faits())[0]?.doute).toBe('reprise');
    expect(enregistrerLesRangees().lignes).toBe(0);
  });
});

describe('les dépenses', () => {
  const serie = (libelle: string, montants: readonly number[], premier = 10): MouvementBancaire[] =>
    montants.map((m, i) => ligne(`2026-${String(premier + i).padStart(2, '0')}-05`, libelle, -m));

  it('une série mensuelle devient UNE dépense qui revient, à son nom, avec toutes ses fois', () => {
    poser({ ...base(), mouvementsBancaires: serie('PRLV SEPA LOGICIEL EXEMPLE', [21.6, 21.6, 21.6]) });
    const avant = faits().depensesRecurrentes.length;
    expect(enregistrerLesRangees().lignes).toBe(3);
    const nee = faits().depensesRecurrentes.at(-1)!;
    expect(faits().depensesRecurrentes).toHaveLength(avant + 1);
    expect(nee).toMatchObject({ libelle: 'Logiciel Exemple', rythme: 'mois', montantTtc: 21.6, variable: false, depuis: '2026-10-05', jusquAu: null });
    expect(faits().depenses.filter((d) => d.recurrenteId === nee.id).map((d) => d.occurrenceLe)).toEqual(['2026-10-05', '2026-11-05', '2026-12-05']);
  });

  it('un abonnement arrêté au printemps ne s’attend plus', () => {
    poser({ ...base(), mouvementsBancaires: [...serie('PRLV SEPA LOGICIEL EXEMPLE', [21.6, 21.6], 3), ligne('2026-12-10', 'CB BOUTIQUE DEMO', -30)] });
    enregistrerLesRangees();
    expect(faits().depensesRecurrentes.at(-1)?.jusquAu).toBe('2026-04-05');
  });

  it('un achat par carte se note seul, sans facture ; repris, il s’en va', () => {
    const l = ligne('2026-12-11', 'CB BOUTIQUE INFORMATIQUE DEMO', -1299);
    poser({ ...base(), mouvementsBancaires: [l] });
    const avant = faits().depenses.length;
    enregistrerLesRangees();
    expect(faits().depenses.at(-1)).toMatchObject({ categorie: 'Matériel', montantTtc: 1299, justificatifId: null, tauxSuppose: true });
    reprendreLesLignes([l.id]);
    expect(faits().depenses).toHaveLength(avant);
  });

  it('un achat déjà noté se retrouve au lieu de se compter deux fois', () => {
    const f = base();
    const d = { ...f.depenses[0]!, id: 'deja', libelle: 'Ordinateur', montantTtc: euros(1299), payeeLe: dateISO('2026-11-20'), recurrenteId: null, rapprochement: 'en_attente' as const };
    poser({ ...f, depenses: [...f.depenses, d], mouvementsBancaires: [ligne('2026-12-11', 'CB BOUTIQUE INFORMATIQUE DEMO', -1299)] });
    enregistrerLesRangees();
    expect(faits().depenses).toHaveLength(f.depenses.length + 1);
    expect(faits().mouvementsBancaires[0]).toMatchObject({ rapprocheAvec: 'deja', classement: 'seule_notee' });
  });

  it('ce qui n’a jamais été vu se demande ; répondu une fois, la suivante se range pareil', () => {
    const [a, b] = [ligne('2026-12-06', 'VIR M EXEMPLE', -380), ligne('2026-12-12', 'VIR M EXEMPLE', -95)];
    poser({ ...base(), mouvementsBancaires: [a, b] });
    expect(lire(faits()).map((x) => x.doute)).toEqual(['premiere_fois', 'premiere_fois']);
    noterAutreDepense(a.id, 'Honoraires');
    expect(lire(faits()).map(dit)).toEqual(['ponctuelle · Honoraires']);
  });
});

describe('la TVA d’un achat venu du relevé', () => {
  it('est supposée, sauf l’assurance et la mutuelle qui n’en portent pas', () => {
    expect(tauxPresume('PRLV SEPA MUTUELLE DEMO', null)).toEqual({ tauxTva: 0 });
    expect(tauxPresume('CB RESTAURANT DEMO', 'Repas')).toEqual({ tauxTva: 0.1, tauxSuppose: true });
    expect(tauxPresume('CB BOUTIQUE', null)).toEqual({ tauxTva: 0.2, tauxSuppose: true });
  });

  it('ne se récupère pas avec la facture seule : il faut l’avoir lue dessus', () => {
    poser({ ...base(), mouvementsBancaires: [ligne('2026-12-11', 'CB BOUTIQUE INFORMATIQUE DEMO', -120)] });
    enregistrerLesRangees();
    const id = faits().depenses.at(-1)!.id;
    attacherJustificatif(id, 'piece-1');
    const tva = () => etatAchats(faits()).lignes.find((l) => l.depense.id === id)!.tva;
    expect(tva()).toMatchObject({ recuperable: 0, motifNonRecuperable: 'taux_a_confirmer' });
    confirmerTaux(id);
    expect(tva().recuperable).toBeCloseTo(20, 2);
    expect(faits().depenses.at(-1)?.tauxSuppose).toBeNull();
  });
});

describe('ce qu’on se verse, et l’autre compte', () => {
  it('le virement habituel se range ; avec le montant d’un acompte en plus, il se demande', () => {
    const f = { ...base(), echeances: [{ id: 'acompte', nature: 'impot' as const, montant: euros(150), echeanceLe: dateISO('2026-12-15'), payeeLe: null, montantPaye: null, exercice: 2026 }] };
    const verse = ligne('2026-11-09', 'VIR COMPTE PERSO DEMO', -3000, { sansContrepartie: 'remuneration' });
    const seul = { ...f, mouvementsBancaires: [verse, ligne('2026-12-09', 'VIR COMPTE PERSO DEMO', -3000)] };
    expect(lire(seul).map(dit)).toEqual(['remuneration · Versé sur ton compte perso']);
    const avecImpot = { ...f, mouvementsBancaires: [verse, ligne('2026-12-09', 'VIR COMPTE PERSO DEMO', -3150)] };
    expect(lire(avecImpot)[0]?.doute).toBe('part_impot');
  });

  /* Au premier import rien n'est classé, et c'est là que la part d'impôt se
     cherche : elle n'apparaissait qu'au deuxième relevé. */
  it('au premier relevé, les virements encore en attente disent déjà l’habitude', () => {
    const b = base();
    const f = {
      ...b, entreprise: { ...b.entreprise, prenom: 'Camille', nom: 'Demo' },
      echeances: [{ id: 'acompte', nature: 'impot' as const, montant: euros(150), echeanceLe: dateISO('2026-12-15'), payeeLe: null, montantPaye: null, exercice: 2026 }],
      mouvementsBancaires: [ligne('2026-10-09', 'VIR CAMILLE DEMO', -3000), ligne('2026-11-09', 'VIR CAMILLE DEMO', -3000), ligne('2026-12-09', 'VIR CAMILLE DEMO', -3150)]
    };
    const lues = lire(f);
    expect(lues.map((x) => x.doute)).toEqual([null, null, 'part_impot']);
    expect(lues[2]?.partage).toMatchObject({ pourToi: 3000, impot: 150 });
  });

  it('des frais de banque comptent dans le solde, sans dépense', () => {
    poser({ ...base(), mouvementsBancaires: [ligne('2026-12-08', 'FRAIS TENUE DE COMPTE', -6.5)] });
    const avant = faits().depenses.length;
    enregistrerLesRangees();
    expect(faits().depenses).toHaveLength(avant);
    expect(faits().mouvementsBancaires[0]?.sansContrepartie).toBe('autre');
  });
});
