import { type DateISO, type Euros, euros } from '../domain/types';
import { type Echeance, exerciceDe } from '../domain/calculs/provisions';
import { prelevementsDuSolde } from '../domain/bareme/soldeImpot';
import type { ProvisionImpotRevenu } from '../domain/calculs/provisionImpotRevenu';
import { type MoisDImpot, repartitionMensuelleImpot } from '../domain/calculs/repartitionImpot';
import type { Faits } from './schema';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import { echeancesDuComptePro, echeancesDues, moisCourant, recettesEncaissees } from './selecteurs';
import { retenuEnTropDe } from './selecteurs.foyer';
import { provisionIrDe, soldeImpotPrecedentDe } from './selecteurs.pilote';

/**
 * L'impôt sur le revenu posé sur le calendrier : la provision de l'année
 * dépliée mois par mois, et le solde de l'an passé placé à ses dates
 * officielles tant que son avis manque.
 *
 * Module à part, chargé avec les écrans qui le lisent : `selecteurs.ts` est au
 * premier rendu, et rien de ceci n'y sert.
 */

const estImpotDe = (annee: number) => (e: Echeance) => e.nature === 'impot' && exerciceDe(e) === annee;

/**
 * Ce qui est déjà sorti du compte professionnel pour l'impôt d'une année, daté.
 *
 * Un virement au compte personnel qui comprend de l'impôt EST un prélèvement
 * (décision du propriétaire, 22/12 : « c'est sorti du compte pour les payer »),
 * et l'acompte qu'il finance ne se retire pas une seconde fois : la porte est
 * `echeancesDuComptePro`, celle du dû et du solde. Cette liste ne lisait que les
 * acomptes payés : 600 € virés pour l'impôt restaient « à garder ».
 */
function dejaPreleveDe(faits: Faits, annee: number): readonly { readonly le: DateISO; readonly montant: Euros }[] {
  return [
    ...echeancesDuComptePro(faits).filter(estImpotDe(annee)).flatMap((e) => (e.payeeLe === null
      ? [] : [{ le: e.payeeLe, montant: e.montantPaye ?? e.montant }])),
    ...faits.mouvementsBancaires.filter((m) => m.impot?.exercice === annee)
      .map((m) => ({ le: m.date, montant: partsDuVirement(m).impot })),
    // En janvier : la retenue n'a pas de date, et la provision de l'année la retranche dès le premier encaissement.
    ...[retenuEnTropDe(faits, annee)].filter((m) => m > 0).map((montant) => ({ le: `${annee}-01-31` as DateISO, montant }))
  ];
}

export interface RepartitionImpot {
  readonly annee: number;
  readonly lignes: readonly MoisDImpot[];
  /** Les acomptes de l'année appelés et pas encore prélevés, au volet 1 — sauf ceux qu'un virement a déjà payés. */
  readonly appelesNonPreleves: Euros;
}

/**
 * La provision d'impôt de l'année, mois par mois.
 *
 * `null` quand la provision elle-même ne se calcule pas (versement
 * libératoire, parts manquantes, barème refusé) : une répartition d'un total
 * absent inventerait le total.
 */
export function repartitionImpotDe(faits: Faits, maintenant: Date = new Date()): RepartitionImpot | null {
  const p = provisionIrDe(faits, maintenant);
  if (p === null || p.statut === 'refuse') return null;
  const { annee, impotAnneeProjetee, caProjete } = p.valeur;
  const acomptes = echeancesDues(faits, maintenant).filter(estImpotDe(annee));
  return {
    annee,
    lignes: repartitionMensuelleImpot({
      annee,
      jusquA: moisCourant(maintenant),
      impotAnneeProjetee,
      caProjete,
      encaissements: recettesEncaissees(faits).map((r) => ({ le: r.encaisseeLe, montant: r.montant })),
      prelevements: dejaPreleveDe(faits, annee)
    }),
    appelesNonPreleves: euros(acomptes
      .filter((e) => e.payeeLe === null)
      .reduce<number>((s, e) => s + e.montant, 0))
  };
}

export interface ImpotAProvisionner {
  readonly annee: number;
  /** L'impôt que le simulateur prévoit pour l'année, et le chiffre d'affaires qu'il suppose. */
  readonly impotAnneeProjetee: Euros;
  readonly caProjete: Euros;
  /** Depuis janvier : l'impôt sur ce qui est encaissé, moins ce qui est déjà parti. */
  readonly encaisse: Euros;
  readonly impot: Euros;
  readonly preleve: Euros;
  readonly reste: Euros;
  /** Le mois en cours : `impot − preleve`, négatif quand le mois a payé plus que sa part. */
  readonly mois: MoisDImpot;
  /** Le solde de l'an passé, tant que son avis n'est pas saisi : le compte le garde aussi. */
  readonly soldePrecedent: Euros;
  readonly baremeEstime: boolean;
}

/**
 * « Impôt 2026 à provisionner » (décision 43) : la provision du simulateur
 * annuel, ramenée à ce qui est encaissé, moins ce qui a déjà été payé POUR LA
 * MÊME ANNÉE. Le solde de 2025 prélevé en septembre n'y entre pas.
 *
 * `null` sous versement libératoire — l'impôt part avec l'URSSAF, il n'y a rien à
 * provisionner à part — et quand le simulateur s'abstient.
 */
export function impotAProvisionnerDe(faits: Faits, maintenant: Date = new Date()): ImpotAProvisionner | null {
  const p = provisionIrDe(faits, maintenant);
  const r = repartitionImpotDe(faits, maintenant);
  const mois = r?.lignes.at(-1);
  if (p === null || p.statut === 'refuse' || r === null || mois === undefined) return null;
  const total = (cle: 'encaisse' | 'impot' | 'preleve'): Euros =>
    euros(Math.round(r.lignes.reduce((t, l) => t + l[cle], 0) * 100) / 100);
  const solde = soldeImpotPrecedentDe(faits, maintenant);
  return {
    annee: r.annee,
    impotAnneeProjetee: p.valeur.impotAnneeProjetee,
    caProjete: p.valeur.caProjete,
    encaisse: total('encaisse'), impot: total('impot'), preleve: total('preleve'),
    reste: mois.aGarder,
    mois,
    soldePrecedent: solde === null || solde.statut === 'refuse' ? euros(0) : solde.valeur.resteAProvisionner,
    baremeEstime: p.statut === 'hypothese'
  };
}

export interface PrelevementPrevu {
  readonly id: string;
  readonly montant: Euros;
  readonly date: DateISO;
}

/**
 * Le solde estimé de l'an passé, découpé et daté comme l'administration le
 * prélèvera — tant que l'avis n'est pas saisi.
 *
 * La frise montrait un automne vide à qui n'avait pas encore reçu son avis,
 * alors que c'est la saison la plus chargée de l'année : le solde de l'an
 * passé tombe en même temps que les acomptes de l'année. Le montant est
 * celui que la provision garde déjà de côté (`soldeImpotPrecedentDe`) : la
 * frise le place, elle ne le compte pas une seconde fois.
 */
export function soldeImpotPrevuDe(faits: Faits, maintenant: Date = new Date()): readonly PrelevementPrevu[] {
  const s = soldeImpotPrecedentDe(faits, maintenant);
  if (s === null || s.statut === 'refuse' || s.valeur.resteAProvisionner <= 0) return [];
  const p = prelevementsDuSolde(s.valeur.resteAProvisionner, s.valeur.annee + 1);
  if (p.statut === 'refuse') return [];
  return p.valeur.map((x) => ({ id: `solde-prevu-${x.date}`, montant: x.montant, date: x.date }));
}

/**
 * Les prélèvements, à l'automne suivant, de l'impôt de l'année en cours : ce que
 * la provision garde, et ce que feront naître les encaissements attendus. Une
 * source pour le solde prévu (`selecteurs.sorties`) et pour le calendrier
 * d'Obligations, qui taisait la plus grosse échéance de l'année suivante.
 */
export const prelevementsDeLAnnee = (ir: ProvisionImpotRevenu): ReturnType<typeof prelevementsDuSolde> =>
  prelevementsDuSolde(soldeApresAcomptes(ir), ir.annee + 1);

/** Ce qui restera au solde de l'automne : les acomptes programmés l'auront entamé d'ici là. */
export const soldeApresAcomptes = (ir: ProvisionImpotRevenu): Euros => euros(Math.max(0,
  ir.resteAProvisionner + ir.resteSurEncaissementsAVenir - ir.acomptesAVenir.reduce((t, a) => t + a.montant, 0)));

export function soldeDeLAnneeEnCoursDe(faits: Faits, maintenant: Date = new Date()): readonly PrelevementPrevu[] {
  const ir = provisionIrDe(faits, maintenant);
  if (ir === null || ir.statut === 'refuse'
    || soldeApresAcomptes(ir.valeur) <= 0) return [];
  const p = prelevementsDeLAnnee(ir.valeur);
  return p.statut === 'refuse' ? []
    : p.valeur.map((x) => ({ id: `solde-prevu-${x.date}`, montant: x.montant, date: x.date }));
}
