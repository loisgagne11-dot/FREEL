import type { Euros, Mois } from '../types';
import { euros } from '../types';
import { moisDuNumeroDeReprise, moisFactureDe } from './emission';
import type { FactureSuivie, RecetteSuivie, StatutFacture } from './facturier';
import { decalerMois } from './periode';

/**
 * Les lignes du facturier quand les factures s'émettent dans un autre
 * logiciel : une par mois travaillé, par mission et par payeur.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CONTRE-EXEMPLE : UN MOIS FACTURÉ, ANNONCÉ À FACTURER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une mission passée par un intermédiaire a deux noms : celui qui paie, et le
 * client final chez qui l'on travaille. Les factures reprises de l'ancienne
 * version portaient le nom du CLIENT FINAL ; « Les mois en attente » cherchait
 * celles du PAYEUR. Il ne les a pas vues, a annoncé des mois déjà facturés, et
 * ils ont été enregistrés une seconde fois depuis l'autre logiciel : des
 * factures en double, et leur chiffre d'affaires compté deux fois — au reste
 * à rentrer, aux encaissements, à la base des cotisations.
 *
 * D'où trois règles, toutes ici :
 *
 *   · une facture couvre la ligne de son MOIS (`moisFactureDe`) si son client
 *     est l'un des noms de la mission — le payeur, un client opérationnel, le
 *     payeur d'une plage —, et pas seulement le payeur ;
 *   · le payeur reconnu d'abord, les autres noms ensuite : une facture au nom
 *     du client final ne vient pas couvrir la ligne d'une autre mission qui
 *     facture ce même client en direct ;
 *   · la ligne est DÉRIVÉE — du planning et des factures, les seuls faits.
 *     Son statut se lit sur la facture qui la couvre ; rien n'est stocké de
 *     plus qu'elle.
 *
 * Ce module ne connaît ni le magasin ni l'écran.
 */

/** Ce que le planning d'un mois doit à un payeur, pour un client opérationnel d'une mission. */
export interface PartDuPlanning {
  readonly mois: Mois;
  readonly missionId: string;
  /** Le nom de la mission, tel que la ligne le porte. */
  readonly mission: string;
  readonly payeur: string;
  /** Le client opérationnel chez qui les journées ont eu lieu. */
  readonly entite: string;
  readonly jours: number;
  readonly montant: Euros;
}

/** Les noms sous lesquels une facture de cette mission a pu être émise. */
export interface NomsDeLaMission {
  /** Le payeur de la mission. */
  readonly payeur: string;
  /** Tous ses clients opérationnels. */
  readonly entites: readonly string[];
  /** Les payeurs dits sur ses plages (`Rythme.facturerA`). */
  readonly facturerA: readonly string[];
}

/** Ce qu'il faut d'une facture pour la ranger sur sa ligne. */
export interface RecetteRangee extends RecetteSuivie {
  readonly moisFacture?: Mois | null;
}

/** Où en est une ligne : rien d'émis, ou l'état de la facture qui la couvre. */
export type StatutLigne = 'a_emettre' | 'emise' | 'envoyee' | 'en_retard' | 'encaissee';

export interface LigneDeFacturation<R extends RecetteRangee = RecetteRangee> {
  /** Mois, mission et payeur : ce qui la désigne, d'une lecture à l'autre. */
  readonly cle: string;
  readonly mois: Mois;
  readonly missionId: string;
  /**
   * « Refonte du site — mai 2026 » : le nom que FREEL donne à la ligne. Il ne
   * dépend d'aucune saisie — une reprise intitulée « Prestation » ou un
   * libellé recopié de l'autre logiciel ne le changent pas.
   */
  readonly nom: string;
  readonly payeur: string;
  /** Les clients opérationnels dont les journées tombent sur cette ligne. */
  readonly entites: readonly string[];
  readonly jours: number;
  /** Le hors-taxes du planning : ce que la facture reprend (22/11). */
  readonly montant: Euros;
  readonly statut: StatutLigne;
  /** Les factures qui la couvrent : émises, ni annulées ni avoirs. */
  readonly factures: readonly FactureSuivie<R>[];
  /** Les factures annulées de ce mois et leurs avoirs : elles ne couvrent plus rien, mais restent visibles. */
  readonly annulees: readonly FactureSuivie<R>[];
}

export interface RepartitionDesFactures<R extends RecetteRangee = RecetteRangee> {
  readonly lignes: readonly LigneDeFacturation<R>[];
  /**
   * Les factures qu'aucune ligne ne reconnaît — client inconnu des missions,
   * mission supprimée, mois sans journée au planning — et les brouillons.
   * Montrées à part plutôt que tues : une facture qui disparaît de l'écran
   * compte pourtant au chiffre d'affaires, et c'est elle qu'on cherchera.
   */
  readonly sansLigne: readonly FactureSuivie<R>[];
}

/** Un nom tel qu'il se compare : sans blancs autour, sans casse. « Agence » et « AGENCE » paient la même facture. */
export const cleDuNom = (nom: string): string => nom.trim().toLocaleLowerCase('fr-FR');

const MOIS_LISIBLE = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** « Refonte du site — mai 2026 ». */
export function nomDeLaLigne(mission: string, m: Mois): string {
  return `${mission} — ${MOIS_LISIBLE.format(new Date(`${m}-01T00:00:00Z`))}`;
}

/**
 * Le statut d'une ligne : celui de sa facture, le plus pressant d'abord quand
 * une facture complémentaire s'y ajoute. Une ligne « encaissée » dont le
 * complément est en retard est en retard : c'est le geste qui reste à faire.
 */
const URGENCE: readonly StatutLigne[] = ['en_retard', 'emise', 'envoyee', 'encaissee'];

function statutDe(factures: readonly FactureSuivie[]): StatutLigne {
  const presents = new Set<StatutFacture>(factures.map((f) => f.statut));
  return URGENCE.find((s) => presents.has(s as StatutFacture)) ?? 'a_emettre';
}

interface LigneEnConstruction<R extends RecetteRangee> {
  cle: string;
  mois: Mois;
  missionId: string;
  mission: string;
  payeur: string;
  entites: string[];
  jours: number;
  montant: number;
  factures: FactureSuivie<R>[];
  annulees: FactureSuivie<R>[];
  /** Le payeur de la mission, ses payeurs de plage, ses clients opérationnels ici. */
  alias: ReadonlySet<string>;
  /** Tous les clients opérationnels de la mission, ce mois-ci ou non. */
  entitesDeLaMission: ReadonlySet<string>;
}

/**
 * Range les factures sur les lignes que dessine le planning.
 *
 * Une facture couvre TOUTES les lignes du premier rang qui la reconnaît :
 *
 *   1. celles dont elle nomme le payeur ;
 *   2. sinon, celles dont elle nomme un alias — le payeur de la mission, le
 *      payeur d'une plage, un client opérationnel dont les journées y tombent ;
 *   3. sinon, celles d'une mission dont elle nomme un client opérationnel.
 *
 * Toutes, et non la première : deux missions au même payeur se facturent
 * d'ordinaire en un seul document, et laisser la seconde « à émettre »
 * ferait enregistrer une deuxième fois la même facture — le défaut même que ce
 * module existe pour empêcher. Le cas contraire (deux factures séparées) se
 * règle par le geste explicite « facture complémentaire », jamais par défaut.
 *
 * Les lignes sans journée ne naissent pas : zéro jour n'est pas une facture à
 * zéro euro, c'est une facture qui n'a pas lieu d'être.
 */
export function repartirLesFactures<R extends RecetteRangee>(
  parts: readonly PartDuPlanning[],
  missions: ReadonlyMap<string, NomsDeLaMission>,
  factures: readonly FactureSuivie<R>[]
): RepartitionDesFactures<R> {
  const parCle = new Map<string, LigneEnConstruction<R>>();
  for (const p of parts) {
    if (p.jours <= 0) continue;
    const cle = `${p.mois}·${p.missionId}·${cleDuNom(p.payeur)}`;
    const noms = missions.get(p.missionId);
    let l = parCle.get(cle);
    if (l === undefined) {
      l = {
        cle, mois: p.mois, missionId: p.missionId, mission: p.mission, payeur: p.payeur,
        entites: [], jours: 0, montant: 0, factures: [], annulees: [],
        alias: new Set([noms?.payeur ?? '', ...(noms?.facturerA ?? [])].map(cleDuNom).filter((n) => n !== '')),
        entitesDeLaMission: new Set((noms?.entites ?? []).map(cleDuNom).filter((n) => n !== ''))
      };
      parCle.set(cle, l);
    }
    if (!l.entites.includes(p.entite)) l.entites.push(p.entite);
    l.jours += p.jours;
    l.montant += p.montant;
  }
  const lignes = [...parCle.values()];
  for (const l of lignes) l.alias = new Set([...l.alias, ...l.entites.map(cleDuNom)]);

  const parMois = new Map<Mois, LigneEnConstruction<R>[]>();
  for (const l of lignes) {
    const duMois = parMois.get(l.mois);
    if (duMois === undefined) parMois.set(l.mois, [l]);
    else duMois.push(l);
  }

  const lignesDe = (r: R): readonly LigneEnConstruction<R>[] => {
    const m = moisFactureDe(r);
    if (m === null) return [];
    const duMois = parMois.get(m) ?? [];
    const c = cleDuNom(r.clientNom);
    if (c === '') return [];
    const rangs: readonly ((l: LigneEnConstruction<R>) => boolean)[] = [
      (l) => cleDuNom(l.payeur) === c,
      (l) => l.alias.has(c),
      (l) => l.entitesDeLaMission.has(c)
    ];
    for (const rang of rangs) {
      const reconnues = duMois.filter(rang);
      if (reconnues.length > 0) return reconnues;
    }
    return [];
  };

  const sansLigne: FactureSuivie<R>[] = [];
  const lignesDeLOrigine = new Map<string, readonly LigneEnConstruction<R>[]>();
  // Les factures d'abord, les avoirs ensuite : un avoir suit la facture qu'il
  // annule, et ne se range que là où elle s'est rangée.
  const avoirs = factures.filter((f) => f.statut === 'annulation');
  for (const f of factures) {
    if (f.statut === 'annulation') continue;
    const ou = f.statut === 'brouillon' ? [] : lignesDe(f.recette);
    lignesDeLOrigine.set(f.recette.id, ou);
    if (ou.length === 0) { sansLigne.push(f); continue; }
    for (const l of ou) (f.statut === 'annulee' ? l.annulees : l.factures).push(f);
  }
  for (const a of avoirs) {
    const origine = a.recette.annuleEcriture;
    const ou = typeof origine === 'string' ? lignesDeLOrigine.get(origine) ?? [] : [];
    if (ou.length === 0) { sansLigne.push(a); continue; }
    for (const l of ou) l.annulees.push(a);
  }

  return {
    lignes: lignes.map((l) => ({
      cle: l.cle,
      mois: l.mois,
      missionId: l.missionId,
      nom: nomDeLaLigne(l.mission, l.mois),
      payeur: l.payeur,
      entites: l.entites,
      jours: l.jours,
      montant: euros(l.montant),
      statut: statutDe(l.factures),
      factures: l.factures,
      annulees: l.annulees
    })),
    sansLigne
  };
}

/** Tous les noms sous lesquels une facture vient couvrir cette ligne. */
export function nomsQuiCouvrent(l: LigneDeFacturation, noms: NomsDeLaMission | undefined): ReadonlySet<string> {
  return new Set([l.payeur, ...l.entites, noms?.payeur ?? '', ...(noms?.facturerA ?? []), ...(noms?.entites ?? [])]
    .map(cleDuNom).filter((n) => n !== ''));
}

/**
 * La plus récente en tête, et ce qui reste « à émettre » avant tout le reste.
 *
 * Une ligne à émettre est la seule qui attend un geste avant que rien d'autre
 * ne puisse suivre — ni l'envoi, ni le règlement, ni la relance. La noyer au
 * milieu de mois encaissés la ferait oublier, et c'est justement l'oubli que
 * la liste remplace.
 */
export function ordonnerLesLignes<L extends LigneDeFacturation>(lignes: readonly L[]): readonly L[] {
  return [...lignes].sort((a, b) =>
    Number(b.statut === 'a_emettre') - Number(a.statut === 'a_emettre')
    || b.mois.localeCompare(a.mois)
    || b.montant - a.montant
    || a.nom.localeCompare(b.nom, 'fr'));
}

/**
 * Les factures déjà au livre qui couvrent PEUT-ÊTRE cette ligne à émettre.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MOIS QU'ON NE POUVAIT PAS FAIRE SORTIR DE LA LISTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une facture d'avant le schéma 29 ne dit pas son mois : elle couvre, à
 * défaut, celui de son émission. La facture de mai émise le 4 juin laissait
 * donc mai « à émettre » — et l'enregistrer de nouveau en aurait fait un
 * doublon, sous un autre numéro. On la propose sur la ligne, d'un geste.
 *
 * Proposées : les factures à l'un des noms de la ligne, émises ce mois-là ou
 * le suivant — la facture d'un mois part à sa fin ou au début de l'autre —,
 * qui ne disent leur mois ni en clair ni par leur numéro, qui ne le couvrent
 * pas déjà, et ne sont ni un avoir ni annulées. Une facture qui dit son mois
 * n'est jamais proposée : la déplacer d'un clic en viderait une autre ligne
 * sans que rien ne le montre.
 */
export function facturesARattacher<R extends RecetteRangee>(
  l: LigneDeFacturation<R>,
  noms: NomsDeLaMission | undefined,
  factures: readonly FactureSuivie<R>[]
): readonly R[] {
  if (l.statut !== 'a_emettre') return [];
  const reconnus = nomsQuiCouvrent(l, noms);
  const jusqua = decalerMois(l.mois, 1);
  return factures
    .filter((f) => f.statut !== 'brouillon' && f.statut !== 'annulee' && f.statut !== 'annulation')
    .map((f) => f.recette)
    .filter((r) => r.emiseLe !== null && r.moisFacture == null && moisDuNumeroDeReprise(r.numero) === null
      && moisFactureDe(r) !== l.mois
      && r.emiseLe.slice(0, 7) >= l.mois && r.emiseLe.slice(0, 7) <= jusqua
      && reconnus.has(cleDuNom(r.clientNom)));
}
