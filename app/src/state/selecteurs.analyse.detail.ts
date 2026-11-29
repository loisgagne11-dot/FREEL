/**
 * Ce qui compose chaque part du bénéfice (lot 50, décision 27) : « Au clic sur
 * un composant, je vois tous les détails qui le composent. »
 *
 * Chaque détail se relit sur la même source que la part qu'il ouvre, et un
 * test tient leur accord : un détail qui ne retomberait pas sur le montant de
 * sa part serait pire que pas de détail — on chercherait l'erreur dans ses
 * propres comptes.
 */

import type { DateISO, Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import { dernierMoisAcre } from '../domain/bareme/acre';
import { depensesRecurrentes, normaliserFournisseur } from '../domain/calculs/depenses.recurrence';
import type { Faits } from './schema';
import { moisCourant, recettesEncaissees } from './selecteurs';
import { tauxCotisationsAu } from './selecteurs.activite';
import { coutReelDeDepense, moisEntre } from './selecteurs.analyse';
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
  faits: Faits, annee: number, maintenant: Date = new Date()
): CotisationsMoisParMois {
  const m0 = moisCourant(maintenant);
  const courante = annee === maintenant.getFullYear();
  const tous = moisEntre(`${annee}-01` as Mois, `${annee}-12` as Mois);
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
 * chez le même fournisseur. Elles n'ont pas encore de catégorie — elle vient
 * au lot 39 ; d'ici là, trois loyers de coworking se lisent en une ligne plutôt
 * qu'en trois, et c'est ce que la question « qu'est-ce qui me coûte » demande.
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
