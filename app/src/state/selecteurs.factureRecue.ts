import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import type { Faits, Recette } from './schema';
import { moisCourant } from './selecteurs';
import { etatPilote } from './selecteurs.pilote';
import { recuDe } from './selecteurs.rapprochement';

/**
 * « À toi sur la facture reçue » (décision 41, planche `mouvements.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QU'UNE FACTURE OBLIGE À METTRE DE CÔTÉ : LE DÛ AVEC ELLE, MOINS LE DÛ
 * SANS ELLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Aucun taux n'est écrit ici : le même `etatPilote` est lu deux fois. Refaire
 * les cotisations d'une facture à part finirait par ne pas tomber d'accord avec
 * le dû (invariant 4), et la TVA d'une facture émise sans elle, ou l'ACRE qui
 * s'éteint, s'y perdraient.
 *
 * « Sans elle » veut dire RETIRÉE des faits, pas repassée « à encaisser » : elle
 * compterait encore dans le revenu projeté de l'année, au taux moyen, et
 * l'impôt tombait à 1 020 € au lieu de 1 385 € — la part de l'impôt déjà
 * encaissée, pas ce que la facture ajoute. C'est aussi pourquoi ce nombre n'est
 * pas l'impôt du mois dans l'Analyse, qui est au taux moyen : deux notions, deux
 * noms.
 *
 * Jamais la différence de deux « tu peux te verser » : borné à zéro, il rendait
 * zéro dès que le compte ne couvrait plus le dû.
 */
export interface PartDeFacture {
  readonly id: string;
  readonly clientNom: string;
  readonly numero: string;
  readonly recueLe: DateISO;
  /** Ce qui est arrivé sur le compte, TVA comprise. */
  readonly recu: Euros;
  readonly tva: Euros;
  /** Cotisations et CFP, qui partent ensemble. */
  readonly urssaf: Euros;
  /** `null` : le foyer fiscal est incomplet, l'impôt ne se calcule pas. */
  readonly impot: Euros | null;
  /** Le reçu moins les trois ; `null` avec l'impôt. */
  readonly aToi: Euros | null;
}

export interface FacturesRecues {
  readonly mois: Mois;
  /** Dans l'ordre de réception. */
  readonly factures: readonly PartDeFacture[];
  /** Le total ; `null` quand une part s'abstient. */
  readonly aToi: Euros | null;
  /** Les champs du foyer à compléter, ou `null`. */
  readonly foyerIncomplet: readonly string[] | null;
  /** Le disponible du compte aujourd'hui : solde moins dû. */
  readonly disponible: Euros;
  /** Le même, trésorerie de sécurité gardée : « tu peux te verser ». */
  readonly versable: Euros;
}

const auCentime = (n: number): Euros => euros(Math.round(n * 100) / 100);

/**
 * Les factures reçues dans le mois en cours, et la part de chacune qui est à toi.
 *
 * Le mois en cours seulement : la demande est « sans prendre en compte les mois
 * précédents ». Un avoir n'a pas de ligne — ce n'est pas une facture reçue — mais
 * il reste dans les faits, des deux côtés de chaque différence.
 *
 * Deux factures du même mois se comptent dans l'ORDRE DE RÉCEPTION : la première
 * comme si la seconde n'était pas arrivée. Comptées chacune contre toutes les
 * autres, elles se croyaient toutes deux dans la tranche la plus haute, et leur
 * somme dépassait le dû qu'elles font naître ensemble.
 */
export function facturesRecuesDuMois(faits: Faits, maintenant: Date = new Date()): FacturesRecues {
  const mois = moisCourant(maintenant);
  const recues = faits.recettes
    .filter((r): r is Recette & { encaisseeLe: DateISO } =>
      r.encaisseeLe !== null && r.encaisseeLe.startsWith(mois) && r.annuleEcriture == null)
    .sort((a, b) => a.encaisseeLe.localeCompare(b.encaisseeLe) || a.id.localeCompare(b.id));

  const duAvec = (n: number) => {
    const absentes = new Set(recues.slice(n).map((r) => r.id));
    return etatPilote({ ...faits, recettes: faits.recettes.filter((r) => !absentes.has(r.id)) }, undefined, maintenant);
  };
  const aujourdhui = duAvec(recues.length);
  let avant = recues.length === 0 ? aujourdhui : duAvec(0);

  const factures = recues.map((r, i): PartDeFacture => {
    const apres = i === recues.length - 1 ? aujourdhui : duAvec(i + 1);
    const ajoute = (nature: 'tva' | 'urssaf' | 'cfp' | 'impot'): number =>
      apres.provisionsParNature[nature] - avant.provisionsParNature[nature];
    const recu = recuDe(r);
    const tva = auCentime(ajoute('tva'));
    const urssaf = auCentime(ajoute('urssaf') + ajoute('cfp'));
    const impot = aujourdhui.foyerIncomplet === null ? auCentime(ajoute('impot')) : null;
    avant = apres;
    return {
      id: r.id, clientNom: r.clientNom, numero: r.numero, recueLe: r.encaisseeLe,
      recu, tva, urssaf, impot,
      aToi: impot === null ? null : auCentime(recu - tva - urssaf - impot)
    };
  });

  return {
    mois,
    factures,
    aToi: factures.some((f) => f.aToi === null) ? null : auCentime(factures.reduce((t, f) => t + (f.aToi ?? 0), 0)),
    foyerIncomplet: aujourdhui.foyerIncomplet,
    disponible: aujourdhui.tresorerie.dispo,
    versable: aujourdhui.tresorerie.versable
  };
}
