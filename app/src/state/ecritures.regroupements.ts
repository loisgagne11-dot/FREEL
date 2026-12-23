import type { MouvementBancaire } from '../domain/calculs/banque';
import { type Regroupement, ecrituresRattachees, resteSurLAutreCompte } from '../domain/calculs/banque.regroupements';
import { dateDeLEtape } from '../domain/calculs/obligations';
import { type DateISO, type Euros, dateISO, euros } from '../domain/types';
import { rapprocher } from './ecritures.achats';
import { avecAppelUrssaf } from './ecritures.echeances';
import { RESTE_REPRIS, dissoudre, resteReprisApres } from './liensDuReleve';
import { encaisserRecette } from './ecritures.recettes';
import type { Faits } from './schema';
import { dateDuJour } from './selecteurs';
import { obligationPrevue } from './selecteurs.attendus';
import { periodesARegler } from './selecteurs.obligations';
import { recuDe } from './selecteurs.rapprochement';
import { ecrireFaits, useFaits } from './store';

/** Les écritures des regroupements (lot 111) : plusieurs lignes, plusieurs écritures, une réponse. */

const faitsCourants = (): Faits => useFaits.getState().faits;
const cents = (x: number): number => Math.round(x * 100);
const eur = (c: number): string => `${(Math.abs(c) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`;

/** Une écriture à régler, et ce qui a été prélevé quand il diffère de ce qui était annoncé. */
export interface ARegler { readonly id: string; readonly montant?: Euros | undefined }

/**
 * Une échéance que FREEL calculait, devenue un fait parce qu'un prélèvement
 * l'a réglée. Le montant écrit est celui du prélèvement : l'estimation n'a plus
 * lieu d'être. Rend le dossier et l'échéance, ou le motif du refus.
 */
function materialiser(faits: Faits, id: string, montant: Euros): { readonly faits: Faits; readonly id: string } | { readonly motif: string } {
  const o = obligationPrevue(faits, id);
  if (o === null || o.paiement === undefined) return { motif: 'Cette échéance n’est plus attendue.' };
  if (!(montant > 0)) return { motif: `Dis combien ${o.libelle} a été prélevé.` };
  if (o.nature === 'urssaf') {
    const periode = periodesARegler(faits, dateDuJour()).find((p) => p.id === o.periode);
    if (periode === undefined) return { motif: 'Cette période n’est pas encore close : elle ne se paie pas encore.' };
    const r = avecAppelUrssaf(faits, periode, null, montant);
    return r.appel === null ? { motif: 'Cette période porte déjà un appel.' } : { faits: r.faits, id: r.appel };
  }
  const le = dateDeLEtape(o.paiement);
  const nouvelle = `ech-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    faits: {
      ...faits,
      echeances: [...faits.echeances, {
        id: nouvelle, nature: o.nature === 'tva' || o.nature === 'cfe' ? o.nature : 'impot', montant, echeanceLe: le,
        payeeLe: null, montantPaye: null,
        ...(o.nature === 'tva' ? { obligation: o.id } : {}),
        // Le solde de l'an passé ne règle pas l'année de sa date : voir `Echeance.exercice`.
        ...(o.nature === 'impot' ? { exercice: Number(o.periode.slice(0, 4)) } : {})
      }]
    },
    id: nouvelle
  };
}

/** Un débit règle une échéance, saisie ou seulement prévue, au montant prélevé. Une seule écriture. */
export function reglerEcheance(mouvementId: string, echeanceId: string): string | null {
  const r = echeanceReglee(faitsCourants(), mouvementId, echeanceId);
  if ('motif' in r) return r.motif;
  ecrireFaits(r.faits);
  return null;
}

type Issue = { readonly faits: Faits } | { readonly motif: string };

/** La même chose sans l'écrire. */
export function echeanceReglee(actuel: Faits, mouvementId: string, echeanceId: string): Issue {
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined) return { motif: 'Cette ligne n’est plus au relevé.' };
  const e = actuel.echeances.some((x) => x.id === echeanceId)
    ? { faits: actuel, id: echeanceId } : materialiser(actuel, echeanceId, euros(-m.montant));
  return 'motif' in e ? e : rapprocher(e.faits, mouvementId, e.id);
}

const NEUVE = { sansContrepartie: null, impot: null, ignoree: false, classement: null } as const;

/** Payée au plus tôt le jour où l'argent est là, et jamais demain : un prélèvement à venir n'est pas un paiement. */
function jourDuPaiement(echeanceLe: DateISO, lignes: readonly MouvementBancaire[], nature: Regroupement['nature']): DateISO {
  const dernier = lignes.reduce((d, m) => (m.date > d ? m.date : d), '');
  const jour = nature === 'direct' ? dernier : echeanceLe > dernier ? echeanceLe : dernier;
  const aujourdhui = dateDuJour();
  return dateISO(jour > aujourdhui ? aujourdhui : jour);
}

/**
 * Relie des lignes et des écritures, en une seule écriture. Rend le motif du
 * refus, ou `null`.
 *
 *  · `direct` : les deux sommes sont égales au centime, sinon rien ne s'écrit ;
 *  · `autre_compte` : les prélèvements tiennent dans les virements et ce qui
 *    restait là-bas. Il en manque : l'application ne peut pas dire payé ce que
 *    l'autre compte n'avait pas.
 *
 * Les échéances impayées sont payées par ce geste. Une facture, non :
 * `encaisserEtRelier` passe d'abord par le livre des recettes.
 */
export function regrouper(nature: Regroupement['nature'], lignesIds: readonly string[], aRegler: readonly ARegler[]): string | null {
  const r = regroupee(faitsCourants(), nature, lignesIds, aRegler);
  if ('motif' in r) return r.motif;
  ecrireFaits(r.faits);
  return null;
}

/** La même chose sans l'écrire. */
export function regroupee(
  courants: Faits, nature: Regroupement['nature'], lignesIds: readonly string[], aRegler: readonly ARegler[]
): Issue {
  let faits = courants;
  const lignes = faits.mouvementsBancaires.filter((m) => lignesIds.includes(m.id));
  if (lignes.length !== lignesIds.length) return { motif: 'Une de ces lignes n’est plus au relevé.' };
  if (lignes.length === 0 && aRegler.length === 0) return { motif: 'Coche au moins une ligne.' };
  const pris = ecrituresRattachees(faits);
  const ecritures: string[] = [];
  const payees: string[] = [];
  let total = 0;

  for (const { id: demande, montant } of aRegler) {
    if (pris.has(demande)) return { motif: 'Une de ces écritures est déjà rapprochée.' };
    let id = demande;
    if (![...faits.echeances, ...faits.depenses, ...faits.recettes, ...faits.mouvementsDuCompte].some((x) => x.id === id)) {
      const m = materialiser(faits, id, montant ?? euros(0));
      if ('motif' in m) return m;
      ({ faits, id } = m);
    }
    const e = faits.echeances.find((x) => x.id === id);
    if (e !== undefined) {
      const preleve = montant ?? e.montantPaye ?? e.montant;
      total += cents(preleve);
      if (e.payeeLe === null) {
        const payeeLe = jourDuPaiement(e.echeanceLe, lignes, nature);
        payees.push(id);
        faits = {
          ...faits,
          echeances: faits.echeances.map((x) => (x.id === id ? { ...x, payeeLe, montantPaye: cents(preleve) === cents(x.montant) ? null : preleve } : x))
        };
      }
    } else {
      const d = faits.depenses.find((x) => x.id === id);
      const r = faits.recettes.find((x) => x.id === id);
      total += d !== undefined ? cents(d.montantTtc) : r !== undefined ? -cents(recuDe(r))
        : -cents(faits.mouvementsDuCompte.find((x) => x.id === id)?.montant ?? 0);
    }
    ecritures.push(id);
  }

  const sorti = lignes.reduce((s, m) => s - cents(m.montant), 0);
  if (nature === 'direct' && sorti !== total) return { motif: `Il y a ${eur(sorti - total)} d’écart entre les lignes et ce qu’elles règlent.` };
  if (nature === 'autre_compte') {
    if (lignes.some((m) => m.montant >= 0)) return { motif: 'Une rentrée d’argent n’est pas un virement vers ton autre compte.' };
    const disponible = sorti + cents(resteSurLAutreCompte(courants));
    if (total > disponible) return { motif: `Il manque ${eur(total - disponible)} : les prélèvements dépassent ce que tu as viré.` };
  }

  const id = `rgp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const membres = new Set(lignesIds);
  return {
    faits: {
      ...faits,
      regroupements: [...faits.regroupements, { id, nature, ecritures, payees }],
      mouvementsBancaires: faits.mouvementsBancaires.map((m) => (membres.has(m.id) ? { ...m, ...NEUVE, rapprocheAvec: id } : m))
    }
  };
}

/**
 * « Oui, les deux » : un virement règle plusieurs factures. Chacune passe par le
 * livre des recettes, à la date du virement ; la première refusée arrête tout ce
 * qui suit, et la ligne reste à traiter.
 */
export function encaisserEtRelier(mouvementId: string, recettes: readonly string[]): string | null {
  const m = faitsCourants().mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined) return 'Cette ligne n’est plus au relevé.';
  // AVANT d'encaisser : le livre des recettes ne s'efface pas, et une somme
  // fausse découverte après aurait laissé deux factures encaissées à tort.
  const total = faitsCourants().recettes.filter((r) => recettes.includes(r.id)).reduce((s, r) => s + cents(recuDe(r)), 0);
  if (total !== cents(m.montant)) return `Il y a ${eur(cents(m.montant) - total)} d’écart entre le virement et ces factures.`;
  for (const id of recettes) {
    if (faitsCourants().recettes.find((r) => r.id === id)?.encaisseeLe !== null) continue;
    const motif = encaisserRecette(id, m.date, 'virement');
    if (motif !== null) return motif;
  }
  return regrouper('direct', [mouvementId], recettes.map((id) => ({ id })));
}

/**
 * Défait un regroupement qui n'a plus de ligne à toucher : une échéance payée
 * avec ce qui restait sur l'autre compte n'en a aucune, et rien d'autre ne la
 * reprendrait.
 */
export function defaireRegroupement(id: string): string | null {
  const actuel = faitsCourants();
  if (resteReprisApres(actuel, id)) return RESTE_REPRIS;
  ecrireFaits(dissoudre(actuel, id, true));
  return null;
}
