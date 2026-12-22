import { joursEntre } from '../domain/dates';
import {
  type EcritureRapprochable, FENETRE_JOURS, type MouvementBancaire, candidatsPour
} from '../domain/calculs/banque';
import { type Demande, demandePour } from '../domain/calculs/banque.question';
import {
  type PeriodeUrssaf, appelsDeLaPeriode, periodesADeclarer
} from '../domain/calculs/declarations';
import { moisDeclares } from '../domain/calculs/declarations.declarees';
import { type DateISO, moisDe } from '../domain/types';
import type { Faits } from './schema';
import { dateDuJour, recettesEncaissees } from './selecteurs';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { ecrituresRapprochables, recuDe } from './selecteurs.rapprochement';

/**
 * Ce que FREEL sait, et ce qu'il demande, d'une ligne du relevé en attente.
 *
 * Une seule réponse pour le Relevé et pour Achats (invariant 4) : l'un
 * proposait l'échéance URSSAF quand l'autre offrait « Créer la dépense » pour
 * le même débit, et un virement vers le compte personnel devenait un achat.
 */
export interface LigneATrancher {
  readonly mouvement: MouvementBancaire;
  /** Les écritures de même montant, la plus proche d'abord. */
  readonly candidats: readonly EcritureRapprochable[];
  /** Un crédit qui règle une facture pas encore encaissée. */
  readonly facture: EcritureRapprochable | null;
  /** Le débit URSSAF d'une période que FREEL croit encore à déclarer. */
  readonly periodeUrssaf: PeriodeUrssaf | null;
  readonly demande: Demande;
}

/**
 * Les factures attendues : un crédit les règle plusieurs semaines après leur
 * émission, la fenêtre de sept jours des écritures datées ne s'y applique pas.
 *
 * La liste unique des factures à encaisser : le filtre local écartait
 * l'écriture d'annulation mais gardait la facture qu'elle annule, si bien
 * qu'un virement du même montant proposait de l'encaisser.
 */
function attendues(faits: Faits, maintenant: Date): readonly EcritureRapprochable[] {
  return facturesAEncaisser(faits, dateDuJour(maintenant)).map(({ recette: r }) => ({
    id: r.id,
    libelle: r.numero ? `Facture ${r.numero} · ${r.clientNom}` : (r.libelle || r.clientNom),
    // TVA comprise : c'est ce que le client vire.
    montant: recuDe(r),
    date: r.emiseLe,
    nature: 'recette' as const,
    dejaRapprochee: faits.mouvementsBancaires.some((m) => m.rapprocheAvec === r.id)
  }));
}

/**
 * La période que ce débit URSSAF vient de régler, si elle attend encore d'être
 * déclarée ici : close, sans appel, et dont la date limite — celle du
 * prélèvement — tombe à sept jours du débit.
 *
 * Classée « sans contrepartie », la ligne sortait du solde pendant que
 * l'estimation de la période restait au dû : les mêmes cotisations, comptées
 * deux fois, et un versable trop bas de tout le prélèvement.
 */
export function periodeUrssafDuDebit(faits: Faits, date: DateISO): PeriodeUrssaf | null {
  const debut = faits.entreprise.debutActivite;
  return periodesADeclarer(
    recettesEncaissees(faits), faits.entreprise.urssafPeriodicite, moisDeclares(faits.periodesDeclarees), date,
    debut === null ? null : moisDe(debut)
  ).filter((p) => p.close && !p.declaree && appelsDeLaPeriode(p.id, faits.echeances).length === 0)
    .find((p) => Math.abs(joursEntre(p.limite, date)) <= FENETRE_JOURS) ?? null;
}

/** Prépare les lectures communes une fois : un relevé compte des centaines de lignes. */
export function lecteurDeLignes(faits: Faits, maintenant: Date = new Date()): (m: MouvementBancaire) => LigneATrancher {
  const ecritures = ecrituresRapprochables(faits);
  const factures = attendues(faits, maintenant);
  const categories = new Map(faits.depenses.map((d) => [d.id, d.categorie ?? null]));
  return (mouvement) => {
    const candidats = candidatsPour(mouvement, ecritures);
    const demande = demandePour(mouvement, faits.mouvementsBancaires, categories);
    return {
      mouvement, candidats, demande,
      facture: mouvement.montant > 0 && candidats.every((c) => c.nature === 'compte')
        ? candidatsPour(mouvement, factures, Number.POSITIVE_INFINITY)[0] ?? null : null,
      periodeUrssaf: demande.question === 'urssaf' && candidats.length === 0
        ? periodeUrssafDuDebit(faits, mouvement.date) : null
    };
  };
}
