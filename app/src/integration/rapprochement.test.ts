import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { estATraiter } from '../domain/calculs/banque.etat';
import { resteSurLAutreCompte } from '../domain/calculs/banque.regroupements';
import { type DateISO, type Euros, dateISO, euros, ratio } from '../domain/types';
import { ajouterDepense, rapprocherMouvement, supprimerDepense } from '../state/ecritures.achats';
import { importerReleve } from '../state/ecritures.carnet';
import { annulerClassement, classerLesSures } from '../state/ecritures.classement';
import { ajouterRecurrente, arreterRecurrente, classerEnAssurance, creerRecurrenteDepuis, rangerDansRecurrente } from '../state/ecritures.recurrentes';
import { encaisserEtRelier, reglerEcheance, regrouper } from '../state/ecritures.regroupements';
import type { Faits } from '../state/schema';
import { motifRefusExterieur } from '../state/schema.exterieur';
import { PREVUE, attendus, echeancesAttendues } from '../state/selecteurs.attendus';
import { lecteurDeLignes } from '../state/selecteurs.classement';
import { etatProjection } from '../state/selecteurs.argent';
import { moisConnus } from '../state/selecteurs.moisParMois';
import { etatPilote } from '../state/selecteurs.pilote';
import { echeanceAutreMontant, propositionsGroupees } from '../state/selecteurs.regroupements';
import { verificationDuSolde } from '../state/selecteurs.reglages';
import { useFaits } from '../state/store';
import brut from '../test/jeu-d-essai.json';

/**
 * Le rapprochement à plusieurs, les dépenses qui reviennent et l'achat noté
 * avant son relevé (lot 111, décision 63), sur le jeu d'essai au 15 décembre.
 *
 * Trois échéances de décembre à payer — CFE 214 €, impôt 150 €, TVA 1 136 € —,
 * soit 1 500 €, que deux virements de 900 et 600 € vers l'autre compte paient.
 */
const LE_15 = new Date('2026-12-15T09:00:00Z');
const faits = (): Faits => useFaits.getState().faits;
const pilote = () => etatPilote(faits(), undefined, LE_15).tresorerie;
const ligneDe = (id: string) => faits().mouvementsBancaires.find((m) => m.id === id)!;
const importer = (...l: [string, string, number][]): readonly string[] =>
  importerReleve(l.map(([date, libelle, montant]) => ({ date: dateISO(date), libelle, montant: euros(montant) })), 'cpt-pro-demo').nouvelles;
const VIR = 'VIR VERS COMPTE PRO DEMO';

const JEU: Faits = (() => {
  const f = brut as unknown as Faits;
  return {
    ...f,
    echeances: [
      ...f.echeances.map((e) => (e.id === 'ech-impot-acompte-12' ? { ...e, payeeLe: null } : e)),
      { id: 'ech-tva-10', nature: 'tva', montant: euros(1136), echeanceLe: dateISO('2026-12-14'), payeeLe: null, montantPaye: null }
    ],
    // Un relevé sans rien à trancher : chaque essai importe ses propres lignes.
    mouvementsBancaires: f.mouvementsBancaires.filter((m) => !estATraiter(m) && m.rapprocheAvec !== 'ech-impot-acompte-12')
  };
})();
const LES_TROIS = [{ id: 'ech-tva-10' }, { id: 'ech-cfe-2026' }, { id: 'ech-impot-acompte-12' }];

beforeEach(() => { vi.useFakeTimers({ now: LE_15, toFake: ['Date'] }); useFaits.setState({ faits: JEU }); });
afterEach(() => { vi.useRealTimers(); });

describe('deux virements vers l’autre compte pro, trois prélèvements', () => {
  const importerLesDeux = (): readonly string[] => importer(['2026-12-10', VIR, -900], ['2026-12-14', VIR, -600]);

  it('se proposent ensemble, en une question, et ne se classent jamais seuls', () => {
    const ids = importerLesDeux();
    expect(classerLesSures(ids, '2026-12-15')).toBe(0);
    const [p, ...reste] = propositionsGroupees(faits(), LE_15);
    expect(reste).toEqual([]);
    expect(p).toMatchObject({ nature: 'autre_compte', exacte: true });
    expect(p!.lignes.map((m) => m.id).sort()).toEqual([...ids].sort());
    expect(p!.ecritures.map((e) => e.id).sort()).toEqual(LES_TROIS.map((x) => x.id).sort());
  });

  /* Le T3 devient un fait le jour où il est payé, déclaré sans date : il entrait
     au dû de janvier, et la courbe y montrait « à toi » sous zéro. */
  it('payer un trimestre en décembre ne change aucun mois d’avant sa fin', () => {
    const passe = () => moisConnus(faits(), 2026, LE_15).slice(0, 8).map((m) => m?.aToi);
    const avant = passe();
    const [id] = importer(['2026-12-14', VIR, -5000]);
    const t3 = echeancesAttendues(faits(), LE_15).find((e) => /T3/.test(e.libelle))!;
    expect(regrouper('autre_compte', [id!], [{ id: t3.id, montant: t3.montant }])).toBeNull();
    expect(passe()).toEqual(avant);
  });

  /* L'erreur d'avant : virements « sans contrepartie » ET échéances payées
     sortaient du solde, et « à toi » perdait 1 500 € de trop. */
  it('« à toi » ne bouge pas d’un centime ; le solde et les provisions baissent d’autant', () => {
    const avant = pilote();
    const ids = importerLesDeux();
    expect(regrouper('autre_compte', ids, LES_TROIS)).toBeNull();
    const apres = pilote();
    expect(apres.dispo).toBeCloseTo(avant.dispo, 2);
    expect(apres.solde).toBeCloseTo(avant.solde - 1500, 2);
    expect(apres.provisions).toBeCloseTo(avant.provisions - 1500, 2);
    expect(faits().echeances.filter((e) => LES_TROIS.some((x) => x.id === e.id)).every((e) => e.payeeLe !== null)).toBe(true);
    expect(resteSurLAutreCompte(faits())).toBe(0);
  });

  it('88 € de trop restent sur l’autre compte, comptés dans le solde, et servent au prélèvement suivant', () => {
    const avant = pilote();
    const ids = importer(['2026-12-10', VIR, -900], ['2026-12-14', VIR, -688]);
    expect(regrouper('autre_compte', ids, LES_TROIS)).toBeNull();
    expect(resteSurLAutreCompte(faits())).toBe(88);
    expect(pilote().solde).toBeCloseTo(avant.solde - 1500, 2);
    expect(pilote().dispo).toBeCloseTo(avant.dispo, 2);
    // Le reste paie une échéance de 80 € sans nouveau virement ; 90 € ne tiennent pas.
    const ajouter = (id: string, montant: number): void => useFaits.setState({
      faits: { ...faits(), echeances: [...faits().echeances, { id, nature: 'impot', montant: euros(montant), echeanceLe: dateISO('2026-12-15'), payeeLe: null, montantPaye: null }] }
    });
    ajouter('ech-90', 90);
    expect(regrouper('autre_compte', [], [{ id: 'ech-90' }])).toBe('Il manque 2,00 € : les prélèvements dépassent ce que tu as viré.');
    ajouter('ech-80', 80);
    expect(regrouper('autre_compte', [], [{ id: 'ech-80' }])).toBeNull();
    expect(resteSurLAutreCompte(faits())).toBe(8);
    // Ce que le second prélèvement a pris ne se retire plus par le premier virement.
    expect(rapprocherMouvement(ids[0]!, null)).toMatch(/prélèvement plus récent/);
    expect(resteSurLAutreCompte(faits())).toBe(8);
  });

  it('refuse des prélèvements plus gros que ce qui a été viré, et n’écrit rien', () => {
    const ids = importer(['2026-12-10', VIR, -900]);
    const avant = faits();
    expect(regrouper('autre_compte', ids, LES_TROIS)).toMatch(/^Il manque 600,00 €/);
    expect(faits()).toBe(avant);
  });

  it('défaire rend les échéances dues et les lignes à trancher, elles et rien d’autre', () => {
    const avant = pilote();
    const ids = importerLesDeux();
    regrouper('autre_compte', ids, LES_TROIS);
    expect(rapprocherMouvement(ids[1]!, null)).toBeNull();
    expect(ids.every((id) => estATraiter(ligneDe(id)))).toBe(true);
    expect(faits().regroupements).toEqual([]);
    expect(faits().echeances.filter((e) => LES_TROIS.some((x) => x.id === e.id)).every((e) => e.payeeLe === null)).toBe(true);
    // Sans réponse, les deux virements ont quitté le compte, et les échéances restent dues.
    const vire = ids.reduce((s, id) => s + ligneDe(id).montant, 0);
    expect(pilote().dispo).toBeCloseTo(avant.dispo + vire, 2);
  });

  it('la banque a vu les virements, jamais les prélèvements faits ailleurs', () => {
    const avant = verificationDuSolde(faits())!;
    const ids = importer(['2026-12-10', VIR, -900], ['2026-12-14', VIR, -688]);
    regrouper('autre_compte', ids, LES_TROIS);
    const apres = verificationDuSolde(faits())!;
    expect(apres.freel).toBeCloseTo(avant.freel - 1588, 2);
    expect(apres.horsSolde).toBeCloseTo(-1588, 2);
  });

  it('un dossier exporté puis relu garde ses regroupements ; un paiement étranger au groupe est refusé', () => {
    regrouper('autre_compte', importerLesDeux(), LES_TROIS);
    const copie = JSON.parse(JSON.stringify(faits())) as Faits;
    expect(motifRefusExterieur(copie)).toBeNull();
    const [g] = copie.regroupements;
    expect(motifRefusExterieur({ ...copie, regroupements: [{ ...g!, payees: ['ech-urssaf-2025-t2'] }] })).not.toBeNull();
  });
});

describe('un prélèvement au montant que FREEL n’avait pas prévu', () => {
  it('une CFE dont l’avis n’a jamais été saisi se règle au montant prélevé', () => {
    useFaits.setState({ faits: { ...JEU, echeances: JEU.echeances.filter((e) => e.nature !== 'cfe') } });
    const prevue = echeancesAttendues(faits(), LE_15).find((e) => e.dette === 'cfe')!;
    expect(prevue).toMatchObject({ estimee: true, reglable: true });
    const [id] = importer(['2026-12-15', 'PRLV DGFIP CFE DEMO', -231]);
    expect(lecteurDeLignes(faits(), LE_15)(ligneDe(id!)).autreMontant?.id).toBe(prevue.id);
    expect(reglerEcheance(id!, prevue.id)).toBeNull();
    expect(faits().echeances.filter((e) => e.nature === 'cfe')).toMatchObject([{ montant: 231, payeeLe: '2026-12-15' }]);
  });

  it('une TVA calculée se règle au montant prélevé, et cesse d’être estimée', () => {
    useFaits.setState({ faits: { ...JEU, echeances: JEU.echeances.filter((e) => e.nature !== 'tva'), entreprise: { ...JEU.entreprise, regimeTva: 'reel_normal', ca3Mensuelle: true } } });
    const prevue = echeancesAttendues(faits(), LE_15).find((e) => e.estimee && e.dette === 'tva' && e.reglable && e.montantConnu)!;
    const preleve = euros(prevue.montant + 12);
    const [id] = importer(['2026-12-15', 'PRLV DGFIP TVA DEMO', -preleve]);
    const question = echeanceAutreMontant(ligneDe(id!), echeancesAttendues(faits(), LE_15));
    expect(question).not.toBeNull();
    expect(reglerEcheance(id!, prevue.id)).toBeNull();
    const ecrite = faits().echeances.find((e) => e.id === ligneDe(id!).rapprocheAvec);
    expect(ecrite).toMatchObject({ nature: 'tva', montant: preleve, payeeLe: '2026-12-15' });
    expect(echeancesAttendues(faits(), LE_15).some((e) => e.id === prevue.id)).toBe(false);
    expect(prevue.id.startsWith(PREVUE)).toBe(true);
  });

  it('une échéance saisie à 1 136 € et prélevée 1 148 € se demande, puis se règle à 1 148 €', () => {
    const [id] = importer(['2026-12-15', 'PRLV DGFIP TVA DEMO', -1148]);
    expect(lecteurDeLignes(faits(), LE_15)(ligneDe(id!)).autreMontant?.id).toBe('ech-tva-10');
    expect(reglerEcheance(id!, 'ech-tva-10')).toBeNull();
    expect(faits().echeances.find((e) => e.id === 'ech-tva-10')).toMatchObject({ payeeLe: '2026-12-15', montantPaye: 1148 });
  });
});

describe('un virement de client pour deux factures', () => {
  const avecFactures = (): Euros => {
    const modele = JEU.recettes.find((r) => r.encaisseeLe !== null && r.numero !== '')!;
    const neuve = (id: string, montantHt: number) => ({ ...modele, id, numero: id, encaisseeLe: null, montant: euros(montantHt), tvaCollectee: euros(0), emiseLe: dateISO('2026-11-30') });
    useFaits.setState({ faits: { ...JEU, recettes: [...JEU.recettes, neuve('F-A', 1000), neuve('F-B', 640)] } });
    return euros(1640);
  };

  it('se propose, encaisse les deux à la date du virement, et n’encaisse rien si la somme est fausse', () => {
    const somme = avecFactures();
    const [bon, faux] = importer(['2026-12-15', 'VIR RECU AGENCE DEMO CONSEIL', somme], ['2026-12-14', 'VIR RECU DEMO', 1700]);
    const p = propositionsGroupees(faits(), LE_15).find((x) => x.lignes[0]!.id === bon)!;
    expect(p.ecritures.map((e) => e.id).sort()).toEqual(['F-A', 'F-B']);
    expect(encaisserEtRelier(faux!, ['F-A', 'F-B'])).toMatch(/écart/);
    expect(faits().recettes.filter((r) => r.id.startsWith('F-')).every((r) => r.encaisseeLe === null)).toBe(true);
    expect(encaisserEtRelier(bon!, ['F-A', 'F-B'])).toBeNull();
    expect(faits().recettes.filter((r) => r.id.startsWith('F-')).map((r) => r.encaisseeLe)).toEqual(['2026-12-15', '2026-12-15']);
    // Défaire délie, et ne désencaisse pas : le livre des recettes ne s'efface pas.
    expect(rapprocherMouvement(bon!, null)).toBeNull();
    expect(faits().recettes.filter((r) => r.id.startsWith('F-')).every((r) => r.encaisseeLe !== null)).toBe(true);
  });
});

describe('un achat noté avant son relevé', () => {
  const noter = (payeeLe: DateISO, montant = 1249): string => {
    ajouterDepense({
      libelle: 'Ordinateur', fournisseur: 'Informatique Demo', provenance: 'france', montantTtc: euros(montant), tauxTva: ratio(0.2),
      payeeLe, justificatifId: null, rapprochement: 'en_attente', compteId: null, categorie: 'Matériel'
    });
    return faits().depenses.at(-1)!.id;
  };

  it('se rapproche seul à l’import, et « Annuler » garde l’achat', () => {
    const d = noter(dateISO('2026-12-11'));
    const [id] = importer(['2026-12-14', 'CB INFORMATIQUE DEMO', -1249]);
    expect(classerLesSures([id!], '2026-12-15')).toBe(1);
    expect(ligneDe(id!).rapprocheAvec).toBe(d);
    annulerClassement(id!);
    expect(faits().depenses.some((x) => x.id === d)).toBe(true);
    expect(estATraiter(ligneDe(id!))).toBe(true);
  });

  it('payé un mois après sa facture, il se propose sans se classer', () => {
    const d = noter(dateISO('2026-11-14'));
    const [id] = importer(['2026-12-14', 'CB INFORMATIQUE DEMO', -1249]);
    expect(classerLesSures([id!], '2026-12-15')).toBe(0);
    expect(lecteurDeLignes(faits(), LE_15)(ligneDe(id!)).candidats.map((c) => c.id)).toEqual([d]);
    expect(rapprocherMouvement(id!, d)).toBeNull();
    supprimerDepense(d);
    expect(estATraiter(ligneDe(id!))).toBe(true);
  });
});

describe('une dépense qui revient', () => {
  const RC = { libelle: 'RC Pro', fournisseur: 'Assurance Demo', montantTtc: euros(42), variable: false, rythme: 'mois', depuis: dateISO('2026-12-10'), categorie: 'Assurance RC Pro', tauxTva: ratio(0), provenance: 'france' } as const;

  it('créée avant toute ligne, elle s’attend, puis se range seule à l’import', () => {
    const id = ajouterRecurrente(RC);
    expect(attendus(faits(), LE_15).filter((a) => a.type === 'recurrente').map((a) => a.date)).toEqual(['2026-12-10', '2027-01-10', '2027-02-10']);
    const [m] = importer(['2026-12-11', 'PRLV ASSURANCE DEMO 1211', -42]);
    expect(classerLesSures([m!], '2026-12-15')).toBe(1);
    expect(faits().depenses.find((d) => d.id === ligneDe(m!).rapprocheAvec)).toMatchObject({ recurrenteId: id, occurrenceLe: '2026-12-10', categorie: 'Assurance RC Pro', justificatifId: null });
    expect(attendus(faits(), LE_15).filter((a) => a.type === 'recurrente').map((a) => a.date)).toEqual(['2027-01-10', '2027-02-10']);
    // La banque dit son nom à elle : la fois suivante, il suffit.
    expect(faits().depensesRecurrentes[0]!.cle).toBe('prlv assurance demo');
  });

  it('née d’une ligne, elle range aussi celles qui attendaient', () => {
    const [nov, dec] = importer(['2026-11-10', 'PRLV ASSURANCE DEMO 1110', -42], ['2026-12-10', 'PRLV ASSURANCE DEMO 1210', -42]);
    expect(classerEnAssurance(nov!, 'Assurance Demo')).toBe(1);
    expect(estATraiter(ligneDe(dec!))).toBe(false);
    expect(faits().depensesRecurrentes).toHaveLength(1);
    expect(faits().reglesClassement).toEqual([]);
  });

  it('44 € au lieu de 42 € : elle demande, puis attend 44 €', () => {
    const [nov] = importer(['2026-11-10', 'PRLV ASSURANCE DEMO 1110', -42]);
    classerEnAssurance(nov!, 'Assurance Demo');
    const [dec] = importer(['2026-12-10', 'PRLV ASSURANCE DEMO 1210', -44]);
    expect(classerLesSures([dec!], '2026-12-15')).toBe(0);
    const { recurrente } = lecteurDeLignes(faits(), LE_15)(ligneDe(dec!));
    expect(recurrente).toMatchObject({ sure: false, occurrenceLe: '2026-12-10' });
    rangerDansRecurrente(dec!, recurrente!.recurrente.id, recurrente!.occurrenceLe);
    expect(faits().depensesRecurrentes[0]!.montantTtc).toBe(44);
  });

  it('dont le montant change à chaque fois, elle se range au libellé ; arrêtée, plus rien', () => {
    const [nov] = importer(['2026-11-10', 'PRLV ENERGIE DEMO 1110', -61.2]);
    creerRecurrenteDepuis(nov!, { ...RC, libelle: 'Électricité', fournisseur: 'Energie Demo', variable: true });
    const [dec] = importer(['2026-12-11', 'PRLV ENERGIE DEMO 1211', -83.4]);
    expect(classerLesSures([dec!], '2026-12-15')).toBe(1);
    annulerClassement(dec!);
    arreterRecurrente(faits().depensesRecurrentes[0]!.id, dateISO('2026-12-01'));
    expect(lecteurDeLignes(faits(), LE_15)(ligneDe(dec!)).recurrente).toBeNull();
    expect(faits().depenses.some((d) => d.libelle === 'Électricité')).toBe(true);
  });
});

describe('un virement à toi avec une part d’impôt', () => {
  it('ce que tu te verses d’habitude, plus une échéance d’impôt : le partage se propose', () => {
    // La dernière rémunération du jeu fait 3 000 € ; l'acompte de décembre, 150 €.
    const [id] = importer(['2026-12-15', 'VIR VERS COMPTE PERSONNEL DEMO', -3150]);
    const autres = importer(['2026-12-14', 'VIR VERS COMPTE PERSONNEL DEMO', -3170]);
    const lire = lecteurDeLignes(faits(), LE_15);
    expect(lire(ligneDe(id!)).partage).toMatchObject({ pourToi: 3000, impot: 150, exercice: 2026 });
    expect(lire(ligneDe(autres[0]!)).partage).toBeNull();
  });
});

describe('la prévision compte ce qui revient à sa date, et une seule fois', () => {
  const RC = { libelle: 'Assurance responsabilité civile', fournisseur: '', montantTtc: euros(310), variable: false, rythme: 'an', depuis: dateISO('2026-01-15'), categorie: 'Assurance RC Pro', tauxTva: ratio(0), provenance: 'france' } as const;
  const total = (p: ReturnType<typeof etatProjection>): number => p.projection.mois.reduce((s, m) => s + m.depenses, 0);

  it('une assurance annuelle quitte la moyenne et tombe en janvier', () => {
    const avant = etatProjection(faits(), LE_15);
    ajouterRecurrente(RC);
    const apres = etatProjection(faits(), LE_15);
    expect(apres.recurrentes.map((l) => l.length)).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const [, janvier, fevrier] = apres.projection.mois.map((m) => m.depenses);
    expect(janvier! - fevrier!).toBeCloseTo(310, 2);
    expect(fevrier!).toBeLessThan(avant.projection.mois[2]!.depenses);
    // Payée une fois dans l'année de référence, une fois dans l'année prévue : le total bouge à peine.
    expect(Math.abs(total(apres) - total(avant))).toBeLessThan(40);
  });

  it('le mois en cours n’attend plus celle qui vient de passer', () => {
    ajouterRecurrente({ ...RC, libelle: 'RC Pro', fournisseur: 'Assurance Demo', montantTtc: euros(42), rythme: 'mois', depuis: dateISO('2026-12-10') });
    const avant = etatProjection(faits(), LE_15);
    expect(avant.recurrentes[0]!.map((o) => o.le)).toEqual(['2026-12-10']);
    classerLesSures(importer(['2026-12-10', 'PRLV ASSURANCE DEMO 1210', -42]), '2026-12-15');
    const apres = etatProjection(faits(), LE_15);
    expect(apres.recurrentes[0]).toEqual([]);
    // Payée : le départ l'a déjà retirée, la fin du mois est la même au centime.
    expect(apres.projection.mois[0]!.sansVersement).toBeCloseTo(avant.projection.mois[0]!.sansVersement, 2);
  });
});
