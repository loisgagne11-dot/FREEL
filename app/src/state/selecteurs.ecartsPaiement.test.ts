import { describe, expect, it } from 'vitest';
import { le } from '../test/jeu-d-essai';
import { appel, compteAvecEcarts, ligne } from '../test/ecarts';
import { dateISO, euros } from '../domain/types';
import { REGULARISATION_URSSAF } from '../domain/calculs/provisions';
import { type Faits, faitsVides } from './schema';
import { motifRefusExterieur } from './schema.exterieur';
import { aTraiter } from './selecteurs.aTraiter';
import { type SuiviDesPaiements, erreursDePaiement, suivisDesPaiements } from './selecteurs.ecartsPaiement';
import { demandeDeRemboursement, direErreur } from './selecteurs.ecartsPaiement.libelles';

const LE = le(2026, 12, 23);
const AUJ = dateISO('2026-12-23');
const suivi = (f: Faits, cle = 'urssaf-2026', quand = LE): SuiviDesPaiements =>
  suivisDesPaiements(f, quand).find((s) => `${s.charge}-${s.annee}` === cle) as SuiviDesPaiements;
const erreurs = (f: Faits, cle = 'urssaf-2026', quand = LE) => suivi(f, cle, quand).erreurs.map((e) => [e.cle, e.nature, e.montant]);
/** Le compte de la planche, l'appel d'un mois remplacé. */
const avec = (mois: string, e: Faits['echeances'][number] | null, plus: Partial<Faits> = {}): Faits => {
  const f = compteAvecEcarts({ mouvementsBancaires: [], ...plus });
  return { ...f, echeances: [...f.echeances.filter((x) => x.id !== `u-${mois}`), ...(e === null ? [] : [e])] };
};

describe('URSSAF : le prévu et le payé', () => {
  it('les cumuls de la planche, au 23 décembre', () => {
    const s = suivi(compteAvecEcarts());
    expect([s.du, s.paye]).toEqual([10836, 11610]);
    expect(s.erreurs.map((e) => [e.cle, e.nature, e.montant, e.paye, e.du])).toEqual([['urssaf-2026-07', 'trop', 774, 2322, 1548]]);
  });

  it('un prélèvement présent au seul relevé compte, même classé « autre »', () => {
    expect(erreurs(compteAvecEcarts({ mouvementsBancaires: [ligne('a', '2026-08-31', -774, 'PRLV URSSAF DEMO', { sansContrepartie: 'autre' })] }))).toHaveLength(1);
    expect(erreurs(compteAvecEcarts({ mouvementsBancaires: [ligne('a', '2026-08-31', -774, 'PRLV URSSAF DEMO', { ignoree: true })] }))).toEqual([]);
  });

  it('une échéance notée à la main et sa ligne pas encore reliée ne font qu’un paiement', () => {
    expect(erreurs(compteAvecEcarts({ mouvementsBancaires: [ligne('a', '2026-10-05', -1548), ligne('b', '2026-11-30', -1032, 'PRLV URSSAF DEMO', { rapprocheAvec: 'u-10' })] }))).toEqual([]);
  });

  it('le même mois prélevé deux fois se reconnaît à son montant, loin de sa limite', () => {
    const e = suivi(compteAvecEcarts({ mouvementsBancaires: [ligne('a', '2026-07-14', -1290)] })).erreurs;
    expect(e.map((x) => [x.cle, x.nature, x.montant])).toEqual([['urssaf-2026-05', 'trop', 1290]]);
  });

  it('un prélèvement qu’aucun mois n’explique demande son mois', () => {
    const f = compteAvecEcarts({ mouvementsBancaires: [ligne('a', '2026-05-15', -516)] });
    expect(erreurs(f)).toEqual([['ligne-a', 'sans_mois', 516]]);
    expect(direErreur(suivi(f).erreurs[0]!, AUJ).entier).toMatch(/516\u00a0€ prélevés le 15 mai, pour quel mois/u);
  });

  it('un remboursement reçu referme l’erreur', () => {
    const f = compteAvecEcarts({ mouvementsBancaires: [ligne('a', '2026-08-31', -774), ligne('r', '2026-12-10', 774, 'VIR URSSAF REMBOURSEMENT')] });
    expect(erreurs(f)).toEqual([]);
    expect(suivi(f).paye).toBe(10836);
  });

  it('janvier qui paie un mois d’avant le premier connu n’accuse personne', () => {
    const f = compteAvecEcarts({ mouvementsBancaires: [ligne('a', '2025-01-31', -300)] });
    expect(suivisDesPaiements(f, LE).flatMap((s) => s.erreurs).filter((e) => e.charge === 'urssaf')).toEqual([]);
  });

  it('une régularisation dite n’est pas un paiement en trop', () => {
    const f = compteAvecEcarts({ mouvementsBancaires: [] });
    const reg = { ...appel('07', 200, '2026-09-10'), id: 'reg', periode: null, obligation: REGULARISATION_URSSAF };
    expect(erreurs({ ...f, echeances: [...f.echeances, reg] })).toEqual([]);
  });

  it('payé en moins : dit ce qui manque d’encaissements', () => {
    const e = suivi(avec('03', appel('03', 1290, '2026-04-30'))).erreurs;
    expect(e.map((x) => [x.nature, x.montant, x.manqueHT])).toEqual([['incomplet', 258, 1000]]);
    expect(direErreur(e[0]!, AUJ)).toMatchObject({ geste: 'Corriger la déclaration' });
  });

  it('la seule CFP absente se nomme, et ne sonne pas au Pilote', () => {
    const f = avec('03', appel('03', 1536, '2026-04-30'), { avisImpot: [] });
    expect(suivi(f).erreurs.map((x) => [x.cause, x.montant])).toEqual([['cfp', 12]]);
    expect(erreursDePaiement(f, LE).filter((e) => e.charge === 'urssaf')).toEqual([]);
  });

  it('pas payé se voit sur la page ; « En retard » le demande déjà au Pilote', () => {
    const f = avec('09', null);
    expect(erreurs(f)).toEqual([['urssaf-2026-09', 'pas_paye', 1290]]);
    expect(erreursDePaiement(f, LE).filter((e) => e.charge === 'urssaf')).toEqual([]);
  });

  it('un paiement incomplet dont l’appel reste ouvert ne sonne pas deux fois', () => {
    const f = avec('09', appel('09', 900, '2026-11-02'));
    const ouvert = { ...f, echeances: [...f.echeances, { ...appel('09', 390, null), id: 'reste' }] };
    expect(erreursDePaiement(f, LE).filter((e) => e.charge === 'urssaf')).toHaveLength(1);
    expect(erreursDePaiement(ouvert, LE).filter((e) => e.charge === 'urssaf')).toEqual([]);
  });

  it('payé en retard se voit, sans alerter', () => {
    const p = suivi(compteAvecEcarts()).periodes.filter((x) => x.joursDeRetard > 0);
    expect(p.map((x) => [x.nom, x.joursDeRetard, x.erreur])).toEqual([['avril', 17, null]]);
  });

  it('payé dix jours avant la limite ne dessine pas de trop-payé', () => {
    const s = suivi(avec('10', appel('10', 1032, '2026-11-20')), 'urssaf-2026', le(2026, 11, 25));
    expect(s.erreurs).toEqual([]);
    expect(s.paye).toBe(s.du);
  });

  it('se tait tant que l’année d’avant FREEL n’est pas dite', () => {
    expect(suivisDesPaiements(compteAvecEcarts({ aRenseigner: ['annee'] }), LE)).toEqual([]);
    expect(suivisDesPaiements(faitsVides(), LE)).toEqual([]);
  });
});

describe('l’impôt et son avis', () => {
  it('la case 5HY : réclamé, déjà prélevé, et à venir', () => {
    const s = suivi(compteAvecEcarts(), 'impot-2025');
    expect([Math.round(s.du), s.paye]).toEqual([1101, 4785]);
    expect(s.erreurs.map((e) => [e.nature, e.montant, e.paye, e.du])).toEqual([['avis_5hy', 4910, 6378, 1468]]);
    expect(s.prevus).toEqual([{ date: '2026-12-28', montant: 1593 }]);
  });

  it('sans avis recopié, des prélèvements quatre fois trop hauts suffisent à alerter', () => {
    expect(erreurs(compteAvecEcarts({ avisImpot: [] }), 'impot-2025')).toEqual([['impot-2025', 'preleve', 3684.27]]);
  });

  it('un solde juste pris en une fois n’est pas de trop en septembre', () => {
    const f = compteAvecEcarts({ avisImpot: [] });
    const echeances = [...f.echeances.filter((e) => e.nature === 'urssaf'), { ...f.echeances.find((e) => e.nature === 'impot')!, montant: euros(1468) }];
    const s = suivi({ ...f, echeances }, 'impot-2025', le(2026, 9, 30));
    expect([s.du, s.paye, s.erreurs]).toEqual([1468, 1468, []]);
  });

  it('un avis juste ne dit rien', () => {
    expect(erreurs(compteAvecEcarts({ avisImpot: [{ annee: 2025, impot: euros(1468), prelevementsSociaux: euros(0) }] }), 'impot-2025')).toEqual([]);
  });
});

describe('au Pilote', () => {
  it('deux alertes, la plus grosse d’abord, chacune vers ses courbes', () => {
    expect(aTraiter(compteAvecEcarts(), LE).filter((s) => s.id.startsWith('ecart-')).map((s) => s.donnees)).toEqual([
      { intitule: 'Impôt 2025\u00a0: 4\u00a0910\u00a0€ réclamés en trop', contexte: '6\u00a0378\u00a0€ sur ton avis, 1\u00a0468\u00a0€ calculés', suivi: 'impot-2025', erreur: 'impot-2025' },
      { intitule: 'URSSAF, juillet\u00a0: 774\u00a0€ payés en trop', contexte: '1\u00a0548\u00a0€ dus, 2\u00a0322\u00a0€ prélevés', suivi: 'urssaf-2026', erreur: 'urssaf-2026-07' }
    ]);
  });

  it('« C’est normal » éteint l’alerte à ce montant, et pas à un autre', () => {
    const cles = (montant: number) => erreursDePaiement(compteAvecEcarts({ ecartsNormaux: [{ cle: 'urssaf-2026-07', montant: euros(montant) }] }), LE).map((e) => e.cle);
    expect(cles(774)).toEqual(['impot-2025']);
    expect(cles(300)).toEqual(['impot-2025', 'urssaf-2026-07']);
  });
});

it('le message à l’URSSAF dit le mois, le dû et les deux prélèvements', () => {
  const texte = demandeDeRemboursement(suivi(compteAvecEcarts()).erreurs[0]!, AUJ);
  expect(texte).toContain('774\u00a0€ de trop pour juillet 2026');
  expect(texte).toContain('774\u00a0€ le 31 août, puis 1\u00a0548\u00a0€ le 2 octobre');
});

it('une liste d’écarts acceptés illisible refuse le fichier', () => {
  const e = { cle: 'urssaf-2026-07', montant: euros(774) };
  expect(motifRefusExterieur({ ...faitsVides(), ecartsNormaux: [e] })).toBeNull();
  expect(motifRefusExterieur({ ...faitsVides(), ecartsNormaux: [{ ...e, montant: '774' }] })).toMatch(/écarts/u);
  expect(motifRefusExterieur({ ...faitsVides(), ecartsNormaux: [e, e] })).toMatch(/écarts/u);
});
