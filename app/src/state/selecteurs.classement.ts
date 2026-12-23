import { ecrituresRattachees, estRattachee } from '../domain/calculs/banque.regroupements';
import { joursEntre } from '../domain/dates';
import {
  AVANCE_ECHEANCE_JOURS, type EcritureRapprochable, FENETRE_JOURS, type MouvementBancaire, candidatsPour
} from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { cleDeLibelle } from '../domain/calculs/banque.regles';
import { type Demande, demandePour } from '../domain/calculs/banque.question';
import type { PeriodeUrssaf } from '../domain/calculs/declarations';
import { type DateISO, type Euros, euros } from '../domain/types';
import { exercicesPossibles, partsDuVirement } from '../domain/calculs/banque.virement';
import { type ReconnueAuReleve, recurrenteDuDebit } from '../domain/calculs/depenses.prevues';
import { type EcheanceAttendue, echeancesAttendues } from './selecteurs.attendus';
import { dettesDuLibelle, echeanceAutreMontant } from './selecteurs.regroupements';
import { TAUX_TVA_NORMAL } from '../domain/bareme/tva';
import type { Faits, Recette } from './schema';
import { dateDuJour, tvaDueNonPortee } from './selecteurs';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { montantDeclaration, periodesARegler } from './selecteurs.obligations';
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
  /** Un crédit qui règle une facture pas encore encaissée ; `null` : aucune, ou plusieurs. */
  readonly facture: EcritureRapprochable | null;
  /** Toutes les factures de ce montant : deux clients doivent parfois la même somme. */
  readonly factures: readonly EcritureRapprochable[];
  /** Le débit URSSAF d'une période que FREEL croit encore à déclarer. */
  readonly periodeUrssaf: PeriodeUrssaf | null;
  readonly demande: Demande;
  /** La dépense qui revient dont ce débit est une fois : « Ta RC Pro, 44 € au lieu de 42 € ? ». */
  readonly recurrente: ReconnueAuReleve | null;
  /** L'échéance qu'un prélèvement public règle à un autre montant, ou que FREEL calculait seulement. */
  readonly autreMontant: EcheanceAttendue | null;
  /** La facture enregistrée sans TVA dont le client a viré le TTC. */
  readonly tvaAbsente: Recette | null;
  /** « 3 000 € pour toi, 150 € pour l'impôt ? » : ce que tu te verses d'habitude, et une échéance d'impôt. */
  readonly partage: PartageDuVirement | null;
}

export interface PartageDuVirement {
  readonly pourToi: Euros;
  readonly impot: Euros;
  readonly exercice: number;
  readonly le: DateISO;
}

/** Un achat noté à la date de la facture se paie souvent des semaines après. */
const FENETRE_ACHAT_EN_ATTENTE = 45;

/**
 * Un virement à toi qui vaut ce que tu te verses d'habitude, plus une échéance
 * d'impôt à un mois : les deux montants tombent juste au centime, et ni l'un ni
 * l'autre n'est inventé. Sinon, rien : « combien pour l'impôt ? » se demande.
 */
export function partageDuVirement(
  m: MouvementBancaire, faits: Faits, attendues: readonly EcheanceAttendue[]
): PartageDuVirement | null {
  /* Le même bénéficiaire, encore en attente, dit aussi l'habitude : au premier
     relevé importé rien n'est classé, et c'est là que la part d'impôt se cherchait.
     Les plus proches de la ligne : en janvier, l'habitude n'est pas celle de décembre. */
  const cle = cleDeLibelle(m.libelle);
  const habituels = new Set(faits.mouvementsBancaires.filter((x) => x.id !== m.id
    && (x.sansContrepartie === 'remuneration' || (x.montant < 0 && cle !== null && estATraiter(x) && cleDeLibelle(x.libelle) === cle)))
    .map((x) => ({ x, ecart: Math.abs(joursEntre(m.date, x.date)) })).sort((a, b) => a.ecart - b.ecart).slice(0, 6)
    .map(({ x }) => Math.round((x.sansContrepartie === 'remuneration' ? partsDuVirement(x).pourToi : -x.montant) * 100)));
  const vire = Math.round(-m.montant * 100);
  const annees: readonly number[] = exercicesPossibles(m.date);
  const e = attendues.find((x) => x.dette === 'impot' && x.date !== null && x.montant > 0 && annees.includes(x.exercice)
    && Math.abs(joursEntre(m.date, x.date)) <= AVANCE_ECHEANCE_JOURS && habituels.has(vire - Math.round(x.montant * 100)));
  return e === undefined || e.date === null ? null
    : { pourToi: euros(Math.round((-m.montant - e.montant) * 100) / 100), impot: e.montant, exercice: e.exercice, le: e.date };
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
    dejaRapprochee: estRattachee(faits, r.id)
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
export function periodeUrssafDuDebit(faits: Faits, date: DateISO, montant: number | null = null): PeriodeUrssaf | null {
  // Au montant d'abord (lot 89) : payé avec quarante-cinq jours de retard, le T3
  // sortait de la fenêtre et la ligne ne proposait plus rien.
  return (montant === null ? null : periodeAuMontant(faits, date, montant)) ?? periodesARegler(faits, date).find((p) => Math.abs(joursEntre(p.limite, date)) <= FENETRE_JOURS) ?? null;
}

/** La période à régler dont les cotisations calculées valent ce montant ; `null` s'il n'y en a pas. */
export function periodeAuMontant(faits: Faits, date: DateISO, montant: number): PeriodeUrssaf | null {
  return periodesARegler(faits, date).find((p) => {
    const du = montantDeclaration(faits, p.mois);
    return du.statut !== 'refuse' && Math.abs(du.valeur - montant) < ECART_DE_CALCUL;
  }) ?? null;
}

/** L'arrondi de l'Urssaf, cotisation par cotisation, ne tombe pas toujours au centime du nôtre. */
const ECART_DE_CALCUL = 2;

/**
 * La facture que ce virement règle avec 20 % de plus que son montant, quand elle
 * doit la TVA et ne la porte pas. 1 200 € reçus pour 1 000 € notés : le relevé
 * prouve la TVA que l'ancienne version avait perdue, et FREEL demandait « D'où
 * vient cet argent ? ».
 */
export function lecteurDeTvaAbsente(faits: Faits): (m: MouvementBancaire) => Recette | null {
  const rattachees = ecrituresRattachees(faits);
  const sansTva = faits.recettes.filter((r) => !rattachees.has(r.id) && r.tvaCollectee == null).filter(tvaDueNonPortee(faits));
  return (m) => (m.montant <= 0 ? null : sansTva.find((r) => Math.abs(r.montant * (1 + TAUX_TVA_NORMAL.taux) - m.montant) < 0.02
    && (r.encaisseeLe !== null ? Math.abs(joursEntre(r.encaisseeLe, m.date)) <= FENETRE_ACHAT_EN_ATTENTE : (r.emiseLe ?? '') <= m.date)) ?? null);
}

/** Prépare les lectures communes une fois : un relevé compte des centaines de lignes. */
export function lecteurDeLignes(
  faits: Faits, maintenant: Date = new Date(),
  /** Ce qu'une autre ligne règle déjà (`rangements`) : la proposer encore ferait payer deux fois la même facture. */
  prises: ReadonlySet<string> = new Set()
): (m: MouvementBancaire) => LigneATrancher {
  const ecritures = ecrituresRapprochables(faits).filter((e) => !prises.has(e.id));
  const factures = attendues(faits, maintenant).filter((e) => !prises.has(e.id));
  const categories = new Map(faits.depenses.map((d) => [d.id, d.categorie ?? null]));
  // Le calcul des obligations ne se fait que si une ligne le demande.
  let lues: readonly EcheanceAttendue[] | null = null;
  const attenduesDe = (): readonly EcheanceAttendue[] => (lues ??= echeancesAttendues(faits, maintenant).filter((e) => !prises.has(e.id)));
  const tvaAbsenteDe = lecteurDeTvaAbsente(faits);
  const enAttente = ecritures.filter((e) => e.nature === 'depense' && !e.dejaRapprochee);
  return (mouvement) => {
    const proches = candidatsPour(mouvement, ecritures);
    /* Un achat noté à la date de sa facture, payé un mois plus tard : proposé
       seulement si rien d'autre ne convient. Ajoutés aux candidats ordinaires,
       les douze mois d'un même abonnement auraient fait douze réponses. */
    const candidats = proches.length > 0 || mouvement.montant >= 0 ? proches
      : candidatsPour(mouvement, enAttente, FENETRE_ACHAT_EN_ATTENTE);
    const demande = demandePour(mouvement, faits.mouvementsBancaires, categories, faits.regroupements);
    const debit = mouvement.montant < 0 && candidats.length === 0;
    const publique = debit && dettesDuLibelle(mouvement.libelle) !== null;
    const autreMontant = publique ? echeanceAutreMontant(mouvement, attenduesDe()) : null;
    const siennes = mouvement.montant > 0 && candidats.every((c) => c.nature === 'compte')
      ? candidatsPour(mouvement, factures, Number.POSITIVE_INFINITY) : [];
    return {
      mouvement, candidats, demande, factures: siennes, recurrente: debit && !publique ? recurrenteDuDebit(mouvement, faits.depensesRecurrentes, faits.depenses) : null,
      // Une période URSSAF pas encore déclarée a sa propre question, qui laisse choisir la période.
      autreMontant: autreMontant !== null && autreMontant.dette === 'urssaf' && autreMontant.estimee ? null : autreMontant,
      partage: debit && demande.question === 'perso' ? partageDuVirement(mouvement, faits, attenduesDe()) : null,
      facture: siennes.length === 1 ? siennes[0] ?? null : null,
      tvaAbsente: candidats.length === 0 && siennes.length === 0 ? tvaAbsenteDe(mouvement) : null,
      periodeUrssaf: demande.question === 'urssaf' && candidats.length === 0
        ? periodeUrssafDuDebit(faits, mouvement.date, -mouvement.montant) : null
    };
  };
}
