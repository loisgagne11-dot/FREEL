import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOYER_SANS_ALLEGEMENT } from '../test/foyer';
import { dateISO, euros, mois, ratio } from '../domain/types';
import type { Depense } from '../domain/calculs/depenses';
import type { Echeance } from '../domain/calculs/provisions';
import { encoursDe } from '../domain/calculs/facturier';
import { type Faits, completerFaitsCourants, faitsVides } from './schema';
import { provisionIrDe } from './selecteurs.pilote';
import { moisEnChiffres, tauxCotisationsAu } from './selecteurs.activite';
import { facturesSuivies } from './selecteurs.pipeline';
import { plafondDeLAnnee } from './selecteurs.tresorerie';
import { depensesMoyennesRecentes } from './selecteurs.depensesPrevues';
import {
  beneficeNetDeLAnnee, beneficeNetEntre, beneficeNetProjete, comparaisonAnPasse, encoursParAnciennete, moisLisse,
  coutReelDeDepense, realiseEtEncaisse, tauxDePrelevement
} from './selecteurs.analyse';
import { chargerJeu, faitsAu, le } from '../test/jeu-d-essai';
import { valeurPubliee, valeurRefusee } from '../test/resolution';

/*
 * Ce que je gagne vraiment (lot 50). Les nombres de la démonstration au
 * 10 juin 2026 sont ceux de la maquette VERSION 2 (`direction/analyse.html`,
 * validée le 29/11) : le bénéfice net après impôt (18 077 €, ex-« net de
 * poche »), son projeté au 31 décembre (≈ 34 000 €), le réalisé et l'encaissé
 * mois par mois. Ceux de la version 1 — mois lissé en tuile (2 500 €), taux
 * lissé — ne s'affichent plus ; le mois lissé reste le socle des charges
 * fixes. Si un calcul en change un, la maquette cesse de dire la vérité sur
 * les sélecteurs.
 */

const JUIN = new Date(2026, 5, 10, 12);
const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);
const DECEMBRE = le(2026, 12, 15);
const ESSAI = faitsAu(chargerJeu(), DECEMBRE);

function poser(m: Partial<Faits> = {}): Faits {
  return {
    ...faitsVides(),
    entreprise: {
      ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01'), urssafPeriodicite: 'trimestriel',
      versementLiberatoire: true
    },
    soldeInitial: euros(10_000),
    soldeInitialAu: dateISO('2025-01-01'),
    besoinMensuel: euros(2_000),
    ...m
  } as Faits;
}

const encaissee = (id: string, montant: number, le_: string, tva = 0) => ({
  id, clientNom: 'Client d’essai', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(le_), encaisseeLe: dateISO(le_), modeReglement: 'virement' as const, numero: id,
  echeanceLe: dateISO(le_), tvaCollectee: euros(tva)
});

const depense = (id: string, ttc: number, le_: string, autre: Partial<Depense> = {}): Depense => ({
  id, libelle: 'Achat', fournisseur: 'Fournisseur fictif', provenance: 'france',
  montantTtc: euros(ttc), tauxTva: ratio(0.2), payeeLe: dateISO(le_), justificatifId: 'piece', rapprochement: 'en_attente',
  ...autre
});

const avisCfe: Echeance = {
  id: 'cfe', nature: 'cfe', montant: euros(300), echeanceLe: dateISO('2026-03-15'), payeeLe: null, montantPaye: null
};

describe('le bénéfice net après impôt', () => {
  /*
   * Lot 52 quater : au pas Trimestre ou Mois, la CFE de l'année se répartit au
   * prorata de l'encaissé. Imputée à son échéance, mars portait les 300 € et
   * avril rien ; la somme des mois retombe sur l'exercice.
   */
  /* Au barème, un mois est la part d'un impôt annuel : hypothèse, même sans CFE. */
  it('au barème, le résultat d’un mois est une hypothèse, même sans CFE', () => {
    const faits = poser({
      entreprise: { ...poser().entreprise, versementLiberatoire: false },
      ...FOYER_SANS_ALLEGEMENT, partsFiscales: 1, autresRevenusFoyer: euros(0), versementPerDeductible: euros(0), impositionCommune: false,
      recettes: [encaissee('a', 3_000, '2025-04-15')]
    });
    // Sur l'exercice, au barème, l'impôt est calculé : le mois seul le répartit.
    const avril = beneficeNetEntre(faits, mois('2025-04'), mois('2025-04'), JUIN, 'repartie');
    // Un exercice clos : son taux est publié, seule la répartition fait l'hypothèse.
    expect(valeurPubliee(beneficeNetEntre(faits, mois('2025-04'), mois('2025-04'), JUIN)).composition.impot).not.toBeNull();
    expect(avril.statut).toBe('hypothese');
    expect(beneficeNetEntre(poser({ recettes: [encaissee('a', 3_000, '2026-04-15')] }), mois('2026-04'), mois('2026-04'), JUIN, 'repartie').statut).toBe('publie');
  });

  it('répartit la CFE au prorata de l’encaissé sur un mois, en hypothèse', () => {
    const faits = poser({
      recettes: [encaissee('a', 3_000, '2026-03-15'), encaissee('b', 1_000, '2026-04-15')],
      echeances: [avisCfe]
    });
    const mars = beneficeNetEntre(faits, mois('2026-03'), mois('2026-03'), JUIN, 'repartie');
    const avril = beneficeNetEntre(faits, mois('2026-04'), mois('2026-04'), JUIN, 'repartie');
    expect(mars.statut).toBe('hypothese');
    if (mars.statut === 'refuse' || avril.statut === 'refuse') throw new Error('refusé');
    expect(mars.valeur.composition.cfe).toBe(225);
    expect(avril.valeur.composition.cfe).toBe(75);
    expect(valeurPubliee(beneficeNetEntre(faits, mois('2026-04'), mois('2026-04'), JUIN)).composition.cfe).toBe(0);
  });

  /*
   * Encaissé hors taxes, moins chaque terme : un bénéfice qui oublierait les
   * dépenses ou la CFE se lirait plus haut que ce qui reste. Retirer l'un des
   * termes fait tomber ce test.
   */
  it('retire de l’encaissé les cotisations, la formation, l’impôt, la CFE et les dépenses', () => {
    const faits = poser({
      recettes: [encaissee('r', 10_000, '2026-03-15')],
      depenses: [depense('d', 500, '2026-03-20')],
      echeances: [avisCfe]
    });
    const n = valeurPubliee(beneficeNetEntre(faits, mois('2026-03'), mois('2026-03'), JUIN));
    const c = n.composition;
    expect(c.encaisse).toBe(10_000);
    expect(c.cotisations).toBeCloseTo(10_000 * valeurPubliee(tauxCotisationsAu(faits, mois('2026-03'))), 2);
    expect(c.formation).toBeGreaterThan(0);
    expect(c.impot).toBeGreaterThan(0);
    expect(c.cfe).toBe(300);
    // En franchise, une dépense coûte son TTC : rien ne se récupère.
    expect(c.depenses).toBe(500);
    expect(c.benefice).toBeCloseTo(10_000 - c.cotisations - c.formation - (c.impot ?? 0) - 300 - 500, 2);
  });

  /*
   * Au barème, l'impôt est celui de la provision de l'année — l'impôt de
   * l'année projetée sur son chiffre d'affaires projeté —, jamais celui de
   * l'encaissé seul : 30 000 € encaissés au 30 juin coûtent au taux d'une
   * année entière, pas d'une demi-année. Le prendre au taux du solde fait
   * tomber ce test.
   */
  it('prend l’impôt au barème au taux de l’année, sur la provision', () => {
    const faits = poser({
      entreprise: { ...poser().entreprise, versementLiberatoire: false },
      ...FOYER_SANS_ALLEGEMENT, partsFiscales: 1, autresRevenusFoyer: euros(0), versementPerDeductible: euros(0), impositionCommune: false,
      recettes: [
        encaissee('r1', 25_000, '2026-02-15'), encaissee('r2', 25_000, '2026-05-15'),
        // Une facture attendue en septembre : l'année projetée vaut 75 000 €.
        { ...encaissee('r3', 25_000, '2026-06-01'), encaisseeLe: null, modeReglement: null, echeanceLe: dateISO('2026-09-15') }
      ],
      objectifCaAnnuel: null
    });
    const p = valeurPubliee(provisionIrDe(faits, JUIN));
    expect(p.partEncaissee).toBeLessThan(1);
    const n = valeurPubliee(beneficeNetDeLAnnee(faits, 2026, JUIN));
    expect(n.composition.impot).toBeCloseTo(50_000 * (p.impotAnneeProjetee / p.assiette), 2);
    expect(n.composition.impot).toBeGreaterThan(0);
  });

  /*
   * Sans parts fiscales, l'impôt ne se calcule pas : le bénéfice le dit
   * « avant impôt », une hypothèse — jamais un impôt compté pour zéro, qui le
   * ferait passer pour ce qui reste vraiment.
   */
  it('se dit « avant impôt » quand l’impôt ne se calcule pas, sans le compter pour zéro', () => {
    const faits = poser({
      entreprise: { ...poser().entreprise, versementLiberatoire: false },
      recettes: [encaissee('r', 20_000, '2026-02-15')]
    });
    const r = beneficeNetDeLAnnee(faits, 2026, JUIN);
    expect(r.statut).toBe('hypothese');
    const n = valeurPubliee(r);
    expect(n.composition.impot).toBeNull();
    expect(n.avantImpot).toMatch(/parts fiscales/);
    // Les deux bénéfices se confondent, et aucun barème ne manque : l'écran ne dira pas « un taux n'est pas publié ».
    expect(n.composition.benefice).toBe(n.composition.beneficeAvantImpot);
    expect(n.tauxEstime).toBe(false);
  });

  /*
   * Décision 38 (21/12) : le bénéfice avant impôt — l'encaissé moins les
   * cotisations, la CFP, la CFE et les dépenses — se calcule une fois ;
   * l'après-impôt en retire l'impôt AFFICHÉ, au centime, pour que les trois
   * nombres d'une carte tombent juste. Sur l'essai au 15 décembre :
   * 54 588,90 € et 44 323,97 €. Compter la CFE dans l'impôt, ou l'impôt dans
   * les charges, fait tomber ce test.
   */
  it('compte le bénéfice avant impôt sans l’impôt sur le revenu, et l’après-impôt au centime', () => {
    const n = valeurPubliee(beneficeNetDeLAnnee(ESSAI, 2026, DECEMBRE));
    const c = n.composition;
    expect(c.beneficeAvantImpot).toBe(euros(c.encaisse - c.cotisations - c.formation - c.cfe - c.depenses));
    expect(c.beneficeAvantImpot).toBeCloseTo(54_588.9, 2);
    expect(c.impot).not.toBeNull();
    expect(c.benefice).toBe(euros(c.beneficeAvantImpot - (c.impot ?? 0)));
    expect(c.benefice).toBeCloseTo(44_323.97, 2);
    // Le barème de l'impôt 2026 n'est pas publié au 15 décembre : là, l'estimation se dit.
    expect(n.tauxEstime).toBe(true);
  });

  /* Une cotisation sans barème : un bénéfice d'un quart trop haut ne se rend pas. */
  it('refuse quand une cotisation ne se calcule pas', () => {
    const faits = poser({
      entreprise: { ...poser().entreprise, debutActivite: dateISO('2020-01-01') },
      recettes: [encaissee('r', 5_000, '2021-03-15')]
    });
    expect(valeurRefusee(beneficeNetEntre(faits, mois('2021-03'), mois('2021-03'), JUIN))).toBeTruthy();
  });

  /*
   * Chez un redevable, la TVA récupérable d'une dépense n'est pas un coût.
   * Chez un franchisé, la TVA d'un achat hors de France en est un : il la doit.
   */
  it('compte une dépense à ce qu’elle coûte vraiment, selon le régime de TVA', () => {
    const redevable = poser({
      entreprise: { ...poser().entreprise, tvaDepuis: mois('2026-01') },
      depenses: [depense('d', 120, '2026-03-20')]
    });
    expect(valeurPubliee(beneficeNetEntre(redevable, mois('2026-03'), mois('2026-03'), JUIN)).composition.depenses)
      .toBeCloseTo(100, 2);
    const franchise = poser({
      depenses: [depense('d', 100, '2026-03-20', { provenance: 'ue' })]
    });
    expect(valeurPubliee(beneficeNetEntre(franchise, mois('2026-03'), mois('2026-03'), JUIN)).composition.depenses)
      .toBeCloseTo(120, 2);
  });

  it('démonstration : 18 077 € depuis janvier, sous le versement libératoire', () => {
    const n = valeurPubliee(beneficeNetDeLAnnee(DEMO, 2026, JUIN));
    expect([n.du, n.au]).toEqual(['2026-01', '2026-06']);
    expect(Math.round(n.composition.encaisse)).toBe(22_720);
    expect(Math.round(n.composition.cotisations)).toBe(2_908);
    expect(Math.round(n.composition.formation)).toBe(45);
    expect(Math.round(n.composition.impot ?? 0)).toBe(500);
    expect(Math.round(n.composition.depenses)).toBe(1_190);
    expect(Math.round(n.composition.benefice)).toBe(18_077);
  });

  it('jeu d’essai au 15 décembre : 44 324 €, l’impôt du foyer et la CFE retirés', () => {
    const n = valeurPubliee(beneficeNetDeLAnnee(ESSAI, 2026, DECEMBRE));
    expect(Math.round(n.composition.encaisse)).toBe(72_480);
    expect(Math.round(n.composition.impot ?? 0)).toBe(10_265);
    expect(n.composition.cfe).toBe(214);
    expect(Math.round(n.composition.benefice)).toBe(44_324);
  });

  /* Une année close se lit de janvier à décembre : la commande de l'écran en dépend. */
  it('lit une année close entière, et refuse une année d’avant l’activité', () => {
    const n = valeurPubliee(beneficeNetDeLAnnee(DEMO, 2025, JUIN));
    expect([n.du, n.au]).toEqual(['2025-10', '2025-12']);
    expect(Math.round(n.composition.encaisse)).toBe(5_720);
    expect(valeurRefusee(beneficeNetDeLAnnee(DEMO, 2024, JUIN))).toMatch(/Aucune activité en 2024/);
  });
});

describe('le bénéfice projeté au 31 décembre', () => {
  /*
   * La même règle que le bénéfice de l'année, sur l'encaissé PLUS ce qui
   * s'encaissera d'ici le 31 décembre — l'attendu du plafond, au même euro.
   * Compter l'attendu à part, ou pas du tout, ferait dire au projeté une
   * autre année que le plafond juste à côté.
   */
  it('compte l’encaissé et l’attendu de l’année — démonstration : 42 090 € encaissés, ≈ 34 000 € (2 837 € par mois)', () => {
    const p = valeurPubliee(beneficeNetProjete(DEMO, JUIN));
    const plafond = valeurPubliee(plafondDeLAnnee(DEMO, JUIN));
    expect([p.encaisse, p.attenduFactures, p.attenduPlanning]).toEqual([22_720, 6_010, 13_360]);
    expect(p.composition.encaisse).toBe(plafond.projete);
    expect(p.composition.encaisse).toBe(42_090);
    expect(Math.round(p.composition.benefice / 100) * 100).toBe(34_000);
    expect(Math.round(p.composition.benefice / p.mois)).toBe(2_837);
  });

  /*
   * Chaque euro attendu paie le taux légal de SON mois : 11 650 € encaissés en
   * juillet sous ACRE paient 12,8 %, les mêmes en novembre 25,6 %. Un taux
   * unique — celui d'aujourd'hui — sous-estimerait les cotisations d'une
   * année où l'ACRE s'arrête. Le prendre au mois courant fait tomber ce test.
   */
  it('fait payer à chaque encaissement attendu le taux légal de son mois, ACRE finie comprise', () => {
    const p = valeurPubliee(beneficeNetProjete(DEMO, JUIN));
    const constate = valeurPubliee(beneficeNetDeLAnnee(DEMO, 2026, JUIN));
    // Juin à août, sous ACRE : 1 200 + 11 650 + 6 520 € à 12,8 %.
    expect(p.composition.cotisations - constate.composition.cotisations).toBeCloseTo(19_370 * 0.128, 2);
    // Une facture due en novembre, ACRE finie le 30 septembre : 25,6 %, pas les 12,8 % de juin.
    const novembre = poser({
      entreprise: { ...poser().entreprise, debutActivite: dateISO('2025-10-01'), acre: true },
      recettes: [{ ...encaissee('r', 10_000, '2026-05-30'), encaisseeLe: null, modeReglement: null, echeanceLe: dateISO('2026-11-15') }]
    });
    expect(valeurPubliee(beneficeNetProjete(novembre, JUIN)).composition.cotisations).toBeCloseTo(10_000 * 0.256, 2);
  });

  /*
   * La CFE ne se devine pas : sans avis pour l'année, elle n'est pas comptée,
   * et le projeté le dit plutôt que d'inventer un montant de commune. Un avis
   * saisi, même à venir (décembre), est compté.
   */
  it('ne compte la CFE que si un avis existe, et dit son absence', () => {
    expect(valeurPubliee(beneficeNetProjete(DEMO, JUIN)).cfeSansAvis).toBe(true);
    const avecAvis = {
      ...DEMO, echeances: [...DEMO.echeances, { ...avisCfe, echeanceLe: dateISO('2026-12-15') }]
    };
    const p = valeurPubliee(beneficeNetProjete(avecAvis, JUIN));
    expect(p.cfeSansAvis).toBe(false);
    expect(p.composition.cfe).toBe(300);
  });

  /*
   * Les dépenses à venir sont celles d'un mois ordinaire (77 € sur la
   * démonstration : les 614 € de ses huit mois entiers, au coût réel), pour
   * les mois ENTIERS qui restent ; juin a déjà payé plus que la moyenne, il
   * n'attend plus rien (voir le test suivant). Ligne 302 : elles
   * prenaient la moyenne de la Trésorerie — six mois, au TTC —, et le même
   * mois coûtait 100 € ici, 77 € dans « ce qu'il te faut ».
   */
  it('ajoute aux dépenses payées celles des mois entiers qui restent, à la dépense d’un mois ordinaire', () => {
    const p = valeurPubliee(beneficeNetProjete(DEMO, JUIN));
    const l = valeurPubliee(moisLisse(DEMO, JUIN));
    expect(p.depensesAVenir).toBe(Math.round(l.periode.composition.depenses / l.periode.mois) * 6);
    expect(p.depensesAVenir).toBe(462);
    expect(Math.round(p.composition.depenses)).toBe(1_190 + 462);
  });

  /*
   * Le mois en cours compte ses dépenses payées ET ce qu'il attend encore, la
   * règle de la Trésorerie (`depensesRestantesDuMois`). Il ne comptait que le
   * payé : le 14 décembre, rien n'étant encore sorti, décembre coûtait zéro et
   * le bénéfice projeté de l'année montait d'un mois de dépenses (99 €, au
   * coût réel) — 22 404 € au lieu de 22 305 €.
   */
  it('au mois en cours, ajoute ce que la moyenne n’a pas encore payé', () => {
    const decembre = new Date(2026, 11, 14, 12);
    const p = valeurPubliee(beneficeNetProjete(DEMO, decembre));
    expect(p.depensesAVenir).toBe(99);
    expect(Math.round(p.composition.benefice)).toBe(22_305);
  });
});

describe('le mois lissé et le taux de prélèvement', () => {
  /*
   * La démonstration commence en octobre : huit mois entiers d'activité au
   * 10 juin. Divisés par douze, quatre mois qui n'ont pas existé compteraient
   * pour zéro et les charges fixes d'un mois tomberaient d'un tiers.
   */
  it('divise par les mois d’activité, pas par douze — démonstration : huit mois, 614 € de dépenses', () => {
    const l = valeurPubliee(moisLisse(DEMO, JUIN));
    expect(l.periode.mois).toBe(8);
    expect([l.periode.du, l.periode.au]).toEqual(['2025-10', '2026-05']);
    expect(Math.round(l.periode.composition.depenses)).toBe(614);
    expect(Math.round(l.parMois)).toBe(2_500);
  });

  /*
   * Le mois en cours n'a encore ni ses encaissements ni ses dépenses : le
   * compter tirerait la moyenne vers le bas tous les débuts de mois.
   */
  it('s’arrête au dernier mois entier, sur douze mois au plus', () => {
    const l = valeurPubliee(moisLisse(ESSAI, DECEMBRE));
    expect([l.periode.du, l.periode.au, l.periode.mois]).toEqual(['2025-12', '2026-11', 12]);
  });

  it('se tait avant le premier mois entier', () => {
    const faits = poser({ entreprise: { ...poser().entreprise, debutActivite: dateISO('2026-06-02') } });
    expect(valeurRefusee(moisLisse(faits, JUIN))).toMatch(/mois entier/);
  });

  /*
   * Cotisations, formation, impôt et CFE sur l'encaissé ; les dépenses n'y
   * sont pas — elles ne grandissent pas avec ce qu'on encaisse. Les y mettre
   * fait tomber ce test. C'est le « 15,2 % prélevés » de la répartition.
   */
  it('rapporte ce qui est prélevé à l’encaissé, dépenses à part — démonstration : 15,2 %', () => {
    const n = beneficeNetDeLAnnee(DEMO, 2026, JUIN);
    const c = valeurPubliee(n).composition;
    const t = valeurPubliee(tauxDePrelevement(n));
    expect(t).toBeCloseTo((c.cotisations + c.formation + (c.impot ?? 0) + c.cfe) / c.encaisse, 6);
    expect(Math.round(t * 1000) / 10).toBe(15.2);
  });

  it('refuse sans rien d’encaissé : zéro sur zéro n’est pas un taux', () => {
    expect(valeurRefusee(tauxDePrelevement(beneficeNetEntre(poser(), mois('2026-03'), mois('2026-03'), JUIN))))
      .toMatch(/Rien d’encaissé/);
  });
});

describe('le réalisé et l’encaissé, mois par mois', () => {
  /*
   * Un mois sans planning reprend ce qui a été facturé pour lui — le repli
   * que `moisEnChiffres` applique déjà aux jours. Sans lui, février de la
   * démonstration (aucun rythme, 2 080 € facturés) se dessinait comme un
   * mois sans travail. Le retirer fait tomber ce test.
   */
  it('reprend le facturé du mois quand le planning est vide — démonstration : février, 2 080 €', () => {
    const fevrier = moisEnChiffres(DEMO, mois('2026-02'));
    expect(fevrier.caGenere).toBe(0);
    expect(fevrier.source).toBe('facturation');
    expect(fevrier.realise).toBe(2_080);
    // Un mois au planning garde le planning, pas ses factures.
    const mai = moisEnChiffres(DEMO, mois('2026-05'));
    expect(mai.realise).toBe(mai.caGenere);
    expect(mai.realise).toBe(7_880);
  });

  it('démonstration : 29 040 € réalisés, 22 720 € encaissés, 19 370 € à encaisser d’ici décembre', () => {
    const r = realiseEtEncaisse(DEMO, JUIN);
    expect(r.mois.map((m) => m.realise)).toEqual([3_120, 2_080, 2_880, 3_360, 7_880, 9_720, 3_640, 0, 0, 0, 0, 0]);
    expect(r.mois.map((m) => m.encaisse).slice(0, 6)).toEqual([4_300, 3_380, 2_080, 5_200, 3_600, 4_160]);
    expect(r.mois.map((m) => m.attendu).slice(5, 8)).toEqual([1_200, 11_650, 6_520]);
    expect(r.mois.filter((m) => m.realisePrevu).map((m) => m.mois)[0]).toBe('2026-07');
    expect([r.realiseADate, r.encaisseADate, r.aEncaisser]).toEqual([29_040, 22_720, 19_370]);
  });

  /*
   * « À encaisser d'ici décembre » se lit trois fois sur l'écran — sous le
   * graphe, au plafond, dans le projeté : un seul nombre, ou trois qui
   * finiraient par se contredire.
   */
  it('attend d’ici décembre ce que le plafond et le projeté attendent', () => {
    for (const [faits, quand] of [[DEMO, JUIN], [ESSAI, DECEMBRE]] as const) {
      const r = realiseEtEncaisse(faits, quand);
      const plafond = valeurPubliee(plafondDeLAnnee(faits, quand));
      const p = beneficeNetProjete(faits, quand);
      expect(r.aEncaisser).toBe(plafond.attenduFactures + plafond.attenduPlanning);
      expect(p.statut !== 'refuse' && p.valeur.attenduFactures + p.valeur.attenduPlanning).toBe(r.aEncaisser);
    }
  });
});

describe('l’encours par ancienneté', () => {
  it('démonstration : 4 810 € non échus, 1 200 € à moins de trente jours — le reste à encaisser entier', () => {
    const t = encoursParAnciennete(DEMO, JUIN);
    expect(t.map((x) => [x.anciennete, x.montant, x.nombre])).toEqual([
      ['non_echue', 4_810, 2], ['retard_1_30', 1_200, 1], ['retard_31_60', 0, 0], ['retard_au_dela', 0, 0]
    ]);
    expect(t.reduce((s, x) => s + x.montant, 0)).toBe(encoursDe(facturesSuivies(DEMO, JUIN)).resteARentrer);
  });

  /* Trente jours sont encore « 1 à 30 », le trente-et-unième passe à « 31 à 60 ». */
  it('range chaque facture à sa borne', () => {
    const due = (id: string, echeance: string) => ({
      ...encaissee(id, 100, '2026-01-02'), encaisseeLe: null, modeReglement: null, echeanceLe: dateISO(echeance)
    });
    const faits = poser({
      recettes: [due('a', '2026-05-11'), due('b', '2026-05-10'), due('c', '2026-04-11'), due('d', '2026-04-10'), due('e', '2026-06-10')]
    });
    expect(encoursParAnciennete(faits, JUIN).map((x) => x.nombre)).toEqual([1, 1, 2, 1]);
  });
});

describe('l’an passé à la même date', () => {
  /*
   * La démonstration commence en octobre 2025 : au 10 juin, il n'y a pas
   * d'an passé à comparer, et le dire vaut mieux qu'un « +∞ % ».
   */
  it('se tait sous douze mois d’activité, et dit quand il parlera', () => {
    expect(valeurRefusee(comparaisonAnPasse(DEMO, JUIN))).toMatch(/octobre 2026/);
  });

  /*
   * Même période, pas l'année entière : comparer le 15 décembre à une année
   * close dirait « moins » d'une année qui n'a pas fini.
   */
  it('compare la même période — jeu d’essai : 72 480 € et 197 jours, contre 23 760 € et 134 jours', () => {
    const c = valeurPubliee(comparaisonAnPasse(ESSAI, DECEMBRE));
    expect([c.cetteAnnee.du, c.cetteAnnee.au, c.anPasse.du, c.anPasse.au])
      .toEqual(['2026-01-01', '2026-12-15', '2025-01-01', '2025-12-15']);
    expect([c.cetteAnnee.encaisse, c.cetteAnnee.jours]).toEqual([72_480, 197]);
    expect([c.anPasse.encaisse, c.anPasse.jours]).toEqual([23_760, 134]);
    // Lot 70 (J3) : 2025 est l'année de création — commencée le 1ᵉʳ avril —,
    // et la comparaison le dit ; 2026 a commencé avant sa fenêtre.
    expect([c.anPasse.debutActivite, c.cetteAnnee.debutActivite]).toEqual(['2025-04-01', null]);
  });

  /* Lot 52 quater : la période choisie face à la même un an plus tôt —
     entière si elle est close, coupée au même jour si elle est en cours. */
  it('compare une période de l’Analyse à la même l’an passé', () => {
    const juin = valeurPubliee(comparaisonAnPasse(ESSAI, DECEMBRE, { pas: 'mois', debut: mois('2026-06') }));
    expect([juin.cetteAnnee.du, juin.cetteAnnee.au, juin.anPasse.du, juin.anPasse.au])
      .toEqual(['2026-06-01', '2026-06-30', '2025-06-01', '2025-06-30']);
    const t4 = valeurPubliee(comparaisonAnPasse(ESSAI, DECEMBRE, { pas: 'trimestre', debut: mois('2026-10') }));
    expect([t4.cetteAnnee.du, t4.cetteAnnee.au]).toEqual(['2026-10-01', '2026-12-15']);
    const exercice = valeurPubliee(comparaisonAnPasse(ESSAI, DECEMBRE, { pas: 'exercice', debut: mois('2026-01') }));
    expect([exercice.cetteAnnee.encaisse, exercice.anPasse.encaisse]).toEqual([72_480, 23_760]);
    expect(valeurRefusee(comparaisonAnPasse(ESSAI, DECEMBRE, { pas: 'creation', debut: mois('2026-01') }))).toMatch(/Sans objet/);
  });

  it('compare un 29 février au 28', () => {
    const faits = poser({ entreprise: { ...poser().entreprise, debutActivite: dateISO('2026-01-01') } });
    const c = valeurPubliee(comparaisonAnPasse(faits, new Date(2028, 1, 29, 12)));
    expect(c.anPasse.au).toBe('2027-02-28');
  });
});

/**
 * LIGNE 302 — UNE FENÊTRE POUR CE QU'UN MOIS COÛTE.
 *
 * La Trésorerie moyennait six mois : une assurance annuelle de 600 € pesait
 * 100 € par mois tant qu'elle tombait dans les six derniers, rien ensuite. Le
 * même compte disait deux « dépenses d'un mois » selon le jour où on l'ouvrait.
 */
describe('la dépense d’un mois ordinaire', () => {
  const faits: Faits = {
    ...faitsVides(),
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01') },
    depenses: [
      depense('annuelle', 600, '2025-09-15'),
      ...Array.from({ length: 12 }, (_, i) => depense(`m${i}`, 50, `${i < 7 ? '2025' : '2026'}-${String(((i + 5) % 12) + 1).padStart(2, '0')}-10`))
    ]
  };

  it('compte une charge annuelle sur les douze derniers mois entiers, où qu’elle tombe', () => {
    expect(depensesMoyennesRecentes(faits, mois('2026-06'))).toBe(100);
  });

  it('au coût réel, retire la TVA qu’un assujetti récupère', () => {
    const assujetti: Faits = { ...faits, entreprise: { ...faits.entreprise, tvaDepuis: mois('2024-01') } };
    const ttc = depensesMoyennesRecentes(assujetti, mois('2026-06')) ?? 0;
    const reel = depensesMoyennesRecentes(assujetti, mois('2026-06'), (d) => coutReelDeDepense(assujetti, d).cout) ?? 0;
    expect(ttc - reel).toBeCloseTo(ttc / 6, 0);
  });
});
