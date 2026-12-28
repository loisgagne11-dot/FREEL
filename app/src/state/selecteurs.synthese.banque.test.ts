import { describe, expect, it } from 'vitest';
import { type Mois, dateISO, euros } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import { beneficeNetEntre } from './selecteurs.analyse';
import { etatDuCarnet } from './selecteurs.carnet';
import { valeurPubliee } from '../test/resolution';
import { previsionnelDe } from './selecteurs.synthese.previsionnel';
import { jalonsDe, sirenDe, syntheseBanque } from './selecteurs.synthese.banque';
import { tresorerieDouzeMois } from './selecteurs.tresorerie';

/* Le jeu d'essai à forme réelle, lu au 15 décembre 2026 : activité commencée
   le 1ᵉʳ avril 2025, une mission sans date de fin, TVA franchie le 26 juin. */
const JEU = chargerJeu();
const AU_15_DECEMBRE = le(2026, 12, 15);
const S = syntheseBanque(JEU, AU_15_DECEMBRE);

describe('l’en-tête de la version banque', () => {
  it('tire le SIREN d’un SIRET complet, espaces compris, et de lui seul', () => {
    expect(sirenDe('000 000 000 00010')).toBe('000000000');
    expect(sirenDe('123456789')).toBe('123456789');
    // Treize chiffres : un SIREN tiré de là serait un numéro faux sous le nom de l'entreprise.
    expect(sirenDe('1234567890123')).toBeNull();
    expect(sirenDe('')).toBeNull();
  });

  it('présente l’entreprise du jeu d’essai sans rien qui manque, TVA au jour du franchissement', () => {
    expect(S.identite.siren).toBe('000000000');
    expect(S.identite.tvaDepuisLe).toBe('2026-06-26');
    expect(S.identite.manque).toEqual([]);
  });

  it('nomme ce qui manque quand le SIRET n’est pas saisi', () => {
    const sansSiret = syntheseBanque({ ...JEU, entreprise: { ...JEU.entreprise, siret: '' } }, AU_15_DECEMBRE);
    expect(sansSiret.identite.manque).toEqual(['le SIRET']);
  });
});

describe('les exercices que lit la banque', () => {
  it('compte l’année de création sur ses neuf mois, l’année en cours jusqu’à aujourd’hui, puis la suivante', () => {
    expect(S.exercices.map((e) => [e.annee, e.nature, e.mois])).toEqual([[2025, 'clos', 9], [2026, 'en_cours', 12], [2027, 'previsionnel', 12]]);
    const [creation, enCours, prevu] = S.exercices;
    expect(valeurPubliee(creation!.resultat).composition.encaisse).toBe(27600);
    expect(valeurPubliee(creation!.imposable)).toBe(18216);
    expect(valeurPubliee(enCours!.resultat).composition.encaisse).toBe(72480);
    expect(prevu!.resultat.statut).toBe('hypothese');
  });

  /* Invariant 4 : le chiffre d'affaires d'une année est celui de l'Analyse, pas un second compte. */
  it('porte le même résultat que l’Analyse pour l’année close', () => {
    expect(S.exercices[0]?.resultat).toEqual(beneficeNetEntre(JEU, '2025-04' as Mois, '2025-12' as Mois, AU_15_DECEMBRE));
  });

  /* La capacité de rémunération : sur des mois entiers, jamais sur les quinze jours de décembre. */
  it('ramène le bénéfice au mois sur les seuls mois entiers', () => {
    expect(S.exercices.map((e) => Math.round(valeurPubliee(e.parMois).parMois))).toEqual([2386, 4049, 4423]);
  });

  /* Quinze jours de décembre comptés entiers donnaient une occupation que le mois n'a pas. */
  it('arrête les jours de l’année en cours à aujourd’hui', () => {
    expect([S.exercices[1]?.jours, S.exercices[1]?.ouvres]).toEqual([197, 238]);
  });

  it('trace chaque mois, le mois en cours du côté prévu, et retombe sur le prévisionnel de l’année', () => {
    expect(S.mois).toHaveLength(33);
    expect(S.mois.filter((m) => m.prevu)[0]?.mois).toBe('2026-12');
    const somme = S.mois.filter((m) => m.mois.startsWith('2027')).reduce((t, m) => t + m.chiffreDAffaires, 0);
    expect(somme).toBeCloseTo(valeurPubliee(S.exercices[2]!.resultat).composition.encaisse, 2);
  });
});

describe('le prévisionnel', () => {
  const p = valeurPubliee(previsionnelDe(JEU, AU_15_DECEMBRE));

  /*
   * La preuve que les faits prévus se lisent comme des faits : l'année en cours,
   * complétée de ce qu'elle attend, retombe sur la projection du Pilote.
   */
  it('finit l’année en cours sur la projection du Pilote', () => {
    const lu = valeurPubliee(beneficeNetEntre(p.faits, '2026-01' as Mois, '2026-12' as Mois, p.auTerme)).composition;
    const pilote = valeurPubliee(S.projete).composition;
    expect(lu.encaisse).toBeCloseTo(pilote.encaisse, 2);
    expect(lu.benefice).toBeCloseTo(pilote.benefice, 2);
  });

  it('dit ses hypothèses : le rythme, les congés, la part du carnet', () => {
    expect(p.rythmes).toEqual([{ joursParSemaine: 4, tjm: 500 }]);
    expect(p.conges).toBe(25);
    expect(p.auCarnet).toBeLessThan(valeurPubliee(S.exercices[2]!.resultat).composition.encaisse);
  });

  /* Demande du propriétaire (22/12) : « une somme de jours de congés théorique […] soustraite dans la prévision ». */
  it('retire les congés théoriques de Réglages', () => {
    const sans = valeurPubliee(previsionnelDe({ ...JEU, joursDeReposParAn: 0 }, AU_15_DECEMBRE));
    expect(sans.jours).toBeGreaterThan(p.jours + 15);
    expect(sans.produit).toBeGreaterThan(p.produit);
  });

  /* Prolonger un contrat qui s'arrête en mars promettrait à la banque neuf mois que personne n'a signés. */
  it('arrête une mission à sa date de fin', () => {
    const finie = { ...JEU, missions: JEU.missions.map((m) => ({ ...m, fin: '2027-03-31' as never })) };
    expect(valeurPubliee(previsionnelDe(finie, AU_15_DECEMBRE)).jours).toBeLessThan(p.jours / 2);
  });

  it('s’abstient sans mission ni facture attendue', () => {
    expect(previsionnelDe({ ...JEU, missions: [], recettes: JEU.recettes.filter((r) => r.encaisseeLe !== null) }, AU_15_DECEMBRE).statut).toBe('refuse');
  });
});

describe('le revenu retenu', () => {
  /*
   * Lot 72 : 18 216 € gagnés en neuf mois se divisaient par douze, 1 518 € par
   * mois. « je ne comprends pas le 1518 » (22/12) : personne ne l'avait gagné.
   */
  it('divise par les mois d’activité, jamais par douze une année commencée en avril', () => {
    expect(valeurPubliee(S.revenuDesAvis)).toMatchObject({ mois: 9, annees: [2025], mensuel: 2024 });
    const tout = valeurPubliee(S.revenuDepuisLeDebut);
    expect(tout).toMatchObject({ du: '2025-04', au: '2026-11', mois: 20 });
    expect(tout.mensuel).toBeCloseTo((18216 + 47836.8) / 20, 1);
  });

  it('s’abstient sans année close, plutôt que de lire une année commencée comme un avis', () => {
    expect(syntheseBanque(JEU, le(2025, 11, 10)).revenuDesAvis.statut).toBe('refuse');
  });
});

describe('le régime', () => {
  /* Un seul dépassement ne fait pas perdre le micro : il en faut deux de suite. */
  it('dit le plafond dépassé en 2027 et le micro conservé en 2028', () => {
    expect(S.regime).toMatchObject({ anneeEnCoursDepasse: false, anneePrevueDepasse: true, perduEn: null });
  });

  /* 80 000 € en 2025 passent les 77 700 € de 2025, pas les 83 600 € qui
     décident du régime de 2027 (BOI-BNC-DECLA-20-10, § 110) : jugés à leur
     propre année, le micro se disait perdu un an trop tôt et le prévisionnel
     de 2027 se refusait. */
  it('juge 2025 au seuil de l’année dont le régime se joue', () => {
    const [a, b] = JEU.recettes.filter((r) => r.encaisseeLe !== null);
    const f = {
      ...JEU, entreprise: { ...JEU.entreprise, debutActivite: dateISO('2024-01-01') },
      recettes: [
        { ...a!, montant: euros(80_000), tvaCollectee: euros(0), encaisseeLe: dateISO('2025-06-02') },
        { ...b!, montant: euros(90_000), tvaCollectee: euros(0), encaisseeLe: dateISO('2026-06-02') }
      ]
    };
    expect(previsionnelDe(f, AU_15_DECEMBRE).statut).not.toBe('refuse');
    expect(syntheseBanque(f, AU_15_DECEMBRE).regime.perduEn).not.toBe(2027);
  });
});

describe('l’activité en cours', () => {
  /*
   * L'onglet Missions disait « ses jours ne se comptent pas » et la Synthèse
   * « 115 jours », sous le même nom « Carnet de commandes ». Un seul compte :
   * 6,5 jours après le 15 décembre, puis 99,5 jusqu'en juin, moins 9,9 de
   * congés que le planning ne porte pas encore (lot 115).
   */
  it('dit le carnet de l’onglet Missions, mission sans date de fin comprise', () => {
    expect(etatDuCarnet(JEU, AU_15_DECEMBRE).carnet).toMatchObject({ jours: expect.closeTo(96.06, 1), sansFinFixee: [] });
    expect(S.planning).toEqual({ jusquA: '2027-06', jours: etatDuCarnet(JEU, AU_15_DECEMBRE).carnet.jours, montant: 47897.54 });
  });

  /* Décembre à 480 €, 2027 au tarif du rythme : 6,5 × 480 + 89,555 × 500 = 47 897,54 €. */
  it('valorise chaque jour au tarif de sa date, comme la facture', () => {
    expect(S.planning.montant).toBe(47897.54);
    expect(S.missions).toEqual([{
      client: 'Agence Démo Conseil', depuis: '2025-04-14', tjm: 480,
      prochainTarif: { tjm: 500, depuis: '2027-01-01' }, fin: null
    }]);
  });

  it('dit la dépendance au premier client sur douze mois, et depuis quand il en est un', () => {
    expect(S.clients.premier?.nom).toBe('Agence Démo Conseil');
    expect(S.clients.premier?.part).toBeCloseTo(0.967, 3);
    expect(S.clients.premier?.depuis).toBe('2025-04-14');
    expect(S.clients.enRetard).toBe(0);
  });

  /* Invariant 4 : la trésorerie est celle du Pilote. */
  it('reprend le solde, le dû et le disponible de la Trésorerie', () => {
    const t = tresorerieDouzeMois(JEU, AU_15_DECEMBRE).tresorerie;
    expect(S.comptes).toMatchObject({ solde: t.solde, provisions: t.provisions, disponible: t.dispo, dernierReleve: '2026-12-15' });
  });

  it('garde pour le panneau la déclaration en retard du jeu d’essai', () => {
    expect(S.declarations).toEqual({ statut: 'en_retard', nombre: 1 });
    expect(S.retards.map((o) => o.libelle)).toEqual(['URSSAF, T3 2026']);
  });
});

describe('les jalons', () => {
  it('posent deux ans, trois ans et la première année entière', () => {
    expect(jalonsDe('2025-04-01' as never)).toEqual({ deuxAns: '2027-04-01', troisAns: '2028-04-01', premiereAnneePleine: 2026 });
    expect(jalonsDe('2025-01-01' as never).premiereAnneePleine).toBe(2025);
    expect(jalonsDe(null)).toEqual({ deuxAns: null, troisAns: null, premiereAnneePleine: null });
  });

  it('reportent un 29 février au 28 d’une année non bissextile, jamais au 1ᵉʳ mars', () => {
    expect(jalonsDe('2024-02-29' as never).deuxAns).toBe('2026-02-28');
    expect(jalonsDe('2024-02-29' as never).troisAns).toBe('2027-02-28');
  });
});
