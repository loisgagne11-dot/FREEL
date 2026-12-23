/**
 * D'où vient la date du passage à la TVA (lot 105) : les encaissements un par
 * un, leur cumul, le seuil dépassé et ce qui n'a pas été compté.
 *
 * L'application disait « tu la factures depuis le 12 septembre, d'après tes
 * encaissements » sans montrer lesquels : une date fausse — une recette
 * reprise en double, un début d'activité absent — ne pouvait pas se voir.
 *
 * La DATE reste celle de `debutTvaDuDe`, la seule règle ; ce module ne fait
 * que retrouver les lignes qui l'expliquent. Il n'est chargé que par les deux
 * écrans qui les montrent.
 */
import { seuilsTvaPourAnnee, type SeuilsTva } from '../domain/bareme/tva';
import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import { debutTvaDuDe, recettesDuSeuilDeTva } from './selecteurs';
import type { Faits, Recette } from './schema';

export interface EncaissementDuPassage {
  readonly id: string;
  readonly le: DateISO;
  readonly clientNom: string;
  readonly montant: Euros;
  readonly cumul: Euros;
  /** Le seuil que CET encaissement fait dépasser, pour la première fois. */
  readonly depasse: 'base' | 'majore' | null;
}

export interface Franchissement {
  /** Le jour depuis lequel la TVA est due. */
  readonly due: DateISO;
  /** Le jour où le seuil a été dépassé : le même au seuil majoré, l'année d'avant au seuil de base. */
  readonly le: DateISO;
  readonly annee: number;
  readonly seuil: 'base' | 'majore';
  readonly seuils: SeuilsTva;
  /** Vrai l'année de création : les seuils sont réduits aux jours d'activité. */
  readonly prorata: boolean;
  readonly cumul: Euros;
  /** Du premier encaissement de l'année à celui qui dépasse. */
  readonly encaissements: readonly EncaissementDuPassage[];
}

export interface OrigineDuPassage {
  /** L'option saisie, quand elle précède le dépassement ou qu'il n'y en a pas. */
  readonly option: Mois | null;
  readonly franchissement: Franchissement | null;
  /** Encaissé de la même année hors du seuil : clients hors de France, activité exonérée. */
  readonly horsSeuil: Euros;
}

/** `null` : la TVA n'est pas due, ou les seuils manquent pour en juger. */
export function origineDuPassage(faits: Faits): OrigineDuPassage | null {
  const due = debutTvaDuDe(faits);
  const saisie = faits.entreprise.tvaDepuis;
  const option = saisie !== null && (due === null || saisie < due.mois) ? saisie : null;
  if (due === null) return option === null ? null : { option, franchissement: null, horsSeuil: euros(0) };

  const duSeuil = recettesDuSeuilDeTva(faits);
  const anneeDue = Number(due.le.slice(0, 4));
  // Le passage du 1er janvier vient de l'année d'avant, qui a dépassé la base ;
  // tout autre jour est celui où le seuil majoré l'a été.
  const franchissement = due.le.endsWith('-01-01')
    ? lignesDuPassage(faits, duSeuil, anneeDue - 1, 'base', due.le) ?? lignesDuPassage(faits, duSeuil, anneeDue, 'majore', due.le)
    : lignesDuPassage(faits, duSeuil, anneeDue, 'majore', due.le);
  const annee = String(franchissement?.annee ?? anneeDue);
  const comptees = new Set(duSeuil.map((r) => r.id));
  const horsSeuil = faits.recettes
    .filter((r) => r.encaisseeLe?.startsWith(annee) === true && !comptees.has(r.id))
    .reduce<number>((t, r) => t + r.montant, 0);
  return { option, franchissement, horsSeuil: euros(horsSeuil) };
}

function lignesDuPassage(
  faits: Faits, duSeuil: readonly (Recette & { readonly encaisseeLe: DateISO })[],
  annee: number, seuil: 'base' | 'majore', due: DateISO
): Franchissement | null {
  const { typeActivite, debutActivite } = faits.entreprise;
  const r = seuilsTvaPourAnnee(annee, typeActivite, debutActivite);
  if (r.statut === 'refuse') return null;
  const vise = seuil === 'base' ? r.valeur.franchise : r.valeur.majore;
  const encaissements: EncaissementDuPassage[] = [];
  const dites = new Set<string>();
  let cumul = 0;
  for (const x of duSeuil.filter((y) => y.encaisseeLe.startsWith(String(annee)))
    .sort((a, b) => a.encaisseeLe.localeCompare(b.encaisseeLe))) {
    cumul += x.montant;
    const depasse = cumul > r.valeur.majore && !dites.has('majore') ? 'majore'
      : cumul > r.valeur.franchise && dites.size === 0 ? 'base' : null;
    if (depasse !== null) dites.add(depasse);
    encaissements.push({
      id: x.id, le: x.encaisseeLe, clientNom: x.clientNom, montant: x.montant, cumul: euros(cumul), depasse
    });
    // Un avoir plus tard dans le mois a pu ramener sous le seuil : la règle
    // retient alors un jour suivant, et les lignes vont jusqu'à lui.
    if (cumul > vise && (seuil === 'base' || x.encaisseeLe.slice(0, 10) >= due)) {
      return {
        due, le: x.encaisseeLe, annee, seuil, seuils: r.valeur, cumul: euros(cumul), encaissements,
        prorata: debutActivite !== null && debutActivite.startsWith(String(annee))
      };
    }
  }
  return null;
}
