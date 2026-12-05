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

import {
  type EtatRapprochement, type RegimeTva,
  type ResumeDepenses, type TvaDepense,
  rapprochementEffectif, resumerDepenses, tvaDeDepense
} from '../domain/calculs/depenses';
import {
  type EcritureRapprochable, candidatsPour, resumerRapprochement
} from '../domain/calculs/banque';
import type { MouvementBancaire, ResumeRapprochement } from '../domain/calculs/banque';
import { compteDeDepense, comptesDesRapprochements } from '../domain/calculs/comptes';
import { LIBELLE_NATURE_MOUVEMENT } from '../domain/calculs/mouvementsCompte';
import { type Periode, dansLaPeriode, periodeCourante } from '../domain/calculs/periode';
import { soldeEstSuivi } from './selecteurs';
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
  /** Dépenses dont la date de paiement manque : ni exercice, ni régime. */
  readonly sansDate: number;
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
  const comptesRapproches = comptesDesRapprochements(faits.mouvementsBancaires);
  // Le compte se filtre ICI, sur la sortie : les rapprochements et les candidats
  // restent calculés sur tout le relevé (voir `selecteurs.achats.compte`).
  const dansLeCompte = (d: Depense): boolean =>
    retientCompte(filtreCompte, compteDeDepense(d.id, d.compteId, comptesRapproches));
  const retenues = faits.depenses.filter((d) => dansLaPeriode(d.payeeLe, periode) && dansLeCompte(d));

  // Un mouvement qui pointe vers la dépense la rapproche, quel que soit l'état
  // stocké sur la dépense : le rapprochement fait depuis le relevé ne touche
  // que le mouvement, et le registre afficherait « en attente » une dépense
  // que le relevé dit rapprochée.
  const reliees = new Set(
    faits.mouvementsBancaires.map((m) => m.rapprocheAvec).filter((id): id is string => id !== null)
  );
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
    sansDate: faits.depenses.filter((d) => d.payeeLe === null && dansLeCompte(d)).length
  };
}

/**
 * Les écritures qu'un mouvement bancaire peut venir confirmer.
 *
 * Dépenses et recettes ensemble, avec leur sens : c'est le domaine qui
 * décidera qu'un débit ne peut correspondre qu'à une dépense. Les rassembler
 * ici évite que l'écran ait à connaître cette règle.
 */
export function ecrituresRapprochables(faits: Faits): readonly EcritureRapprochable[] {
  const rattachees = new Set(
    faits.mouvementsBancaires
      .map((m) => m.rapprocheAvec)
      .filter((id): id is string => id !== null)
  );

  const depenses = faits.depenses.map((d) => ({
    id: d.id,
    libelle: d.libelle || d.fournisseur,
    montant: d.montantTtc,
    date: d.payeeLe,
    nature: 'depense' as const,
    dejaRapprochee: rattachees.has(d.id)
  }));

  // Une annulation n'est pas encaissée deux fois : elle ne se rapproche pas.
  const recettes = faits.recettes
    .filter((r) => r.encaisseeLe !== null && r.annuleEcriture == null)
    .map((r) => ({
      id: r.id,
      libelle: r.libelle || r.clientNom,
      montant: r.montant,
      date: r.encaisseeLe,
      nature: 'recette' as const,
      dejaRapprochee: rattachees.has(r.id)
    }));

  // Les saisies du compte : une ligne de relevé qui les retrouve s'y rattache au
  // lieu d'être classée « sans contrepartie » et comptée une seconde fois.
  const compte = faits.mouvementsDuCompte.map((m) => ({
    id: m.id,
    libelle: m.libelle || LIBELLE_NATURE_MOUVEMENT[m.nature],
    montant: m.montant,
    date: m.date,
    nature: 'compte' as const,
    dejaRapprochee: rattachees.has(m.id)
  }));

  return [...depenses, ...recettes, ...compte];
}

function comparerParDate(a: Depense, b: Depense): number {
  if (a.payeeLe === null) return b.payeeLe === null ? 0 : -1;
  if (b.payeeLe === null) return 1;
  return b.payeeLe.localeCompare(a.payeeLe);
}

