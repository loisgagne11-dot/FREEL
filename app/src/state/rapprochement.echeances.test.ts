import { beforeEach, describe, expect, it } from 'vitest';
import { type Mois, dateISO, euros, mois } from '../domain/types';
import { type MouvementBancaire, candidatsPour, echeanceDuDebit } from '../domain/calculs/banque';
import type { Echeance } from '../domain/calculs/provisions';
import { periodeCourante } from '../domain/calculs/periode';
import { type Faits, type Recette, faitsVides } from './schema';
import { useFaits } from './store';
import { solde } from './selecteurs';
import { impotRevenuAProvisionner } from './selecteurs.pilote';
import { ecrituresRapprochables } from './selecteurs.rapprochement';
import { suiviRapprochement } from './selecteurs.achats.suivi';
import { moisConstate } from './selecteurs.tresorerie';
import { marquerSansContrepartie, rapprocherMouvement } from './ecritures.achats';
import { enregistrerPaiement, supprimerEcheance } from './ecritures.echeances';
import { chargerJeu, le } from '../test/jeu-d-essai';

/**
 * UN MOUVEMENT DU COMPTE NE COMPTE QU'UNE FOIS (décision 41).
 *
 * 10 000 € au départ, 2 000 € d'URSSAF prélevés : il reste 8 000 €. Faute de
 * candidat, le prélèvement se classait « sans contrepartie » et le solde
 * tombait à 6 000 €, avec 4 000 € de charges dans le mois.
 */
const JUILLET = mois('2026-07') as Mois;
const debit = (m: Partial<MouvementBancaire> = {}): MouvementBancaire => ({
  id: 'mv', date: dateISO('2026-07-31'), libelle: 'PRLV DEMO', montant: euros(-2_000),
  rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...m
});
const echeance = (m: Partial<Echeance> = {}): Echeance => ({
  id: 'ech', nature: 'urssaf', montant: euros(2_000), echeanceLe: dateISO('2026-07-31'),
  payeeLe: null, montantPaye: null, periode: null, ...m
});
const facture = (m: Partial<Recette> = {}): Recette => ({
  id: 'rec', clientNom: 'Client Fictif', libelle: 'Prestation', montant: euros(1_000), tvaCollectee: euros(200),
  emiseLe: dateISO('2026-06-30'), encaisseeLe: null, modeReglement: null, numero: 'F-1', ...m
});
const faits = (m: Partial<Faits> = {}): Faits => ({
  ...faitsVides(), soldeInitial: euros(10_000), soldeInitialAu: dateISO('2026-06-30'), ...m
});
const poser = (m: Partial<Faits>): void => { useFaits.setState({ faits: faits(m) }); };
const lus = (): Faits => useFaits.getState().faits;
const candidats = (f: Faits, i = 0): readonly string[] =>
  candidatsPour(f.mouvementsBancaires[i]!, ecrituresRapprochables(f)).map((e) => e.id);

beforeEach(() => { useFaits.getState().initialiser(null); });

describe('un débit retrouve son échéance', () => {
  it('payée : la rapprocher laisse 8 000 € au compte et 2 000 € de charges, pas 6 000 € et 4 000 €', () => {
    poser({ echeances: [echeance({ payeeLe: dateISO('2026-07-31') })], mouvementsBancaires: [debit()] });
    expect(candidats(lus())).toEqual(['ech']);
    rapprocherMouvement('mv', 'ech');
    expect(solde(lus())).toBe(8_000);
    expect(moisConstate(lus(), JUILLET).chargesActivite).toBe(2_000);
  });

  it('impayée : un seul geste écrit la date du débit et le lien', () => {
    poser({ echeances: [echeance()], mouvementsBancaires: [debit({ date: dateISO('2026-08-03') })] });
    let ecritures = 0;
    const arret = useFaits.subscribe(() => { ecritures += 1; });
    expect(rapprocherMouvement('mv', 'ech')).toBeNull();
    arret();
    expect(ecritures).toBe(1);
    expect(lus().echeances[0]).toMatchObject({ payeeLe: '2026-08-03', montantPaye: null });
    expect(lus().mouvementsBancaires[0]?.rapprocheAvec).toBe('ech');
    expect(solde(lus())).toBe(8_000);
  });

  it('écrit le montant payé quand le débit diffère de l’appel', () => {
    poser({ echeances: [echeance()], mouvementsBancaires: [debit({ montant: euros(-2_050) })] });
    rapprocherMouvement('mv', 'ech');
    expect(lus().echeances[0]?.montantPaye).toBe(2_050);
    expect(solde(lus())).toBe(7_950);
  });

  it('refuse un débit daté de demain, sans rien écrire', () => {
    poser({ echeances: [echeance()], mouvementsBancaires: [debit({ date: dateISO('2999-01-01') })] });
    expect(rapprocherMouvement('mv', 'ech')).toMatch(/pas encore arrivée/);
    expect(lus().mouvementsBancaires[0]?.rapprocheAvec).toBeNull();
    expect(lus().echeances[0]?.payeeLe).toBeNull();
  });

  it.each(['urssaf', 'tva', 'cfe', 'impot'] as const)('%s : la nature n’y change rien', (nature) => {
    expect(candidats(faits({ echeances: [echeance({ nature })], mouvementsBancaires: [debit()] }))).toEqual(['ech']);
  });

  it('une échéance impayée se retrouve des mois après, pas des mois avant', () => {
    const au = (date: string) => candidats(faits({ echeances: [echeance()], mouvementsBancaires: [debit({ date: dateISO(date) })] }));
    expect(au('2026-11-15')).toEqual(['ech']);
    expect(au('2026-07-05')).toEqual(['ech']);
    expect(au('2026-05-31')).toEqual([]);
  });

  it('de quatre acomptes égaux, le plus proche en date vient en tête', () => {
    const acompte = (m: string): Echeance => echeance({ id: m, nature: 'impot', montant: euros(150), echeanceLe: dateISO(`2026-${m}-15`) });
    const f = faits({ echeances: ['09', '10', '11', '12'].map(acompte), mouvementsBancaires: [debit({ montant: euros(-150), date: dateISO('2026-11-16') })] });
    expect(candidats(f)[0]).toBe('11');
  });

  it('un crédit du même montant ne règle aucune échéance', () => {
    expect(candidats(faits({ echeances: [echeance()], mouvementsBancaires: [debit({ montant: euros(2_000) })] }))).toEqual([]);
  });

  it('une ligne classée avant ce lot reste signalée ; rapprochée ou ignorée, non', () => {
    const f = faits({ echeances: [echeance()] });
    const e = ecrituresRapprochables(f);
    expect(echeanceDuDebit(debit({ sansContrepartie: 'autre' }), e)?.id).toBe('ech');
    expect(echeanceDuDebit(debit({ rapprocheAvec: 'x' }), e)).toBeNull();
    expect(echeanceDuDebit(debit({ ignoree: true }), e)).toBeNull();
  });

  it('Achats propose l’échéance, et non de créer une dépense', () => {
    const f = faits({ echeances: [echeance()], mouvementsBancaires: [debit()] });
    expect(suiviRapprochement(f, periodeCourante('tout')).operations[0]?.action)
      .toMatchObject({ type: 'pointer', ecritureId: 'ech', nature: 'echeance', aPayer: true });
  });
});

describe('le lien se défait sans perdre d’argent', () => {
  it('« Défaire » reprend le paiement que le geste avait écrit', () => {
    poser({ echeances: [echeance()], mouvementsBancaires: [debit()] });
    rapprocherMouvement('mv', 'ech');
    rapprocherMouvement('mv', null);
    expect(lus().echeances[0]).toMatchObject({ payeeLe: null, montantPaye: null });
    expect(candidats(lus())).toEqual(['ech']);
  });

  it('« Défaire » garde un paiement saisi à une autre date que la ligne', () => {
    poser({ echeances: [echeance({ payeeLe: dateISO('2026-07-29') })], mouvementsBancaires: [debit()] });
    rapprocherMouvement('mv', 'ech');
    rapprocherMouvement('mv', null);
    expect(lus().echeances[0]?.payeeLe).toBe('2026-07-29');
  });

  it.each([
    ['repasser l’échéance à payer', () => enregistrerPaiement('ech', null, null)],
    ['supprimer l’échéance', () => supprimerEcheance('ech')]
  ])('%s rend la ligne à la file', (_nom, geste) => {
    poser({ echeances: [echeance()], mouvementsBancaires: [debit()] });
    rapprocherMouvement('mv', 'ech');
    geste();
    expect(lus().mouvementsBancaires[0]?.rapprocheAvec).toBeNull();
  });
});

describe('l’impôt, entre le compte pro et le compte personnel', () => {
  // Rapproché, l'acompte ne compte que par l'échéance ; écartée parce qu'un
  // virement « pour l'impôt » existe la même année, il ne comptait plus nulle part.
  it('un acompte que le relevé pro porte reste compté quand un virement perso existe aussi', () => {
    poser({
      echeances: [echeance({ nature: 'impot', montant: euros(150) })],
      mouvementsBancaires: [debit({ montant: euros(-150) }), debit({ id: 'perso', montant: euros(-600), sansContrepartie: 'remuneration', impot: { montant: euros(600), exercice: 2026 } })]
    });
    // Proposé même alors (lot 83) : sans candidat, les 150 € partis revenaient au solde.
    expect(candidats(lus())).toEqual(['ech']);
    rapprocherMouvement('mv', 'ech');
    expect(solde(lus())).toBe(9_250);
  });

  it('et la provision retranche les deux', () => {
    const jeu = chargerJeu();
    const perso = debit({ id: 'perso', date: dateISO('2026-09-10'), montant: euros(-1_000), sansContrepartie: 'remuneration', impot: { montant: euros(1_000), exercice: 2026 } });
    const ir = (mv: readonly MouvementBancaire[]): number => {
      const r = impotRevenuAProvisionner({ ...jeu, mouvementsBancaires: mv }, le(2026, 12, 15));
      return r === undefined || r.statut === 'refuse' ? Number.NaN : r.valeur;
    };
    const acompte = debit({ id: 'pro', date: dateISO('2026-11-16'), montant: euros(-150), rapprocheAvec: 'ech-impot-acompte-11' });
    expect(ir([perso]) - ir([perso, acompte])).toBeCloseTo(150, 2);
  });
});

describe('un encaissement TTC retrouve sa facture', () => {
  const credit = debit({ montant: euros(1_200) });

  it('déjà encaissée : 1 200 € reçus trouvent la facture de 1 000 € HT', () => {
    expect(candidats(faits({ recettes: [facture({ encaisseeLe: dateISO('2026-07-31') })], mouvementsBancaires: [credit] })))
      .toEqual(['rec']);
  });

  it('pas encore encaissée : Achats propose de l’encaisser', () => {
    const f = faits({ recettes: [facture()], mouvementsBancaires: [credit] });
    expect(suiviRapprochement(f, periodeCourante('tout')).operations[0]?.action)
      .toMatchObject({ type: 'associer', recetteId: 'rec', encaisser: true });
  });

  it('TVA prise en dedans : le reçu ne change pas, il ne s’y ajoute rien', () => {
    const r = facture({
      montant: euros(1_200), tvaCollectee: null, encaisseeLe: dateISO('2026-07-31'),
      tvaEnDedans: { taux: 0.2, le: dateISO('2026-07-31') }
    });
    expect(candidats(faits({ recettes: [r], mouvementsBancaires: [credit] }))).toEqual(['rec']);
  });

  it('un avoir remboursé retrouve son débit, TTC, et ne se retire pas deux fois', () => {
    poser({
      recettes: [facture({
        id: 'avoir', montant: euros(-1_000), tvaCollectee: euros(-200),
        encaisseeLe: dateISO('2026-07-31'), annuleEcriture: 'rec'
      })],
      mouvementsBancaires: [debit({ montant: euros(-1_200) })]
    });
    expect(candidats(lus())).toEqual(['avoir']);
    rapprocherMouvement('mv', 'avoir');
    expect(solde(lus())).toBe(8_800);
  });
});

describe('les débits que personne n’a classés', () => {
  it('le mois les dit, à côté des charges et jamais dedans', () => {
    const f = faits({ mouvementsBancaires: [
      debit({ montant: euros(-46.8) }), debit({ id: 'b', montant: euros(-42) }), debit({ id: 'credit', montant: euros(500) }),
      debit({ id: 'aout', date: dateISO('2026-08-01') }), debit({ id: 'classe', sansContrepartie: 'remuneration' })
    ] });
    const m = moisConstate(f, JUILLET);
    expect(m.arrive?.aClasser).toEqual({ nombre: 2, montant: 88.8 });
    expect(m.chargesActivite).toBe(0);
  });

  it('classés, ils n’y sont plus', () => {
    poser({ mouvementsBancaires: [debit()] });
    marquerSansContrepartie('mv', 'autre');
    expect(moisConstate(lus(), JUILLET).arrive?.aClasser.nombre).toBe(0);
  });
});
