/**
 * Les factures de l'écran Factures, chacune dans sa partie (lot 95).
 *
 * Avec FREEL comme avec un autre logiciel : une seule liste, là où deux listes
 * des mêmes factures se lisaient de deux façons. Seul l'écart avec le planning
 * change — avec un autre logiciel, il se corrige ici ; avec FREEL, la facture
 * est sortie d'ici, et la carte « À facturer » le dit au mois qu'elle couvre.
 */

import { TAUX_TVA_NORMAL } from '../domain/bareme/tva';
import { type FactureRangee, partieDe } from '../domain/calculs/partiesDesFactures';
import { moisFactureDe } from '../domain/calculs/emission';
import { aUnEcart } from '../domain/calculs/lignesFacturation';
import { partsDe } from '../domain/calculs/tvaEnDedans';
import type { Mois } from '../domain/types';
import type { Faits, Recette } from './schema';
import { dateDuJour, tvaDueNonPortee } from './selecteurs';
import { type EtatDesLignes, type LigneDuFacturier, lignesDeFacturation } from './selecteurs.lignes';

export interface FactureDeLEcran extends FactureRangee<Recette> {
  /** Les lignes du planning qu'elle couvre, ou dont elle a été annulée. */
  readonly lignes: readonly LigneDuFacturier[];
  /** Pas encore payée, sans TVA alors qu’elle semble due : elle attend une réponse (lot 107). */
  readonly tvaARepondre: boolean;
}

export interface EtatDesFactures {
  readonly factures: readonly FactureDeLEcran[];
  readonly lignes: EtatDesLignes;
  /** Le nom de chaque mission, par identifiant. */
  readonly missions: ReadonlyMap<string, string>;
}

export function etatDesFactures(faits: Faits, maintenant: Date = new Date()): EtatDesFactures {
  const externe = faits.entreprise.emissionFactures === 'externe';
  const lignes = lignesDeFacturation(faits, maintenant);
  const missions = new Map(faits.missions.map((m) => [m.id, m.description !== '' ? m.description : m.clientNom]));
  const parFacture = new Map<string, LigneDuFacturier[]>();
  for (const l of lignes.lignes) {
    for (const f of [...l.factures, ...l.annulees]) {
      const siennes = parFacture.get(f.recette.id);
      if (siennes === undefined) parFacture.set(f.recette.id, [l]);
      else siennes.push(l);
    }
  }
  const tvaDue = tvaDueNonPortee(faits);
  const le = dateDuJour(maintenant);

  return {
    lignes, missions,
    factures: lignes.factures.map((facture) => {
      const r = facture.recette;
      const siennes = parFacture.get(r.id) ?? [];
      const souci = {
        tvaDue: facture.statut === 'encaissee' && tvaDue(r)
          ? partsDe({ montant: r.montant, tvaEnDedans: { taux: TAUX_TVA_NORMAL.taux, le } }).tva : null,
        ecart: externe && facture.statut !== 'annulee' && facture.statut !== 'annulation'
          ? siennes.find(aUnEcart)?.ecart ?? null : null
      };
      return {
        facture, lignes: siennes, ...souci,
        tvaARepondre: (facture.statut === 'emise' || facture.statut === 'envoyee' || facture.statut === 'en_retard') && tvaDue(r),
        partie: partieDe(facture, souci),
        missions: missionsDe(r, faits, siennes, missions),
        mois: moisDe(r)
      };
    })
  };
}

const moisDe = (r: Recette): Mois | null => moisFactureDe(r) ?? r.moisFacture ?? null;

/**
 * Les missions d'une facture : celles qu'elle dit, sinon celles que son client
 * et son mois désignent.
 *
 * Ce qu'elle dit passe d'abord : deux missions du même client le même mois se
 * reconnaissent toutes deux dans la facture de l'une. Une mission supprimée ne
 * se dit plus — son nom n'existe plus —, et l'avoir suit sa facture.
 */
function missionsDe(
  r: Recette, faits: Faits, lignes: readonly LigneDuFacturier[], connues: ReadonlyMap<string, string>
): readonly string[] {
  const origine = typeof r.annuleEcriture === 'string'
    ? faits.recettes.find((x) => x.id === r.annuleEcriture) ?? r : r;
  const dites = (origine.missionIds ?? []).filter((id) => connues.has(id));
  return dites.length > 0 ? dites : [...new Set(lignes.map((l) => l.missionId))];
}
