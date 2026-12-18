import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { planDeCharge } from '../domain/calculs/activite';
import { type Faits, completerFaitsCourants } from './schema';
import {
  douzeMoisAVenir, joursNecessaires, journeeFacturee, objectifEnNet, tarifPlancher, tarifPourObjectif, tauxLegalDuMois
} from './selecteurs.analyse.besoin';
import { valeurPubliee, valeurRefusee } from '../test/resolution';

/*
 * Ce qu'il te faut et ce qu'une journée te laisse, au taux légal de CHAQUE
 * mois (décision 27). La démonstration est sous ACRE jusqu'au 30 septembre
 * 2026 (début le 1ᵉʳ octobre 2025) : ses nombres changent en octobre, et c'est
 * ce que ces tests tiennent — 5,6 jours puis 6,6, 430 € puis 364 €.
 */

const JUIN = new Date(2026, 5, 10, 12);
const DEMO = completerFaitsCourants(
  JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8')) as Record<string, unknown>
);
/** La même entreprise sans ACRE : un taux constant sur les douze mois. */
const SANS_ACRE: Faits = { ...DEMO, entreprise: { ...DEMO.entreprise, acre: false } };

describe('le taux légal d’un mois', () => {
  /*
   * L'ACRE jusqu'à sa fin, le taux normal ensuite : « en 2025 le taux avec
   * l'ACRE et quand ça s'arrête revenir au taux normal et légal ». Lire un
   * seul taux pour l'horizon ferait tomber ce test.
   */
  it('suit la fin de l’ACRE — démonstration : 12,8 % jusqu’en septembre, 25,6 % dès octobre', () => {
    const sept = valeurPubliee(tauxLegalDuMois(DEMO, mois('2026-09'), JUIN));
    const oct = valeurPubliee(tauxLegalDuMois(DEMO, mois('2026-10'), JUIN));
    expect([sept.cotisations, oct.cotisations]).toEqual([0.128, 0.256]);
    expect([sept.formation, sept.impot]).toEqual([0.002, 0.022]);
    expect(sept.total).toBeCloseTo(0.152, 9);
    expect(oct.total).toBeCloseTo(0.28, 9);
  });

  /* Sans parts fiscales, au barème : l'impôt manque, il ne vaut pas zéro. */
  it('laisse l’impôt à `null` au barème quand il ne se calcule pas', () => {
    const bareme: Faits = { ...DEMO, entreprise: { ...DEMO.entreprise, versementLiberatoire: false }, partsFiscales: null } as Faits;
    const t = tauxLegalDuMois(bareme, mois('2026-07'), JUIN);
    expect(t.statut).toBe('hypothese');
    expect(valeurPubliee(t).impot).toBeNull();
  });

  /* Douze mois glissants, à partir du mois qui vient : borné au 31 décembre, novembre n'en verrait qu'un. */
  it('regarde les douze mois qui viennent, pas la fin de l’année civile', () => {
    const m = douzeMoisAVenir(new Date(2026, 10, 15, 12));
    expect([m[0], m[11], m.length]).toEqual(['2026-12', '2027-11', 12]);
  });
});

describe('les jours nécessaires', () => {
  /*
   * Le bénéfice d'un mois résolu à l'envers : CA × (1 − taux DU MOIS) −
   * dépenses = besoin. Au taux lissé, la démonstration lisait 5,6 jours pour
   * toute l'année ; octobre en demande 6,6. Les dépenses y sont : les retirer
   * fait tomber ce test.
   */
  it('couvrent le besoin et les dépenses au taux de chaque mois — démonstration : 5,6 jours, puis 6,6 dès octobre', () => {
    const j = valeurPubliee(joursNecessaires(DEMO, JUIN));
    expect([j.besoin, j.tarif]).toEqual([2_300, 502]);
    expect(Math.round(j.depensesMensuelles)).toBe(77);
    expect(j.periodes.map((p) => [p.du, p.au])).toEqual([['2026-07', '2026-09'], ['2026-10', '2027-06']]);
    for (const p of j.periodes) {
      expect(p.jours * j.tarif * (1 - p.taux) - j.depensesMensuelles - j.cfeMensuelle).toBeCloseTo(j.besoin, 6);
    }
    expect(j.periodes.map((p) => Math.round(p.jours * 10) / 10)).toEqual([5.6, 6.6]);
    expect(j.periodes.map((p) => Math.round(p.caMensuel))).toEqual([2_803, 3_301]);
  });

  /* Sans ACRE, un seul taux : une seule période, les douze mois. */
  it('ne découpe l’horizon qu’aux changements de taux', () => {
    expect(valeurPubliee(joursNecessaires(SANS_ACRE, JUIN)).periodes).toHaveLength(1);
  });

  it('refusent sans besoin saisi', () => {
    expect(valeurRefusee(joursNecessaires({ ...DEMO, besoinMensuel: euros(0) }, JUIN))).toMatch(/besoin mensuel/);
  });
});

describe('le tarif plancher', () => {
  /*
   * Chaque jour facturable des douze mois à venir paie le taux de SON mois :
   * Σ jours × tarif × (1 − taux) = besoin et dépenses de douze mois. Les jours
   * sont ceux de l'occupation — fériés et congés posés retirés. Prendre un
   * seul taux, ou l'année civile, fait tomber ce test.
   */
  it('couvre les douze mois à venir au taux de chacun — démonstration : 165 € sur 229 jours', () => {
    const p = valeurPubliee(tarifPlancher(DEMO, JUIN));
    const mois_ = douzeMoisAVenir(JUIN);
    const bruts = mois_.map((m) => planDeCharge(m, [], 0).joursOuvrables);
    const ouvres = bruts.reduce((a, b) => a + b, 0);
    const poses = mois_.reduce((t, m) => t + planDeCharge(m, DEMO.conges, 0).joursDeConge, 0);
    // Les congés posés se décomptent des 25 jours de repos : le maximum, pas la somme.
    expect(p.joursFacturables).toBe(ouvres - Math.max(25, poses));
    expect(p.joursFacturables).toBe(229);
    expect([p.du, p.au]).toEqual(['2026-07', '2027-06']);
    const utile = mois_.reduce((t, m, i) => t + ((bruts[i] ?? 0) * p.joursFacturables / ouvres) * (1 - valeurPubliee(tauxLegalDuMois(DEMO, m, JUIN)).total), 0);
    // Le tarif est arrondi au centime : l'écart, multiplié par ~190 jours utiles, reste sous 5 €.
    expect(p.tarif * utile).toBeCloseTo(p.besoinAnnuel + p.fixesAnnuels, -1);
    expect(Math.round(p.tarif)).toBe(165);
  });

  /* Le repos réglé relève le plancher : sans lui, tout jour non posé comptait. */
  it('le repos de l’année relève le plancher', () => {
    const sans = valeurPubliee(tarifPlancher({ ...DEMO, joursDeReposParAn: 0 }, JUIN));
    const avec = valeurPubliee(tarifPlancher(DEMO, JUIN));
    expect(avec.tarif).toBeGreaterThan(sans.tarif);
  });

  /* Les dépenses d'une installation ne disent pas une année. */
  it('refuse sous trois mois d’historique', () => {
    const faits: Faits = { ...DEMO, entreprise: { ...DEMO.entreprise, debutActivite: dateISO('2026-04-01') }, recettes: [] };
    expect(valeurRefusee(tarifPlancher(faits, JUIN))).toMatch(/3 mois d’activité/);
  });
});

describe('l’objectif exprimé en net', () => {
  /*
   * L'objectif réparti en douze parts égales, chacune au taux de son mois :
   * 72 000 € laissent 4 435 € par mois, et non 5 018 € — le chiffre du taux
   * lissé, qui ne voyait pas la fin de l'ACRE.
   */
  it('dit ce que l’objectif laisse par mois au taux de chaque mois — démonstration : 72 000 € → 4 435 €', () => {
    const o = valeurPubliee(objectifEnNet(DEMO, JUIN));
    expect(o.objectif).toBe(72_000);
    const net = douzeMoisAVenir(JUIN).reduce(
      (t, m) => t + 6_000 * (1 - valeurPubliee(tauxLegalDuMois(DEMO, m, JUIN)).total) - o.fixesAnnuels / 12, 0
    );
    expect(o.netParMois).toBeCloseTo(net / 12, 1);
    expect(Math.round(o.netParMois)).toBe(4_435);
  });

  /*
   * Les deux sens se répondent : l'objectif qui vaut douze fois le chiffre
   * d'affaires mensuel du besoin laisse exactement le besoin. Deux calculs
   * qui ne tomberaient pas d'accord feraient dire « il te faut 3 301 € » et
   * « 3 301 € te laissent 2 100 € » sur le même écran. Sur un taux constant :
   * avec l'ACRE, douze parts égales ne sont pas les CA de chaque mois.
   */
  it('répond aux jours nécessaires : le chiffre d’affaires du besoin laisse le besoin', () => {
    const j = valeurPubliee(joursNecessaires(SANS_ACRE, JUIN));
    const ca = (j.periodes[0]?.caMensuel ?? 0) * 12;
    const o = valeurPubliee(objectifEnNet({ ...SANS_ACRE, objectifCaAnnuel: euros(ca) }, JUIN));
    expect(o.netParMois).toBeCloseTo(j.besoin, 0);
  });

  it('refuse sans objectif fixé', () => {
    expect(valeurRefusee(objectifEnNet({ ...DEMO, objectifCaAnnuel: null }, JUIN))).toMatch(/objectif/);
  });
});

/*
 * Le TJM pour ton objectif (P6) : le plancher, avec le net de l'objectif à la
 * place du besoin. Si le tarif était tiré d'ailleurs — l'objectif divisé par
 * les jours, ou le besoin resté en place —, l'écran dirait « pour atteindre
 * 4 435 € nets par mois » à côté d'un tarif qui ne les laisse pas.
 */
describe('le TJM pour ton objectif', () => {
  it('facturé chaque jour visé, laisse le net de l’objectif — démonstration : 314 € pour 4 435 € nets', () => {
    const t = valeurPubliee(tarifPourObjectif(DEMO, JUIN));
    const p = valeurPubliee(tarifPlancher(DEMO, JUIN));
    const o = valeurPubliee(objectifEnNet(DEMO, JUIN));
    expect(t.netParMois).toBe(o.netParMois);
    expect(t.joursFacturables).toBe(p.joursFacturables);
    // Même équation que le plancher : le tarif monte de ce que le net dépasse
    // le besoin, réparti sur les mêmes jours utiles.
    // Les tarifs sont arrondis au centime : l'écart, sur ~190 jours utiles, reste sous 5 €.
    const utile = (p.besoinAnnuel + p.fixesAnnuels) / p.tarif;
    expect(t.tarif * utile).toBeCloseTo(o.netParMois * 12 + p.fixesAnnuels, -1);
    expect(Math.round(t.tarif)).toBe(314);
  });

  it('égal au besoin, l’objectif donne le plancher', () => {
    const j = valeurPubliee(joursNecessaires(SANS_ACRE, JUIN));
    const ca = (j.periodes[0]?.caMensuel ?? 0) * 12;
    const faits = { ...SANS_ACRE, objectifCaAnnuel: euros(ca) };
    expect(valeurPubliee(tarifPourObjectif(faits, JUIN)).tarif).toBeCloseTo(valeurPubliee(tarifPlancher(faits, JUIN)).tarif, 0);
  });

  it('est absent sans objectif saisi', () => {
    expect(valeurRefusee(tarifPourObjectif({ ...DEMO, objectifCaAnnuel: null }, JUIN))).toMatch(/objectif/);
  });

  it('s’abstient quand l’objectif ne paie même pas les charges fixes', () => {
    expect(valeurRefusee(tarifPourObjectif({ ...DEMO, objectifCaAnnuel: euros(100) }, JUIN))).toMatch(/ne laisse rien/);
  });
});

describe('sur une journée facturée', () => {
  /*
   * Le tarif HT moins tout ce qu'une journée paie, au taux du mois qui vient :
   * « sur mon HT de TJM, j'ai combien après toutes mes charges, que je peux me
   * verser ». Les dépenses ramenées à la journée FACTURÉE — 614 € sur 56,5
   * journées, février compté par ses factures —, sinon une mission longue
   * paraîtrait plus chère qu'une courte.
   */
  it('laisse 430 € sur 520 € en juillet, 364 € dès octobre — démonstration', () => {
    const j = valeurPubliee(journeeFacturee(DEMO, JUIN));
    expect(j.missions.map((m) => [m.libelle, m.tjm])).toEqual([
      ['Refonte du site', 520], ['Identité de marque', 480], ['Carte & menus', 460]
    ]);
    expect([j.journees, Math.round(j.depenses)]).toEqual([56.5, 614]);
    expect(j.taux.mois).toBe('2026-07');
    expect(j.tauxEnsuite?.mois).toBe('2026-10');
    expect(j.missions.map((m) => Math.round(m.maintenant.reste))).toEqual([430, 396, 379]);
    expect(j.missions.map((m) => Math.round(m.ensuite?.reste ?? 0))).toEqual([364, 335, 320]);
    const d = j.missions[0]?.maintenant;
    expect(d === undefined ? null : [d.cotisations, d.formation, d.impot].map((x) => Math.round(x ?? 0))).toEqual([67, 1, 11]);
    expect(j.cfeSansAvis).toBe(true);
  });

  /*
   * Une décomposition qui ne retomberait pas sur le tarif ferait mentir l'une
   * de ses lignes : tarif = cotisations + formation + impôt + CFE + dépenses
   * + reste, à l'euro.
   */
  it('retombe sur le tarif : chaque euro de la journée est quelque part', () => {
    for (const m of valeurPubliee(journeeFacturee(DEMO, JUIN)).missions) {
      for (const d of [m.maintenant, m.ensuite]) {
        if (d === null) continue;
        expect(d.cotisations + d.formation + (d.impot ?? 0) + d.cfe + d.depenses + d.reste).toBeCloseTo(d.tjm, 6);
      }
    }
  });

  /* Sans ACRE à venir, le taux ne change pas : pas de colonne « dès … ». */
  it('ne donne de second tarif que si le taux change dans les douze mois', () => {
    const j = valeurPubliee(journeeFacturee(SANS_ACRE, JUIN));
    expect(j.tauxEnsuite).toBeNull();
    expect(j.missions.every((m) => m.ensuite === null)).toBe(true);
  });

  /* Trois au plus, et seulement ce qui court encore : une mission finie n'a plus de prochaine journée. */
  it('ne lit que les missions en cours, trois au plus', () => {
    const fin = { ...DEMO, missions: DEMO.missions.map((m) => ({ ...m, fin: dateISO('2026-05-31') })) };
    expect(valeurRefusee(journeeFacturee(fin, JUIN))).toMatch(/Aucune mission en cours/);
  });
});
