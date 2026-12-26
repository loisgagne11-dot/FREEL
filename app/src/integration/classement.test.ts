import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros, ratio } from '../domain/types';
import { estATraiter } from '../domain/calculs/banque.etat';
import { rapprocherMouvement } from '../state/ecritures.achats';
import { importerReleve } from '../state/ecritures.carnet';
import {
  annulerClassement, classerLesSures, classerSansEcriture, payerCotisation, retirerRegle
} from '../state/ecritures.classement';
import { attacherJustificatif } from '../state/ecritures.achats';
import { classerEnAssurance, modifierRecurrente } from '../state/ecritures.recurrentes';
import type { Faits } from '../state/schema';
import { motifRefusExterieur } from '../state/schema.exterieur';
import { etatPilote } from '../state/selecteurs.pilote';
import { lecteurDeLignes } from '../state/selecteurs.classement';
import { suiviRapprochement } from '../state/selecteurs.achats.suivi';
import { periodeCourante } from '../domain/calculs/periode';
import { useFaits } from '../state/store';
import brut from '../test/jeu-d-essai.json';

/* Le jeu d'essai au 15 décembre 2026 : assurance de 42 € en novembre et en décembre, repas, CFE et acompte à trancher. */
const JEU = brut as unknown as Faits;
const LE_15 = new Date('2026-12-15T09:00:00Z');
const faits = (): Faits => useFaits.getState().faits;
const ligne = (id: string) => faits().mouvementsBancaires.find((m) => m.id === id)!;
const tresorerie = () => etatPilote(faits(), undefined, LE_15).tresorerie;
const importer = (...l: [string, string, number][]): readonly string[] =>
  importerReleve(l.map(([date, libelle, montant]) => ({ date: dateISO(date), libelle, montant: euros(montant) })), 'cpt-pro-demo').nouvelles;

beforeEach(() => { useFaits.setState({ faits: JEU }); });

describe('à l’import, le sûr se classe seul', () => {
  const vierge = (): void => {
    const sans = (id: string): boolean => id !== 'mv-cfe-2026' && id !== 'mv-ech-impot-acompte-12';
    useFaits.setState({ faits: { ...JEU, mouvementsBancaires: JEU.mouvementsBancaires.filter((m) => sans(m.id)) } });
  };

  it('la CFE impayée est payée à la date de la ligne, et l’acompte déjà payé se rattache', () => {
    vierge();
    const n = classerLesSures(importer(['2026-12-15', 'PRLV DGFIP CFE DEMO', -214], ['2026-12-15', 'PRLV DGFIP IMPOT DEMO', -150]), '2026-12-15');
    expect(n).toBe(2);
    expect(faits().echeances.find((e) => e.id === 'ech-cfe-2026')?.payeeLe).toBe('2026-12-15');
    const parEcriture = Object.fromEntries(faits().mouvementsBancaires.map((m) => [m.rapprocheAvec, m.classement]));
    expect(parEcriture['ech-cfe-2026']).toBe('seule_payee');
    expect(parEcriture['ech-impot-acompte-12']).toBe('seule');
  });

  it('annuler reprend le paiement que FREEL a écrit, jamais celui que tu avais saisi', () => {
    vierge();
    classerLesSures(importer(['2026-12-15', 'PRLV DGFIP CFE DEMO', -214], ['2026-12-15', 'PRLV DGFIP IMPOT DEMO', -150]), '2026-12-15');
    for (const m of faits().mouvementsBancaires.filter((x) => x.date === '2026-12-15')) annulerClassement(m.id);
    expect(faits().echeances.find((e) => e.id === 'ech-cfe-2026')?.payeeLe).toBeNull();
    expect(faits().echeances.find((e) => e.id === 'ech-impot-acompte-12')?.payeeLe).toBe('2026-12-15');
    expect(faits().mouvementsBancaires.filter((x) => x.date === '2026-12-15').every(estATraiter)).toBe(true);
  });

  it('les lignes d’avant ne bougent pas quand on importe un autre mois', () => {
    classerLesSures(importer(['2026-12-10', 'PRLV INCONNU DEMO', -9.9]), '2026-12-15');
    expect(estATraiter(ligne('mv-cfe-2026'))).toBe(true);
  });

  it('un virement du montant d’une facture en attente se demande : le livre ne s’efface pas', () => {
    const attendue = lecteurDeLignes(faits(), LE_15);
    const facture = JEU.recettes.find((r) => r.encaisseeLe === null && r.emiseLe !== null)!;
    const [id] = importer(['2026-12-14', 'VIR RECU AGENCE DEMO CONSEIL', facture.montant + (facture.tvaCollectee ?? 0)]);
    expect(classerLesSures([id!], '2026-12-15')).toBe(0);
    expect(attendue(ligne(id!)).facture?.id).toBe(facture.id);
  });
});

describe('une réponse devient une règle', () => {
  it('range la ligne, celle qui attend pareil, et le mois suivant — sans toucher au solde', () => {
    const avant = tresorerie().solde;
    expect(classerEnAssurance('mv-assurance-11', 'Assurance Demo')).toBe(1);
    // Les deux lignes y étaient déjà : répondre ne bouge plus le total.
    expect(tresorerie().solde).toBeCloseTo(avant, 2);
    expect(ligne('mv-assurance-11').classement ?? null).toBeNull();
    expect(ligne('mv-assurance-12').classement).toBe('seule');
    const [janvier] = importer(['2027-01-04', 'PRLV ASSURANCE DEMO', -42]);
    expect(classerLesSures([janvier!], '2027-01-05')).toBe(1);
    expect(faits().depenses.filter((d) => d.categorie === 'Assurance RC Pro' && d.montantTtc === 42)).toHaveLength(3);
    expect(motifRefusExterieur(JSON.parse(JSON.stringify(faits())))).toBeNull();
  });

  it('annuler retire la dépense créée, garde celle qui a sa pièce', () => {
    classerEnAssurance('mv-assurance-11', 'Assurance Demo');
    const cree = ligne('mv-assurance-12').rapprocheAvec!;
    annulerClassement('mv-assurance-12');
    expect(faits().depenses.some((d) => d.id === cree)).toBe(false);
    // Reprise : une nouvelle réponse sur sa jumelle ne repasse pas dessus.
    rapprocherMouvement('mv-assurance-11', null);
    classerSansEcriture('mv-assurance-11', 'autre');
    expect(estATraiter(ligne('mv-assurance-12'))).toBe(true);
    expect(faits().reglesClassement).toHaveLength(1);
    expect(faits().reglesClassement[0]?.suite.type).toBe('autre');
  });

  it('garde au registre une dépense à laquelle une pièce a été jointe depuis', () => {
    classerEnAssurance('mv-assurance-11', 'Assurance Demo');
    const cree = ligne('mv-assurance-12').rapprocheAvec!;
    attacherJustificatif(cree, 'just-demo');
    annulerClassement('mv-assurance-12');
    expect(faits().depenses.find((d) => d.id === cree)?.rapprochement).toBe('en_attente');
  });

  it('arrêtée, une dépense qui revient ne range plus rien ; une règle effacée non plus', () => {
    classerSansEcriture('mv-assurance-11', 'autre');
    retirerRegle(faits().reglesClassement[0]!.id);
    expect(faits().reglesClassement).toEqual([]);
    useFaits.setState({ faits: JEU });
    classerEnAssurance('mv-assurance-11', 'Assurance Demo');
    modifierRecurrente(faits().depensesRecurrentes[0]!.id, { jusquAu: dateISO('2026-12-31') });
    const [janvier] = importer(['2027-01-04', 'PRLV ASSURANCE DEMO', -42]);
    expect(classerLesSures([janvier!], '2027-01-05')).toBe(0);
  });

  it('un fichier qui porte une règle illisible est refusé', () => {
    const regle = { id: 'r', cle: 'vir', montant: -42, poseeLe: '2026-11-03', suite: { type: 'ignorer' } };
    expect(motifRefusExterieur({ ...JEU, reglesClassement: [regle] })).toMatch(/règle de classement n° 1/);
    expect(motifRefusExterieur({ ...JEU, reglesClassement: [{ ...regle, cle: 'vir livret demo' }] })).toBeNull();
    expect(ratio(0)).toBe(0);
  });
});

/* Le 3ᵉ trimestre n'est pas déclaré au jeu d'essai : sa limite est le 2 novembre 2026 (le 31 octobre est un samedi). */
describe('le prélèvement URSSAF d’une période pas encore déclarée', () => {
  const debit = (): string => {
    const [id] = importer(['2026-11-02', 'PRLV URSSAF DEMO', -4300]);
    return id!;
  };

  it('se reconnaît à sa date limite, et nomme sa période', () => {
    const id = debit();
    expect(lecteurDeLignes(faits(), LE_15)(ligne(id)).periodeUrssaf?.id).toBe('2026-T3');
  });

  it('confirmé, l’estimation quitte le dû et le solde ne bouge pas : l’argent compte une fois', () => {
    const id = debit();
    const avant = tresorerie();
    const urssaf = (): number => faits().echeances.filter((e) => e.nature === 'urssaf' && e.payeeLe === null).length;
    expect(payerCotisation(id)).toBeNull();
    const apres = tresorerie();
    expect(apres.solde).toBeCloseTo(avant.solde, 2);
    expect(apres.provisions).toBeLessThan(avant.provisions - 3000);
    expect(urssaf()).toBe(0);
    // Classé « sans contrepartie », le dû ne bougerait pas : c'est le double compte.
    useFaits.setState({ faits: JEU });
    const autre = debit();
    classerSansEcriture(autre, 'autre');
    expect(tresorerie().provisions).toBeCloseTo(avant.provisions, 2);
    // Et cette réponse-là ne devient pas une règle.
    expect(faits().reglesClassement).toHaveLength(0);
  });

  it('déjà déclarée, la période ne se redéclare pas : sa date se perdrait', () => {
    const id = debit();
    const declaree = (['2026-07', '2026-08', '2026-09'] as const)
      .map((periode) => ({ nature: 'urssaf' as const, periode, declareeLe: dateISO('2026-10-20') }));
    useFaits.setState({ faits: { ...faits(), periodesDeclarees: [...faits().periodesDeclarees, ...declaree] } });
    expect(lecteurDeLignes(faits(), LE_15)(ligne(id)).periodeUrssaf).toBeNull();
    expect(payerCotisation(id)).toMatch(/Aucune période/);
  });

  it('ne devine pas la date de la déclaration', () => {
    payerCotisation(debit());
    expect(faits().periodesDeclarees.filter((p) => p.periode === '2026-08').map((p) => p.declareeLe)).toEqual([null]);
  });
});

describe('Achats pose la même question que le Relevé', () => {
  it('un virement à soi n’y devient pas un achat', () => {
    const [id] = importer(['2026-12-14', 'VIR VERS COMPTE PERSONNEL DEMO', -3000]);
    const suivi = suiviRapprochement(faits(), periodeCourante('tout', LE_15), LE_15);
    expect(suivi.operations.find((o) => o.mouvement.id === id)?.action).toEqual({ type: 'releve', question: 'perso' });
    expect(suivi.operations.find((o) => o.mouvement.id === 'mv-repas-11')?.action.type).toBe('creer');
  });
});
