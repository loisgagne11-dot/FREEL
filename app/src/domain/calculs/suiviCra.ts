import type { DateISO, Mois } from '../types';

/**
 * À qui un compte rendu s'adresse : le client facturé — le contrat, la
 * facture — et le client final, chez qui l'on travaille.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI LES DEUX NOMS, ET PLUS LE SEUL CLIENT FINAL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le nom du client final servait seul de clé. Quatre jours chez Studio Exemple
 * par une agence, deux autres par une seconde : un document de six jours, à
 * faire signer par quelqu'un qui n'en a commandé que quatre. Et l'agence, qui
 * demande ses clients réunis, n'avait pas de document du tout.
 *
 *   · `destinataire` vide : tous les clients finaux de ce client facturé ;
 *   · les deux noms égaux : en direct, sans intermédiaire ;
 *   · les deux vides : tout le mois, un récapitulatif qui ne s'envoie pas.
 */
export interface DestinataireCra {
  readonly clientFacture: string;
  /** Le client final ; chaîne vide pour tous ceux de ce client facturé. */
  readonly destinataire: string;
}

/** Le récapitulatif du mois : pour soi, jamais pour un client. */
export const TOUT_LE_MOIS: DestinataireCra = { clientFacture: '', destinataire: '' };

export const memeDestinataire = (a: DestinataireCra, b: DestinataireCra): boolean =>
  a.clientFacture === b.clientFacture && a.destinataire === b.destinataire;

/** Qui reçoit un compte rendu chaque mois, quand l'utilisateur l'a dit. */
export interface EnvoiCra extends DestinataireCra {
  readonly chaqueMois: boolean;
}

/**
 * Ce destinataire attend-il un compte rendu chaque mois ?
 *
 * Sans choix enregistré : un par client final, aucun document réuni — ce que
 * l'application faisait avant de poser la question. Réclamer d'office les deux
 * ferait envoyer à l'agence un document qu'elle n'a pas demandé.
 */
export const recoitChaqueMois = (envois: readonly EnvoiCra[], d: DestinataireCra): boolean =>
  envois.find((e) => memeDestinataire(e, d))?.chaqueMois ?? d.destinataire !== '';

/**
 * Le suivi d'un compte rendu d'activité : trois dates, jamais un statut.
 *
 * Un statut stocké (`'envoye' | 'valide' | 'archive'`) serait un fait dérivé
 * persisté (invariant 2) : il dirait « validé » sans dire QUAND, et une
 * correction de date n'aurait aucun moyen de le redescendre. Les trois dates
 * sont les faits ; le statut se lit ici, au même endroit pour tous les écrans.
 *
 * La clé est le mois et le destinataire (`DestinataireCra`), comme `NoteCra`.
 */
export interface SuiviCra extends DestinataireCra {
  readonly mois: Mois;
  readonly envoyeLe: DateISO | null;
  readonly valideLe: DateISO | null;
  readonly archiveLe: DateISO | null;
}

export type StatutCra = 'a_envoyer' | 'envoye' | 'valide' | 'archive';

/**
 * Le statut se lit de la dernière étape DATÉE, pas de la première manquante.
 *
 * Contre-exemple : un CRA marqué « validé » sans date d'envoi (le client l'a
 * validé par un autre canal, ou la saisie a été rattrapée après coup) ne doit
 * pas retomber à « à envoyer » — ce serait inviter à renvoyer un document déjà
 * signé.
 */
export function statutCra(suivi: SuiviCra | undefined): StatutCra {
  if (suivi === undefined) return 'a_envoyer';
  if (suivi.archiveLe !== null) return 'archive';
  if (suivi.valideLe !== null) return 'valide';
  if (suivi.envoyeLe !== null) return 'envoye';
  return 'a_envoyer';
}

export const LIBELLE_STATUT_CRA: Readonly<Record<StatutCra, string>> = {
  a_envoyer: 'À envoyer',
  envoye: 'Envoyé',
  valide: 'Validé',
  archive: 'Archivé'
};

export function suiviDe(
  suivis: readonly SuiviCra[], mois: Mois, destinataire: DestinataireCra
): SuiviCra | undefined {
  return suivis.find((s) => s.mois === mois && memeDestinataire(s, destinataire));
}
