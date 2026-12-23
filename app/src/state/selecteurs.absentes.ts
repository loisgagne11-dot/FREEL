import { ecrituresRattachees } from '../domain/calculs/banque.regroupements';
import { estATraiter } from '../domain/calculs/banque.etat';
import type { Depense } from '../domain/calculs/depenses';
import { joursEntre } from '../domain/dates';
import type { DateISO } from '../domain/types';
import type { Faits } from './schema';

/** Des dépenses notées payées que le relevé ne montre pas : les mêmes, ensemble. */
export interface SaisiesAbsentes {
  readonly cle: string;
  readonly libelle: string;
  readonly le: DateISO;
  readonly total: number;
  readonly ids: readonly string[];
  /** Aucune ne porte de pièce : les retirer ne perd rien qui se conserve. */
  readonly sansPiece: boolean;
}

/** Un paiement par carte passe au compte quelques jours après : trop tôt pour dire qu'il manque. */
const DELAI = 7;
const FENETRE = 45;

/**
 * Ce qui est noté payé pendant la période du relevé, et que le relevé n'a pas vu.
 *
 * Des dizaines de fois la même assurance, toutes datées du même jour par la reprise
 * de l'ancienne version : elles sortaient du solde sans être parties du compte,
 * et « une saisie absente du relevé » ne disait ni laquelle, ni quoi en faire.
 */
export function saisiesAbsentes(faits: Faits): readonly SaisiesAbsentes[] {
  const lignes = faits.mouvementsBancaires.filter((m) => !m.ignoree && (faits.soldeInitialAu === null || m.date > faits.soldeInitialAu));
  const dates = lignes.map((m) => m.date).sort();
  const [du, au] = [dates[0], dates.at(-1)];
  if (du === undefined || au === undefined) return [];
  const rattachees = ecrituresRattachees(faits);
  const attente = lignes.filter(estATraiter);
  const absente = (d: Depense): d is Depense & { readonly payeeLe: DateISO } => {
    const le = d.payeeLe;
    return le !== null && le >= du && joursEntre(le, au) >= DELAI && !rattachees.has(d.id) && d.rapprochement === 'en_attente'
      // Une ligne de ce montant attend une réponse : c'est peut-être elle.
      && !attente.some((m) => Math.abs(m.montant + d.montantTtc) < 0.005 && Math.abs(joursEntre(m.date, le)) <= FENETRE);
  };
  const groupes = new Map<string, SaisiesAbsentes>();
  for (const d of faits.depenses.filter(absente)) {
    /* « (récurrent) » n'est pas un nom : l'ancienne version l'écrivait en guise de
       libellé, et le fournisseur, lui, disait « RC Pro ». */
    const libelle = d.libelle.replace(/\([^)]*\)/gu, '').trim() || d.fournisseur || 'Sans libellé';
    const cle = `${libelle}|${d.payeeLe}`;
    const g = groupes.get(cle);
    const sansPiece = d.justificatifId === null && (d.lienPiece ?? null) === null;
    groupes.set(cle, g === undefined
      ? { cle, libelle, le: d.payeeLe, total: d.montantTtc, ids: [d.id], sansPiece }
      : { ...g, total: Math.round((g.total + d.montantTtc) * 100) / 100, ids: [...g.ids, d.id], sansPiece: g.sansPiece && sansPiece });
  }
  return [...groupes.values()].sort((a, b) => b.total - a.total || b.le.localeCompare(a.le));
}
