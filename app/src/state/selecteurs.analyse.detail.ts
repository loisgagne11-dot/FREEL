/**
 * Ce qui compose chaque part du bénéfice (lot 50, décision 27) : « Au clic sur
 * un composant, je vois tous les détails qui le composent. »
 *
 * Chaque détail se relit sur la même source que la part qu'il ouvre, et un
 * test tient leur accord : un détail qui ne retomberait pas sur le montant de
 * sa part serait pire que pas de détail — on chercherait l'erreur dans ses
 * propres comptes.
 */

import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import { dernierMoisAcre } from '../domain/bareme/acre';
import { type RegimeCfe, cfeDue, paiementCfe, regimeCfe } from '../domain/bareme/cfe';
import { tauxCfp } from '../domain/bareme/impot';
import { depensesRecurrentes, normaliserFournisseur } from '../domain/calculs/depenses.recurrence';
import type { Faits } from './schema';
import { caEncaisseAnnee, moisCourant, recettesEncaissees, tauxImpotAu, vlAu } from './selecteurs';
import { tauxCotisationsAu } from './selecteurs.activite';
import { coutReelDeDepense, moisEntre, tauxImpotBareme } from './selecteurs.analyse';
import { encaissementsAttendusDetailles } from './selecteurs.pipeline';

/* ─────────────────────────────────────────────────────────────────────────
   Les cotisations, au taux légal de chaque mois
   ───────────────────────────────────────────────────────────────────────── */

export interface LigneDeCotisations {
  readonly mois: Mois;
  readonly encaisse: Euros;
  /** Le taux du mois ; `null` quand le barème ne le couvre pas. */
  readonly taux: number | null;
  readonly cotisations: Euros;
  /** `constate` : déjà encaissé ; `attendu` : factures envoyées et planning signé, à leur mois. */
  readonly nature: 'constate' | 'attendu';
}

export interface CotisationsMoisParMois {
  readonly annee: number;
  readonly lignes: readonly LigneDeCotisations[];
  /** Les cotisations constatées — la part « cotisations » du bénéfice. */
  readonly totalConstate: Euros;
  /** Le dernier mois sous ACRE, s'il tombe dans l'année ou après elle ; `null` sans ACRE. */
  readonly finAcre: Mois | null;
}

/**
 * Les cotisations de l'année, mois par mois : chaque encaissement au taux
 * légal de son mois — l'ACRE jusqu'à sa fin, le taux normal ensuite. Pour
 * l'année en cours, les mois à venir suivent, au même taux de chacun : c'est
 * là que la fin de l'ACRE se voit, avant qu'elle ne coûte.
 *
 * `taux × encaissé`, et non une seconde règle : `tauxCotisationsAu` est
 * l'appel au barème que fait le dû (`voletAProvisionner`), au même mois.
 */
export function cotisationsMoisParMois(
  faits: Faits, annee: number, maintenant: Date = new Date(), bornes: { readonly du: Mois; readonly au: Mois } | null = null
): CotisationsMoisParMois {
  const m0 = moisCourant(maintenant);
  /* Une période plus courte que l'exercice (lot 52 quater) ne montre que ses
     mois, et rien d'attendu : elle s'arrête au mois courant, et la part de son
     résultat n'en compte aucun. */
  const courante = bornes === null && annee === maintenant.getFullYear();
  const tous = bornes === null ? moisEntre(`${annee}-01` as Mois, `${annee}-12` as Mois) : moisEntre(bornes.du, bornes.au);
  const encaissees = recettesEncaissees(faits);
  const taux = (m: Mois): number | null => {
    const t = tauxCotisationsAu(faits, m);
    return t.statut === 'refuse' ? null : t.valeur;
  };

  const constates: LigneDeCotisations[] = tous
    .filter((m) => !courante || m <= m0)
    .map((m) => {
      const encaisse = encaissees.filter((r) => r.encaisseeLe.startsWith(m)).reduce((s, r) => s + r.montant, 0);
      const t = taux(m);
      return { mois: m, encaisse: euros(encaisse), taux: t, cotisations: euros(encaisse * (t ?? 0)), nature: 'constate' as const };
    })
    .filter((l) => l.encaisse !== 0);

  const reste = courante ? tous.filter((m) => m >= m0) : [];
  const { factures, planning } = encaissementsAttendusDetailles(faits, reste, maintenant);
  const attendus: LigneDeCotisations[] = reste.map((m) => {
    const encaisse = (factures.get(m) ?? 0) + (planning.get(m) ?? 0);
    const t = taux(m);
    return { mois: m, encaisse: euros(encaisse), taux: t, cotisations: euros(encaisse * (t ?? 0)), nature: 'attendu' as const };
  }).filter((l) => l.mois > m0 || l.encaisse !== 0);

  const debut = faits.entreprise.debutActivite;
  const fin = faits.entreprise.acre && debut !== null ? dernierMoisAcre(debut.slice(0, 7) as Mois) : null;
  return {
    annee,
    lignes: [...constates, ...attendus],
    totalConstate: euros(constates.reduce((s, l) => s + l.cotisations, 0)),
    finAcre: fin === null || fin.statut === 'refuse' ? null : fin.valeur
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   L'impôt : la méthode, et ce qu'elle engage
   ───────────────────────────────────────────────────────────────────────── */

export interface DetailImpot {
  /** Les encaissements des mois sous versement libératoire, et ce qu'ils ont payé. */
  readonly liberatoire: { readonly assiette: Euros; readonly montant: Euros } | null;
  /** Les autres : l'impôt du foyer, au taux moyen de l'année projetée — ou son refus. */
  readonly bareme: { readonly assiette: Euros; readonly taux: Resolution<number> } | null;
}

/**
 * D'où vient la part « impôt » d'une année : le versement libératoire des mois
 * sous l'option, le barème au taux moyen de l'année pour les autres. Une
 * année peut porter les deux (l'option prise ou quittée au 1ᵉʳ janvier ne
 * change pas les mois d'avant). Le taux du barème garde sa `Resolution` : une
 * hypothèse se dit, un refus devient « avant impôt » — jamais zéro.
 */
export function detailImpot(faits: Faits, annee: number, maintenant: Date = new Date()): DetailImpot {
  const fin = annee === maintenant.getFullYear() ? moisCourant(maintenant) : `${annee}-12` as Mois;
  return detailImpotEntre(faits, `${annee}-01` as Mois, fin, maintenant);
}

/**
 * La même lecture sur des bornes quelconques (la période de l'Analyse). Sur
 * plusieurs exercices (« Depuis la création »), le taux du barème est la
 * moyenne des taux de chaque exercice pondérée par son assiette — la règle
 * même du résultat, qui applique à chaque année SON taux. Un exercice refusé
 * refuse le tout : une moyenne qui en oublierait un serait un taux inventé.
 */
export function detailImpotEntre(faits: Faits, du: Mois, au: Mois, maintenant: Date = new Date()): DetailImpot {
  const recettes = recettesEncaissees(faits).filter((r) => r.encaisseeLe.slice(0, 7) >= du && r.encaisseeLe.slice(0, 7) <= au);
  const sousVl = recettes.filter((r) => vlAu(faits, r.encaisseeLe.slice(0, 7) as Mois));
  const horsVl = recettes.filter((r) => !vlAu(faits, r.encaisseeLe.slice(0, 7) as Mois));
  const somme = (rs: typeof recettes): number => rs.reduce((t, r) => t + r.montant, 0);
  const vl = sousVl.reduce((t, r) => {
    const m = r.encaisseeLe.slice(0, 7) as Mois;
    const cfp = tauxCfp(m, faits.entreprise.typeActivite);
    const contributions = tauxImpotAu(faits)(m);
    return t + r.montant * (contributions - Math.min(contributions, cfp.statut === 'refuse' ? 0 : cfp.valeur));
  }, 0);
  return {
    liberatoire: sousVl.length === 0 ? null : { assiette: euros(somme(sousVl)), montant: euros(vl) },
    bareme: (() => {
      const taux = horsVl.length === 0 ? null : tauxPondere(faits, horsVl, maintenant);
      return taux === null ? null : { assiette: euros(somme(horsVl)), taux };
    })()
  };
}

function tauxPondere(
  faits: Faits, horsVl: readonly { readonly encaisseeLe: DateISO; readonly montant: number }[], maintenant: Date
): Resolution<number> | null {
  const parAnnee = new Map<number, number>();
  for (const r of horsVl) {
    const a = Number(r.encaisseeLe.slice(0, 4));
    parAnnee.set(a, (parAnnee.get(a) ?? 0) + r.montant);
  }
  let total = 0;
  let impot = 0;
  let premier: Resolution<number> | null = null;
  let hypothese: Resolution<number> | null = null;
  for (const [a, assiette] of parAnnee) {
    const t = tauxImpotBareme(faits, a, maintenant);
    if (t === null) continue;
    if (t.statut === 'refuse') return t;
    if (t.statut === 'hypothese') hypothese = t;
    premier ??= t;
    total += assiette;
    impot += assiette * t.valeur;
  }
  const modele = hypothese ?? premier;
  // Aucun exercice au barème (versement libératoire partout) : pas de taux, comme `tauxImpotBareme`.
  if (modele === null || total === 0) return null;
  return parAnnee.size === 1 ? modele : { ...modele, valeur: impot / total };
}

/* ─────────────────────────────────────────────────────────────────────────
   La CFE : l'avis, ou pourquoi il n'y en a pas
   ───────────────────────────────────────────────────────────────────────── */

export interface CfeDeLAnnee {
  /** Les avis saisis dont l'échéance tombe dans l'année. */
  readonly avis: readonly { readonly montant: Euros; readonly echeanceLe: DateISO; readonly payee: boolean }[];
  /** Exonérée l'année de création, base réduite la suivante… (`bareme/cfe`). */
  readonly regime: RegimeCfe;
  /** Faux quand rien n'est dû cette année : l'absence d'avis n'est alors pas un manque. */
  readonly due: boolean;
  /** Le jour où le solde se paie — report au jour ouvré compris. */
  readonly paiementLe: DateISO;
}

/**
 * La CFE d'une année : ses avis, ou pourquoi il n'y en a pas. « 0 € » sans
 * avis se lit de deux façons — exonérée (l'année de création) ou pas encore
 * arrivée (l'avis paraît en novembre) — et les confondre ferait croire qu'une
 * CFE à venir n'existe pas. Le régime vient du barème, sur le chiffre
 * d'affaires de N−2.
 */
export function cfeDeLAnnee(faits: Faits, annee: number): CfeDeLAnnee {
  const debut = faits.entreprise.debutActivite;
  const caReference = debut !== null && Number(debut.slice(0, 4)) <= annee - 2 ? caEncaisseAnnee(faits, annee - 2) : null;
  const regime = regimeCfe(debut, annee, caReference);
  return {
    avis: faits.echeances
      .filter((e) => e.nature === 'cfe' && e.echeanceLe.startsWith(String(annee)))
      .map((e) => ({ montant: euros(e.montantPaye ?? e.montant), echeanceLe: e.echeanceLe, payee: e.payeeLe !== null })),
    regime,
    due: cfeDue(regime),
    paiementLe: paiementCfe(annee).date
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   Les dépenses, par poste
   ───────────────────────────────────────────────────────────────────────── */

export interface PosteDeDepense {
  readonly cle: string;
  readonly libelle: string;
  readonly fournisseur: string;
  /** Ce que le poste a coûté vraiment — la règle du bénéfice. */
  readonly total: Euros;
  readonly nombre: number;
  /** Le paiement le plus récent. */
  readonly dernier: DateISO;
  /** Un abonnement : « chaque mois depuis avril », lu sur les faits (`depensesRecurrentes`). */
  readonly chaqueMoisDepuis: Mois | null;
  /** Le montant d'une échéance quand elles sont toutes égales — « 3 × 264 € ». */
  readonly unitaire: Euros | null;
  /** Un achat hors de France d'un franchisé : la TVA qu'il doit y est comprise. */
  readonly tvaDueComprise: boolean;
  readonly sansJustificatif: number;
}

/**
 * Les dépenses payées de `du` à `au`, regroupées par POSTE : le même libellé
 * chez le même fournisseur. La catégorie (schéma 32) ne sert PAS de clé : une
 * dépense « non classée » (`null`) ferait un poste fourre-tout, et deux
 * fournisseurs d'une même catégorie se lisent mieux séparés. Trois loyers de
 * coworking se lisent en une ligne plutôt qu'en trois, et c'est ce que la
 * question « qu'est-ce qui me coûte » demande.
 *
 * Du plus cher au moins cher. La somme des postes est la part « dépenses » du
 * bénéfice, à l'euro près (test).
 */
export function depensesParPoste(faits: Faits, du: Mois, au: Mois): readonly PosteDeDepense[] {
  const recurrentes = depensesRecurrentes(faits.depenses);
  const postes = new Map<string, {
    libelle: string; fournisseur: string; total: number; dates: DateISO[]; montants: number[];
    recurrentes: DateISO[]; tvaDue: boolean; sansJustificatif: number;
  }>();
  for (const d of faits.depenses) {
    if (d.payeeLe === null) continue;
    const m = d.payeeLe.slice(0, 7);
    if (m < du || m > au) continue;
    const cle = `${normaliserFournisseur(d.libelle)}|${normaliserFournisseur(d.fournisseur)}`;
    const p = postes.get(cle) ?? {
      libelle: d.libelle, fournisseur: d.fournisseur, total: 0, dates: [], montants: [], recurrentes: [],
      tvaDue: false, sansJustificatif: 0
    };
    const { cout, tvaDue } = coutReelDeDepense(faits, d);
    p.total += cout;
    p.dates.push(d.payeeLe);
    p.montants.push(d.montantTtc);
    if (recurrentes.has(d.id)) p.recurrentes.push(d.payeeLe);
    if (tvaDue > 0) p.tvaDue = true;
    if (d.justificatifId === null) p.sansJustificatif += 1;
    postes.set(cle, p);
  }
  return [...postes.entries()]
    .map(([cle, p]) => {
      const dates = [...p.dates].sort();
      const egaux = p.montants.every((x) => Math.abs(x - (p.montants[0] ?? 0)) < 0.005);
      const recurrentes = [...p.recurrentes].sort();
      return {
        cle,
        libelle: p.libelle,
        fournisseur: p.fournisseur,
        total: euros(p.total),
        nombre: p.dates.length,
        dernier: dates[dates.length - 1] as DateISO,
        chaqueMoisDepuis: recurrentes.length >= 2 ? recurrentes[0]?.slice(0, 7) as Mois : null,
        unitaire: p.dates.length > 1 && egaux ? euros(p.montants[0] ?? 0) : null,
        tvaDueComprise: p.tvaDue,
        sansJustificatif: p.sansJustificatif
      };
    })
    .sort((a, b) => b.total - a.total);
}
