import { describe, expect, it } from 'vitest';
import { euros, mois } from '../types';
import type { EntreeMois } from './projectionSolde';
import {
  depensesMensuellesMoyennes, depensesRestantesDuMois, projeterDisponible, versementSoutenable
} from './projectionSolde';

const entree = (m: string, montant: number): EntreeMois => ({
  mois: mois(m), encaissements: euros(montant)
});

const projeter = (
  entrees: readonly EntreeMois[],
  o: { depart?: number; reserve?: number; taux?: number; depenses?: number } = {}
) => projeterDisponible({
  depart: euros(o.depart ?? 10_000),
  reserve: euros(o.reserve ?? 0),
  entrees,
  tauxDeCharges: o.taux ?? 0,
  depensesMensuelles: euros(o.depenses ?? 0)
});

/**
 * ON PROJETTE LE DISPONIBLE, PAS LE SOLDE.
 *
 * Projeter le solde obligerait à deviner QUAND chaque dette sortira du compte,
 * et la moitié d'entre elles n'a pas encore de date : les charges dues sur des
 * recettes encaissées mais non déclarées existent et l'URSSAF ne les a pas
 * appelées. Une courbe qui les ignore monte joliment jusqu'au trimestre où
 * elle s'effondre.
 */
describe('projection du disponible', () => {
  it('part du disponible d’aujourd’hui', () => {
    const p = projeter([entree('2026-09', 0)], { depart: 7500 });
    expect(p.depart).toBe(7500);
    expect(p.mois[0]?.sansVersement).toBe(7500);
  });

  /**
   * LE POINT QUI COMPTE. Un encaissement de X n'ajoute au disponible que
   * X × (1 − taux) : le reste part en cotisations et impôt, et se retrouve
   * aussitôt en provision. Compter X entier ferait projeter un quart de trop.
   */
  it('n’ajoute d’un encaissement que sa part nette de charges', () => {
    const p = projeter([entree('2026-09', 10_000)], { depart: 0, taux: 0.25 });
    expect(p.mois[0]?.charges).toBe(2500);
    expect(p.mois[0]?.sansVersement).toBe(7500);
  });

  it('cumule les mois les uns sur les autres', () => {
    const p = projeter(
      [entree('2026-09', 4000), entree('2026-10', 4000)],
      { depart: 1000, taux: 0.25 }
    );
    expect(p.mois[0]?.sansVersement).toBe(4000);
    expect(p.mois[1]?.sansVersement).toBe(7000);
  });

  /**
   * Ignorer les dépenses courantes rendrait la projection OPTIMISTE, et
   * l'optimisme est le sens dangereux de l'erreur sur une trésorerie.
   */
  it('retranche les dépenses courantes attendues', () => {
    const p = projeter([entree('2026-09', 0)], { depart: 5000, depenses: 800 });
    expect(p.mois[0]?.sansVersement).toBe(4200);
  });

  it('descend quand rien ne rentre', () => {
    const p = projeter(
      [entree('2026-09', 0), entree('2026-10', 0)],
      { depart: 3000, depenses: 1000 }
    );
    expect(p.mois[1]?.sansVersement).toBe(1000);
  });
});

/**
 * LE VERSEMENT SOUTENABLE.
 *
 * Constant, parce qu'on se verse une rémunération et non un solde de tout
 * compte. Le MINIMUM des contraintes, parce qu'une contrainte violée un seul
 * mois suffit : se verser ce que la moyenne autorise conduit à passer sous la
 * réserve en février pour le rattraper en juin — et à découvrir en février
 * qu'on ne peut pas payer l'URSSAF.
 */
describe('versement mensuel soutenable', () => {
  it('répartit également ce qui est disponible', () => {
    // 3 000 € de disponible constant sur 3 mois : 1 000 € par mois.
    const { montant } = versementSoutenable(
      [euros(3000), euros(3000), euros(3000)], euros(0)
    );
    expect(montant).toBe(1000);
  });

  /**
   * LE CAS QUI COMPTE. Le creux de février commande, même si l'année finit
   * bien. Une moyenne annuelle autoriserait un versement que février ne
   * supporte pas.
   */
  it('se laisse contraindre par le mois le plus creux', () => {
    const { montant, moisLimitant } = versementSoutenable(
      [euros(1000), euros(1200), euros(9000)], euros(0)
    );
    // Le mois 0 impose 1000/1 = 1000 ; le mois 1, 1200/2 = 600 ; le mois 2,
    // 9000/3 = 3000. C'est 600 qui gouverne.
    expect(montant).toBe(600);
    expect(moisLimitant).toBe(1);
  });

  /** La réserve est un plancher : le versement ne l'entame jamais. */
  it('ne descend jamais sous la réserve', () => {
    const { montant } = versementSoutenable([euros(5000)], euros(3000));
    expect(montant).toBe(2000);
  });

  /**
   * On ne se verse pas une dette. Zéro veut dire « rien, pour l'instant », et
   * c'est une réponse — pas une erreur à masquer.
   */
  it('rend zéro quand la réserve n’est pas atteinte', () => {
    const { montant, moisLimitant } = versementSoutenable([euros(1000)], euros(3000));
    expect(montant).toBe(0);
    expect(moisLimitant).toBeNull();
  });

  it('rend zéro sans aucun mois projeté', () => {
    expect(versementSoutenable([], euros(0)).montant).toBe(0);
  });

  /** Arrondi vers le BAS : un euro de trop chaque mois finit par manquer. */
  it('arrondit à l’euro inférieur', () => {
    const { montant } = versementSoutenable([euros(1000), euros(2001)], euros(0));
    expect(montant).toBe(1000);
    expect(Number.isInteger(montant)).toBe(true);
  });
});

describe('les deux scénarios', () => {
  it('creuse l’écart entre se verser et ne pas se verser', () => {
    const p = projeter(
      [entree('2026-09', 4000), entree('2026-10', 4000)],
      { depart: 0, taux: 0 }
    );

    expect(p.versementMensuel).toBe(4000);
    expect(p.mois[0]?.sansVersement).toBe(4000);
    expect(p.mois[0]?.avecVersement).toBe(0);
    expect(p.mois[1]?.sansVersement).toBe(8000);
    expect(p.mois[1]?.avecVersement).toBe(0);
  });

  /** Le cumul versé est ce qu'on veut lire : « depuis janvier, tant ». */
  it('cumule ce qui a été versé, mois après mois', () => {
    const p = projeter(
      [entree('2026-09', 3000), entree('2026-10', 3000)], { depart: 0 }
    );
    expect(p.mois[0]?.verseCumule).toBe(p.versementMensuel);
    expect(p.mois[1]?.verseCumule).toBe(p.versementMensuel * 2);
  });

  /**
   * Nommer le mois qui contraint évite la question « pourquoi si peu ? », qui
   * est la première qu'on se pose devant un versement décevant.
   */
  it('nomme le mois qui limite le versement', () => {
    const p = projeter([
      entree('2026-09', 5000), entree('2026-10', 0), entree('2026-11', 9000)
    ], { depart: 0, depenses: 500 });

    expect(p.moisContraignant).toBe('2026-10');
  });

  it('ne propose aucun versement quand rien n’est disponible', () => {
    const p = projeter([entree('2026-09', 0)], { depart: 0, depenses: 500 });
    expect(p.versementMensuel).toBe(0);
    expect(p.moisContraignant).toBeNull();
  });
});

/**
 * Sous trois mois d'historique, une seule dépense exceptionnelle déforme la
 * moyenne au point de la rendre absurde. `null` dit qu'on ne sait pas.
 */
describe('hypothèse de dépenses courantes', () => {
  it('moyenne l’historique disponible', () => {
    expect(depensesMensuellesMoyennes([euros(900), euros(1100), euros(1000)]))
      .toBe(1000);
  });

  it('se tait sous trois mois d’historique', () => {
    expect(depensesMensuellesMoyennes([euros(900), euros(1100)])).toBeNull();
    expect(depensesMensuellesMoyennes([])).toBeNull();
  });
});

/**
 * LE SOLDE PRÉVU : LE DÛ NAÎT À L'ENCAISSEMENT, IL QUITTE LE COMPTE À L'ÉCHÉANCE (lot 49).
 *
 * Le disponible ne change pas : c'est le contrat de la projection, et le
 * versement tenable en dépend. Le solde, lui, garde la charge jusqu'au jour où
 * elle sort — la marche que le relevé fera le 31 juillet.
 */
describe('le solde prévu', () => {
  const avecSolde = (chargesPayees: readonly number[]) => projeterDisponible({
    // Une réserve au-dessus du disponible : aucun versement, les nombres se lisent.
    depart: euros(8_000), reserve: euros(20_000),
    entrees: [entree('2026-06', 1_000), entree('2026-07', 0), entree('2026-08', 0)],
    tauxDeCharges: 0.25, depensesMensuelles: euros(0),
    soldeDepart: euros(10_000), chargesPayees: chargesPayees.map((c) => euros(c))
  });

  /*
   * Si la charge sortait à l'encaissement, le solde de juin vaudrait 10 750 €
   * au lieu de 11 000 — et celui de juillet ne ferait pas sa marche : la courbe
   * mentirait au moment précis où le relevé baisse.
   */
  it('baisse le mois où la charge quitte le compte, pas celui où elle naît', () => {
    // Dû d'aujourd'hui 2 000 € + 250 € nés en juin, réglés ensemble en juillet.
    const p = avecSolde([0, 2_250, 0]);
    expect(p.mois.map((m) => m.solde)).toEqual([11_000, 8_750, 8_750]);
  });

  it('ne fait pas bouger le disponible ce jour-là', () => {
    const sansCalendrier = projeter([entree('2026-06', 1_000), entree('2026-07', 0), entree('2026-08', 0)],
      { depart: 8_000, taux: 0.25, reserve: 20_000 });
    const p = avecSolde([0, 2_250, 0]);
    expect(p.mois.map((m) => m.avecVersement)).toEqual(sansCalendrier.mois.map((m) => m.avecVersement));
    expect(p.versementMensuel).toBe(sansCalendrier.versementMensuel);
  });

  /* Le dû se déduit, il ne se recalcule pas : solde − dû = disponible, chaque mois. */
  it('tient solde − dû = disponible, chaque mois', () => {
    const p = avecSolde([0, 2_250, 0]);
    for (const m of p.mois) expect((m.solde ?? 0) - (m.du ?? 0)).toBe(m.avecVersement);
    expect(p.mois.map((m) => m.du)).toEqual([2_250, 0, 0]);
  });

  it('ne dit rien du solde sans solde de départ', () => {
    expect(projeter([entree('2026-06', 0)]).mois[0]?.solde).toBeNull();
  });
});

/**
 * LE POINT BAS : LE MOIS OÙ LE DISPONIBLE, VERSEMENT TENABLE PRIS CHAQUE MOIS,
 * EST LE PLUS BAS — CELUI QUE LA COURBE ANNOTE.
 */
describe('le point bas', () => {
  /*
   * S'il tombait sur le dernier mois, la courbe annoterait un creux qui n'est
   * pas le sien : ici, juillet est le plus bas — 6 000 € n'arrivent qu'en
   * août —, et c'est lui que le versement tenable doit respecter.
   */
  it('est le mois le plus bas, versement déduit, avec son montant', () => {
    const p = projeter(
      [entree('2026-06', 0), entree('2026-07', 0), entree('2026-08', 6_000)],
      { depart: 3_000, reserve: 0, depenses: 500 }
    );
    expect(p.versementMensuel).toBe(1_000);
    expect(p.mois.map((m) => m.avecVersement)).toEqual([1_500, 0, 4_500]);
    expect(p.pointBas).toEqual({ mois: '2026-07', montant: 0 });
  });

  it('sans versement possible, est le plus bas du disponible tel quel', () => {
    const p = projeter([entree('2026-06', 0), entree('2026-07', 0)], { depart: 1_000, reserve: 2_000, depenses: 300 });
    expect(p.versementMensuel).toBe(0);
    expect(p.pointBas).toEqual({ mois: '2026-07', montant: 400 });
  });

  it('n’existe pas sans mois projeté', () => {
    expect(projeter([]).pointBas).toBeNull();
  });
});

/**
 * LE PREMIER MOIS EST ENTAMÉ : SES DÉPENSES PAYÉES SONT DÉJÀ AU DÉPART.
 *
 * Lui retirer la moyenne entière comptait deux fois le payé, et le versement
 * tenable baissait d'autant. Le reste se retire du disponible ET du solde : à
 * ne le corriger que d'un côté, le dû (solde − disponible) dériverait du payé.
 */
describe('les dépenses du mois entamé', () => {
  it('le reste attendu vaut la moyenne moins le payé, jamais moins que rien', () => {
    expect(depensesRestantesDuMois(euros(300), euros(250))).toBe(50);
    expect(depensesRestantesDuMois(euros(300), euros(450))).toBe(0);
    expect(depensesRestantesDuMois(euros(300), euros(0))).toBe(300);
  });

  it('ne retire au premier mois que son reste, aux suivants la moyenne, au disponible comme au solde', () => {
    const p = projeterDisponible({
      depart: euros(10_000), reserve: euros(0), entrees: [entree('2026-06', 0), entree('2026-07', 0)],
      tauxDeCharges: 0, depensesMensuelles: euros(300), depensesPremierMois: euros(50),
      soldeDepart: euros(12_000), sansVersementTenable: true
    });
    expect(p.mois.map((m) => m.depenses)).toEqual([50, 300]);
    expect(p.mois.map((m) => m.sansVersement)).toEqual([9_950, 9_650]);
    expect(p.mois.map((m) => m.solde)).toEqual([11_950, 11_650]);
    expect(p.mois.map((m) => m.du)).toEqual([2_000, 2_000]);
  });
});
