import { describe, expect, it } from 'vitest';
import { euros } from '../domain/types';
import type { Mois } from '../domain/types';
import { chargerJeu, le } from '../test/jeu-d-essai';
import { beneficeNetEntre } from './selecteurs.analyse';
import { etatDuCarnet } from './selecteurs.carnet';
import {
  type AnneeBanque, capaciteDEmprunt, capitalEmpruntable, jalonsDe, revenuRetenu, sirenDe, syntheseBanque
} from './selecteurs.synthese.banque';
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

describe('les années que lit la banque', () => {
  it('compte l’année de création sur ses neuf mois, et l’année en cours jusqu’à aujourd’hui', () => {
    const [creation, enCours] = S.annees;
    expect(creation).toMatchObject({ annee: 2025, mois: 9, creation: true, enCours: false, chiffreDAffaires: 27600 });
    expect(creation?.revenuImposable).toMatchObject({ statut: 'publie', valeur: 18216 });
    expect(enCours).toMatchObject({ annee: 2026, enCours: true, chiffreDAffaires: 72480 });
    expect(enCours?.projete?.chiffreDAffaires).toBe(79680);
  });

  /* Invariant 4 : le chiffre d'affaires d'une année est celui de l'Analyse, pas un second compte. */
  it('porte le même chiffre d’affaires que l’Analyse pour l’année close', () => {
    const analyse = beneficeNetEntre(JEU, '2025-04' as Mois, '2025-12' as Mois, AU_15_DECEMBRE);
    expect(analyse.statut).not.toBe('refuse');
    if (analyse.statut === 'refuse') return;
    expect(S.annees[0]?.chiffreDAffaires).toBe(analyse.valeur.composition.encaisse);
  });
});

describe('le revenu retenu', () => {
  /*
   * La banque moyenne des avis d'imposition, pas des mois : diviser 18 216 € +
   * 52 589 € par vingt et un mois d'activité donnait ≈ 3 372 € par mois, et le
   * dossier promettait encore plus que ce que la banque lira.
   */
  it('moyenne les revenus imposables ANNUELS, l’année de création comprise telle quelle', () => {
    expect(S.revenuAvecAnneeEnCours.statut).toBe('hypothese');
    if (S.revenuAvecAnneeEnCours.statut === 'refuse') return;
    expect(S.revenuAvecAnneeEnCours.valeur.annees).toEqual([2025, 2026]);
    expect(S.revenuAvecAnneeEnCours.valeur.mensuel).toBeCloseTo((18216 + 52588.8) / 2 / 12, 2);
  });

  it('sur les seules années closes, ne lit que 2025, et publie : aucune projection n’y entre', () => {
    expect(S.revenuAnneesCloses).toMatchObject({ statut: 'publie', valeur: { annees: [2025], mensuel: 1518 } });
  });

  it('s’abstient sans année close, plutôt que de lire une année commencée', () => {
    const seule: AnneeBanque = {
      annee: 2026, mois: 3, creation: true, enCours: true, chiffreDAffaires: euros(9000),
      revenuImposable: { statut: 'publie', valeur: euros(5940), source: 'x', verifieLe: '2026-01-01' as never },
      projete: null
    };
    expect(revenuRetenu([seule], false).statut).toBe('refuse');
    expect(revenuRetenu([seule], true).statut).toBe('hypothese');
  });
});

describe('la capacité d’emprunt', () => {
  it('rembourse un capital à annuité constante, et M × n à taux nul', () => {
    // 1 000 € par mois, 3,5 % l'an, 25 ans : 199 754 € à l'euro près (tables d'amortissement usuelles).
    expect(capitalEmpruntable(1000, 3.5, 25)).toBeCloseTo(199_754, -1);
    expect(capitalEmpruntable(1000, 0, 25)).toBe(300_000);
    expect(capitalEmpruntable(0, 3.5, 25)).toBe(0);
  });

  it('applique le taux d’effort au revenu retenu, retire les crédits en cours, et ne choisit pas le taux', () => {
    const c = capaciteDEmprunt(2950.2, 0.35, { mensualitesEnCours: 300, tauxAnnuelPourcent: null, dureeAnnees: 25, apport: 20000 });
    expect(c.mensualiteMax).toBeCloseTo(1032.57, 2);
    expect(c.mensualitePossible).toBeCloseTo(732.57, 2);
    expect(c.montant).toBeNull();
    expect(c.budget).toBeNull();
    const avecTaux = capaciteDEmprunt(2950.2, 0.35, { mensualitesEnCours: 300, tauxAnnuelPourcent: 3.5, dureeAnnees: 25, apport: 20000 });
    expect(avecTaux.montant).toBeCloseTo(capitalEmpruntable(732.57, 3.5, 25), 0);
    expect(avecTaux.budget).toBeCloseTo((avecTaux.montant ?? 0) + 20000, 0);
  });

  it('ne rend jamais une mensualité négative quand les crédits en cours dépassent la règle', () => {
    expect(capaciteDEmprunt(1000, 0.35, { mensualitesEnCours: 900, tauxAnnuelPourcent: 3, dureeAnnees: 20, apport: 0 }).mensualitePossible).toBe(0);
  });
});

describe('l’activité en cours', () => {
  /*
   * Le carnet signé écarte une mission sans date de fin (« 0 j · 0 € » sur la
   * Synthèse) ; la banque doit voir le planning, qui porte 115 jours de
   * décembre à juin. Même source que la rangée de l'onglet Missions.
   */
  it('lit le planning d’une mission sans fin que le carnet signé écarte', () => {
    expect(etatDuCarnet(JEU, AU_15_DECEMBRE).carnet.jours).toBe(0);
    expect(S.planning).toMatchObject({ du: '2026-12', jusquA: '2027-06', jours: 115 });
  });

  /* Décembre à 480 €, 2027 au tarif du rythme : 15,5 × 480 + 99,5 × 500 = 57 190 €. */
  it('valorise chaque jour au tarif de sa date, comme la facture', () => {
    expect(S.planning.montant).toBe(57190);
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
