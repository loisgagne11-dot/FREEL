/**
 * Les clients : ce que chacun pèse, ce qu'il doit, comment il paie.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TOUS LES CLIENTS, PAS SEULEMENT CEUX DU CARNET
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une facture recopiée ou reprise de l'ancienne version peut porter un nom
 * sans fiche. L'ancienne carte « Délai de paiement observé » le montrait ;
 * partir du seul carnet aurait fait disparaître ce client et l'argent qu'il
 * doit, au moment même où il lui manque une adresse.
 *
 * Une mission aussi : celles d'avant le lot 106 n'ont laissé qu'un nom, et
 * leur client restait introuvable jusqu'à sa première facture. Une mission
 * perdue ne fait pas un client.
 */

import { type DateISO, type Euros, type Ratio, euros, ratio } from '../domain/types';
import { joursEntre } from '../domain/dates';
import { TAUX_TVA_NORMAL } from '../domain/bareme/tva';
import { type DelaiClient, delaisParClient } from '../domain/calculs/activite';
import { estDansLUe } from '../domain/calculs/des';
import { type FactureSuivie, encoursDe, estAEncaisser, montantsDeLaFacture } from '../domain/calculs/facturier';
import { partsDe } from '../domain/calculs/tvaEnDedans';
import type { Client, Faits, Mission, Recette } from './schema';
import { caEncaisseAnnee, dateDuJour, tvaDueNonPortee } from './selecteurs';
import { suivreAu } from './selecteurs.suivi';

/** Une facture réglée : en combien de jours, contre combien de prévus. */
export interface PaiementDuClient {
  readonly recette: Recette;
  readonly jours: number;
  readonly prevus: number;
}

export interface FactureDue {
  readonly facture: FactureSuivie<Recette>;
  /** Jours écoulés depuis l'émission. */
  readonly depuis: number;
  /** Le jour où il paierait à son habitude ; `null` sans historique, en retard, ou déjà passé. */
  readonly probableLe: DateISO | null;
  /** Elle attend depuis plus longtemps que son délai habituel, sans être échue. */
  readonly plusQueDHabitude: boolean;
}

export interface VueClient {
  /** Ce qui le désigne dans l'adresse : l'identifiant de sa fiche, son nom à défaut. */
  readonly cle: string;
  readonly nom: string;
  /** `null` : il est sur des factures ou une mission, pas au carnet. */
  readonly fiche: Client | null;
  /**
   * Reçu de lui dans l'année, HT, à la date du paiement : sa part du chiffre
   * d'affaires (`caEncaisseAnnee`). La page comptait l'émis, et une facture de
   * décembre payée en janvier donnait ici un autre total que l'Analyse pour ce
   * qui se lisait comme le même nombre (propriétaire, 28/12). Un remboursement
   * en est déduit l'année où il part.
   */
  readonly encaisse: Euros;
  /** Ses factures payées dans l'année ; ni l'avoir, ni la facture qu'il annule. */
  readonly nombre: number;
  /** Sa part de l'encaissé de l'année ; `null` quand rien n'est encaissé. */
  readonly part: Ratio | null;
  readonly dues: readonly FactureDue[];
  readonly du: Euros;
  /** `null` dès que la TVA d'une seule facture due est inconnue : un total partiel mentirait. */
  readonly duTtc: Euros | null;
  readonly enRetard: Euros;
  /** Le retard de la plus ancienne, en jours. */
  readonly joursDeRetard: number;
  /** Factures encaissées sans TVA après le passage, et la TVA qui reste à ta charge. */
  readonly sansTva: readonly Recette[];
  readonly tvaACharge: Euros;
  readonly delai: DelaiClient | null;
  /** Du plus ancien au plus récent. */
  readonly paiements: readonly PaiementDuClient[];
  readonly premiereFacture: DateISO | null;
  readonly missions: readonly Mission[];
  /** Établi dans un autre État de l'Union, sans le numéro que demande la déclaration de services. */
  readonly tvaIntracomManquante: boolean;
}

export interface VueClients {
  readonly aujourdhui: DateISO;
  /** Le chiffre d'affaires de l'année, HT : celui de tous les écrans, reprise comprise. */
  readonly encaisse: Euros;
  /** Ce qui en a été repris d'avant FREEL, sans client connu : dit à part, sinon la liste ne ferait pas son total. */
  readonly avantFreel: Euros;
  /** Ceux de l'année, ceux qui doivent, ceux qui demandent quelque chose, et les nouveaux. */
  readonly actifs: readonly VueClient[];
  /** Rien reçu dans l'année et rien en suspens. */
  readonly autres: readonly VueClient[];
}

/** Le nom sous lequel les factures sans client se rangent — celui de `delaisParClient`. */
export const SANS_NOM = 'Client non renseigné';
const normal = (nom: string): string => nom.trim().toLowerCase();

/** La clé d'un client sans fiche. */
const cleSansFiche = (nom: string): string => `nom:${nom}`;

export function vueClients(faits: Faits, annee: number, maintenant: Date = new Date()): VueClients {
  const aujourdhui = dateDuJour(maintenant);
  const suivies = suivreAu(faits, aujourdhui);
  const tvaDue = tvaDueNonPortee(faits);

  const fiches = new Map<string, { nom: string; fiche: Client | null }>();
  for (const c of faits.clients) fiches.set(normal(c.nom), { nom: c.nom, fiche: c });
  // « Encaissé avant FREEL » n'est pas un client : ses totaux ne se rangent sous personne.
  for (const r of faits.recettes) {
    if (r.reprise === true) continue;
    const nom = r.clientNom.trim() || SANS_NOM;
    if (!fiches.has(normal(nom))) fiches.set(normal(nom), { nom, fiche: null });
  }

  for (const m of faits.missions) {
    const nom = m.clientNom.trim();
    if (nom !== '' && m.statut !== 'perdue' && !fiches.has(normal(nom))) fiches.set(normal(nom), { nom, fiche: null });
  }

  const parClient = new Map<string, FactureSuivie<Recette>[]>();
  for (const f of suivies) {
    if (f.recette.reprise === true) continue;
    const cle = normal(f.recette.clientNom.trim() || SANS_NOM);
    const liste = parClient.get(cle);
    if (liste) liste.push(f); else parClient.set(cle, [f]);
  }

  const vues = [...fiches].map(([cle, { nom, fiche }]) =>
    unClient(nom, fiche, parClient.get(cle) ?? [], faits.missions, annee, aujourdhui, tvaDue));
  const total = caEncaisseAnnee(faits, annee);
  const avantFreel = euros(faits.recettes
    .filter((r) => r.reprise === true && r.encaisseeLe?.startsWith(`${annee}-`) === true)
    .reduce((t, r) => t + partsDe(r).ht, 0));
  const rangees = vues
    .map((v) => ({ ...v, part: total > 0 ? ratio(v.encaisse / total) : null }))
    // Du plus grand au plus petit (propriétaire, 22/12) ; à égalité, qui doit le plus.
    .sort((a, b) => b.encaisse - a.encaisse || b.du - a.du || a.nom.localeCompare(b.nom, 'fr'));

  const actif = (v: VueClient): boolean => v.nombre > 0 || v.encaisse !== 0 || v.dues.length > 0 || v.sansTva.length > 0
    || v.tvaIntracomManquante || v.premiereFacture === null || v.missions.some((m) => m.statut === 'active');
  const actifs = rangees.filter(actif);
  return {
    aujourdhui, encaisse: total, avantFreel,
    // Une année sans rien ne se présente pas vide, tous ses clients repliés.
    ...(actifs.length === 0
      ? { actifs: rangees, autres: [] }
      : { actifs, autres: rangees.filter((v) => !actif(v)) })
  };
}

function unClient(
  nom: string, fiche: Client | null, suivies: readonly FactureSuivie<Recette>[], missions: readonly Mission[],
  annee: number, aujourdhui: DateISO, tvaDue: (r: Recette) => boolean
): VueClient {
  const reelles = suivies.filter((f) => f.statut === 'encaissee' || estAEncaisser(f));
  const recues = suivies.filter((f) => f.recette.encaisseeLe?.startsWith(`${annee}-`) === true);
  const dues = reelles.filter(estAEncaisser)
    .sort((a, b) => (a.echeanceLe ?? '').localeCompare(b.echeanceLe ?? ''));
  // Le même nom pour toutes : une casse différente ferait deux clients.
  const delai = delaisParClient(suivies.map((f) => ({ ...f.recette, clientNom: nom })), aujourdhui)[0] ?? null;
  const habitude = delai?.delaiMedian ?? null;
  const encours = encoursDe(dues);
  const ttc = dues.map((f) => montantsDeLaFacture(f.recette).ttc);
  const sansTva = reelles.map((f) => f.recette).filter((r) => r.encaisseeLe !== null && tvaDue(r));
  const emises = reelles.map((f) => f.recette.emiseLe).filter((d): d is DateISO => d !== null).sort();

  return {
    cle: fiche?.id ?? cleSansFiche(nom), nom, fiche,
    encaisse: euros(recues.reduce((t, f) => t + partsDe(f.recette).ht, 0)),
    nombre: recues.filter((f) => f.statut !== 'annulee' && f.statut !== 'annulation').length,
    part: null,
    dues: dues.map((facture) => duePar(facture, habitude, aujourdhui)),
    du: encours.resteARentrer,
    duTtc: ttc.includes(null) ? null : euros(ttc.reduce<number>((t, m) => t + (m ?? 0), 0)),
    enRetard: encours.enRetard,
    joursDeRetard: Math.max(0, ...dues.map((f) => f.joursDeRetard)),
    sansTva,
    tvaACharge: euros(sansTva.reduce((t, r) => t
      + (partsDe({ ...r, tvaEnDedans: { taux: TAUX_TVA_NORMAL.taux, le: aujourdhui } }).tva ?? 0), 0)),
    delai,
    paiements: paiementsDe(suivies),
    premiereFacture: emises[0] ?? null,
    missions: missions.filter((m) => concerne(m, nom)),
    tvaIntracomManquante: fiche !== null && fiche.pays.trim().toUpperCase() !== 'FR'
      && estDansLUe(fiche.pays) && fiche.tvaIntracom.trim() === ''
  };
}

function duePar(facture: FactureSuivie<Recette>, habitude: number | null, aujourdhui: DateISO): FactureDue {
  const emise = facture.recette.emiseLe as DateISO;
  const depuis = joursEntre(emise, aujourdhui);
  const enRetard = facture.statut === 'en_retard';
  return {
    facture, depuis,
    probableLe: habitude === null || enRetard || depuis >= habitude ? null : plus(emise, Math.round(habitude)),
    plusQueDHabitude: habitude !== null && !enRetard && depuis > habitude
  };
}

/**
 * Les mêmes factures que la médiane de `delaisParClient` : réglées, datées des
 * deux côtés, l'avoir exclu. Un graphe qui en montrerait d'autres démentirait
 * le nombre écrit au-dessus de lui.
 */
function paiementsDe(suivies: readonly FactureSuivie<Recette>[]): readonly PaiementDuClient[] {
  return suivies.flatMap(({ recette, echeanceLe, statut }) => {
    const { emiseLe, encaisseeLe } = recette;
    if (statut === 'annulation' || emiseLe === null || encaisseeLe === null || encaisseeLe < emiseLe) return [];
    return [{
      recette, jours: joursEntre(emiseLe, encaisseeLe),
      prevus: joursEntre(emiseLe, echeanceLe ?? emiseLe)
    }];
  }).sort((a, b) => (a.recette.emiseLe ?? '').localeCompare(b.recette.emiseLe ?? ''));
}

/** Il paie la mission, ou l'une de ses périodes quand elle se facture par client. */
function concerne(m: Mission, nom: string): boolean {
  const cible = normal(nom);
  return normal(m.clientNom) === cible
    || m.entites.some((e) => e.rythmes.some((r) => typeof r.facturerA === 'string' && normal(r.facturerA) === cible));
}

function plus(d: DateISO, jours: number): DateISO {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + jours);
  return t.toISOString().slice(0, 10) as DateISO;
}
