import { describe, expect, it } from 'vitest';
import { type DateISO, dateISO, euros, mois, ratio } from '../domain/types';
import { tvaDueDepuis } from '../domain/bareme/tva';
import type { Echeance } from '../domain/calculs/provisions';
import { type Faits, type Recette, faitsVides } from './schema';
import { ecritureDAnnulation } from '../domain/calculs/ecritureRecette';
import { caEncaisseAnnee, debutTvaEffectif, debutTvaLe, regimeTvaLe, solde, tvaAReverserDe, tvaDesDepensesPayees } from './selecteurs';
import { etatPilote } from './selecteurs.pilote';
import { aTraiter } from './selecteurs.aTraiter';
import { formuler } from '../domain/calculs/aTraiter.libelles';
import { regimeTvaAu } from './selecteurs.achats';
import { dossierTvaDuTrimestre, etatArgent } from './selecteurs.argent';
import { emetteurDe } from './selecteurs.facture';
import { casesDeTva, montantDeclaration, montantDuDossierTva } from './selecteurs.obligations';
import { livreRecettesCsv } from '../domain/calculs/livreRecettesCsv';
import { poidsParClientEntre } from './selecteurs.activite';

/*
 * Prestations de services (BNC) : franchise 37 500 €, seuil majoré 41 250 €.
 * Valeurs fictives.
 */
let n = 0;
const recette = (encaisseeLe: string, montant: number, o: Partial<Recette> = {}): Recette => {
  n += 1;
  return {
    id: `r${n}`, clientNom: 'Client démo', libelle: 'Prestation', montant: euros(montant),
    emiseLe: dateISO(encaisseeLe), encaisseeLe: dateISO(encaisseeLe),
    modeReglement: 'virement', numero: `F-${n}`, ...o
  };
};

/** 5 000 € encaissés chaque mois de 2026, de janvier à `jusqu` inclus. */
const chaqueMois = (jusqu: number): Recette[] => Array.from({ length: jusqu }, (_, i) =>
  recette(`2026-${String(i + 1).padStart(2, '0')}-10`, 5000));

const faits = (modif: Partial<Faits> = {}): Faits => ({
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01') },
  ...modif
});

const encaissements = (recettes: readonly Recette[]) => recettes.map((r) => ({
  encaisseeLe: r.encaisseeLe as DateISO, montant: r.montant
}));

const date = (r: ReturnType<typeof tvaDueDepuis>) => (r.statut === 'refuse' ? 'refus' : r.valeur?.mois ?? null);

/**
 * LA DATE DE TVA SE DÉDUIT DES ENCAISSEMENTS, ANNÉE PAR ANNÉE.
 */
describe('mois depuis lequel la TVA est due', () => {
  it('date le franchissement du seuil majoré en cours d’année', () => {
    // 40 000 € fin août, 45 000 € fin septembre : septembre.
    expect(date(tvaDueDepuis(encaissements(chaqueMois(9)), 'BNC', dateISO('2025-01-01'))))
      .toBe('2026-09');
  });

  it('date le 1er janvier quand la franchise a été perdue l’année d’avant', () => {
    const an2025 = [recette('2025-06-10', 20000), recette('2025-11-10', 19000)];
    expect(date(tvaDueDepuis(encaissements(an2025), 'BNC', dateISO('2025-01-01'))))
      .toBe('2026-01');
  });

  it('ne date rien sous les seuils', () => {
    expect(date(tvaDueDepuis(encaissements(chaqueMois(4)), 'BNC', dateISO('2025-01-01'))))
      .toBeNull();
  });
});

/**
 * UNE SEULE SOURCE POUR LES FACTURES ET LES DÉPENSES.
 *
 * Si la règle sautait, le franchissement resterait sans effet tant que le mois
 * n'est pas saisi à la main : les factures partiraient « en franchise » alors
 * que la TVA est due, réputées TTC — la TVA à reverser de sa poche.
 */
describe('régime de TVA effectif', () => {
  const franchi = faits({ recettes: chaqueMois(9) });

  it('suit le franchissement sans attendre la saisie', () => {
    expect(debutTvaEffectif(franchi)).toBe('2026-09');
    expect(regimeTvaAu(franchi, mois('2026-08'))).toBe('franchise');
    expect(regimeTvaAu(franchi, mois('2026-10'))).toBe('assujetti');
  });

  it('retient l’option quand elle est antérieure au franchissement', () => {
    const opte = faits({
      recettes: chaqueMois(9),
      entreprise: { ...franchi.entreprise, tvaDepuis: mois('2026-03') }
    });
    expect(debutTvaEffectif(opte)).toBe('2026-03');
  });

  it('fait porter la TVA aux factures émises après le franchissement', () => {
    expect(emetteurDe(franchi, new Date('2026-08-20T10:00:00')).enFranchise).toBe(true);
    expect(emetteurDe(franchi, new Date('2026-10-05T10:00:00')).enFranchise).toBe(false);
  });
});

/**
 * LES FACTURES ÉMISES SANS TVA APRÈS LE FRANCHISSEMENT SE RÉGULARISENT.
 *
 * « Seuil majoré franchi » ne disait pas quoi faire. Le sujet compte les
 * factures concernées, et retombe quand on les a annulées par un avoir.
 */
describe('factures à régulariser', () => {
  const octobre = new Date('2026-10-20T10:00:00');
  const sujet = (f: Faits) => aTraiter(f, octobre).find((s) => s.id === 'tva-a-regulariser');

  it('compte les factures émises sans TVA depuis le franchissement', () => {
    const f = faits({ recettes: [...chaqueMois(9), recette('2026-10-05', 3000)] });
    // Septembre (le mois du franchissement) et octobre, sans TVA.
    expect(sujet(f)?.nombre).toBe(2);
    expect(aTraiter(f, octobre).some((s) => s.id === 'seuil-tva')).toBe(false);
  });

  it('ne compte ni une facture avec TVA, ni un client hors de France, ni une facture annulée', () => {
    const avecTva = recette('2026-10-05', 3000, { tvaCollectee: euros(600) });
    const etranger = recette('2026-10-06', 2000, { clientNom: 'Client Allemagne' });
    const base = chaqueMois(9);
    const septembre = base[8] as Recette;
    const avoir = recette('2026-10-07', -5000, { annuleEcriture: septembre.id });
    const f = faits({
      recettes: [...base, avecTva, etranger, avoir],
      clients: [{
        id: 'c-de', nom: 'Client Allemagne', adresse: '', siret: '', email: '',
        delaiPaiement: 'net_30', pays: 'Allemagne', tvaIntracom: 'DE000000000'
      }] as never
    });
    expect(sujet(f)).toBeUndefined();
  });
});

/**
 * LA TVA ENCAISSÉE N'EST PAS À SOI, ET ELLE NE DISPARAÎT PAS DEUX FOIS.
 *
 * Le solde ne comptait que le hors-taxe : sur une facture de 1 000 € HT payée
 * 1 200 €, il manquait 200 € au solde, puis le reversement les retranchait une
 * seconde fois — 800 € calculés pour 1 000 € réels. Et rien ne gardait la TVA
 * de côté entre l'encaissement et le reversement.
 */
describe('TVA encaissée', () => {
  const facture = recette('2026-10-05', 1000, { tvaCollectee: euros(200) });
  const base = faits({
    soldeInitial: euros(5000),
    soldeInitialAu: dateISO('2026-09-30'),
    recettes: [facture],
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01'), tvaDepuis: mois('2026-01') }
  });
  const quand = new Date('2026-10-20T10:00:00');
  const appel: Echeance = {
    id: 'tva-t4', nature: 'tva', montant: euros(200),
    echeanceLe: dateISO('2026-10-24'), payeeLe: null, montantPaye: null
  };

  it('compte au solde ce que le client a versé, TVA comprise', () => {
    expect(solde(base)).toBe(6200);
  });

  it('garde la TVA de côté jusqu’à son reversement, sans la compter deux fois', () => {
    const avant = etatPilote(base, [], quand);
    expect(avant.provisionsParNature.tva).toBe(200);

    // L'appel saisi : la même dette passe au volet 1, pas en plus.
    const appelee = faits({ ...base, echeances: [appel] });
    expect(etatPilote(appelee, [appel], quand).provisionsParNature.tva).toBe(200);
  });

  // La propriété qui compte : encaisser puis reverser la TVA ne change pas ce
  // qu'on peut se verser. Avant, le reversement le faisait baisser de 200 €.
  it('ne fait varier le versable ni à l’encaissement ni au reversement', () => {
    // La référence : la même somme pour une prestation d'avant le passage, en
    // franchise. Dite « TVA 0 » d'après le passage, elle doit 1 000 × 20/120
    // depuis le lot 69 bis, et ne servait plus de témoin.
    const sansFacture = faits({ ...base, recettes: [recette('2026-10-05', 1000, { moisFacture: mois('2025-12') })] });
    const payee = { ...appel, payeeLe: dateISO('2026-10-24') };
    const reversee = faits({ ...base, echeances: [payee] });

    const versable = (f: Faits, e: readonly Echeance[]) => etatPilote(f, e, quand).tresorerie.versable;
    expect(versable(base, [])).toBeCloseTo(versable(sansFacture, []), 2);
    expect(versable(reversee, [payee])).toBeCloseTo(versable(sansFacture, []), 2);
  });
});

/**
 * LA TVA D'UN AVOIR SE RÉGULARISE AU TRIMESTRE DE L'AVOIR.
 *
 * L'annulation ne reprenait que le hors-taxe, et le dossier écartait les
 * avoirs : une facture de 1 000 € HT + 200 € de TVA, encaissée en mars puis
 * annulée en mai, laissait 200 € « collectés » pour toujours. La TVA déclarée
 * au premier trimestre ne revenait jamais au deuxième.
 */
describe('TVA des avoirs', () => {
  const mars = recette('2026-03-10', 1000, { tvaCollectee: euros(200) });
  const avoir = ecritureDAnnulation(mars, dateISO('2026-05-12'), `${mars.id}-annulation`) as Recette;
  const f = faits({
    recettes: [mars, avoir],
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01'), tvaDepuis: mois('2026-01') }
  });

  it('reprend la TVA de la facture annulée, au signe opposé', () => {
    expect(avoir.montant).toBe(-1000);
    expect(avoir.tvaCollectee).toBe(-200);
  });

  it('laisse la facture à son trimestre et porte la régularisation à celui de l’avoir', () => {
    const t1 = dossierTvaDuTrimestre(f, dateISO('2026-01-01'), dateISO('2026-03-31'));
    const t2 = dossierTvaDuTrimestre(f, dateISO('2026-04-01'), dateISO('2026-06-30'));
    expect(t1.collectee).toBe(200);
    expect(t2.collectee).toBe(-200);
    expect(t2.baseHt).toBe(-1000);
    expect(t2.encaissements.map((e) => e.avoir)).toEqual([true]);
  });

  it('ne laisse plus rien à reverser une fois la facture annulée', () => {
    expect(tvaAReverserDe(f)).toBe(0);
  });
});

/*
 * LOT 69 — LE DROIT À DÉDUCTION NAÎT AU JOUR DU DÉPASSEMENT, PAS AU PREMIER
 * DU MOIS. 40 000 € encaissés fin août ; 5 000 € le 20 septembre font passer
 * le seuil majoré (41 250 €) : redevable le 20 septembre. Une dépense payée le
 * 5 septembre n'ouvre aucun droit ; payée le 25, si. Au mois, les deux
 * l'ouvraient. Le dossier (case 20) et la provision lisent la même règle.
 */
describe('déduction au jour du dépassement', () => {
  const achat = (id: string, payeeLe: string) => ({
    id, libelle: 'Fournitures', fournisseur: 'Papeterie démo', provenance: 'france' as const,
    montantTtc: euros(120), tauxTva: ratio(0.2), payeeLe: dateISO(payeeLe),
    justificatifId: `piece-${id}`, rapprochement: 'sans_banque' as const
  });
  const f = faits({
    recettes: [...chaqueMois(8), recette('2026-09-20', 5000)],
    depenses: [achat('avant', '2026-09-05'), achat('apres', '2026-09-25')]
  });

  it('date le passage au 20 septembre', () => {
    expect(debutTvaLe(f)).toBe('2026-09-20');
    expect(regimeTvaLe(f, dateISO('2026-09-19'))).toBe('franchise');
    expect(regimeTvaLe(f, dateISO('2026-09-20'))).toBe('assujetti');
  });

  it('ne déduit que la dépense payée après le passage, au dossier comme à la provision', () => {
    const d = dossierTvaDuTrimestre(f, dateISO('2026-07-01'), dateISO('2026-09-30'), new Date('2026-10-15T12:00:00'));
    // Le dossier ne liste que les achats qui déduisent quelque chose.
    expect(d.achats.map((a) => [a.id, a.tvaRecuperable])).toEqual([['apres', 20]]);
    expect(d.deductible).toBe(20);
    expect(tvaDesDepensesPayees(f).deductible).toBe(20);
  });

  /*
   * La prestation de septembre, encaissée sans TVA connue, en doit une prise
   * en dedans du reçu : 5 000 × 20/120. Comptée pour zéro, elle laissait « tu
   * peux te verser » trop haut. Les huit mois d'avant le passage n'en doivent
   * pas. Moins les 20 € déductibles du 25 septembre.
   */
  it('provisionne la TVA d’une prestation d’après le passage encaissée sans TVA', () => {
    expect(tvaAReverserDe(f)).toBeCloseTo(5000 * 0.2 / 1.2 - 20, 2);
  });

  /*
   * La facture d'août rédigée le 5 octobre, après un passage en septembre, ne
   * porte pas la TVA : la mention la rendrait due (CGI 283-3) sur une
   * prestation qui ne l'était pas. Lire le mois du jour fait tomber ce test.
   */
  it('n’ajoute pas la TVA à la facture d’une prestation d’avant le passage', () => {
    const le5octobre = new Date('2026-10-05T12:00:00');
    expect(emetteurDe(f, le5octobre, mois('2026-08')).enFranchise).toBe(true);
    expect(emetteurDe(f, le5octobre, mois('2026-09')).enFranchise).toBe(false);
  });
});

/**
 * UN PRÉDICAT, TROIS LECTEURS (lot 69 bis).
 *
 * Une facture émise par FREEL en franchise porte une TVA de 0 connue. Pour
 * une prestation d'après le passage, le compteur « à traiter » la comptait,
 * mais le dossier et la provision ne lisaient que la TVA nulle : elle leur
 * échappait. Les trois lisent désormais `tvaDueNonPortee`.
 */
describe('prestation d’après le passage portant une TVA de 0', () => {
  const octobre = new Date('2026-10-20T10:00:00');
  const zero = recette('2026-10-05', 3000, { tvaCollectee: euros(0) });
  const base = chaqueMois(9);
  const f = faits({ recettes: [...base, zero] });

  it('la compte au sujet, la provisionne et fait s’abstenir le dossier', () => {
    expect(aTraiter(f, octobre).find((s) => s.id === 'tva-a-regulariser')?.nombre).toBe(2);
    // Septembre (TVA nulle) et octobre (TVA 0) : les deux en dedans du reçu.
    expect(tvaAReverserDe(f)).toBeCloseTo(8000 * 0.2 / 1.2, 2);
    const d = dossierTvaDuTrimestre(f, dateISO('2026-10-01'), dateISO('2026-12-31'), octobre);
    const m = montantDuDossierTva(f, d, { verifieLe: dateISO('2026-10-20'), depuis: mois('2026-12'), source: '' });
    expect(m.statut).toBe('refuse');
  });

  it('ne provisionne rien sur une facture annulée par un avoir', () => {
    const avoir = recette('2026-10-07', -3000, { annuleEcriture: zero.id });
    const g = faits({ recettes: [...base, zero, avoir] });
    expect(tvaAReverserDe(g)).toBeCloseTo(5000 * 0.2 / 1.2, 2);
  });
});

/**
 * LES ACOMPTES PAYÉS SORTENT DE LA PROVISION, UNE FOIS (lot 69 bis, point 4).
 *
 * Vérifié, pas corrigé : `tvaAReverserDe` retranche toute échéance de TVA,
 * acompte compris. Le test garde la propriété — l'acompte de juillet puis le
 * solde de la CA12 soldent la TVA collectée, sans double retrait.
 */
describe('acomptes de TVA dans la provision', () => {
  const collectee = faits({
    recettes: [recette('2026-03-10', 15000, { tvaCollectee: euros(3000) })],
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01'), tvaDepuis: mois('2025-01') }
  });
  const acompte: Echeance = {
    id: 'acompte', nature: 'tva', montant: euros(1100), echeanceLe: dateISO('2026-07-16'),
    payeeLe: dateISO('2026-07-16'), montantPaye: euros(1100), obligation: 'tva-acompte-2026-07'
  };
  const solde: Echeance = {
    id: 'solde', nature: 'tva', montant: euros(1900), echeanceLe: dateISO('2027-05-04'),
    payeeLe: dateISO('2027-05-04'), montantPaye: euros(1900), obligation: 'ca12-2026'
  };

  it('retranche l’acompte payé, puis le solde, sans retrait double', () => {
    expect(tvaAReverserDe(collectee)).toBe(3000);
    expect(tvaAReverserDe({ ...collectee, echeances: [acompte] })).toBe(1900);
    expect(tvaAReverserDe({ ...collectee, echeances: [acompte, solde] })).toBe(0);
  });
});

/**
 * LA TVA À TA CHARGE (lot 69 bis) : le geste qui fixe la TVA en dedans du reçu.
 *
 * Planche validée le 11/12 : le document ne bouge pas, le hors-taxes et la
 * TVA se dérivent du reçu, au mois d'encaissement d'origine.
 */
describe('TVA à ta charge', () => {
  const octobre = new Date('2026-10-20T10:00:00');
  const base = chaqueMois(9);
  const sans = recette('2026-10-05', 3000, { tvaCollectee: euros(0) });
  const avant = faits({ recettes: [...base, sans] });
  const fixee = { ...sans, tvaEnDedans: { taux: 0.2, le: dateISO('2026-10-20') } };
  const apres = faits({ recettes: [...base, fixee] });

  /* La TVA supposée devient connue : la provision de TVA ne bouge pas. Le
     chiffre d'affaires du mois baisse de 500 € : les cotisations provisionnées
     et la déclaration URSSAF d'octobre baissent, le versable monte d'autant. */
  it('garde la provision de TVA, baisse les cotisations et la déclaration, monte le versable', () => {
    const solde = { soldeInitial: euros(60000), soldeInitialAu: dateISO('2025-12-31') };
    const a = etatPilote({ ...avant, ...solde }, [], octobre);
    const b = etatPilote({ ...apres, ...solde }, [], octobre);
    expect(b.provisionsParNature.tva).toBeCloseTo(a.provisionsParNature.tva, 2);
    expect(b.provisionsParNature.urssaf).toBeLessThan(a.provisionsParNature.urssaf);
    expect(b.tresorerie.versable).toBeGreaterThan(a.tresorerie.versable);
    const oct = (f: Faits) => { const m = montantDeclaration(f, [mois('2026-10')]); return m.statut === 'refuse' ? null : m.valeur; };
    expect((oct(avant) ?? 0) - (oct(apres) ?? 0)).toBeGreaterThan(0);
  });

  /* Le seuil se lit sur le REÇU : le geste posé sur la recette qui fait
     franchir ne doit pas faire reculer le passage qu'il suppose. */
  it('laisse la date du passage où elle est, même posé sur la recette du franchissement', () => {
    // 40 000 € à fin août, 1 400 € reçus le 10 septembre : 41 400 € franchissent
    // le seuil majoré (41 250 €) ; lus hors taxes (1 166,67 €), plus.
    const franchit = recette('2026-09-10', 1400, { tvaCollectee: euros(0) });
    const sansGeste = faits({ recettes: [...base.slice(0, 8), franchit] });
    const avecGeste = faits({ recettes: [...base.slice(0, 8), { ...franchit, tvaEnDedans: { taux: 0.2, le: dateISO('2026-10-20') } }] });
    expect(debutTvaLe(sansGeste)).toBe('2026-09-10');
    expect(debutTvaLe(avecGeste)).toBe('2026-09-10');
    // La jauge des seuils lit la même base : elle ne dit pas « sous le seuil »
    // à côté d'un passage daté.
    const jauge = (f: Faits) => {
      const a = etatArgent(f, [], new Date('2026-10-20T10:00:00'), 2026).seuils.assujettissementTva;
      return a.statut === 'refuse' ? null : a.valeur;
    };
    expect(jauge(avecGeste)).toEqual(jauge(sansGeste));
  });

  it('sort la pièce de l’abstention : 2 500 € hors taxes, 500 € de TVA', () => {
    const d = dossierTvaDuTrimestre(apres, dateISO('2026-10-01'), dateISO('2026-12-31'), octobre);
    const m = montantDuDossierTva(apres, d, { verifieLe: dateISO('2026-10-20'), depuis: mois('2026-12'), source: '' });
    expect(m.statut).toBe('hypothese');
    expect(d.collectee).toBe(500);
    expect(d.encaissements.find((p) => p.id === sans.id)?.montantHt).toBe(2500);
    expect(aTraiter(apres, octobre).find((s) => s.id === 'tva-a-regulariser')?.nombre).toBe(1);
  });

  it('baisse le chiffre d’affaires du mois d’origine, pas le solde', () => {
    expect(caEncaisseAnnee(avant, 2026) - caEncaisseAnnee(apres, 2026)).toBeCloseTo(500, 2);
    expect(solde(apres)).toBe(solde(avant));
  });

  it('s’annule avec la facture : un avoir après le geste rend zéro en HT, en TVA et en caisse', () => {
    const avoir = ecritureDAnnulation(fixee, dateISO('2026-11-02'), 'avoir');
    const f = faits({ recettes: [...base, fixee, avoir] });
    const g = faits({ recettes: base });
    expect(caEncaisseAnnee(f, 2026)).toBeCloseTo(caEncaisseAnnee(g, 2026), 2);
    expect(tvaAReverserDe(f)).toBeCloseTo(tvaAReverserDe(g), 2);
    expect(solde(f)).toBe(solde(g));
  });
});

/**
 * LES LECTEURS DE LA TVA À TA CHARGE (lot 69 bis) : chacun tombe sous sa
 * mutation. Une facture émise par FREEL en franchise porte des lignes à 0 % :
 * elles décrivent le document, pas la taxe due.
 */
describe('TVA à ta charge, ses lecteurs', () => {
  const base = chaqueMois(9);
  const fixee = recette('2026-10-05', 1200, {
    clientNom: 'Client démo', tvaCollectee: euros(0),
    lignes: [{ designation: 'Mission', quantite: 1, prixUnitaireHt: euros(1200), tauxTva: ratio(0) }],
    tvaEnDedans: { taux: 0.2, le: dateISO('2026-10-20') }
  });
  const f = faits({ recettes: [...base, fixee] });

  it('porte en 5A, au taux normal, 1 000 € de base et 200 € de taxe malgré des lignes à 0 %', () => {
    const c = casesDeTva(f, 'ca3', dateISO('2026-10-01'), dateISO('2026-10-31'), dateISO('2026-11-10'));
    const cases = c.groupes.flatMap((g) => g.cases);
    const a1 = cases.filter((x) => /^(A1|08)$/u.test(x.cases)).map((x) => (x.valeur.statut === 'refuse' ? null : x.valeur.valeur));
    // A1 (opérations imposables), puis 08 : base et taxe.
    expect(a1).toEqual([1000, 1000, 200]);
  });

  it('écrit au livre 1 000 € hors taxes et 200 € de TVA', () => {
    const csv = livreRecettesCsv([fixee]);
    const ligne = csv.split('\r\n').find((l) => l.includes(fixee.numero)) ?? '';
    expect(ligne).toMatch(/;1000,00;200,00;/u);
  });

  it('compte le hors-taxes au poids du client', () => {
    const poids = poidsParClientEntre(faits({ recettes: [fixee] }), mois('2026-10'), mois('2026-10'));
    expect(poids[0]?.montant).toBe(1000);
  });
});

/* Lot 69 bis : le compteur compte aussi les factures pas encore réglées, sur
   lesquelles le geste ne vaut pas (il prend la TVA en dedans du REÇU). Son
   texte dit donc les deux chemins. */
describe('le compteur « factures émises sans TVA »', () => {
  it('compte réglées et en attente, et dit le chemin de chacune', () => {
    const reglee = recette('2026-10-05', 1200, { tvaCollectee: euros(0) });
    const enAttente = { ...recette('2026-10-08', 800, { tvaCollectee: euros(0) }), encaisseeLe: null };
    const f = faits({ recettes: [...chaqueMois(9), reglee, enAttente] });
    const sujet = aTraiter(f, new Date('2026-10-20T10:00:00')).find((s) => s.id === 'tva-a-regulariser');
    expect(sujet?.nombre).toBe(3);
    const texte = sujet === undefined ? '' : formuler(sujet).contexte;
    expect(texte).toMatch(/Le mois du travail n’est pas noté sur ces factures : s’il est d’avant, tu ne dois rien/u);
    expect(texte).toMatch(/Pas encore réglée et la TVA est due : annule-la par un avoir/u);
  });
});
