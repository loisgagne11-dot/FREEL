import type { DateISO, Euros } from '../domain/types';
import { euros } from '../domain/types';
import { ecrituresDeLaLigne } from '../domain/calculs/banque.regroupements';
import type { Depense, Faits } from './schema';

/**
 * Les dépenses notées plusieurs fois : même jour, même montant, même nom.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TRENTE LIGNES D'ASSURANCE, UNE PAR UNE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une reprise ancienne avait posé la même dépense des dizaines de fois : le
 * solde et les frais en étaient faussés, et chaque suppression demandait
 * d'ouvrir une fiche. Rien ne disait non plus qu'elles étaient identiques.
 *
 * Une dépense reliée au relevé ou qui a sa facture n'est JAMAIS proposée à la
 * suppression : la banque ou la pièce prouvent qu'elle a eu lieu, même si une
 * autre lui ressemble.
 */
export interface SerieDeDoublons {
  readonly cle: string;
  readonly nom: string;
  readonly date: DateISO;
  readonly montant: Euros;
  /** Prouvées par le relevé ou une pièce : elles restent. */
  readonly prouvees: number;
  /** Sans preuve, dans l'ordre où elles ont été notées. */
  readonly supprimables: readonly Depense[];
}

const net = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/\s+/gu, ' ').trim();
const cleDe = (d: Depense): string => [d.payeeLe, d.montantTtc.toFixed(2), net(d.libelle), net(d.fournisseur)].join('|');

export function doublonsDeDepenses(faits: Faits): readonly SerieDeDoublons[] {
  const reliees = new Set(faits.mouvementsBancaires.flatMap((m) => ecrituresDeLaLigne(m, faits.regroupements)));
  const ecartees = new Set(faits.pasDesDoublons ?? []);
  const series = new Map<string, Depense[]>();
  for (const d of faits.depenses) {
    // Sans date, « le même jour » ne veut rien dire.
    if (d.payeeLe === null) continue;
    const cle = cleDe(d);
    const s = series.get(cle);
    if (s === undefined) series.set(cle, [d]); else s.push(d);
  }
  return [...series].flatMap(([cle, ds]): SerieDeDoublons[] => {
    const premiere = ds[0];
    if (premiere === undefined || premiere.payeeLe === null || ds.length < 2 || ecartees.has(cle)) return [];
    const supprimables = ds.filter((d) => !reliees.has(d.id) && d.justificatifId === null && (d.lienPiece ?? null) === null);
    const prouvees = ds.length - supprimables.length;
    if (supprimables.length === 0) return [];
    return [{ cle, nom: premiere.libelle || premiere.fournisseur || 'Sans nom', date: premiere.payeeLe, montant: premiere.montantTtc, prouvees, supprimables }];
  }).sort((a, b) => b.supprimables.length * b.montant - a.supprimables.length * a.montant || a.date.localeCompare(b.date));
}

/** Ce que la série pèse en trop si une seule est vraie. */
export const enTrop = (s: SerieDeDoublons): Euros =>
  euros(Math.round((s.supprimables.length - (s.prouvees > 0 ? 0 : 1)) * s.montant * 100) / 100);
