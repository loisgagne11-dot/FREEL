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
  /** Les tarifs auxquels ces journées sont valorisées (`tarifsDesJoursRetenus`). */
  readonly tarifs: readonly Euros[];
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
  /** Les tarifs de ses journées, sans doublon : un seul d'ordinaire. */
  readonly tarifs: readonly Euros[];
  readonly statut: StatutLigne;
  /** Les factures qui la couvrent : émises, ni annulées ni avoirs. */
  readonly factures: readonly FactureSuivie<R>[];
  /** Les factures annulées de ce mois et leurs avoirs : elles ne couvrent plus rien, mais restent visibles. */
  readonly annulees: readonly FactureSuivie<R>[];
  /**
   * Ce que ses factures disent de plus ou de moins que le planning — `null`
   * quand rien ne la couvre : il n'y a rien à comparer. Voir `ecartAvecLePlanning`.
   */
  readonly ecart: EcartAvecLePlanning | null;
}

/**
 * De combien les factures d'une ligne s'écartent de son planning.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN ÉCART EST TOUJOURS UNE ERREUR, D'UN CÔTÉ OU DE L'AUTRE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * En régie au TJM, la facture d'un mois vaut ses journées du planning fois le
 * tarif (29/11). Le cas qui l'a montré, en chiffres de démonstration : un mois
 * à 21 jours au planning, une facture qui en comptait 22 — 200 € de plus, qui
 * ne se voyaient qu'en comparant deux nombres à l'œil, sur deux écrans. Le
 * propriétaire : « soit une erreur dans ma facture, soit une erreur à corriger
 * dans le planning ». L'écart est donc calculé, et dit sur la ligne.
 */
export interface EcartAvecLePlanning {
  /** Le hors-taxes des factures comparées. */
  readonly facture: Euros;
  /** Le hors-taxes du planning des lignes qu'elles couvrent. */
  readonly planning: Euros;
  /**
   * Facturé moins planning, au centime — positif quand la facture compte plus
   * que le planning. Zéro sous le demi-centime : le planning est exact, une
   * facture se saisit au centime, et un reste de virgule flottante n'est pas
   * un écart.
   */
  readonly montant: Euros;
  /**
   * L'écart en journées, au demi-jour près — `null` quand on ne peut pas le
   * dire sans l'inventer : plusieurs tarifs dans le mois, ou moins d'une
   * demi-journée. `exact` : la division tombe juste, c'est bien un nombre de
   * jours de différence, et non un écart de prix qu'on traduit en jours.
   */
  readonly enJours: { readonly jours: number; readonly exact: boolean } | null;
  /**
   * Combien de lignes la comparaison réunit. Plus d'une quand une facture
   * couvre deux missions du même payeur : la comparer au planning d'une seule
   * ferait lire, sur chacune, un écart qui n'existe pas.
   */
  readonly lignes: number;
}

/** Sous un demi-centime, deux montants sont égaux : c'est l'arrondi d'une somme de flottants. */
const DEMI_CENTIME = 0.005;

/**
 * L'écart entre ce que des factures portent et ce que le planning compte.
 *
 * Les jours ne se disent qu'avec un tarif unique : un écart de 250 € sur un
 * mois à 500 € puis 600 € ne fait ni un demi-jour ni cinq douzièmes, il fait
 * 250 €. Ils s'arrondissent au demi-jour — la maille du planning —, d'un même
 * pas des deux côtés du zéro.
 */
export function ecartAvecLePlanning(
  facture: number, planning: number, tarifs: readonly number[], lignes = 1
): EcartAvecLePlanning {
  // Au centime, par `euros` — l'arrondi de tout montant du projet, et c'est lui
  // qui fait le seuil : sous le demi-centime, l'écart vaut zéro. `|| 0` : un
  // reste négatif infime s'arrondit à -0, qui n'est pas un écart à dire.
  const montant = euros(facture - planning) || euros(0);
  const tarif = tarifs.length === 1 ? tarifs[0] ?? 0 : 0;
  const enTarifs = tarif > 0 ? montant / tarif : 0;
  const jours = Math.sign(enTarifs) * Math.round(Math.abs(enTarifs) * 2) / 2;
  return {
    facture: euros(facture),
    planning: euros(planning),
    montant,
    enJours: jours === 0 ? null : { jours, exact: Math.abs(jours * tarif - montant) < DEMI_CENTIME },
    lignes
  };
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

/** Un nom tel qu'il se compare : sans blancs autour, sans casse. « Agence » et « AGENCE » paient la même facture.
    `toLowerCase` : le français n'a pas de casse à lui, et la version par langue coûtait un quart de l'ouverture de la Trésorerie. */
export const cleDuNom = (nom: string): string => nom.trim().toLowerCase();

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
  tarifs: Set<Euros>;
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
        entites: [], jours: 0, montant: 0, tarifs: new Set(), factures: [], annulees: [],
        alias: new Set([noms?.payeur ?? '', ...(noms?.facturerA ?? [])].map(cleDuNom).filter((n) => n !== '')),
        entitesDeLaMission: new Set((noms?.entites ?? []).map(cleDuNom).filter((n) => n !== ''))
      };
      parCle.set(cle, l);
    }
    if (!l.entites.includes(p.entite)) l.entites.push(p.entite);
    l.jours += p.jours;
    l.montant += p.montant;
    for (const t of p.tarifs) l.tarifs.add(t);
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

  const ecarts = comparerAuPlanning(lignes);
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
      tarifs: [...l.tarifs],
      statut: statutDe(l.factures),
      factures: l.factures,
      annulees: l.annulees,
      ecart: ecarts.get(l) ?? null
    })),
    sansLigne
  };
}

/**
 * L'écart de chaque ligne couverte, mesuré sur ce que ses factures couvrent.
 *
 * Une facture couvre toutes les lignes de son payeur ce mois-là : deux
 * missions chez lui se facturent d'un seul document. Comparer ce document au
 * planning de chacune ferait lire deux écarts faux — la facture de 3 000 €
 * qui couvre 2 000 € et 1 000 € de planning serait « +1 000 € » ici et
 * « +2 000 € » là. On réunit donc les lignes que des factures partagent, et
 * leurs factures — chacune une fois —, puis on compare les deux sommes.
 *
 * Seules comptent les factures qui couvrent : une facture annulée et son avoir
 * ne facturent plus rien, une facture complémentaire s'ajoute à la première.
 */
function comparerAuPlanning<R extends RecetteRangee>(
  lignes: readonly LigneEnConstruction<R>[]
): ReadonlyMap<LigneEnConstruction<R>, EcartAvecLePlanning> {
  const lignesDeLaFacture = new Map<string, LigneEnConstruction<R>[]>();
  for (const l of lignes) {
    for (const f of l.factures) {
      const ou = lignesDeLaFacture.get(f.recette.id);
      if (ou === undefined) lignesDeLaFacture.set(f.recette.id, [l]);
      else ou.push(l);
    }
  }

  const ecarts = new Map<LigneEnConstruction<R>, EcartAvecLePlanning>();
  for (const depart of lignes) {
    if (depart.factures.length === 0 || ecarts.has(depart)) continue;
    const groupe = new Set([depart]);
    const factures = new Map<string, number>();
    for (const l of groupe) {
      for (const f of l.factures) {
        factures.set(f.recette.id, f.recette.montant);
        for (const voisine of lignesDeLaFacture.get(f.recette.id) ?? []) groupe.add(voisine);
      }
    }
    const tarifs = new Set([...groupe].flatMap((l) => [...l.tarifs]));
    const ecart = ecartAvecLePlanning(
      [...factures.values()].reduce((s, m) => s + m, 0),
      [...groupe].reduce((s, l) => s + l.montant, 0),
      [...tarifs],
      groupe.size
    );
    for (const l of groupe) ecarts.set(l, ecart);
  }
  return ecarts;
}

/** La ligne porte-t-elle un écart avec le planning ? Rien à comparer n'en est pas un. */
export const aUnEcart = (l: { readonly ecart: EcartAvecLePlanning | null }): boolean =>
  l.ecart !== null && l.ecart.montant !== 0;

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
