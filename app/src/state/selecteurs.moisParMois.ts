/**
 * Le compte, mois par mois (lot 89, planche `tresorerie-versement.html`) :
 * à la fin de chaque mois, ce qui est à toi et ce qui est provisionné.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MOIS COURANT EST « AUJOURD'HUI », LA SUITE COMMENCE AU MOIS D'APRÈS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'anneau et la barre du mois courant sont le même instant : ils lisent la
 * même fonction, `etatPilote`, sur les faits d'aujourd'hui. Relire novembre
 * comme un mois passé (`faitsAu`) donnait 13 964 € sous un anneau à 14 350 €.
 * Ce qui reste à venir du mois courant — le versement pas encore parti, une
 * période en retard — se règle donc dans la barre suivante, et le détail du
 * mois le dit.
 *
 * Les mois à venir sortent tous de `etatProjection` : rien n'est projeté une
 * seconde fois ici. Seul le versement change : la projection porte le tenable,
 * cette page ton minimum souhaité.
 */

import { tauxCfp } from '../domain/bareme/impot';
import { FORMULE_PAR_DEFAUT, echeanceDe, formuleOuNull } from '../domain/calculs/delaiPaiement';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import { decalerMois } from '../domain/calculs/periode';
import type { NatureDette, VentilationProvisions } from '../domain/calculs/provisions';
import type { SortieDeCharge } from '../domain/calculs/sortiesDeCharges';
import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import type { Faits, Mission } from './schema';
import { dateDuJour, moisCourant, recettesEncaissees } from './selecteurs';
import { tauxCotisationsAu } from './selecteurs.activite';
import { beneficeNetEntre, coutReelDeDepense } from './selecteurs.analyse';
import { type EtatProjection, etatProjection } from './selecteurs.argent';
import type { OccurrencePrevue } from './selecteurs.depensesPrevues';
import { remunerationDuMois } from './selecteurs.flux';
import { etatPilote } from './selecteurs.pilote';
import { type EncaissementAttendu, finDuMoisISO } from './selecteurs.pipeline';
import { previsionDuMoisParMission } from './selecteurs.prevision';
import { chargesPayeesDuMois, faitsAu } from './selecteurs.tresorerie';

/* ─────────────────────────────────────────────────────────────────────────
   « Et si ? » : des faits changés en mémoire, jamais enregistrés
   ───────────────────────────────────────────────────────────────────────── */

/** État d'écran, jamais un fait : quitter l'écran le remet à zéro. */
export interface Scenario {
  /** Les prospects comptés comme signés. */
  readonly prospects: readonly string[];
  /** Les missions arrêtées plus tôt, et leur dernier jour. */
  readonly arrets: Readonly<Record<string, DateISO>>;
}

export const SANS_SCENARIO: Scenario = { prospects: [], arrets: {} };

/**
 * Les faits tels que le « et si » les suppose.
 *
 * UN PROSPECT COMPTE EN ENTIER, OU PAS DU TOUT : 40 % d'une mission de
 * 12 000 € n'arrive jamais sur un compte, ce sont 12 000 € ou rien. Pondéré,
 * il dessinerait un avenir qui n'existe pas.
 *
 * L'arrêt coupe les plages de rythme et les journées ajustées après la date :
 * c'est le planning qui fait les encaissements, pas la date de fin de la
 * fiche. Les factures déjà émises restent, elles sont parties.
 */
export function faitsDuScenario(faits: Faits, s: Scenario): Faits {
  if (s.prospects.length === 0 && Object.keys(s.arrets).length === 0) return faits;
  const arreter = (m: Mission, le: DateISO): Mission => ({
    ...m,
    fin: m.fin === null || m.fin > le ? le : m.fin,
    entites: m.entites.map((e) => ({
      ...e,
      rythmes: e.rythmes.filter((r) => r.du <= le).map((r) => (r.au > le ? { ...r, au: le } : r)),
      ajustements: Object.fromEntries(Object.entries(e.ajustements).filter(([d]) => d <= le))
    }))
  });
  return {
    ...faits,
    missions: faits.missions.map((m) => {
      const signee = m.statut === 'prospect' && s.prospects.includes(m.id) ? { ...m, statut: 'active' as const } : m;
      const le = s.arrets[m.id];
      return le === undefined ? signee : arreter(signee, le);
    })
  };
}

/** Le dernier mois où une mission porte du travail au planning, dans l'horizon ; `null` sans aucun. */
export function dernierMoisTravaille(faits: Faits, horizon: readonly Mois[], missionId?: string): Mois | null {
  return [...horizon].reverse().find((m) => previsionDuMoisParMission(faits, m)
    .some((p) => p.prevision.montantRetenu > 0 && (missionId === undefined || p.missionId === missionId))) ?? null;
}

/* ─────────────────────────────────────────────────────────────────────────
   Les parts
   ───────────────────────────────────────────────────────────────────────── */

export type ClePart = 'impot' | 'urssaf' | 'tva' | 'cfe';
export type ParPart = Readonly<Record<ClePart, number>>;

export const CLES_PARTS: readonly ClePart[] = ['impot', 'urssaf', 'tva', 'cfe'];
export const NOM_PART: Readonly<Record<ClePart, string>> = { impot: 'Impôt', urssaf: 'URSSAF', tva: 'TVA', cfe: 'CFE' };

/** La formation part avec l'URSSAF : une seule ligne, comme sur le prélèvement. */
export const partDe = (n: NatureDette): ClePart => (n === 'cfp' ? 'urssaf' : n);
const RIEN: ParPart = { impot: 0, urssaf: 0, tva: 0, cfe: 0 };
const plus = (a: ParPart, cle: ClePart, x: number): ParPart => ({ ...a, [cle]: a[cle] + x });
const parPartDe = (v: VentilationProvisions): ParPart => ({ impot: v.impot, urssaf: v.urssaf + v.cfp, tva: v.tva, cfe: v.cfe });

export type EcartsDuMois = ParPart & { readonly autre: number };
export const SANS_ECART: EcartsDuMois = { ...RIEN, autre: 0 };

export interface MoisDuCompte {
  readonly mois: Mois;
  /** `reel` : un mois clos ; `aujourdhui` : le mois courant, à cet instant ; `prevu` : la projection. */
  readonly nature: 'reel' | 'aujourdhui' | 'prevu';
  readonly solde: number;
  /** Le bénéfice net accumulé et pas encore versé : le disponible. */
  readonly aToi: number;
  readonly provisions: ParPart;
  /** Ce qui a quitté le compte ce mois-ci, ou devra le quitter (prévu). */
  readonly regle: ParPart;
  /** De quoi « à toi » est fait : la somme des quatre (`verse` en moins) est `aToi`. */
  readonly avant: number;
  readonly gagne: number;
  readonly verse: number;
  /** Ce que les provisions ont bougé sans encaissement : un taux, un avis, un avoir. Zéro en prévu. */
  readonly ecart: number;
  /** `ecart`, charge par charge. `autre` : frais, intérêts, dépenses que la banque n'a pas vues, lignes sans réponse. */
  readonly ecarts: EcartsDuMois;
  /** Rentrées du relevé sans réponse : dans le solde, ni à toi ni provisionnées. */
  readonly sansReponse: number;
  /** Prévu : la part de `verse` qui restait du mois courant. */
  readonly verseReporte: number;
  /** Prévu : rien n'entre, `gagne` n'est alors que des dépenses. */
  readonly sansRecette: boolean;
  /** Prévu : la part d'« à toi » qui vient de missions pas encore signées. */
  readonly nonSigne: number;
  /** Ce que le mois a trouvé en commençant ; `null` : rien n'était suivi avant lui. */
  readonly veille: { readonly provisions: ParPart; readonly sansReponse: number } | null;
}

/* ─────────────────────────────────────────────────────────────────────────
   Le passé et l'instant
   ───────────────────────────────────────────────────────────────────────── */

const midi = (d: DateISO): Date => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), 12);
const versDate = (faits: Faits, d: DateISO) => { const f = faitsAu(faits, d); return etatPilote(f, f.echeances, midi(d)); };

/** Le soir de la fin de `m`, celui du solde de départ s'il tombe dans ce mois, ou `null` avant tout suivi. */
function finDe(faits: Faits, m: Mois) {
  const fin = finDuMoisISO(m);
  const depart = faits.soldeInitialAu;
  if (depart !== null && fin < depart) return depart.startsWith(m) ? versDate(faits, depart) : null;
  return versDate(faits, fin);
}

/** La première année dont une fin de mois se connaît. */
export function premiereAnnee(faits: Faits, maintenant: Date = new Date()): number {
  const courante = maintenant.getFullYear();
  if (faits.soldeInitialAu !== null) {
    // Un solde posé le 31 décembre 2025 ne dit rien de 2025 : il en est la fin.
    const y = Number(faits.soldeInitialAu.slice(0, 4));
    return Math.min(courante, faits.soldeInitialAu.slice(5) === '12-31' ? y + 1 : y);
  }
  const dates = [...faits.recettes.map((r) => r.encaisseeLe), ...faits.mouvementsBancaires.map((m) => m.date)]
    .filter((d): d is DateISO => d !== null);
  return dates.reduce((min, d) => Math.min(min, Number(d.slice(0, 4))), courante);
}

/** La TVA que le mois a fait naître : celle encaissée, moins celle que ses achats récupèrent. */
const tvaNee = (faits: Faits, m: Mois): number =>
  recettesEncaissees(faits).filter((r) => r.encaisseeLe.startsWith(m)).reduce((t, r) => t + (r.tva ?? 0), 0)
  - faits.depenses.filter((d) => d.payeeLe?.startsWith(m) === true).reduce((t, d) => t + d.montantTtc - coutReelDeDepense(faits, d).cout, 0);

/**
 * Les mois connus d'une année, mois courant compris — `null` pour un mois
 * d'avant le premier solde : il se dessine vide, jamais à zéro.
 */
export function moisConnus(faits: Faits, annee: number, maintenant: Date = new Date()): readonly (MoisDuCompte | null)[] {
  const m0 = moisCourant(maintenant);
  const janvier = `${annee}-01` as Mois;
  const mois = Array.from({ length: 12 }, (_, i) => decalerMois(janvier, i)).filter((m) => m <= m0);
  if (mois.length === 0) return [];
  const veille = finDe(faits, decalerMois(janvier, -1));
  let avant = veille?.tresorerie.dispo ?? 0;
  let sansReponseAvant = veille?.tresorerie.sansReponse ?? null;
  let provisionsAvant = veille === null ? RIEN : parPartDe(veille.provisionsParNature);
  return mois.map((m) => {
    if (m !== m0 && faits.soldeInitialAu !== null && finDuMoisISO(m) <= faits.soldeInitialAu) {
      const fin = finDe(faits, m);
      avant = fin?.tresorerie.dispo ?? 0;
      sansReponseAvant = fin?.tresorerie.sansReponse ?? null;
      provisionsAvant = fin === null ? RIEN : parPartDe(fin.provisionsParNature);
      return null;
    }
    const p = m === m0 ? etatPilote(faits, faits.echeances, maintenant) : versDate(faits, finDuMoisISO(m));
    const aToi = p.tresorerie.dispo;
    const net = beneficeNetEntre(faits, m, m, maintenant, 'repartie');
    const verse = remunerationDuMois(faits, m);
    // Un taux inconnu ne fabrique pas de bénéfice : toute la variation se dit alors en écart.
    const gagne = net.statut === 'refuse' ? 0 : net.valeur.composition.benefice;
    const provisions = parPartDe(p.provisionsParNature);
    const regle = chargesPayeesDuMois(faits, m).reduce((t, c) => plus(t, partDe(c.nature), c.montant), RIEN);
    const ecart = aToi - avant - gagne + verse;
    /* Une provision devrait bouger de ce que le mois a fait naître, moins ce qui
       a été payé : le reste est son écart. En négatif, l'argent est passé de la
       trésorerie nette à la provision. */
    const nees: ParPart = net.statut === 'refuse' ? RIEN : {
      impot: net.valeur.composition.impot ?? 0, urssaf: net.valeur.composition.cotisations + net.valeur.composition.formation,
      cfe: net.valeur.composition.cfe, tva: tvaNee(faits, m)
    };
    // 600 € virés pour l'impôt ont quitté le compte ET la provision : ni un écart d'impôt, ni un frais.
    const vires = faits.mouvementsBancaires.filter((x) => !x.ignoree && x.date.startsWith(m)).reduce<number>((s, x) => s + partsDuVirement(x).impot, 0);
    const part = (c: ClePart): number => provisionsAvant[c] + nees[c] - regle[c] - (c === 'impot' ? vires : 0) - provisions[c];
    const parts: ParPart = { impot: part('impot'), urssaf: part('urssaf'), tva: part('tva'), cfe: part('cfe') };
    const x: MoisDuCompte = {
      mois: m, nature: m === m0 ? 'aujourdhui' : 'reel',
      solde: p.tresorerie.solde, aToi, provisions,
      regle, avant, gagne, verse, ecart,
      ecarts: { ...parts, autre: ecart - CLES_PARTS.reduce((t, c) => t + parts[c], 0) }, sansReponse: p.tresorerie.sansReponse,
      verseReporte: 0, sansRecette: false, nonSigne: 0,
      veille: sansReponseAvant === null ? null : { provisions: provisionsAvant, sansReponse: sansReponseAvant }
    };
    avant = aToi;
    sansReponseAvant = p.tresorerie.sansReponse;
    provisionsAvant = provisions;
    return x;
  });
}

/* ─────────────────────────────────────────────────────────────────────────
   La suite
   ───────────────────────────────────────────────────────────────────────── */

/** Tout ce que la suite demande avant de connaître le versement : le toucher ne refait pas la projection. */
export interface BaseDeLaSuite {
  readonly faits: Faits;
  readonly aujourdhui: DateISO;
  readonly horizon: readonly Mois[];
  readonly p: EtatProjection;
  readonly depart: MoisDuCompte;
  /** Ce que les missions pas signées ajoutent au disponible, mois par mois. */
  readonly nonSigne: readonly number[];
  /** La part du versement libératoire dans le taux de charges ; zéro au barème. */
  readonly partImpot: number;
  readonly dejaVerse: number;
  readonly jourDeVersement: number;
  readonly finDesMissions: Mois | null;
}

/** De ce mois au 31 décembre de l'année suivante : la page se lit par année, entière. */
export function horizonDuCompte(maintenant: Date = new Date()): readonly Mois[] {
  const m0 = moisCourant(maintenant);
  return Array.from({ length: 25 - Number(m0.slice(5, 7)) }, (_, i) => decalerMois(m0, i));
}

/**
 * Le jour où tu te verses d'habitude : celui du dernier versement. Sans
 * aucun, le premier du mois — le plus tôt, donc le plus prudent pour le point
 * le plus bas.
 */
function jourDeVersement(faits: Faits): number {
  const dates = [
    ...faits.mouvementsBancaires.filter((m) => partsDuVirement(m).pourToi > 0).map((m) => m.date),
    ...faits.mouvementsDuCompte.filter((m) => m.nature === 'versementASoi').map((m) => m.date)
  ].sort();
  return Number(dates.at(-1)?.slice(8, 10) ?? 1);
}

export function baseDeLaSuite(
  faitsReels: Faits, scenario: Scenario, maintenant: Date = new Date()
): BaseDeLaSuite {
  const faits = faitsDuScenario(faitsReels, scenario);
  const horizon = horizonDuCompte(maintenant);
  const p = etatProjection(faits, maintenant, horizon.length);
  const signe = scenario.prospects.length === 0 ? null
    : etatProjection(faitsDuScenario(faitsReels, { ...scenario, prospects: [] }), maintenant, horizon.length);
  const m0 = horizon[0] as Mois;
  const e = etatPilote(faits, faits.echeances, maintenant);
  const cotis = tauxCotisationsAu(faits, m0);
  const cfp = tauxCfp(m0, faits.entreprise.typeActivite);
  const taux = p.tauxDeCharges ?? 0;
  const social = (cotis.statut === 'refuse' ? 0 : cotis.valeur) + (cfp.statut === 'refuse' ? 0 : cfp.valeur);
  return {
    faits, aujourdhui: dateDuJour(maintenant), horizon, p,
    depart: {
      mois: m0, nature: 'aujourdhui', solde: e.tresorerie.solde, aToi: e.tresorerie.dispo,
      provisions: parPartDe(e.provisionsParNature), regle: RIEN, avant: e.tresorerie.dispo,
      gagne: 0, verse: 0, ecart: 0, ecarts: SANS_ECART, sansReponse: e.tresorerie.sansReponse, verseReporte: 0, sansRecette: true, nonSigne: 0, veille: null
    },
    nonSigne: p.projection.mois.map((m, i) =>
      Math.max(0, m.sansVersement - (signe?.projection.mois[i]?.sansVersement ?? m.sansVersement))),
    partImpot: taux > 0 ? Math.max(0, Math.min(1, (taux - social) / taux)) : 0,
    dejaVerse: remunerationDuMois(faits, m0),
    jourDeVersement: jourDeVersement(faits),
    finDesMissions: dernierMoisTravaille(faits, horizon)
  };
}

/** Une sortie, rangée par part : sous le versement libératoire, l'impôt part dans le prélèvement URSSAF. */
export function partsDeLaSortie(b: Pick<BaseDeLaSuite, 'partImpot'>, s: SortieDeCharge): ParPart {
  return s.nature === 'urssaf' && s.origine === 'a_venir'
    ? { ...RIEN, urssaf: s.montant * (1 - b.partImpot), impot: s.montant * b.partImpot }
    : plus(RIEN, partDe(s.nature), s.montant);
}
const somme = (a: ParPart, b: ParPart, signe = 1): ParPart => ({
  impot: a.impot + signe * b.impot, urssaf: a.urssaf + signe * b.urssaf, tva: a.tva + signe * b.tva, cfe: a.cfe + signe * b.cfe
});

/** Ce qu'il te reste à verser ce mois-ci, puis le minimum chaque mois : le cumul à la fin du mois `i`. */
const verseA = (b: BaseDeLaSuite, minimum: number, i: number): number =>
  Math.max(0, minimum - b.dejaVerse) + minimum * i;

/** Les mois à venir, le premier portant aussi ce qui restait du mois courant. */
export function moisPrevus(b: BaseDeLaSuite, minimum: number): readonly MoisDuCompte[] {
  const taux = b.p.tauxDeCharges ?? 0;
  let provisions = b.depart.provisions;
  let provisionsAvant = provisions;
  let regle = RIEN;
  let entrees = 0;
  let avant = b.depart.aToi;
  const mois: MoisDuCompte[] = [];
  b.p.projection.mois.forEach((m, i) => {
    const sorties = (b.p.sorties[i] ?? []).reduce((t, s) => somme(t, partsDeLaSortie(b, s)), RIEN);
    const social = m.encaissements * taux;
    const nees: ParPart = { impot: m.impot + social * b.partImpot, urssaf: social * (1 - b.partImpot), tva: m.tva, cfe: 0 };
    if (i !== 1) provisionsAvant = provisions;
    provisions = somme(somme(provisions, nees), sorties, -1);
    regle = somme(regle, sorties);
    entrees += m.encaissements;
    if (i === 0) return;
    const cumul = verseA(b, minimum, i);
    const aToi = m.sansVersement - cumul;
    const verse = i === 1 ? cumul : minimum;
    mois.push({
      mois: m.mois, nature: 'prevu', aToi,
      // La projection a déjà retiré SON versement, le tenable : on le rend avant de retirer le tien.
      solde: (m.solde ?? 0) + m.verseCumule - cumul,
      provisions, regle, avant, gagne: aToi - avant + verse, verse, ecart: 0, ecarts: SANS_ECART, sansReponse: 0,
      verseReporte: i === 1 ? cumul - minimum : 0,
      sansRecette: entrees === 0, nonSigne: b.nonSigne[i] ?? 0, veille: { provisions: provisionsAvant, sansReponse: 0 }
    });
    regle = RIEN;
    entrees = 0;
    avant = aToi;
  });
  return mois;
}

export interface CompteDuMois {
  readonly sorties: readonly SortieDeCharge[];
  readonly depenses: number;
  /** La part datée de `depenses` : ce qui revient, à son jour. */
  readonly recurrentes: readonly OccurrencePrevue[];
  readonly verse: number;
  /** Le premier mois à venir : la balance de ce qui restait du mois courant. */
  readonly reporte: number;
  readonly balance: number;
  readonly solde: number;
  readonly aToi: number;
}

/** Un mois ligne à ligne : ce qui entre moins ce qui sort retombe sur la différence des soldes. */
export function compteDuMois(b: BaseDeLaSuite, minimum: number, mois: Mois): CompteDuMois | null {
  const i = b.horizon.indexOf(mois);
  const m = b.p.projection.mois[i];
  if (m === undefined) return null;
  const sorties = b.p.sorties[i] ?? [];
  const verse = i === 0 ? verseA(b, minimum, 0) : minimum;
  const entre = attendusDuMois(b, mois).reduce((s, a) => s + a.montant + a.tva, 0);
  const reporte = i === 1 ? compteDuMois(b, minimum, b.horizon[0] as Mois)?.balance ?? 0 : 0;
  const balance = entre - sorties.reduce((s, x) => s + x.montant, 0) - m.depenses - verse + reporte;
  const cumul = verseA(b, minimum, i);
  return { sorties, depenses: m.depenses, recurrentes: b.p.recurrentes[i] ?? [], verse, reporte, balance, solde: (m.solde ?? 0) + m.verseCumule - cumul, aToi: m.sansVersement - cumul };
}

/**
 * La formation professionnelle se déclare et se paie avec l'URSSAF : une ligne, comme sa provision (`partDe`).
 * Sur la PREMIÈRE cotisation de ce jour : deux périodes tombant le même jour la portaient chacune, et 26 € sortaient deux fois.
 */
function avecCfp(l: readonly SortieDeCharge[]): readonly SortieDeCharge[] {
  const premiere = (le: DateISO): SortieDeCharge | undefined => l.find((s) => s.nature === 'urssaf' && s.le === le);
  return l.filter((s) => s.nature !== 'cfp' || premiere(s.le) === undefined).map((s) => (s !== premiere(s.le) ? s
    : { ...s, montant: euros(s.montant + l.filter((c) => c.nature === 'cfp' && c.le === s.le).reduce((t, c) => t + c.montant, 0)) }));
}

/** Ce qui entre et ce qui sort d'un mois, ligne à ligne. */
export interface FluxDuMois {
  readonly entrees: readonly EncaissementAttendu[];
  readonly sorties: readonly SortieDeCharge[];
  readonly depenses: number;
  /** La part datée de `depenses` : ce qui revient, à son jour. */
  readonly recurrentes: readonly OccurrencePrevue[];
  readonly verse: number;
  /** Dans `verse`, ce qui revient encore au mois en cours. */
  readonly verseAvant: number;
  readonly totalEntre: number;
  /** Positif : ce qui quitte le compte. */
  readonly totalSort: number;
}

/**
 * Le premier mois à venir porte aussi ce qui reste du mois en cours : la barre
 * d'aujourd'hui est ton compte de ce soir, pas celui du 30 au soir. Réduit à
 * une ligne « Reste de novembre −5 321 € », il cachait une cotisation en
 * retard, un versement et des dépenses. `entre − sort` est la balance du mois.
 */
export function fluxDuMois(b: BaseDeLaSuite, minimum: number, mois: Mois): FluxDuMois | null {
  const ici = compteDuMois(b, minimum, mois);
  if (ici === null) return null;
  const avant = b.horizon.indexOf(mois) === 1 ? b.horizon[0] as Mois : null;
  const reste = avant === null ? null : compteDuMois(b, minimum, avant);
  const entrees = [...(avant === null ? [] : attendusDuMois(b, avant)), ...attendusDuMois(b, mois)];
  const sorties = avecCfp([...(reste?.sorties ?? []), ...ici.sorties]);
  const depenses = ici.depenses + (reste?.depenses ?? 0);
  const verseAvant = reste?.verse ?? 0;
  const verse = ici.verse + verseAvant;
  return {
    entrees, sorties, depenses, verse, verseAvant,
    recurrentes: [...(reste?.recurrentes ?? []), ...ici.recurrentes],
    totalEntre: entrees.reduce((s, a) => s + a.montant + a.tva, 0),
    totalSort: sorties.reduce((s, x) => s + x.montant, 0) + depenses + verse
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   Au jour : le creux que la fin de mois ne montre pas
   ───────────────────────────────────────────────────────────────────────── */

export interface JourDuCompte {
  readonly le: DateISO;
  /** « À toi » le soir de ce jour. */
  readonly aToi: number;
  readonly paiement: boolean;
}

const jourDans = (m: Mois, jour: number): DateISO => {
  const fin = finDuMoisISO(m);
  const d = `${m}-${String(jour).padStart(2, '0')}` as DateISO;
  return d > fin ? fin : d;
};

/**
 * « À toi » chaque fois qu'il bouge, d'aujourd'hui au bout de l'horizon.
 *
 * Un paiement client entre à son échéance ; en retard, à la fin du mois
 * courant — le compter ce soir serait l'optimisme que la page cherche à
 * éviter. Une dépense qui revient part à son jour ; les autres, sans date
 * connue, le premier du mois : la
 * réponse du point le plus bas est le jour où l'argent MANQUE le plus, elle
 * se trompe du côté prudent. Une échéance de cotisation, elle, ne bouge pas
 * « à toi » : elle vide une provision.
 */
export function jourApresJour(b: BaseDeLaSuite, minimum: number): readonly JourDuCompte[] {
  const taux = b.p.tauxDeCharges ?? 0;
  const pas: { le: DateISO; delta: number; paiement: boolean }[] = [];
  b.p.projection.mois.forEach((m, i) => {
    const jour = (d: DateISO): DateISO => (d < b.aujourdhui ? b.aujourdhui : d);
    const datees = b.p.recurrentes[i] ?? [];
    pas.push({ le: jour(jourDans(m.mois, 1)), delta: datees.reduce((s, o) => s + o.montant, 0) - m.depenses, paiement: false });
    for (const o of datees) pas.push({ le: jour(o.le), delta: -o.montant, paiement: false });
    pas.push({ le: jour(jourDans(m.mois, b.jourDeVersement)), delta: -(i === 0 ? verseA(b, minimum, 0) : minimum), paiement: false });
    for (const a of attendusDuMois(b, m.mois)) {
      const impot = m.encaissements > 0 ? m.impot * (a.montant / m.encaissements) : 0;
      pas.push({
        le: a.le <= b.aujourdhui ? finDuMoisISO(m.mois) : a.le,
        delta: a.montant * (1 - taux) - impot, paiement: true
      });
    }
  });
  // Le même jour, ce qui sort passe avant ce qui entre.
  pas.sort((x, y) => (x.le < y.le ? -1 : x.le > y.le ? 1 : x.delta - y.delta));
  let aToi = b.depart.aToi;
  return [
    { le: b.aujourdhui, aToi, paiement: false },
    ...pas.filter((x) => Math.abs(x.delta) > 0.004).map((x) => ({ le: x.le, aToi: (aToi += x.delta), paiement: x.paiement }))
  ];
}

export const attendusDuMois = (b: BaseDeLaSuite, m: Mois): readonly EncaissementAttendu[] =>
  b.p.attendusDates.filter((a) => a.le.startsWith(m) && a.montant > 0.004);

export interface PointLePlusBas {
  readonly le: DateISO;
  readonly aToi: number;
  /** Un client paie dans le mois qui suit : c'est ce que la fin de mois cachait. */
  readonly avantUnPaiement: boolean;
}

/** Le jour le plus bas entre deux dates, ou `null` si rien n'y est prévu. À égalité, le plus proche. */
export function pointLePlusBas(jours: readonly JourDuCompte[], du: DateISO, au: DateISO): PointLePlusBas | null {
  const veille = jours.filter((j) => j.le < du).at(-1);
  const dedans = [...(veille === undefined ? [] : [{ ...veille, le: du }]), ...jours.filter((j) => j.le >= du && j.le <= au)];
  const bas = dedans.reduce<JourDuCompte | null>((b, j) => (b === null || j.aToi < b.aToi - 0.004 ? j : b), null);
  if (bas === null) return null;
  const limite = decalerMois(bas.le.slice(0, 7) as Mois, 1) + bas.le.slice(7);
  return { le: bas.le, aToi: bas.aToi, avantUnPaiement: jours.some((j) => j.paiement && j.le > bas.le && j.le <= limite) };
}

/* ─────────────────────────────────────────────────────────────────────────
   Jusqu'à quand : le temps pour retrouver une mission
   ───────────────────────────────────────────────────────────────────────── */

export type Relais =
  /** `mois` : les mois pour retrouver ; `jusque` : le dernier où il reste de l'argent ; `approche` : au-delà de l'horizon, prolongé. */
  | { readonly cas: 'compte'; readonly mois: number; readonly jusque: Mois; readonly approche: boolean }
  /** L'argent manque avant même la fin des missions. */
  | { readonly cas: 'depasse' }
  /** Les missions vont jusqu'au bout de l'horizon : rien à retrouver d'ici là. */
  | { readonly cas: 'couvert'; readonly jusque: Mois }
  /** Rien ne sort : l'argent ne s'épuise pas. */
  | { readonly cas: 'sansFin' };

const rang = (m: Mois): number => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));

/**
 * Une mission trouvée se travaille un mois, se facture à la fin, et se paie au
 * délai du client. Il faut donc la commencer assez tôt pour qu'elle soit payée
 * au plus tard le premier mois où il ne resterait rien. Le délai est celui de
 * la dernière mission en cours, pas trente jours en dur : à « 45 jours fin de
 * mois », on perd un mois de recherche.
 */
export function relais(b: BaseDeLaSuite, prevus: readonly MoisDuCompte[], minimum: number): Relais {
  const bout = b.horizon.at(-1) as Mois;
  const m0 = b.horizon[0] as Mois;
  const fin = b.finDesMissions ?? m0;
  const manque = prevus.findIndex((m) => m.aToi < 0);
  let jusque: Mois;
  if (manque >= 0) jusque = decalerMois((prevus[manque] as MoisDuCompte).mois, -1);
  else {
    if (fin === bout) return { cas: 'couvert', jusque: bout };
    const parMois = minimum + (b.p.depensesMensuelles ?? 0);
    if (parMois <= 0) return { cas: 'sansFin' };
    jusque = decalerMois(bout, Math.floor((prevus.at(-1)?.aToi ?? b.depart.aToi) / parMois));
  }
  if (jusque < fin) return { cas: 'depasse' };
  const formule = formuleDuDernierClient(b.faits);
  let debut = jusque;
  const payeEn = (m: Mois): string => echeanceDe(finDuMoisISO(m), formule).slice(0, 7);
  while (debut > fin && payeEn(debut) > decalerMois(jusque, 1)) debut = decalerMois(debut, -1);
  return { cas: 'compte', mois: Math.max(0, rang(debut) - rang(fin) - 1), jusque, approche: manque < 0 };
}

function formuleDuDernierClient(faits: Faits) {
  const derniere = [...faits.missions].filter((m) => m.statut === 'active')
    .sort((a, b) => ((a.fin ?? '9999') < (b.fin ?? '9999') ? 1 : -1))[0];
  return formuleOuNull(derniere?.delaiPaiement)
    ?? faits.clients.find((c) => c.nom === derniere?.clientNom)?.delaiPaiement ?? FORMULE_PAR_DEFAUT;
}

/** Le montant d'un réglage après un pas de 500 €, posé sur un multiple : 3 200 € monte à 3 500 €. */
export const apresUnPas = (v: number, pas: 1 | -1): Euros =>
  Math.max(0, (pas > 0 ? Math.floor(v / 500) + 1 : Math.ceil(v / 500) - 1) * 500) as Euros;
