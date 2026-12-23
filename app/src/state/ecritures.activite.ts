import type { DateISO, Mois } from '../domain/types';
import type { PeriodeBareme } from '../domain/bareme/urssaf';
import { validerAjout } from '../domain/bareme/urssaf.ajout';
import { FORMULE_PAR_DEFAUT } from '../domain/calculs/delaiPaiement';
import { cleDuNom } from '../domain/calculs/lignesFacturation';
import type { Client, Faits, Mission } from './schema';
import { type DestinataireCra, type SuiviCra, memeDestinataire, recoitChaqueMois, suiviDe } from '../domain/calculs/suiviCra';
import { suivreLesNoms } from './destinatairesCra';
import { ecrireFaits, useFaits } from './store';
import { periodesUrssafEffectives } from './selecteurs';
import {
  type Application, type Changements, type Geste,
  aucunChangement, annulerChangements, appliquerPinceau
} from './pinceau';
import { garderLeConge, garderLeTravail } from './congesTravailles';

/**
 * Les écritures d'Activité (missions, planning, congés, notes de CRA) et du
 * barème saisi dans Réglages.
 *
 * Même motif que les autres `ecritures.*` : aucune n'est déclenchable depuis
 * le Pilote, et le code d'entrée frôlait son plafond au lot 2 (79,95 / 80 Ko)
 * avant même le compteur unique et les libellés qui restaient à faire. Même
 * état, même porte vers le disque (`ecrireFaits`) : pas de second magasin.
 */

const faitsCourants = (): Faits => useFaits.getState().faits;

/* ── Missions ─────────────────────────────────────────────────────────── */

/**
 * Le client d'une mission : celui du carnet, ou une fiche créée avec elle.
 *
 * La mission gardait le nom tapé et rien d'autre : un nouveau client n'entrait
 * ni au carnet ni dans la page Clients, sans un mot pour le dire (23/12). La
 * fiche naît donc dans la MÊME écriture que la mission.
 *
 * Reconnu à la casse près, et le nom du carnet l'emporte : les lecteurs
 * comparent le nom exact, « dupont » y perdrait le délai et le pays de
 * « Dupont ».
 *
 * `pays` se demande au formulaire et ne se devine pas : vide, il vaut
 * « français », et un client européen échapperait à la déclaration de services
 * — alors que, sans fiche, son pays inconnu y était signalé.
 */
function clientDeLaMission(
  clients: readonly Client[], nomSaisi: string, pays: string
): { readonly clients: readonly Client[]; readonly clientId: string | null; readonly clientNom: string } {
  const nom = nomSaisi.trim();
  if (nom === '') return { clients, clientId: null, clientNom: '' };
  const connu = clients.find((c) => cleDuNom(c.nom) === cleDuNom(nom));
  if (connu !== undefined) return { clients, clientId: connu.id, clientNom: connu.nom };
  const cree: Client = {
    id: `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    nom, adresse: '', siret: '', email: '', delaiPaiement: FORMULE_PAR_DEFAUT,
    pays: pays.trim().toUpperCase(), tvaIntracom: '', lieuParDefaut: null
  };
  return { clients: [...clients, cree], clientId: cree.id, clientNom: nom };
}

/** `paysDuNouveauClient` ne sert que si le client n'est pas au carnet. */
export function ajouterMission(saisie: Omit<Mission, 'id'>, paysDuNouveauClient = ''): string {
  const actuel = faitsCourants();
  const id = `mis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const { clients, ...client } = clientDeLaMission(actuel.clients, saisie.clientNom, paysDuNouveauClient);
  ecrireFaits({ ...actuel, clients, missions: [...actuel.missions, { ...saisie, ...client, id }] });
  return id;
}

export function modifierMission(
  id: string, modification: Partial<Omit<Mission, 'id'>>, paysDuNouveauClient = ''
): void {
  const actuel = faitsCourants();
  const { clients, ...client } = modification.clientNom === undefined
    ? { clients: actuel.clients }
    : clientDeLaMission(actuel.clients, modification.clientNom, paysDuNouveauClient);
  const missions = actuel.missions.map((m) => (m.id === id ? { ...m, ...modification, ...client } : m));
  ecrireFaits({ ...actuel, ...suivreLesNoms(actuel, missions), clients, missions });
}

/* ── Planning ─────────────────────────────────────────────────────────── */

/**
 * Pose un geste du planning — un clic, un glissé, un raccourci, ou ce que
 * l'éditeur d'une demi-journée enregistre — et rend ce qu'il a changé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SEULE ÉCRITURE PAR GESTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle remplace `poserAjustement`, que l'écran appelait une fois par mission
 * touchée, puis `poserPlageDeConges` pour le congé : trois écritures pour une
 * seule intention, chacune persistée et chacune vue comme une modification
 * par la synchronisation (lot 42). Un glissé sur deux semaines en aurait fait
 * trente — et « Annuler » n'aurait su lesquelles défaire ensemble. La règle
 * elle-même vit dans `state/pinceau`, pure.
 *
 * Rien n'a changé : on n'écrit pas. Persister pour rien ferait remonter une
 * version sur le compte, et un autre appareil croirait à une modification.
 */
export function poserAuPinceau(geste: Geste): Application {
  const application = appliquerPinceau(faitsCourants(), geste);
  if (!aucunChangement(application.changements)) ecrireFaits(application.faits);
  return application;
}

/**
 * Défait un geste, en une écriture : seules les journées qui portent encore
 * ce qu'il a posé sont rétablies (voir `annulerChangements`). Rend leur nombre,
 * pour que l'écran dise si quelque chose a pu être défait.
 */
export function annulerAuPinceau(changements: Changements): number {
  const { faits, rendus } = annulerChangements(faitsCourants(), changements);
  if (rendus > 0) ecrireFaits(faits);
  return rendus;
}

/* ── Notes de CRA ──────────────────────────────────────────────────────── */

/**
 * Écrit la phrase de tâches accomplies d'une semaine, sur un CRA. Une phrase
 * VIDE efface la note : une liste qui accumulerait des chaînes vides ferait
 * grossir le compte à chaque frappe corrigée.
 */
export function noterSemaineCra(semaine: DateISO, { clientFacture, destinataire }: DestinataireCra, texte: string): void {
  const actuel = faitsCourants();
  const propre = texte.trim();
  const autres = actuel.notesCra
    .filter((n) => !(n.semaine === semaine && memeDestinataire(n, { clientFacture, destinataire })));
  // Rien n'a changé : on n'écrit pas, pour ne pas faire croire à l'autre
  // appareil à une modification qui n'a pas eu lieu.
  const avant = actuel.notesCra
    .find((n) => n.semaine === semaine && memeDestinataire(n, { clientFacture, destinataire }));
  if ((avant?.texte ?? '') === propre) return;
  const notesCra = propre === ''
    ? autres
    : [...autres, { semaine, clientFacture, destinataire, texte: propre }]
      .sort((a, b) => a.semaine.localeCompare(b.semaine)
        || a.clientFacture.localeCompare(b.clientFacture, 'fr') || a.destinataire.localeCompare(b.destinataire, 'fr'));
  ecrireFaits({ ...actuel, notesCra });
}

/**
 * Date une étape du compte rendu d'un mois pour un destinataire — ou la
 * défait (`date` nulle). On enregistre une DATE, jamais un statut : voir
 * `calculs/suiviCra`.
 *
 * Un suivi dont les trois dates sont vides est retiré : une liste qui garderait
 * des lignes vides ferait croire qu'un document a été suivi.
 */
export function daterEtapeCra(
  mois: Mois, { clientFacture, destinataire }: DestinataireCra, etape: 'envoyeLe' | 'valideLe' | 'archiveLe', date: DateISO | null
): void {
  const actuel = faitsCourants();
  const avant = suiviDe(actuel.suiviCra, mois, { clientFacture, destinataire });
  if ((avant?.[etape] ?? null) === date) return;
  const suivi: SuiviCra = {
    mois, clientFacture, destinataire, envoyeLe: null, valideLe: null, archiveLe: null, ...avant, [etape]: date
  };
  const autres = actuel.suiviCra.filter((x) => !(x.mois === mois && memeDestinataire(x, suivi)));
  const vide = suivi.envoyeLe === null && suivi.valideLe === null && suivi.archiveLe === null;
  ecrireFaits({
    ...actuel,
    suiviCra: vide ? autres : [...autres, suivi]
      .sort((a, b) => a.mois.localeCompare(b.mois) || a.clientFacture.localeCompare(b.clientFacture, 'fr') || a.destinataire.localeCompare(b.destinataire, 'fr'))
  });
}

/** Dit si ce destinataire reçoit un compte rendu chaque mois. */
export function reglerEnvoiCra({ clientFacture, destinataire }: DestinataireCra, chaqueMois: boolean): void {
  const actuel = faitsCourants();
  const d = { clientFacture, destinataire };
  if (recoitChaqueMois(actuel.envoisCra, d) === chaqueMois) return;
  ecrireFaits({
    ...actuel,
    envoisCra: [...actuel.envoisCra.filter((e) => !memeDestinataire(e, d)), { ...d, chaqueMois }]
  });
}

/* ── Barème saisi ─────────────────────────────────────────────────────── */

/**
 * Ajoute une période de barème URSSAF. Rend le motif du refus, ou `null`. Le
 * contrôle vit dans le domaine (`validerAjout`) : un écran ne doit pas pouvoir
 * réécrire un barème passé, sous peine de faire diverger l'application des
 * déclarations déjà envoyées. Une saisie sur un début déjà ajouté le remplace.
 */
export function ajouterPeriodeUrssaf(periode: PeriodeBareme): string | null {
  const actuel = faitsCourants();
  // La table de la caisse, et non celle de la SSI : un affilié Cipav qui
  // corrige une période de sa caisse serait jugé sur des bornes qui ne sont
  // pas les siennes.
  const refus = validerAjout(periodesUrssafEffectives(actuel), periode);
  if (refus !== null) return refus;
  const ajoutees = [
    ...actuel.periodesUrssafAjoutees.filter((p) => p.du !== periode.du), periode
  ].sort((a, b) => a.du.localeCompare(b.du));
  ecrireFaits({ ...actuel, periodesUrssafAjoutees: ajoutees });
  return null;
}

export function retirerPeriodeUrssaf(du: Mois): void {
  const actuel = faitsCourants();
  ecrireFaits({
    ...actuel,
    periodesUrssafAjoutees: actuel.periodesUrssafAjoutees.filter((p) => p.du !== du)
  });
}

/* ── Congé posé et travaillé (décision 35) ────────────────────────────── */

/** Tranche un jour en conflit ; rend ce qu'« Annuler » défera. */
export function trancherCongeTravaille(date: DateISO, garder: 'travail' | 'conge'): Changements {
  const t = (garder === 'travail' ? garderLeTravail : garderLeConge)(faitsCourants(), date);
  if (!aucunChangement(t.changements)) ecrireFaits(t.faits);
  return t.changements;
}
