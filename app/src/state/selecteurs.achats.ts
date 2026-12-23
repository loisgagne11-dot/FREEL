/**
 * Sélecteurs de l'écran Achats.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN MODULE À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Troisième application de la même règle, après `selecteurs.activite` et
 * `selecteurs.facture` : un sélecteur qui ne sert qu'à un écran DIFFÉRÉ n'a
 * rien à faire dans `selecteurs.ts`.
 *
 * Le Pilote y puise `etatPilote`, et le Pilote est au premier rendu :
 * l'empaqueteur emporte donc le fichier ENTIER dans le lot initial. Le régime
 * de TVA par période, le calcul de TVA perdue faute de pièce et les candidats
 * au rapprochement étaient téléchargés avant le premier pixel, pour un écran
 * que l'utilisateur n'ouvre peut-être jamais.
 *
 * La règle se vérifie mécaniquement : si le budget d'entrée dépasse, chercher
 * d'abord ce qu'un import partagé a tiré dedans. Relever le plafond le
 * masquerait, et un budget qu'on relève à chaque dépassement ne mesure plus
 * rien.
 */

import { ecrituresRattachees } from '../domain/calculs/banque.regroupements';
import {
  type EtatRapprochement, type RegimeTva,
  type ResumeDepenses, type TvaDepense,
  rapprochementEffectif, resumerDepenses, tvaDeDepense
} from '../domain/calculs/depenses';
import {
  type EcritureRapprochable, candidatsPour, echeanceDuDebit, resumerRapprochement
} from '../domain/calculs/banque';
import type { MouvementBancaire, ResumeRapprochement } from '../domain/calculs/banque';
import { compteDeDepense, comptesDesRapprochements } from '../domain/calculs/comptes';
import { type Periode, dansLaPeriode, periodeCourante } from '../domain/calculs/periode';
import { soldeEstSuivi } from './selecteurs';
import { ecrituresRapprochables } from './selecteurs.rapprochement';
import { type FiltreCompte, TOUS_LES_COMPTES, retientCompte } from './selecteurs.achats.compte';
import type { Depense, Faits } from './schema';

/* `regimeTvaAu` vit dans `selecteurs` : la provision de TVA en a besoin, et
   ce module importe déjà celui-là. Réexporté pour ses lecteurs d'ici. */
export { regimeTvaAu } from './selecteurs';

// Le contexte d'une dépense vit avec le dossier de TVA, que lisent aussi les
// obligations : voir `selecteurs.dossierTva`.
export { contexteDepense } from './selecteurs.dossierTva';
import { contexteDepense } from './selecteurs.dossierTva';

/** Une dépense accompagnée de ce que le domaine en dit. */
export interface LigneDepense {
  readonly depense: Depense;
  readonly tva: TvaDepense;
  readonly rapprochement: EtatRapprochement;
  readonly regimeTva: RegimeTva;
  /** Le compte de la dépense (schéma 32) : celui de l'opération qui la porte, sinon le sien. */
  readonly compteId: string | null;
}

export interface EtatAchats {
  readonly lignes: readonly LigneDepense[];
  readonly resume: ResumeDepenses;
  readonly banqueReliee: boolean;
  readonly resumeBanque: ResumeRapprochement;
  readonly mouvements: readonly MouvementBancaire[];
  /** Candidats par mouvement, calculés une fois pour l'écran. */
  readonly candidats: ReadonlyMap<string, readonly EcritureRapprochable[]>;
  /** L'échéance de même montant, par débit non rapproché — classé ou non : voir `echeanceDuDebit`. */
  readonly echeancesEnFace: ReadonlyMap<string, EcritureRapprochable>;
  /** Dépenses dont la date de paiement manque : ni exercice, ni régime. Toutes périodes. */
  readonly sansDateDePaiement: readonly LigneDepense[];
  /**
   * Une dépense par son identifiant, PÉRIODE IGNORÉE : le panneau de détail
   * doit pouvoir ouvrir une dépense sans date ou d'un autre mois — celle qu'on
   * vient de créer — que le registre, filtré, ne montre pas.
   */
  readonly trouver: (id: string) => LigneDepense | null;
  /** La période observée — l'écran l'affiche, il ne la redécoupe pas. */
  readonly periode: Periode;
}

/**
 * L'état de l'écran Achats.
 *
 * Les dépenses sont rendues de la plus récente à la plus ancienne, celles sans
 * date en tête : une dépense non datée est le premier problème à traiter, pas
 * une ligne à reléguer en bas de liste.
 */
export function etatAchats(
  faits: Faits,
  maintenant: Date = new Date(),
  periode: Periode = periodeCourante('tout', maintenant),
  filtreCompte: FiltreCompte = TOUS_LES_COMPTES
): EtatAchats {
  const contexte = contexteDepense(faits, maintenant);
  const ecritures = ecrituresRapprochables(faits);

  // Le filtre s'applique AVANT le résumé : des totaux calculés sur toutes les
  // dépenses sous un en-tête « T3 2026 » diraient autre chose que la liste
  // affichée juste en dessous.
  const comptesRapproches = comptesDesRapprochements(faits.mouvementsBancaires, faits.regroupements);
  // Le compte se filtre ICI, sur la sortie : les rapprochements et les candidats
  // restent calculés sur tout le relevé (voir `selecteurs.achats.compte`).
  const dansLeCompte = (d: Depense): boolean =>
    retientCompte(filtreCompte, compteDeDepense(d.id, d.compteId, comptesRapproches));
  const retenues = faits.depenses.filter((d) => dansLaPeriode(d.payeeLe, periode) && dansLeCompte(d));

  // Un mouvement qui pointe vers la dépense la rapproche, quel que soit l'état
  // stocké sur la dépense : le rapprochement fait depuis le relevé ne touche
  // que le mouvement, et le registre afficherait « en attente » une dépense
  // que le relevé dit rapprochée.
  const reliees = ecrituresRattachees(faits);
  const ligneDe = (depense: Depense): LigneDepense => {
    const c = contexte(depense);
    const effectif = rapprochementEffectif(depense, c);
    return {
      depense,
      tva: tvaDeDepense(depense, c),
      rapprochement: effectif === 'en_attente' && reliees.has(depense.id) ? 'rapproche' : effectif,
      regimeTva: c.regimeTva,
      compteId: compteDeDepense(depense.id, depense.compteId, comptesRapproches)
    };
  };

  const lignes = [...retenues].sort(comparerParDate).map(ligneDe);

  return {
    periode,
    lignes,
    trouver: (id) => {
      const d = faits.depenses.find((x) => x.id === id);
      return d === undefined ? null : ligneDe(d);
    },
    resume: resumerDepenses(retenues, contexte),
    banqueReliee: soldeEstSuivi(faits),
    resumeBanque: resumerRapprochement(
      faits.mouvementsBancaires.filter((m) => retientCompte(filtreCompte, m.compteId)), ecritures
    ),
    // Du plus récent au plus ancien : `faits.mouvementsBancaires` suit l'ordre d'import, et un
    // relevé importé en deux fois montrait mai sous juin. `sort` est stable : à date égale, l'ordre
    // d'import (celui du relevé de la banque) reste.
    mouvements: faits.mouvementsBancaires.filter((m) => retientCompte(filtreCompte, m.compteId)).sort((x, y) => y.date.localeCompare(x.date)),
    candidats: new Map(
      faits.mouvementsBancaires.map((m) => [m.id, candidatsPour(m, ecritures)])
    ),
    echeancesEnFace: new Map(faits.mouvementsBancaires.flatMap((m) => {
      const e = echeanceDuDebit(m, ecritures);
      return e === null ? [] : [[m.id, e] as const];
    })),
    sansDateDePaiement: faits.depenses.filter((d) => d.payeeLe === null && dansLeCompte(d)).map(ligneDe)
  };
}

function comparerParDate(a: Depense, b: Depense): number {
  if (a.payeeLe === null) return b.payeeLe === null ? 0 : -1;
  if (b.payeeLe === null) return 1;
  return b.payeeLe.localeCompare(a.payeeLe);
}

