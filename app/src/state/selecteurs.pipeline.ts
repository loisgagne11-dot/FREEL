/**
 * Le pipeline des encaissements attendus : une seule source, deux lecteurs.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE MODULE EXISTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le pipeline vivait dans `selecteurs.argent.ts`, qui importe `etatPilote`.
 * Or `etatPilote` doit désormais connaître l'argent à venir pour provisionner
 * l'impôt au taux de l'année : le lire depuis l'écran Argent aurait formé un
 * cycle, et le recopier aurait donné deux projections du même chiffre
 * d'affaires, qui finissent toujours par se contredire. Il vit donc ici, en
 * amont des deux : la projection de trésorerie et la provision d'impôt
 * lisent le même calcul.
 */

import type { DateISO, Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import {
  type FormuleDelai, FORMULE_PAR_DEFAUT, echeanceDe, formuleOuNull
} from '../domain/calculs/delaiPaiement';
import type { Faits, Mission } from './schema';
import { caEncaisseAnnee, moisCourant } from './selecteurs';
import { facturesSuivies } from './selecteurs.suivi';
import { brouillonsDeFacture } from './selecteurs.brouillon';
import { previsionDuMoisParMission } from './selecteurs.prevision';

/* Réexportés pour leurs lecteurs d'avant le lot 70 : ils vivent désormais dans
   `selecteurs.suivi`, que le brouillon lit sans passer par ici. */
export { facturesSuivies, suivreAu } from './selecteurs.suivi';

/** Le dernier jour d'un mois, au format ISO. */
export function finDuMoisISO(m: Mois): DateISO {
  const d = new Date(`${m}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10) as DateISO;
}

/**
 * Les encaissements attendus, mois par mois, sur l'horizon fourni.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * D'OÙ VIENNENT LES ENCAISSEMENTS ATTENDUS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * De deux sources, et d'aucune autre — surtout pas d'une extrapolation du
 * passé :
 *
 *  1. les factures **déjà émises et non réglées**, portées au mois de leur
 *     échéance. C'est un fait : le document est parti, la somme est due ;
 *  2. le **revenu prévu au planning** des mois à venir, décalé du délai de
 *     paiement du client. C'est le rythme que l'utilisateur a lui-même saisi,
 *     pas une tendance devinée.
 *
 * Une facture échue depuis longtemps et toujours impayée est portée au mois
 * COURANT plutôt qu'à sa date passée : l'argent n'est pas rentré, mais il
 * n'est pas perdu non plus, et le faire disparaître de la projection
 * reviendrait à l'abandonner sans le dire.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SERT TROIS HORIZONS DIFFÉRENTS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `etatProjection` l'appelle sur douze mois glissants — la carte « Où va ton
 * disponible ». `evolutionCompte` l'appelle sur un horizon variable, qui
 * dépend de l'année regardée. La provision d'impôt l'appelle du mois courant
 * à décembre. Un seul calcul d'attente, plusieurs fenêtres — jamais une
 * seconde implémentation qui aurait pu diverger de la première.
 *
 * Le premier mois d'`horizon` sert de PLANCHER : une facture déjà échue
 * retombe dessus plutôt que sur sa date passée, qui n'a plus de sens une fois
 * l'horizon commencé. Voir l'appelant pour ce que ce plancher vaut dans
 * chaque cas — le mois courant pour `etatProjection`, le mois suivant pour
 * `evolutionCompte`, qui traite le mois courant comme un fait et non comme
 * une projection.
 */
export function encaissementsAttendusParMois(
  faits: Faits,
  horizon: readonly Mois[],
  maintenant: Date
): Map<Mois, number> {
  const { factures, planning } = encaissementsAttendusDetailles(faits, horizon, maintenant);
  return new Map(horizon.map((m) => [m, (factures.get(m) ?? 0) + (planning.get(m) ?? 0)]));
}

/**
 * Les mêmes encaissements attendus, en deux parts : les factures émises, le
 * planning signé. La Trésorerie dit « 6 010 € de factures à échéance » d'un
 * mois : un fait — le document est parti — qui ne se lit pas comme une
 * intention de planning. Une seule règle, deux colonnes.
 *
 * Les montants sont HORS TAXES : c'est le chiffre d'affaires, l'assiette des
 * cotisations et de l'impôt. La TVA qui arrive AVEC eux est rendue à part, au
 * même mois (lot 50) : celle que porte la facture émise, et celle du planning
 * quand l'appelant dit à quel taux le facturer (`tauxTva`). Sans elle, le
 * solde prévu d'un redevable était trop bas de toute la TVA entre
 * l'encaissement et sa déclaration — on la voyait sortir sans l'avoir vue
 * entrer.
 */
export function encaissementsAttendusDetailles(
  faits: Faits,
  horizon: readonly Mois[],
  maintenant: Date,
  tauxTva?: (clientNom: string, emiseLe: DateISO) => number
): {
  readonly factures: Map<Mois, number>; readonly planning: Map<Mois, number>;
  readonly tvaFactures: Map<Mois, number>; readonly tvaPlanning: Map<Mois, number>;
} {
  return attendusParMois(encaissementsAttendusDates(faits, horizon, maintenant, tauxTva), horizon);
}

/** Les encaissements datés, additionnés par mois et par source. */
export function attendusParMois(attendus: readonly EncaissementAttendu[], horizon: readonly Mois[]) {
  const vide = (): Map<Mois, number> => new Map(horizon.map((m) => [m, 0]));
  const r = { factures: vide(), planning: vide(), tvaFactures: vide(), tvaPlanning: vide() };
  for (const e of attendus) {
    const m = e.le.slice(0, 7) as Mois;
    const [ht, tva] = e.source === 'facture' ? [r.factures, r.tvaFactures] : [r.planning, r.tvaPlanning];
    ht.set(m, (ht.get(m) ?? 0) + e.montant);
    tva.set(m, (tva.get(m) ?? 0) + e.tva);
  }
  return r;
}

/**
 * Quand le travail d'une mission doit être payé : la formule de la mission,
 * sinon celle du client, sinon celle par défaut. Exporté pour le prévu de
 * l'Analyse : deux règles d'échéance auraient placé le même mois de travail
 * à deux dates.
 */
export function echeanceDuTravail(
  emiseLe: DateISO, mission: Mission | undefined, formulesClient: ReadonlyMap<string, FormuleDelai>
): DateISO {
  return echeanceDe(emiseLe, formuleOuNull(mission?.delaiPaiement)
    ?? formulesClient.get(mission?.clientNom ?? '') ?? FORMULE_PAR_DEFAUT);
}

/** Un encaissement attendu, au jour où le client doit payer. */
export interface EncaissementAttendu {
  readonly le: DateISO;
  /** Hors taxes. */
  readonly montant: number;
  readonly tva: number;
  readonly source: 'facture' | 'planning';
  readonly clientNom: string;
  /** La facture à pointer ; `null` pour des journées pas encore facturées. */
  readonly recetteId: string | null;
  readonly missionId: string | null;
}

/**
 * Les mêmes encaissements, un par un et au JOUR (lot 89). Le mois suffisait à
 * la projection ; il cachait le creux du 27 décembre, quand le versement est
 * parti et que le client ne paie que le 31. Les mois s'additionnent d'ici :
 * une seule règle, deux finesses de lecture.
 */
export function encaissementsAttendusDates(
  faits: Faits,
  horizon: readonly Mois[],
  maintenant: Date,
  tauxTva?: (clientNom: string, emiseLe: DateISO) => number
): readonly EncaissementAttendu[] {
  const plancher = horizon[0];
  if (plancher === undefined) return [];
  const dansLHorizon = new Set<string>(horizon);
  const attendus: EncaissementAttendu[] = [];
  // Hors fenêtre : ni avant le plancher — l'argent d'hier est déjà au
  // solde — ni au-delà de l'horizon.
  const ajouter = (e: EncaissementAttendu): void => {
    if (dansLHorizon.has(e.le.slice(0, 7))) attendus.push(e);
  };

  /* Le décalage de l'encaissement attendu suit la FORMULE, pas un nombre de
     jours : « 30 jours fin de mois » repousse une facture du 12 juin au
     31 juillet, dix-neuf jours plus loin qu'une simple addition. Sur une
     prévision de trésorerie, dix-neuf jours changent le mois. */
  const formulesClient = new Map(faits.clients.map((c) => [c.nom, c.delaiPaiement]));

  // 1. Les factures émises et non réglées, à l'échéance. Une échéance déjà
  //    passée retombe sur le plancher : la somme est toujours due.
  for (const f of facturesSuivies(faits, maintenant)) {
    if (f.statut !== 'emise' && f.statut !== 'envoyee' && f.statut !== 'en_retard') continue;
    const premierJour = `${plancher}-01` as DateISO;
    const echeance = f.echeanceLe ?? premierJour;
    ajouter({
      le: echeance < premierJour ? premierJour : echeance,
      montant: f.recette.montant, tva: f.recette.tvaCollectee ?? 0, source: 'facture',
      clientNom: f.recette.clientNom, recetteId: f.recette.id, missionId: null
    });
  }

  /* 2. Le revenu prévu au planning, daté à son ÉCHÉANCE réelle.
        Le mois M se facture le dernier jour du mois, et l'échéance suit la
        formule convenue. Le calcul précédent divisait un nombre de jours par
        trente et arrondissait au mois supérieur : « 30 jours fin de mois »
        s'y traduisait par un mois de décalage, alors qu'une facture du
        31 juillet à cette formule n'est due que le 30 septembre. Un mois
        d'écart sur chaque mission, sur toute la prévision. */
  const parMission = new Map(faits.missions.map((mi) => [mi.id, mi]));
  for (const m of horizon) {
    const couvert = couvertParLesFactures(faits, m);
    for (const p of previsionDuMoisParMission(faits, m)) {
      const mission = parMission.get(p.missionId);
      const nom = mission?.clientNom ?? '';
      const emiseLe = finDuMoisISO(m);
      /* Ce que la facture émise couvre déjà est compté au point 1 : le planning
         n'en garde que le reste, jamais sous zéro. La TVA suit le même reste. */
      const reste = Math.max(0, p.prevision.montantRetenu - (couvert.get(`${p.missionId}|${p.entiteId}`) ?? 0));
      ajouter({
        le: echeanceDuTravail(emiseLe, mission, formulesClient), montant: reste,
        tva: tauxTva === undefined ? 0 : reste * tauxTva(nom, emiseLe),
        source: 'planning', clientNom: nom, recetteId: null, missionId: p.missionId
      });
    }
  }
  return attendus;
}

/**
 * Ce que les factures déjà émises couvrent du planning d'un mois, par mission
 * et client opérationnel (`missionId|entiteId`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA FACTURE REMPLACE LE PLANNING DE SON MOIS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une facture de 9 500 € émise pour un mois planifié à 11 000 € faisait
 * attendre 20 500 € : la facture au point 1, le planning entier au point 2.
 * La projection, la provision d'impôt et le versement tenable en étaient
 * gonflés d'autant. Le propriétaire a tranché (14/12) : la facture ancre la
 * réalité attendue, elle remplace la prévision du mois — on ne garde pas
 * l'écart entre les deux comme un « reste à facturer ».
 *
 * « Ce mois est-il facturé ? » n'a qu'une règle, celle du brouillon
 * (`brouillonsDeFacture`, `dejaEmise`) : le mois que la facture couvre — et
 * non celui de son émission —, son payeur ou l'un de ses alias. Une seconde
 * règle ici finirait par dire « facturé » là où le facturier dit « à émettre ».
 * Seules les lignes du brouillon couvert sont retirées : facturée client par
 * client, la part d'un autre payeur reste au planning.
 */
function couvertParLesFactures(faits: Faits, m: Mois): ReadonlyMap<string, number> {
  const couvert = new Map<string, number>();
  for (const b of brouillonsDeFacture(faits, m)) {
    if (b.dejaEmise === null) continue;
    for (const l of b.lignes) {
      const cle = `${l.missionId}|${l.entiteId}`;
      couvert.set(cle, (couvert.get(cle) ?? 0) + l.montant);
    }
  }
  return couvert;
}

/**
 * Ce qui reste à encaisser d'ici le 31 décembre de l'année courante.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE ÉCHÉANCE AU-DELÀ DE DÉCEMBRE N'EST PAS DE L'ANNÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le revenu de décembre, à trente jours, s'encaisse en janvier : il est
 * hors fenêtre et n'entre pas ici. Le compter ferait payer à l'année en cours
 * l'impôt de la suivante — l'impôt sur un micro suit l'encaissement.
 */
export function encaissementsAttendusDeLAnnee(
  faits: Faits,
  maintenant: Date = new Date()
): Euros {
  const { factures, planning } = attendusDeLAnnee(faits, maintenant);
  return euros(factures + planning);
}

function attendusDeLAnnee(faits: Faits, maintenant: Date): { readonly factures: number; readonly planning: number } {
  const m0 = moisCourant(maintenant);
  const annee = m0.slice(0, 4);
  const horizon: Mois[] = [];
  for (let n = Number(m0.slice(5, 7)); n <= 12; n++) {
    horizon.push(`${annee}-${String(n).padStart(2, '0')}` as Mois);
  }
  const { factures, planning } = encaissementsAttendusDetailles(faits, horizon, maintenant);
  const somme = (m: ReadonlyMap<Mois, number>): number => [...m.values()].reduce((t, v) => t + v, 0);
  return { factures: somme(factures), planning: somme(planning) };
}

/**
 * Le chiffre d'affaires d'une année, hors taxes : ce qui est ENCAISSÉ, ce qui
 * est attendu, et leur somme, le PROJETÉ au 31 décembre. Une année close
 * n'attend plus rien : son projeté est son encaissé.
 *
 * Les trois vont ensemble pour qu'aucun écran n'écrive le projeté sans pouvoir
 * le dire. Le simulateur affichait 79 680 € sous « Chiffre d'affaires HT » :
 * 72 480 € encaissés et une facture pas encore payée (28/12).
 */
export interface CaDeLAnnee {
  readonly annee: number;
  readonly encaisse: Euros;
  readonly attenduFactures: Euros;
  readonly attenduPlanning: Euros;
  readonly attendu: Euros;
  readonly projete: Euros;
}

export function caDeLAnnee(
  faits: Faits, annee: number, maintenant: Date = new Date()
): CaDeLAnnee {
  const encaisse = caEncaisseAnnee(faits, annee);
  const { factures, planning } = annee === Number(moisCourant(maintenant).slice(0, 4))
    ? attendusDeLAnnee(faits, maintenant) : { factures: 0, planning: 0 };
  return {
    annee, encaisse,
    attenduFactures: euros(factures), attenduPlanning: euros(planning),
    attendu: euros(factures + planning), projete: euros(encaisse + factures + planning)
  };
}
