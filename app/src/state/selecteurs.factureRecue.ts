import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import { decalerMois } from '../domain/calculs/periode';
import type { Faits, Recette } from './schema';
import { dateDuJour, moisCourant, recettesEncaissees, soldeDeTvaDe, vlAu } from './selecteurs';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { coutReelDeDepense, tauxImpotBareme } from './selecteurs.analyse';
import { type EtatPilote, etatPilote } from './selecteurs.pilote';
import { recuDe } from './selecteurs.rapprochement';
import { type VersementCompte, versementsDuMois } from './selecteurs.remuneration';

/**
 * « À toi sur la facture reçue » (décision 43, planche `pilote-un-montant.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TVA ET URSSAF : LE DÛ AVEC ELLE, MOINS LE DÛ SANS ELLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Aucun taux n'est écrit ici : le même `etatPilote` est lu deux fois. Refaire
 * les cotisations d'une facture à part finirait par ne pas tomber d'accord avec
 * le dû (invariant 4), et la TVA d'une facture émise sans elle, ou l'ACRE qui
 * s'éteint, s'y perdraient. Jamais la différence de deux « tu peux te verser » :
 * borné à zéro, il rendait zéro dès que le compte ne couvrait plus le dû.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'IMPÔT : LE TAUX MOYEN DE L'ANNÉE, PAS CELUI DE LA DERNIÈRE TRANCHE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le lot 82 comptait l'impôt que la facture AJOUTE : 1 385 € au jeu d'essai. Le
 * propriétaire veut la provision du simulateur annuel, répartie sur ce qui
 * s'encaisse : 1 020 €. C'est le taux de l'Analyse (`tauxImpotBareme`) — la
 * facture de novembre y pèse ce que novembre pèse là-bas.
 *
 * Chaque part est arrondie à l'EURO, et « à toi » est le reste : au centime,
 * l'écran écrivait 8 640 − 1 440 − 1 858 − 1 020 = 4 323, et la soustraction
 * qu'on refait à la main ne tombait pas.
 */
export interface PartDeFacture {
  readonly id: string;
  readonly clientNom: string;
  readonly numero: string;
  readonly recueLe: DateISO;
  /** Ce qui est arrivé sur le compte, TVA comprise. */
  readonly recu: Euros;
  /** L'assiette des cotisations et de l'impôt. */
  readonly horsTaxes: Euros;
  readonly tva: Euros;
  /** Cotisations et CFP, qui partent ensemble. */
  readonly urssaf: Euros;
  /** `null` : l'impôt ne se calcule pas (foyer incomplet). Jamais zéro. */
  readonly impot: Euros | null;
  /** Le reçu moins les trois ; `null` avec l'impôt. */
  readonly aToi: Euros | null;
}

/** De ce qui est à toi à ce que tu peux encore te verser ce mois-ci. */
export interface ResteDuMois {
  /** Ta part de ce qui a été remboursé : l'avoir rend aussi sa TVA et ses charges. */
  readonly avoirs: Euros;
  readonly avoirLe: DateISO | null;
  readonly depenses: Euros;
  readonly verse: Euros;
  readonly versements: readonly VersementCompte[];
  /** Le reste avant de regarder le compte ; négatif quand tu t'es versé plus. */
  readonly reste: Euros;
  /** Ce que le compte doit garder pour payer le dû et la sécurité ; zéro s'il suit. */
  readonly aLaisser: Euros;
  readonly encoreVersable: Euros;
}

export interface FacturesRecues {
  readonly mois: Mois;
  /** Dans l'ordre de réception. */
  readonly factures: readonly PartDeFacture[];
  readonly recu: Euros;
  /** Le total ; `null` quand une part s'abstient. */
  readonly aToi: Euros | null;
  /** `null` sans facture reçue, ou quand la part s'abstient. */
  readonly reste: ResteDuMois | null;
  /** Rien reçu ce mois-ci : la prochaine facture attendue, comme si elle arrivait aujourd'hui. */
  readonly prochaine: (PartDeFacture & { readonly attendueLe: DateISO }) | null;
  /** Rien reçu ce mois-ci : ce que tu ne t'es pas versé du mois d'avant ; `null` s'il n'en reste rien. */
  readonly precedent: { readonly mois: Mois; readonly encoreVersable: Euros } | null;
  /** Le taux moyen d'impôt de l'année ; `null` sous versement libératoire ou sans calcul. */
  readonly tauxImpot: number | null;
  /** Les champs du foyer à compléter, ou `null`. */
  readonly foyerIncomplet: readonly string[] | null;
}

const aLEuro = (n: number): Euros => euros(Math.round(n));
type Encaissee = Recette & { readonly encaisseeLe: DateISO };

/**
 * Les factures reçues dans le mois en cours, la part de chacune qui est à toi,
 * et ce qu'il t'en reste à verser.
 *
 * Le mois en cours seulement : la demande est « sans prendre en compte les mois
 * précédents ». Un avoir n'est pas une facture reçue : il ne change pas « à toi »,
 * il se retire après, pour SA part — ses 1 800 € rendus rendent aussi 300 € de
 * TVA, leurs cotisations et leur impôt ; en retirer 1 800 € compterait deux fois
 * ce que l'État n'a plus à prendre.
 *
 * Les entrées du mois se comptent dans l'ORDRE DE RÉCEPTION : la première comme
 * si la seconde n'était pas arrivée.
 */
export function facturesRecuesDuMois(faits: Faits, maintenant: Date = new Date()): FacturesRecues {
  return duMois(faits, maintenant, true);
}

function duMois(faits: Faits, maintenant: Date, avecPrecedent: boolean): FacturesRecues {
  const mois = moisCourant(maintenant);
  const entrees = faits.recettes
    .filter((r): r is Encaissee => r.encaisseeLe !== null && r.encaisseeLe.startsWith(mois))
    .sort((a, b) => a.encaisseeLe.localeCompare(b.encaisseeLe) || a.id.localeCompare(b.id));
  const aujourdhui = etatPilote(faits, undefined, maintenant);
  const taux = tauxImpotBareme(faits, maintenant.getFullYear(), maintenant);
  const parts = partsDe(faits, entrees, aujourdhui, taux, maintenant);
  const factures = parts.filter((p) => !p.avoir).map((p) => p.part);
  const aToi = factures.some((f) => f.aToi === null) ? null : aLEuro(factures.reduce((t, f) => t + (f.aToi ?? 0), 0));

  const attendue = factures.length > 0 || !avecPrecedent ? null : prochaineFacture(faits, taux, maintenant);
  const avoirs = parts.filter((p) => p.avoir).map((p) => p.part);
  const { versable } = aujourdhui.tresorerie;

  return {
    mois,
    factures,
    recu: euros(factures.reduce((t, f) => t + f.recu, 0)),
    aToi,
    reste: factures.length === 0 || aToi === null ? null
      : resteDuMois(faits, mois, aToi, avoirs, versable),
    prochaine: attendue?.prochaine ?? null,
    precedent: factures.length > 0 || !avecPrecedent ? null : resteDuPrecedent(faits, mois, avoirs, versable),
    tauxImpot: taux === null || taux.statut === 'refuse' ? null : taux.valeur,
    foyerIncomplet: aujourdhui.foyerIncomplet ?? attendue?.foyerIncomplet ?? null
  };
}

type Taux = ReturnType<typeof tauxImpotBareme>;

/** La part de chaque entrée du mois, factures et avoirs, chacune ajoutée après les précédentes. */
function partsDe(
  faits: Faits, entrees: readonly Encaissee[], tout: EtatPilote, taux: Taux, maintenant: Date
): readonly { readonly avoir: boolean; readonly part: PartDeFacture }[] {
  const duAvec = (n: number): { readonly pilote: EtatPilote; readonly tva: number } => {
    if (n === entrees.length) return { pilote: tout, tva: soldeDeTvaDe(faits) };
    const absentes = new Set(entrees.slice(n).map((r) => r.id));
    const sans: Faits = { ...faits, recettes: faits.recettes.filter((r) => !absentes.has(r.id)) };
    return { pilote: etatPilote(sans, undefined, maintenant), tva: soldeDeTvaDe(sans) };
  };
  // L'assiette de `recettesEncaissees`, pas `montant` : une facture sans la TVA qu'elle devait est réputée TTC.
  const assiettes = new Map(recettesEncaissees(faits).map((r) => [r.id, r.montant]));
  let avant = duAvec(0);
  return entrees.map((r, i) => {
    const apres = duAvec(i + 1);
    const ajoute = (nature: 'urssaf' | 'cfp' | 'impot'): number =>
      apres.pilote.provisionsParNature[nature] - avant.pilote.provisionsParNature[nature];
    const horsTaxes = euros(assiettes.get(r.id) ?? r.montant);
    const recu = aLEuro(recuDe(r));
    const tva = aLEuro(apres.tva - avant.tva);
    const urssaf = aLEuro(ajoute('urssaf') + ajoute('cfp'));
    /* Sous versement libératoire, l'impôt part avec les cotisations, au taux du
       chiffre d'affaires : le dû le porte déjà, sans moyenne à prendre. */
    const impot = vlAu(faits, r.encaisseeLe.slice(0, 7) as Mois) ? aLEuro(ajoute('impot'))
      : taux === null || taux.statut === 'refuse' ? null : aLEuro(horsTaxes * taux.valeur);
    avant = apres;
    return {
      avoir: r.annuleEcriture != null,
      part: {
        id: r.id, clientNom: r.clientNom, numero: r.numero, recueLe: r.encaisseeLe,
        recu, horsTaxes, tva, urssaf, impot,
        aToi: impot === null ? null : euros(recu - tva - urssaf - impot)
      }
    };
  });
}

/**
 * Le 1ᵉʳ du mois, la carte passait à la facture suivante, et les 421 € pas
 * encore versés de novembre disparaissaient de la page alors qu'ils étaient
 * toujours sur le compte. Ils restent, moins ce que le mois en cours a déjà
 * pris (versements, dépenses, avoirs), et jamais plus que le compte ne permet.
 */
function resteDuPrecedent(
  faits: Faits, mois: Mois, avoirs: readonly PartDeFacture[], versable: Euros
): FacturesRecues['precedent'] {
  const precedent = decalerMois(mois, -1);
  if (!faits.recettes.some((r) => r.encaisseeLe?.startsWith(precedent) === true)) return null;
  const [a, m] = mois.split('-').map(Number) as [number, number];
  const reste = duMois(faits, new Date(a, m - 1, 0, 12), false).reste?.reste ?? 0;
  if (reste <= 0) return null;
  const { encoreVersable } = resteDuMois(faits, mois, reste as Euros, avoirs, versable);
  return encoreVersable > 0 ? { mois: precedent, encoreVersable } : null;
}

function resteDuMois(
  faits: Faits, mois: Mois, aToi: Euros, avoirs: readonly PartDeFacture[], versable: Euros
): ResteDuMois {
  const partDesAvoirs = euros(avoirs.reduce((t, a) => t - (a.aToi ?? 0), 0));
  const depenses = aLEuro(faits.depenses
    .filter((d) => d.payeeLe?.startsWith(mois) === true)
    .reduce((t, d) => t + coutReelDeDepense(faits, d).cout, 0));
  const versements = versementsDuMois(faits, mois);
  const verse = aLEuro(versements.reduce((t, v) => t + v.montant, 0));
  const reste = euros(aToi - partDesAvoirs - depenses - verse);
  const encoreVersable = euros(Math.max(0, Math.min(reste, Math.floor(versable))));
  return {
    avoirs: partDesAvoirs,
    avoirLe: avoirs.length === 1 ? avoirs[0]?.recueLe ?? null : null,
    depenses, verse, versements, reste,
    aLaisser: euros(Math.max(0, reste - encoreVersable)),
    encoreVersable
  };
}

/**
 * La prochaine facture attendue, comptée comme si elle arrivait aujourd'hui.
 *
 * Celle dont l'échéance est à venir, pas un retard : une facture échue n'a plus
 * de date à annoncer, et « À faire » la réclame déjà.
 *
 * Avant la première recette de l'année, il n'y a pas d'assiette : le taux moyen
 * valait zéro et la part d'impôt aussi, et un foyer manquant ne se voyait pas,
 * faute de rien d'imposable. Le taux et le foyer se lisent alors AVEC la facture.
 */
function prochaineFacture(
  faits: Faits, taux: Taux, maintenant: Date
): Pick<FacturesRecues, 'prochaine' | 'foyerIncomplet'> | null {
  const jour = dateDuJour(maintenant);
  const f = facturesAEncaisser(faits, jour).find((x) => x.statut !== 'en_retard' && x.echeanceLe !== null);
  if (f === undefined || f.echeanceLe === null) return null;
  const payee: Encaissee = { ...f.recette, encaisseeLe: jour };
  const avecElle: Faits = { ...faits, recettes: faits.recettes.map((r) => (r.id === payee.id ? payee : r)) };
  const pilote = etatPilote(avecElle, undefined, maintenant);
  const sansAssiette = taux !== null && taux.statut !== 'refuse' && taux.valeur === 0;
  const tauxAvec = sansAssiette ? tauxImpotBareme(avecElle, maintenant.getFullYear(), maintenant) : taux;
  const part = partsDe(avecElle, [payee], pilote, tauxAvec, maintenant)[0]?.part;
  return part === undefined ? null
    : { prochaine: { ...part, attendueLe: f.echeanceLe }, foyerIncomplet: pilote.foyerIncomplet };
}
