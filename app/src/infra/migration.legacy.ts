/**
 * Reprise des données de l'ancienne application (v1) vers le nouveau schéma.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE MODULE EST À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ce code ne s'exécute qu'une fois dans la vie d'un utilisateur, et jamais
 * pour qui n'a pas connu l'ancienne version. Il pesait pourtant onze
 * kilo-octets du paquet d'entrée, téléchargés par tout le monde à chaque
 * ouverture. Il est donc chargé à la demande, par `initialiser`, et seulement
 * quand `migrer()` a constaté que de l'ancien est présent.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES GARANTIES SONT INCHANGÉES
 * ─────────────────────────────────────────────────────────────────────────
 *
 *  1. RAPPORT À BLANC. `analyser()` ne touche à rien et dit exactement ce
 *     qui serait migré, combien, et ce qui pose problème.
 *  2. INSTANTANÉ AVANT ÉCRITURE. `reprendreLegacy()` appelle
 *     `archiverAvantReprise()` — qui vit dans le noyau — AVANT la moindre
 *     conversion.
 *  3. IDEMPOTENCE. Le noyau ne rend `reprise-requise` que si le stockage de
 *     la nouvelle version est absent : relancer ne duplique ni n'écrase rien.
 *
 * Ce module ne SUPPRIME jamais les anciennes clés.
 */

/* Réexporté pour le magasin, qui charge ce module à la demande et doit
   contrôler ce qu'il convertit sans un second chargement (lot 59). */
export { motifRefusExterieur } from '../state/schema.exterieur';
import { categorieDepuisLegacy } from '../domain/calculs/depenses.categories';
import { type DateISO, type Euros, type Mois, type TypeActivite, euros, ratio } from '../domain/types';
import {
  CLE_STOCKAGE, VERSION_SCHEMA,
  type Client, type Conge, type Depense, type Faits, type Mission, type Recette,
  type Rythme, entrepriseVide
} from '../state/schema';
import {
  JOURS_SEMAINE, type AjustementJour, type JourDeSemaine, jourDeSemaine, planifier
} from '../domain/calculs/planning';
import { decaler, joursFeries } from '../domain/calculs/calendrier';
import { formuleDepuisJours } from '../domain/calculs/delaiPaiement';
import type { ClientOperationnel } from '../state/schema';
import { completerFaits, foyerFiscalDepuisConfigImpot } from '../state/schema.migrations';
import type { Echeance, NatureDette } from '../domain/calculs/provisions';
import { CLE_INSTANTANE_AVANT_MIGRATION } from '../state/schema';
import {
  CLE_BUNDLE_LEGACY, CLE_OBJECTIF_LEGACY, CLES_ANNEXES_LEGACY, PREFIXE_LEGACY,
  type Anomalie, type RapportMigration, type ResultatMigration, type Stockage
} from './migration';

/* L'instantané et l'archive avant reprise vivaient dans le noyau
   (`migration.ts`), donc dans le paquet d'entrée, alors que seule la reprise
   les appelle — et elle est chargée à la demande. Ils sont ici depuis le lot
   59, dont les ajouts faisaient passer l'entrée au-dessus de 80 Ko. L'ordre
   qui compte ne change pas : `reprendreLegacy` archive AVANT de convertir. */

/** Copie toutes les clés de l'ancienne application, avant toute écriture. */
export function prendreInstantane(stockage: Stockage): Record<string, string> {
  const instantane: Record<string, string> = {};
  for (let i = 0; i < stockage.length; i++) {
    const cle = stockage.key(i);
    if (cle === null) continue;
    if (!cle.startsWith(PREFIXE_LEGACY) && !CLES_ANNEXES_LEGACY.includes(cle as never)) continue;
    const v = stockage.getItem(cle);
    if (v !== null) instantane[cle] = v;
  }
  return instantane;
}

/**
 * Archive l'intégralité des clés de l'ancienne application.
 *
 * Écrit AVANT toute conversion. Cet ordre n'est pas négociable : si l'écriture
 * des faits échoue ensuite (quota dépassé, par exemple), l'archive de l'état
 * d'origine existe déjà. Rend le motif d'échec, ou `null` si tout va bien.
 */
export function archiverAvantReprise(stockage: Stockage): string | null {
  try {
    if (stockage.getItem(CLE_INSTANTANE_AVANT_MIGRATION) === null) {
      stockage.setItem(
        CLE_INSTANTANE_AVANT_MIGRATION,
        JSON.stringify({ pris: new Date().toISOString(), cles: prendreInstantane(stockage) })
      );
    }
    return null;
  } catch {
    return 'Impossible d\'archiver l\'état d\'origine (stockage plein ?). Migration '
      + 'interrompue : on ne migre pas sans filet.';
  }
}

type Inconnu = Record<string, unknown>;

const objet = (v: unknown): Inconnu => (typeof v === 'object' && v !== null ? v as Inconnu : {});
const tableau = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texte = (v: unknown): string => (typeof v === 'string' ? v : '');
const nombre = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number.parseFloat(texte(v));
  return Number.isFinite(n) ? n : 0;
};
const booleen = (v: unknown): boolean => v === true;

const dateOuNull = (v: unknown): DateISO | null =>
  /^\d{4}-\d{2}-\d{2}$/.test(texte(v)) ? texte(v) as DateISO : null;

const moisOuNull = (v: unknown): Mois | null =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(texte(v)) ? texte(v) as Mois : null;

function typeActivite(v: unknown): TypeActivite {
  const t = texte(v);
  return t === 'BIC_vente' || t === 'BIC_service' ? t : 'BNC';
}

function periodicite(v: unknown): 'mensuel' | 'trimestriel' {
  return texte(v) === 'trimestriel' ? 'trimestriel' : 'mensuel';
}

function modeReglement(v: unknown): Recette['modeReglement'] {
  const m = texte(v).toLowerCase();
  if (m === 'virement' || m === 'cheque' || m === 'especes' || m === 'carte') return m;
  return m === '' ? null : 'autre';
}

/** Lit le bundle de l'ancienne application, en gérant le format par clé plus ancien. */
function lireLegacy(stockage: Stockage): Inconnu | null {
  const donnees = lireDonneesLegacy(stockage);
  if (donnees === null) return null;

  /* L'objectif de CA vit dans SA PROPRE clé, hors du bundle : l'ancienne
     application l'écrivait à part, sans préfixe de version. Il est rapatrié
     ici, sous le nom que `convertir` attend, de sorte que les deux formats
     d'entrée — bundle et clé par entité — le retrouvent pareillement.

     Il n'entre pas dans la décision « y a-t-il du legacy ? » : un objectif
     seul, sans mission ni recette, ne justifie pas de déclencher une reprise. */
  const objectif = stockage.getItem(CLE_OBJECTIF_LEGACY);
  if (objectif !== null && !('goalCA' in donnees)) donnees['goalCA'] = objectif;
  return donnees;
}

function lireDonneesLegacy(stockage: Stockage): Inconnu | null {
  const brut = stockage.getItem(CLE_BUNDLE_LEGACY);
  if (brut !== null) {
    try {
      return objet(JSON.parse(brut));
    } catch {
      return null;
    }
  }
  // Format antérieur : une clé par entité. Reconstitué pour ne pas laisser de
  // côté un utilisateur qui n'aurait pas rouvert l'app depuis longtemps.
  const parCle: Inconnu = {};
  const paires: readonly [string, string][] = [
    ['company', 'c'], ['missions', 'm'], ['clients', 'cl'],
    ['treasury', 't'], ['ir_config', 'ir']
  ];
  let trouve = false;
  for (const [suffixe, champ] of paires) {
    const v = stockage.getItem(PREFIXE_LEGACY + suffixe);
    if (v === null) continue;
    trouve = true;
    try {
      parCle[champ] = JSON.parse(v);
    } catch {
      // Une entité illisible ne doit pas empêcher les autres de migrer.
    }
  }
  return trouve ? parCle : null;
}

/**
 * La TVA portée par une facture de l'ancien modèle : écrite telle quelle, ou
 * lue dans l'écart entre son TTC et son HT. `null` quand elle ne dit ni l'un ni
 * l'autre : inconnue, et non nulle.
 */
function tvaReprise(f: Readonly<Record<string, unknown>>): Euros | null {
  const lu = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const ht = lu(f['ht'] ?? f['montantHT']);
  const ttc = lu(f['ttc'] ?? f['montantTTC']);
  const tva = lu(f['tva']) ?? (ht !== null && ttc !== null ? ttc - ht : null);
  return tva === null || tva < 0 ? null : euros(Math.round(tva * 100) / 100);
}

/**
 * Extrait les recettes des missions de l'ancienne structure.
 *
 * Dans l'ancien modèle, les factures étaient imbriquées dans les missions.
 * Le nouveau schéma les remonte au premier plan : le livre des recettes est
 * une obligation à part entière, pas un sous-produit d'une mission.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES NOMS DE CHAMPS SONT RELEVÉS DU CODE LEGACY, PAS SUPPOSÉS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une première version cherchait `montant`, `date`, `datePaiement` et
 * `payee` — des noms plausibles, et tous faux. L'ancienne application emploie
 * `ht`, `dateEnvoi`, `datePaiementReel` et `status`. Conséquence : les
 * recettes arrivaient à zéro euro, sans date et jamais encaissées, ce qui
 * vidait le chiffre d'affaires, les provisions et le livre des recettes.
 *
 * Le jeu d'essai reproduisait la supposition au lieu de la structure réelle :
 * il passait donc, et ne prouvait rien. Il est désormais copié sur les noms
 * effectivement lus dans `index.html`.
 *
 * Le montant retenu est le HT : c'est l'assiette du chiffre d'affaires en
 * micro, et c'est lui que l'URSSAF réclame. En franchise en base, HT et TTC
 * se confondent de toute façon.
 */
function extraireRecettes(missions: unknown[], anomalies: Anomalie[]): Recette[] {
  const recettes: Recette[] = [];
  /** Montants des brouillons écartés. Signalés, jamais perdus en silence. */
  const brouillonsIgnores: number[] = [];

  missions.forEach((mBrut, iMission) => {
    const m = objet(mBrut);
    const factures = tableau(m['factures']);
    factures.forEach((fBrut, iFacture) => {
      const f = objet(fBrut);

      // ── Les brouillons ne sont PAS des recettes ────────────────────────
      //
      // L'ancienne application fabrique une facture par mois à venir de
      // chaque mission, jusqu'à la date de fin, avec `status: 'brouillon'`
      // (voir `buildMission`). Ce sont des PROJECTIONS de chiffre d'affaires,
      // pas des factures : rien n'a été émis, rien n'est dû, le client ne les
      // a jamais reçues.
      //
      // Les importer remplissait le livre des recettes d'écritures datées de
      // plusieurs mois dans le futur, gonflait le chiffre d'affaires de
      // l'année, faisait apparaître des « factures en retard » qui n'existent
      // pas et des périodes à déclarer sur du néant. Un livre des recettes
      // qui contient des prévisions n'est pas un livre des recettes.
      //
      // Constaté le 12/08 sur des données réelles : 22 écritures dont une
      // datée de janvier 2027, et un « facturé sur l'année » deux fois trop
      // élevé.
      if (texte(f['status']).toLowerCase() === 'brouillon') {
        brouillonsIgnores.push(nombre(f['ht'] ?? f['montantHT'] ?? f['montant']));
        return;
      }

      const encaisseeLe = dateOuNull(
        f['datePaiementReel'] ?? f['datePaiement'] ?? f['paidAt'] ?? f['dateEncaissement']
      );
      // Le statut legacy s'écrit « payée » ou « payé » selon l'endroit du code
      // qui l'a posé. Les deux comptent, et une date de paiement vaut preuve
      // d'encaissement même si le statut n'a pas suivi.
      const statut = texte(f['status']).toLowerCase();
      const estEncaissee = statut === 'payée' || statut === 'payee' || statut === 'payé'
        || booleen(f['payee'] ?? f['paid'])
        || encaisseeLe !== null;

      // Mention obligatoire du livre des recettes. L'ancienne structure ne la
      // portait pas : on ne peut pas l'inventer, on la signale.
      if (estEncaissee && encaisseeLe === null) {
        anomalies.push({
          gravite: 'avertissement',
          message: `Recette encaissée sans date d'encaissement (mission ${iMission + 1}, `
            + `facture ${iFacture + 1}) : mention obligatoire du livre des recettes, à ressaisir.`
        });
      }
      if (estEncaissee && modeReglement(f['modeReglement']) === null) {
        anomalies.push({
          gravite: 'avertissement',
          message: `Recette encaissée sans mode de règlement (mission ${iMission + 1}, `
            + `facture ${iFacture + 1}) : mention obligatoire du livre des recettes, à ressaisir.`
        });
      }

      recettes.push({
        id: texte(f['id']) || `rec-${iMission}-${iFacture}`,
        clientNom: texte(m['client']),
        libelle: texte(f['libelle'] ?? f['description'] ?? m['description']),
        montant: euros(nombre(f['ht'] ?? f['montantHT'] ?? f['montant'] ?? f['total'])),
        // L'ancienne application écrivait la TVA de chaque facture. Perdue à la
        // reprise, une facture de 12 000 € HT payée 14 400 € devenait « TTC
        // inconnu », puis une TVA à prendre dans les 12 000 €.
        tvaCollectee: tvaReprise(f),
        // `dateEnvoi` est la date d'émission réelle. À défaut, le mois de la
        // facture donne au moins la période : la perdre empêcherait la
        // déclaration européenne de services de voir la prestation.
        emiseLe: dateOuNull(f['dateEnvoi'] ?? f['date'] ?? f['dateEmission'])
          ?? premierJourDuMois(texte(f['mois'])),
        encaisseeLe,
        modeReglement: modeReglement(f['modeReglement']),
        numero: texte(f['numero'] ?? f['num']),
        // L'ancienne application produisait ses factures elle-même.
        emisePar: 'freel',
        // Elle faisait une facture par mois, et le disait (`mois`) : c'est le
        // seul dossier où le mois couvert se reprend au lieu de se perdre. Lu
        // à la date d'émission, le mois d'août facturé le 2 septembre
        // paraîtrait encore à facturer (schéma 29).
        moisFacture: /^\d{4}-(0[1-9]|1[0-2])$/u.test(texte(f['mois'])) ? texte(f['mois']) as Mois : null
      });
    });
  });

  if (brouillonsIgnores.length > 0) {
    const total = brouillonsIgnores.reduce((s, m) => s + m, 0);
    anomalies.push({
      gravite: 'avertissement',
      message: `${brouillonsIgnores.length} facture(s) à l'état de brouillon `
        + `(${Math.round(total)} € au total) n'ont pas été reprises : l'ancienne `
        + `application les fabriquait à l'avance, mois par mois, pour projeter le `
        + `chiffre d'affaires. Rien n'a été émis, donc rien n'entre au livre des `
        + `recettes. Les factures réellement dues restent à émettre depuis l'écran `
        + `Facturer.`
    });
  }
  return recettes;
}

/**
 * Statut de mission, tel que l'ancienne application l'écrivait.
 *
 * Elle employait `en_cours`, `perdue`, `prospect` et `active` selon l'endroit
 * du code. Une première version rabattait tout ce qui n'était ni `terminee`
 * ni `prospect` sur `active` : une mission perdue s'affichait donc comme en
 * cours, et son chiffre d'affaires prévisionnel comptait encore.
 */
function statutMission(brut: string): Mission['statut'] {
  switch (brut.toLowerCase()) {
    case 'terminee':
    case 'terminée':
    case 'done':
    case 'finie':
      return 'terminee';
    case 'prospect':
      return 'prospect';
    case 'perdue':
    case 'perdu':
      return 'perdue';
    default:
      return 'active';
  }
}

/**
 * Convertit les congés de l'ancienne structure en dates pleines.
 *
 * L'ancien format groupait les numéros de jour par mois — `{ '2025-08':
 * [1, 2, 3] }` — ce qui obligeait à reconstruire une date à chaque lecture et
 * rendait impossible une plage à cheval sur deux mois. Un numéro de jour hors
 * du mois (un 31 février, par exemple) est écarté : reporter silencieusement
 * sur le mois suivant poserait un congé un jour où l'utilisateur travaillait.
 */
/**
 * Les congés, là où l'ancienne application les écrit VRAIMENT.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * JE LISAIS UN CHAMP VIDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `treasury.conges` existe dans les valeurs par défaut du legacy — un `{}`
 * commenté « { '2025-08': [1,2,3] } » — mais rien ne l'alimente. L'écriture
 * réelle se fait dans `mission.congesDates`, une liste de dates ISO avec le
 * suffixe `_half` pour les demi-journées.
 *
 * La conversion lisait donc un objet vide pendant que les congés de
 * l'utilisateur étaient ailleurs, et son calendrier arrivait vierge. Même
 * famille d'erreur que `ht` contre `montant` sur les factures : un champ
 * plausible, au mauvais endroit.
 *
 * L'ancien format est conservé en repli : rien ne dit qu'aucune installation
 * ne l'a jamais rempli, et le perdre pour rien serait dommage.
 */
function congesDesMissions(missions: readonly unknown[]): Conge[] {
  const parDate = new Map<string, Conge>();

  for (const mBrut of missions) {
    for (const cd of tableau(objet(mBrut)['congesDates'])) {
      const brut = texte(cd);
      const demi = brut.endsWith('_half');
      const date = demi ? brut.slice(0, -5) : brut;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      // Une même date posée sur deux missions reste UN jour de congé : la
      // personne ne peut pas être deux fois en vacances. La quotité la plus
      // forte l'emporte.
      const existant = parDate.get(date);
      const quotite = demi ? 0.5 : 1;
      if (existant === undefined || quotite > existant.quotite) {
        parDate.set(date, { date: date as DateISO, quotite });
      }
    }
  }

  return [...parDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Le rythme de travail, tel que l'ancienne application le décrit.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * C'EST LE FAIT QUI REMPLIT LE PLANNING
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `mission.periodes[]` porte `joursMap` — `{ lun: 1, …, ven: 0.5 }` — et un
 * TJM propre à la plage. Sans lui, le planning de la nouvelle application
 * resterait vide et il faudrait tout ressaisir, alors que la donnée existe.
 *
 * `joursSemaine` est un format plus ancien : un simple nombre de jours par
 * semaine, sans dire lesquels. On le convertit en semaine ouvrée pleine
 * plutôt que de le perdre — c'est faux pour un quatre-cinquièmes du mercredi,
 * mais les ajustements sont là pour corriger, et rien ne vaut mieux que rien.
 */
/**
 * Les clients opérationnels d'une mission legacy.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'ANCIENNE APPLICATION AVAIT TROIS SOURCES POUR UNE MÊME JOURNÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle portait un rythme sur la mission (`periodes[].joursMap`), une semaine
 * type par entité (`entites[].joursParSemaine`), et une table `entiteByDay`
 * qui disait, jour travaillé par jour travaillé, à qui il revenait. Le nouveau
 * schéma n'en garde qu'une : le rythme appartient au client opérationnel.
 *
 * Pas d'entité, ou une seule : un client opérationnel qui reprend le rythme et
 * les ajustements de la mission tels quels. Le planning d'hier redonne
 * exactement les mêmes journées.
 *
 * Plusieurs : voir `repartirEntreClients`. La reprise lisait jusqu'ici
 * `joursParSemaine` comme un RYTHME, alors que l'ancienne application ne s'en
 * servait que pour ATTRIBUER une journée dont la mission fixait le total — un
 * « jeudi 0,5 » y apparaissait que personne n'avait jamais compté, un client
 * sans semaine type recevait le rythme entier (chaque journée comptée deux
 * fois), toutes les corrections allaient au premier client, et `entiteByDay`
 * était ignorée sans un mot.
 */
function entitesDeLaMission(
  m: Inconnu, prefixe: string, contexte: ContexteDeReprise,
  anomalies: Anomalie[], champsNonRepris: string[]
): ClientOperationnel[] {
  const brutes = tableau(m['entites'])
    .map((e) => objet(e))
    .filter((e) => texte(e['nom']) !== '');

  const ajustements = ajustementsDeLaMission(m);
  const rythmeMission = rythmesDeLaMission(m);
  const coordonnees = (e: Inconnu | undefined, i: number) => ({
    id: `${prefixe}-co${i + 1}`,
    nom: e ? texte(e['nom']) : texte(m['client']),
    couleur: e ? texte(e['couleur']) : '',
    adresse: e ? texte(e['adresse']) : '',
    contact: e ? texte(e['contact']) : '',
    email: e ? texte(e['email']) : '',
    telephone: e ? texte(e['telephone']) : ''
  });

  /* Le lieu de chaque journée (`lignes[].workLocation`) n'est pas repris : le
     nouveau schéma le porte par demi-journée, et l'ancienne application ne
     disait pas laquelle. Il est NOMMÉ plutôt que perdu en silence. */
  if (tableau(m['lignes']).some((l) => Object.keys(objet(objet(l)['workLocation'])).length > 0)
    && !champsNonRepris.includes('mission.lignes[].workLocation')) {
    champsNonRepris.push('mission.lignes[].workLocation');
  }

  if (brutes.length <= 1) {
    return [{ ...coordonnees(brutes[0], 0), rythmes: rythmeMission, ajustements }];
  }

  const reparti = repartirEntreClients(m, brutes, rythmeMission, ajustements, contexte);
  const nomMission = texte(m['description']) || texte(m['client']);
  if (reparti.attribuees > 0) {
    anomalies.push({
      gravite: 'avertissement',
      message: `Mission « ${nomMission} » : ${reparti.attribuees} journée(s) attribuée(s) `
        + `jour par jour dans l'ancienne application, dont ${reparti.partagees} partagée(s) `
        + 'entre deux clients — reprises une demi-journée chacun.'
    });
  }
  if (reparti.inconnus.length > 0) {
    anomalies.push({
      gravite: 'avertissement',
      message: `Mission « ${nomMission} » : identifiant(s) de client inconnu(s) `
        + `${reparti.inconnus.map((id) => `« ${id} »`).join(', ')} dans l'attribution jour par jour. `
        + 'Leurs journées vont au client qui tenait ce jour de la semaine par défaut.'
    });
  }
  return brutes.map((e, i) => ({
    ...coordonnees(e, i),
    rythmes: reparti.rythmes[i] ?? [],
    ajustements: reparti.ajustements[i] ?? {}
  }));
}

/** Les jours fériés et les congés, tels que la reprise les a déjà lus. */
interface ContexteDeReprise {
  readonly conges: Readonly<Record<string, number>>;
}

/**
 * Les fériés des années que couvrent ces dates — du calendrier GÉNÉRAL,
 * explicitement : l'ancienne version ne connaissait pas l'Alsace-Moselle, et
 * la reprise refait ses partages de journées tels qu'elle les comptait. La zone
 * se règle ensuite, dans Réglages, sur des faits déjà repris.
 */
function feriesDe(dates: readonly DateISO[]): ReadonlySet<string> {
  const feries = new Set<string>();
  for (const a of new Set(dates.map((d) => Number(d.slice(0, 4))))) {
    for (const f of joursFeries(a, 'general')) feries.add(f);
  }
  return feries;
}

/** Toutes les dates de `du` à `au` inclus. */
function datesDe(du: DateISO, au: DateISO): DateISO[] {
  const dates: DateISO[] = [];
  for (let d = du; d <= au; d = decaler(d, 1)) dates.push(d);
  return dates;
}

/** L'attribution jour par jour de l'ancienne application, toutes lignes confondues. */
function attributionsDeLaMission(m: Inconnu): Map<string, string> {
  const parDate = new Map<string, string>();
  for (const l of tableau(m['lignes'])) {
    for (const [date, qui] of Object.entries(objet(objet(l)['entiteByDay']))) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && typeof qui === 'string') parDate.set(date, qui);
    }
  }
  return parDate;
}

/**
 * Rend à chaque client opérationnel ses journées, sans en compter une deux fois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE TOTAL VIENT DE LA MISSION, `joursParSemaine` NE FAIT QU'ATTRIBUER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * C'est ce que faisait l'ancienne application : un jour valait ce que le
 * rythme de la mission et ses corrections disaient (fériés et congés déduits),
 * et revenait au client nommé par `entiteByDay` s'il y en avait un, sinon au
 * premier client dont la semaine type couvre ce jour, sinon au premier. La
 * reprise reconstruit exactement cela, avec les faits du nouveau schéma :
 *
 *  1. chaque période de la mission devient une plage par client, restreinte
 *     aux jours de semaine dont il est l'attributaire par défaut — un partage
 *     sans recouvrement. Une plage peut être vide : elle porte le TJM de la
 *     période, et l'emporte comme elle sur une période antérieure ;
 *  2. là où `entiteByDay` attribue le jour — un client, ou `SPLIT:a:b`, une
 *     demi-journée chacun —, chaque client a pour cible sa part du total ; une
 *     correction n'est posée que si la cible diffère de ce que ses plages
 *     prévoient déjà ;
 *  3. une correction de la mission hors `entiteByDay` va à l'attributaire par
 *     défaut du jour ; un zéro, à tous ceux qui prévoyaient ce jour ;
 *  4. un client que l'ancienne application a cessé d'attribuer — ses jours
 *     donnés à un autre après son dernier jour — n'a plus de plage au-delà :
 *     `arretDuClient` le lit arrêté, et ses jours de semaine passent au client
 *     suivant.
 *
 * La somme des clients, jour par jour, est le total d'hier : c'est ce que
 * `verifierAbsenceDePerte` contrôle, mois par mois.
 */
function repartirEntreClients(
  m: Inconnu,
  brutes: readonly Inconnu[],
  rythmeMission: readonly Rythme[],
  ajustementsMission: Readonly<Record<string, AjustementJour>>,
  contexte: ContexteDeReprise
): {
  readonly rythmes: readonly Rythme[][];
  readonly ajustements: readonly Record<string, AjustementJour>[];
  readonly attribuees: number;
  readonly partagees: number;
  readonly inconnus: readonly string[];
} {
  const rang = new Map(brutes.map((e, i) => [texte(e['id']), i] as const).filter(([id]) => id !== ''));
  const semaines = brutes.map((e) => objet(e['joursParSemaine']));
  const tous = brutes.map((_, i) => i);
  const parDefaut = (jour: JourDeSemaine, actifs: readonly number[]): number =>
    actifs.find((i) => nombre(semaines[i]?.[jour]) > 0) ?? actifs[0] ?? 0;
  const sansSemaine = (i: number) => !JOURS_SEMAINE.some((js) => nombre(semaines[i]?.[js]) > 0);

  const attributions = attributionsDeLaMission(m);
  const bornes = [
    ...rythmeMission.flatMap((r) => [r.du, r.au]),
    ...Object.keys(ajustementsMission), ...attributions.keys()
  ].sort() as DateISO[];
  if (bornes.length === 0) {
    return {
      rythmes: brutes.map(() => []), ajustements: brutes.map(() => ({})),
      attribuees: 0, partagees: 0, inconnus: []
    };
  }
  const dates = datesDe(bornes[0] as DateISO, bornes[bornes.length - 1] as DateISO);
  const feries = feriesDe(dates);
  const total = planifier(dates, {
    rythmes: rythmeMission, ajustements: ajustementsMission, feries, conges: contexte.conges
  });

  const inconnus = new Set<string>();
  /** Qui reçoit quelle part d'un jour travaillé, parmi les clients encore actifs. */
  const partsDuJour = (date: DateISO, actifs: readonly number[]): [number, number][] => {
    const qui = attributions.get(date);
    const jour = jourDeSemaine(date);
    if (qui === undefined) return [[parDefaut(jour, actifs), 1]];
    const ids = qui.startsWith('SPLIT:') ? qui.slice(6).split(':') : [qui];
    return ids.map((id) => {
      const i = rang.get(id);
      if (i === undefined) inconnus.add(id);
      return [i ?? parDefaut(jour, actifs), 1 / ids.length];
    });
  };

  /* Premier passage, tous actifs : le dernier jour de chacun jusqu'à la
     dernière journée attribuée, et les jours où un autre a pris le sien. */
  const derniereAttribuee = [...attributions.keys()].sort().pop() ?? '';
  const dernierJour: (DateISO | undefined)[] = brutes.map(() => undefined);
  const evinces: [number, DateISO][] = [];
  let attribuees = 0;
  let partagees = 0;
  for (const j of total) {
    if (j.retenu <= 0 || j.date > derniereAttribuee) continue;
    const parts = partsDuJour(j.date, tous);
    for (const [i] of parts) dernierJour[i] = j.date;
    if (!attributions.has(j.date)) continue;
    attribuees += 1;
    if (parts.length > 1) partagees += 1;
    /* Évincé : un autre a pris un jour qui lui revenait par défaut — ou, sans
       semaine type, n'importe quel jour attribué où il n'est plus. */
    const attendu = parDefaut(jourDeSemaine(j.date), tous);
    for (const i of tous) {
      if (parts.some(([k]) => k === i)) continue;
      if (i === attendu || sansSemaine(i)) evinces.push([i, j.date]);
    }
  }
  const arret = tous.map((i) => {
    const fin = dernierJour[i];
    return fin !== undefined && evinces.some(([k, d]) => k === i && d > fin) ? fin : undefined;
  });
  const actifsLe = (date: DateISO) =>
    tous.filter((i) => arret[i] === undefined || date <= (arret[i] as DateISO));

  /* (1) Les plages : chaque période, coupée au lendemain de chaque arrêt. */
  const coupures = [...new Set(arret.filter((d): d is DateISO => d !== undefined)
    .map((d) => decaler(d, 1)))].sort();
  const rythmes: Rythme[][] = brutes.map(() => []);
  for (const p of rythmeMission) {
    const debuts = [p.du, ...coupures.filter((c) => c > p.du && c <= p.au)];
    debuts.forEach((du, k) => {
      const au = k + 1 < debuts.length ? decaler(debuts[k + 1] as DateISO, -1) : p.au;
      const actifs = actifsLe(au);
      for (const i of actifs) {
        const parJour: Record<string, number> = {};
        for (const js of JOURS_SEMAINE) {
          const q = p.parJour[js] ?? 0;
          if (q > 0 && parDefaut(js, actifs) === i) parJour[js] = q;
        }
        rythmes[i]?.push({ du, au, parJour, tjm: p.tjm });
      }
    });
  }

  /* (2)(3) Les corrections : la part de chacun, là où ses plages ne la prévoient pas. */
  const cibles: Record<string, number>[] = brutes.map(() => ({}));
  for (const j of total) {
    if (j.retenu <= 0) continue;
    for (const [i, part] of partsDuJour(j.date, actifsLe(j.date))) {
      const c = cibles[i] as Record<string, number>;
      c[j.date] = (c[j.date] ?? 0) + j.retenu * part;
    }
  }
  const ajustements = brutes.map((_, i) => {
    const prevu = planifier(dates, {
      rythmes: rythmes[i] ?? [], ajustements: {}, feries, conges: contexte.conges
    });
    const poses: Record<string, AjustementJour> = {};
    for (const j of prevu) {
      const cible = cibles[i]?.[j.date] ?? 0;
      if (cible !== j.retenu) poses[j.date] = { quotite: cible };
    }
    return poses;
  });

  return { rythmes, ajustements, attribuees, partagees, inconnus: [...inconnus] };
}

function rythmesDeLaMission(m: Inconnu): Rythme[] {
  const rythmes: Rythme[] = [];

  for (const pBrut of tableau(m['periodes'])) {
    const p = objet(pBrut);
    const du = dateOuNull(p['debut']);
    const au = dateOuNull(p['fin']);
    if (du === null || au === null) continue;

    const brut = objet(p['joursMap']);
    const parJour: Record<string, number> = {};
    for (const j of JOURS_SEMAINE) {
      const q = nombre(brut[j]);
      if (q > 0) parJour[j] = q;
    }

    // Repli sur `joursSemaine` quand `joursMap` manque.
    if (Object.keys(parJour).length === 0 && nombre(p['joursSemaine']) > 0) {
      for (const j of ['lun', 'mar', 'mer', 'jeu', 'ven']) parJour[j] = 1;
    }

    const tjm = nombre(p['tjm']);
    rythmes.push({ du, au, parJour, tjm: tjm > 0 ? euros(tjm) : null });
  }

  return rythmes;
}

/**
 * Les ajustements : ce qui a réellement été travaillé.
 *
 * L'ancienne application les range par mois, dans `mission.lignes[].
 * ajustements`. Le nouveau schéma les met à plat par date : un ajustement
 * n'appartient pas à un mois, il appartient à un jour, et les regrouper
 * obligeait à retrouver la ligne avant de lire la valeur.
 *
 * Une quotité à zéro est CONSERVÉE. C'est même le cas le plus important :
 * elle dit « ce jour-là, prévu par le rythme, je n'ai pas travaillé ». La
 * filtrer laisserait le rythme le remettre, et le CRA facturerait un jour qui
 * n'a pas eu lieu.
 */
function ajustementsDeLaMission(m: Inconnu): Record<string, AjustementJour> {
  const parDate: Record<string, AjustementJour> = {};

  for (const ligneBrute of tableau(m['lignes'])) {
    const ajustements = objet(objet(ligneBrute)['ajustements']);
    for (const [date, valeur] of Object.entries(ajustements)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (typeof valeur !== 'number' || !Number.isFinite(valeur)) continue;
      /* Ni créneau ni lieu : l'ancienne application ne les connaissait pas, et
         les inventer poserait des matinées que personne n'a saisies. Une
         journée sans créneau se lit « 1 j » sans position — c'est la vérité. */
      parDate[date] = { quotite: valeur };
    }
  }

  return parDate;
}

/**
 * Réunit deux sources de congés sans jamais compter un jour deux fois.
 *
 * La quotité la plus forte l'emporte : si une source dit demi-journée et
 * l'autre journée entière, retenir la moitié amputerait le solde de congés
 * de l'utilisateur.
 */
function fusionnerConges(a: readonly Conge[], b: readonly Conge[]): Conge[] {
  const parDate = new Map<string, Conge>();
  for (const c of [...a, ...b]) {
    const existant = parDate.get(c.date);
    if (existant === undefined || c.quotite > existant.quotite) parDate.set(c.date, c);
  }
  return [...parDate.values()].sort((x, y) => x.date.localeCompare(y.date));
}

function extraireConges(parMois: Inconnu): Conge[] {
  const dates = new Set<string>();
  for (const [m, jours] of Object.entries(parMois)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) continue;
    const dansLeMois = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
    for (const jourBrut of tableau(jours)) {
      const jour = Math.trunc(nombre(jourBrut));
      if (jour < 1 || jour > dansLeMois) continue;
      dates.add(`${m}-${String(jour).padStart(2, '0')}`);
    }
  }
  return [...dates].sort().map((d) => ({ date: d as DateISO, quotite: 1 }));
}

/**
 * Extrait les dépenses des mouvements de trésorerie de l'ancienne structure.
 *
 * L'ancien modèle ne connaissait pas la dépense : il avait des « mouvements »
 * de trésorerie, dont certains de type `Charge`. Ces mouvements portaient un
 * montant, une TVA déductible calculée à la saisie et un mois — mais **aucune
 * pièce**, aucun fournisseur, aucune provenance. C'est ce que l'audit
 * comptable relevait : la TVA était annoncée déductible sans qu'aucun
 * justificatif n'existe nulle part.
 *
 * La migration ne peut pas inventer les pièces manquantes. Elle fait la seule
 * chose honnête : reprendre les montants, poser `justificatifId: null`, et
 * laisser le domaine en tirer la conséquence — cette TVA n'est pas
 * récupérable tant que la pièce n'est pas déposée. L'écran Achats chiffre
 * alors ce que l'absence de pièces coûte, au lieu de la passer sous silence.
 */
/**
 * La catégorie d'un mouvement `Charge` de l'ancienne trésorerie, traduite en
 * nature de dette — ou `null` si c'est une vraie dépense professionnelle.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE TRI N'EST PAS UN DÉTAIL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application rangeait tout sous « Charge » : cotisations URSSAF,
 * TVA reversée, avis d'impôt, CFE — et abonnements logiciels. La migration
 * les reprenait TOUS en dépenses.
 *
 * Or une cotisation sociale n'est pas un achat. En micro, elle n'est pas
 * déductible — l'abattement forfaitaire en tient lieu — et elle ne porte
 * aucune TVA. Les importer en dépenses gonflait l'écran Achats de lignes qui
 * n'y ont pas leur place, et leur faisait réclamer un justificatif de TVA
 * qu'elles n'auront jamais.
 *
 * Elles deviennent donc des ÉCHÉANCES payées, ce qu'elles sont : un appel
 * reçu, et honoré.
 */
function natureDeLaCategorie(categorie: string): NatureDette | null {
  const c = categorie.trim().toLowerCase();
  if (c.startsWith('urssaf')) return 'urssaf';
  if (c.startsWith('tva')) return 'tva';
  if (c === 'cfe') return 'cfe';
  if (c === 'cfp') return 'cfp';
  // « IR », « Impôt PL », « Impôt sur le revenu », « IR Estimé »… L'ancienne
  // application employait plusieurs libellés pour la même dette.
  if (c.startsWith('ir') || c.includes('impôt') || c.includes('impot')) return 'impot';
  return null;
}

/**
 * Les échéances reprises des mouvements `Charge` de nature fiscale ou sociale.
 *
 * Elles arrivent PAYÉES : le mouvement existait parce que l'argent était
 * sorti. Une échéance payée ne pèse plus sur les provisions — le solde
 * bancaire la reflète déjà.
 */
function extraireEcheances(mouvements: unknown[], anomalies: Anomalie[]): Echeance[] {
  const echeances: Echeance[] = [];
  mouvements.forEach((mvBrut, i) => {
    const mv = objet(mvBrut);
    if (texte(mv['type']) !== 'Charge') return;
    const nature = natureDeLaCategorie(texte(mv['categorie']));
    if (nature === null) return;

    const date = dateOuNull(mv['date']) ?? premierJourDuMois(texte(mv['mois']));
    if (date === null) {
      anomalies.push({
        gravite: 'avertissement',
        message: `Échéance « ${texte(mv['description']) || i + 1} » sans date exploitable : `
          + 'elle est datée d\'aujourd\'hui et reste à corriger.'
      });
    }

    echeances.push({
      id: texte(mv['id']) || `ech-${i}`,
      nature,
      // Une charge sociale ou fiscale n'a pas de TVA : le TTC EST le montant.
      montant: euros(nombre(mv['montantTTC']) || nombre(mv['montant'])),
      // La date du mouvement est celle du PAIEMENT. La date d'appel, elle,
      // n'existait nulle part dans l'ancien modèle : on retient la même, et
      // c'est la seule chose honnête à faire.
      echeanceLe: date ?? (new Date().toISOString().slice(0, 10) as DateISO),
      payeeLe: date ?? (new Date().toISOString().slice(0, 10) as DateISO),
      // Le montant appelé et le montant payé coïncident : l'ancien modèle
      // n'en portait qu'un seul.
      montantPaye: null
    });
  });

  if (echeances.length > 0) {
    anomalies.push({
      gravite: 'avertissement',
      message: `${echeances.length} charge(s) fiscale(s) ou sociale(s) reprise(s) en `
        + 'échéances PAYÉES, et non en dépenses : une cotisation n\'est pas un achat, '
        + 'elle n\'est pas déductible en micro et ne porte aucune TVA. Les échéances '
        + 'encore à payer sont à saisir depuis l\'écran Obligations.'
    });
  }
  return echeances;
}

function extraireDepenses(mouvements: unknown[], anomalies: Anomalie[]): Depense[] {
  const depenses: Depense[] = [];
  mouvements.forEach((mvBrut, i) => {
    const mv = objet(mvBrut);
    if (texte(mv['type']) !== 'Charge') return;
    // Les charges fiscales et sociales partent en échéances, pas ici.
    if (natureDeLaCategorie(texte(mv['categorie'])) !== null) return;

    // L'ancien modèle stockait le HT dans `montant` et le TTC à part, ce
    // dernier n'étant renseigné que si la saisie s'était faite en TTC.
    const ttc = nombre(mv['montantTTC']) || nombre(mv['montant']);
    // `tvaRate` était en points de pourcentage (20), pas en ratio (0,20).
    const taux = nombre(mv['tvaRate']) / 100;

    const payeeLe = dateOuNull(mv['date']) ?? premierJourDuMois(texte(mv['mois']));
    if (payeeLe === null) {
      anomalies.push({
        gravite: 'avertissement',
        message: `Charge « ${texte(mv['description']) || i + 1} » sans date exploitable : `
          + 'la date de paiement est à ressaisir. Sans elle, la dépense ne peut être '
          + 'rattachée ni à un exercice, ni à un régime de TVA.'
      });
    }

    depenses.push({
      id: texte(mv['id']) || `dep-${i}`,
      libelle: texte(mv['description']),
      // Le fournisseur n'existait pas ; la catégorie en tient lieu le temps
      // que l'utilisateur le renseigne. La perdre serait pire.
      fournisseur: texte(mv['categorie']),
      // Aucune provenance n'était saisie : tout est réputé français, ce qui
      // était l'hypothèse implicite de l'ancienne application. Les achats
      // hors de France sont à requalifier à la main.
      provenance: 'france',
      montantTtc: euros(ttc),
      tauxTva: ratio(taux),
      payeeLe,
      justificatifId: null,
      rapprochement: 'en_attente',
      // Les noms de même sens se traduisent ; « Autres », « Banque » et le reste
      // restent non classés — voir `categorieDepuisLegacy`.
      categorie: categorieDepuisLegacy(texte(mv['categorie']))
    });
  });

  if (depenses.length > 0) {
    anomalies.push({
      gravite: 'avertissement',
      message: `${depenses.length} charge(s) reprise(s) en dépenses, toutes sans `
        + 'justificatif : l\'ancien modèle n\'en conservait aucun. La TVA de ces '
        + 'dépenses n\'est pas récupérable tant que la pièce n\'est pas déposée.'
    });
  }
  return depenses;
}

/**
 * Repli sur le premier jour quand seul le mois était connu.
 *
 * Le mois est l'information que l'ancienne application saisissait réellement ;
 * le premier du mois ne fabrique donc pas une période, il en choisit un jour à
 * l'intérieur de celle qui était connue. Quand même le mois manque, la
 * fonction rend `null` plutôt qu'une date d'apparence plausible.
 */
function premierJourDuMois(m: string): DateISO | null {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? `${m}-01` as DateISO : null;
}

function convertir(legacy: Inconnu, anomalies: Anomalie[], champsNonRepris: string[]): Faits {
  const c = objet(legacy['c']);
  const t = objet(legacy['t']);
  const missionsBrutes = tableau(legacy['m']);
  const clientsBruts = tableau(legacy['cl']);

  const clients: Client[] = clientsBruts.map((cliBrut, i) => {
    const cli = objet(cliBrut);
    return {
      id: texte(cli['id']) || `cli-${i}`,
      nom: texte(cli['nom']),
      adresse: texte(cli['adresse']),
      siret: texte(cli['siret']),
      email: texte(cli['email']),
      /* L'ancienne application ne connaissait qu'un nombre de jours, appliqué
         par simple addition. On traduit donc vers une formule « nets » et non
         « fin de mois » : traduire un ancien 30 par « 30 jours fin de mois »
         aurait décalé de plusieurs semaines l'échéance de factures déjà
         émises, sous couvert de les corriger. */
      delaiPaiement: formuleDepuisJours(nombre(cli['delaiPaiement'])),
      // L'ancien modèle ne connaissait ni pays ni numéro de TVA du client :
      // il ne pouvait donc pas voir qu'une déclaration européenne de services
      // était due. Les champs sont créés vides, et tout client est réputé
      // français jusqu'à ce que l'utilisateur en décide autrement.
      pays: texte(cli['pays']),
      tvaIntracom: texte(cli['tvaIntracom'])
    };
  });

  const parNom = new Map(clients.map((cli) => [cli.nom, cli.id]));
  // Les deux sources sont réunies : `mission.congesDates` est celle que
  // l'application alimente, `treasury.conges` un format plus ancien qu'on
  // ne perd pas pour rien. Lus AVANT les missions : la répartition des
  // journées entre clients opérationnels compte un jour de congé comme le
  // planning le comptera.
  const conges = fusionnerConges(
    congesDesMissions(missionsBrutes), extraireConges(objet(t['conges']))
  );
  const contexte: ContexteDeReprise = {
    conges: Object.fromEntries(conges.map((c) => [c.date, c.quotite]))
  };

  const missions: Mission[] = missionsBrutes.map((mBrut, i) => {
    const m = objet(mBrut);
    const nom = texte(m['client']);
    const statutBrut = texte(m['statut']);
    // Le rattachement se fait par nom, l'ancien modèle ne portant pas
    // d'identifiant de client sur la mission. Un nom non retrouvé n'est pas
    // une perte : il est conservé en clair dans `clientNom`.
    const clientId = parNom.get(nom);
    if (nom !== '' && clientId === undefined) {
      anomalies.push({
        gravite: 'avertissement',
        message: `Mission « ${texte(m['description']) || i + 1} » : client « ${nom} » `
          + `absent de la liste des clients. Le nom est conservé, le rattachement est à refaire.`
      });
    }
    return {
      id: texte(m['id']) || `mis-${i}`,
      clientId: clientId ?? null,
      clientNom: nom,
      description: texte(m['description']),
      tjm: euros(nombre(m['tjm'])),
      entites: entitesDeLaMission(m, `mission-${i}`, contexte, anomalies, champsNonRepris),
      debut: dateOuNull(m['debut']),
      fin: dateOuNull(m['fin']),
      statut: statutMission(statutBrut),
      // Schéma 27 : l'ancienne version ne connaissait ni volume commandé, ni
      // préavis, ni reconduction, ni probabilité. L'absence se dit `null`,
      // comme à la migration de schéma — jamais un zéro qui solderait la mission.
      joursCommandes: null, preavisFinJours: null, reconduction: null, probabilite: null
    };
  });

  // Champs de l'ancienne trésorerie qu'aucun champ du nouveau schéma n'accueille.
  // Ils sont listés au lieu d'être perdus en silence.
  for (const champ of ['rendementActif', 'rendementTaux', 'rendementHistorique', 'actionsDone', 'paidCharges']) {
    if (champ in t) champsNonRepris.push(`treasury.${champ}`);
  }
  // Des mouvements, seules les charges sont reprises — en dépenses. Les autres
  // (salaires, apports) n'ont pas encore de place dans le nouveau schéma, et
  // le taire les ferait disparaître sans trace.
  const mouvements = tableau(t['mouvements']);
  const depenses = extraireDepenses(mouvements, anomalies);
  const echeances = extraireEcheances(mouvements, anomalies);
  const recettes = extraireRecettes(missionsBrutes, anomalies);
  if (mouvements.length > depenses.length + echeances.length) {
    champsNonRepris.push('treasury.mouvements (hors charges)');
  }

  // Par le comblement de schéma, comme tout bloc adopté : la conversion ne
  // posait pas les champs de recette apparus aux schémas 9 à 16 (échéance,
  // envoi, relances, TVA, pièce), et `remplacerParBundle` persistait ces
  // recettes incomplètes. L'échéance de chaque facture reprise était alors
  // recalculée d'après la formule du client à chaque lecture — ce que le
  // fait stocké existe pour empêcher. Trouvé par le jeu d'essai (lot 4).
  return completerFaits({
    version: VERSION_SCHEMA,
    entreprise: {
      ...entrepriseVide(),
      nom: texte(c['nom']),
      siret: texte(c['siret']),
      debutActivite: dateOuNull(c['debut']),
      typeActivite: typeActivite(c['typeActivite']),
      // Pas de `caisseRetraite` : l'ancienne version ne connaissait que la SSI
      // (aucune Cipav dans `index.html`), et `entrepriseVide` la pose. Une
      // caisse devinée d'après l'activité affilierait à la mauvaise.
      acre: booleen(c['acre']),
      versementLiberatoire: booleen(c['prelevementLiberatoire']),
      tvaDepuis: moisOuNull(c['tvaDepuis']),
      tvaIntracom: texte(c['tvaIntracom']),
      iban: texte(c['iban']),
      bic: texte(c['bic']),
      adresse: texte(c['adresse']),
      codePostal: texte(c['codePostal']),
      ville: texte(c['ville']),
      codeApe: texte(c['codeApe']),
      email: texte(c['email']),
      telephone: texte(c['telephone']),
      urssafPeriodicite: periodicite(c['urssafPeriodicite']),
      onboardingFait: booleen(c['onboardingDone'])
    },
    clients,
    missions,
    recettes,
    depenses,
    conges,
    // L'ancienne application produisait un CRA en liste de numéros de jours,
    // sans phrase de tâches accomplies : il n'y a rien à reprendre, et une
    // note inventée depuis la description de mission dirait la même chose pour
    // les douze mois du contrat.
    notesCra: [],
    // L'ancienne application rapprochait contre un relevé importé à la main,
    // jamais contre un compte relié. Aucun fait ne permet de dire qu'un compte
    // l'est : on part de `false`, l'utilisateur le renseignera.
    // L'ancienne application n'importait pas de relevé : elle appariait des
    // opérations saisies à la main, sans les conserver comme des faits.
    mouvementsBancaires: [],
    // L'ancien modèle n'avait pas de barème éditable : les taux y étaient en
    // dur dans le code. Rien à reprendre.
    periodesUrssafAjoutees: [],
    soldeInitial: euros(nombre(t['soldeInitial'])),
    /*
     * LE SOLDE REPRIS EST DATÉ, ET C'EST CE QUI LE REND UTILISABLE.
     *
     * ─────────────────────────────────────────────────────────────────────
     * CE QUE `null` PRODUISAIT
     * ─────────────────────────────────────────────────────────────────────
     *
     * Cette date valait `null`, au motif que l'ancienne application « ne
     * datait jamais son solde ». C'était vrai de la LETTRE du champ et faux
     * de son sens, et un dossier réel l'a montré : après reprise, le solde
     * affichait le solde initial de l'ancienne version — quelques dizaines
     * d'euros — et n'en bougeait plus. Sans date, `soldeDerive` s'abstient ;
     * l'abstention est le bon réflexe face à l'inconnu, mais ici la date
     * n'était pas inconnue.
     *
     * Tout en découlait, et rien ne désignait la cause : disponible
     * lourdement négatif, « il manque tant » sur des provisions en réalité
     * couvertes, versable à zéro, autonomie à zéro mois. L'utilisateur a
     * résumé cela par « je ne comprends pas les données », et il avait
     * raison — l'écran était cohérent avec lui-même et faux.
     *
     * ─────────────────────────────────────────────────────────────────────
     * L'ANCIEN SOLDE INITIAL EST UN POINT DE DÉPART, PAS UN INSTANTANÉ
     * ─────────────────────────────────────────────────────────────────────
     *
     * L'ancienne application affichait côte à côte « solde initial »,
     * « encaissé », « charges payées » : c'est une ACCUMULATION, et son
     * premier terme est le solde d'avant la première opération connue. Sa
     * date n'était pas écrite parce qu'elle était implicite, pas parce
     * qu'elle n'existait pas.
     *
     * On la retrouve donc plutôt que de l'inventer : la VEILLE du plus ancien
     * fait repris. La veille, et non le jour même — la dérivation ne compte
     * que ce qui suit strictement la date, et un encaissement tombant
     * exactement ce jour-là serait perdu.
     *
     * Un dossier sans aucun fait daté ne donne rien à ancrer : la date reste
     * `null` et l'abstention reprend ses droits, comme il se doit.
     */
    soldeInitialAu: veilleDuPremierFait(recettes, depenses, echeances),
    // La réserve unifiée (D4) reprend le plancher de compte de l'ancienne
    // version, seule des trois implémentations concurrentes à être un montant.
    // Le seul réglage de prudence de l'ancienne version, un plancher en euros.
    // Elle n'avait aucune part gardée : `partGardeeRetiree` reste nulle
    // (`entrepriseVide`), et rien n'est à dire à la reprise (décision 24).
    reserve: euros(nombre(t['reserveCompte'])),
    besoinMensuel: euros(nombre(t['salaireEstime'])),
    // L'ancienne application écrivait `0` pour « pas d'objectif », et son
    // graphe testait `GOAL_CA > 0` pour décider de tracer la ligne. Le nouveau
    // schéma dit la même chose avec `null` — reprendre le zéro tel quel aurait
    // fabriqué un objectif de zéro euro, atteint par construction.
    objectifCaAnnuel: nombre(legacy['goalCA']) > 0
      ? euros(nombre(legacy['goalCA']))
      : null,
    // Aucune période n'était marquée comme déclarée dans l'ancien modèle :
    // ce fait n'y existait pas. Il devra être renseigné par l'utilisateur,
    // sinon le volet 2 des provisions surestimera la dette.
    periodesDeclarees: [],
    echeances,
    configImpotBrute: objet(legacy['ir']),
    // Les trois faits du foyer fiscal sortent de cette même structure, par la
    // règle du schéma — jamais par une seconde lecture écrite ici. La donnée
    // brute reste conservée à côté : elle porte l'historique par année que les
    // trois faits, eux, ne gardent pas.
    ...foyerFiscalDepuisConfigImpot(objet(legacy['ir'])),
    // L'ancienne application ne connaissait pas la situation du foyer : elle
    // ignorait la décote. Rien à reprendre, donc rien à deviner.
    impositionCommune: null
  });
}

/**
 * La veille du plus ancien fait daté du dossier.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TOUTES LES DATES QUI COMPTENT, ET SEULEMENT CELLES-LÀ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * On retient exactement les dates que `soldeDerive` regarde : un
 * ENCAISSEMENT de recette, un PAIEMENT de dépense, un PAIEMENT d'échéance.
 * Pas la date d'émission d'une facture ni celle d'exigibilité d'une
 * échéance : elles ne déplacent pas d'argent, et ancrer le solde sur elles
 * le ferait démarrer avant le premier mouvement réel — sans conséquence sur
 * le total, mais en affichant une date que rien ne justifie.
 *
 * `null` quand rien n'est daté : il n'y a alors aucune accumulation à
 * ancrer, et l'abstention de `soldeDerive` est la bonne réponse.
 */
function veilleDuPremierFait(
  recettes: readonly Recette[],
  depenses: readonly Depense[],
  echeances: readonly Echeance[]
): DateISO | null {
  const dates = [
    ...recettes.map((r) => r.encaisseeLe),
    ...depenses.map((d) => d.payeeLe),
    ...echeances.map((e) => e.payeeLe)
  ].filter((d): d is DateISO => d !== null);

  if (dates.length === 0) return null;

  // Comparaison de chaînes : le format ISO se trie dans l'ordre du temps,
  // et passer par des `Date` rouvrirait la question du fuseau pour rien.
  const premiere = dates.reduce((a, b) => (a < b ? a : b));
  const veille = new Date(`${premiere}T00:00:00Z`);
  veille.setUTCDate(veille.getUTCDate() - 1);
  return veille.toISOString().slice(0, 10) as DateISO;
}

/**
 * Convertit un bundle en faits, avec son rapport.
 *
 * Exposé pour que les données venues de Supabase passent par EXACTEMENT la
 * même conversion que celles du navigateur. Deux chemins de conversion
 * distincts finiraient par diverger, et l'application dirait alors deux choses
 * différentes selon l'origine de la donnée — le genre d'écart que l'audit a
 * relevé partout dans l'ancienne version.
 */
export function convertirBundle(
  bundle: Readonly<Record<string, unknown>>
): { readonly faits: Faits; readonly rapport: RapportMigration } {
  const anomalies: Anomalie[] = [];
  const champsNonRepris: string[] = [];
  const faits = convertir(bundle as Inconnu, anomalies, champsNonRepris);

  return {
    faits,
    rapport: {
      aDesDonneesLegacy: true,
      dejaMigre: false,
      comptes: {
        clients: faits.clients.length,
        missions: faits.missions.length,
        recettes: faits.recettes.length,
        depenses: faits.depenses.length,
        periodesDeclarees: faits.periodesDeclarees.length
      },
      anomalies,
      champsNonRepris
    }
  };
}

/** Rapport à blanc. N'écrit rien, ne modifie rien. */
export function analyser(stockage: Stockage): RapportMigration {
  const dejaMigre = stockage.getItem(CLE_STOCKAGE) !== null;
  const legacy = lireLegacy(stockage);

  if (legacy === null) {
    return {
      aDesDonneesLegacy: false, dejaMigre,
      comptes: { clients: 0, missions: 0, recettes: 0, depenses: 0, periodesDeclarees: 0 },
      anomalies: stockage.getItem(CLE_BUNDLE_LEGACY) !== null
        ? [{ gravite: 'bloquante', message: 'Données de l\'ancienne application illisibles (JSON invalide).' }]
        : [],
      champsNonRepris: []
    };
  }

  const anomalies: Anomalie[] = [];
  const champsNonRepris: string[] = [];
  const faits = convertir(legacy, anomalies, champsNonRepris);

  anomalies.push({
    gravite: 'avertissement',
    message: 'Aucune période déclarée n\'existe dans l\'ancien modèle. Tant qu\'elles ne '
      + 'sont pas renseignées, le dû est surestimé : les recettes déjà déclarées y sont '
      + 'encore comptées.'
  });

  return {
    aDesDonneesLegacy: true,
    dejaMigre,
    comptes: {
      clients: faits.clients.length,
      missions: faits.missions.length,
      recettes: faits.recettes.length,
      depenses: faits.depenses.length,
      periodesDeclarees: faits.periodesDeclarees.length
    },
    anomalies,
    champsNonRepris
  };
}

/**
 * Invariant d'absence de perte, vérifié par les tests.
 *
 * Compare ce que contenait l'ancienne structure et ce qui se retrouve dans
 * les faits migrés. Renvoie la liste des pertes ; vide si tout est passé.
 */
export function verifierAbsenceDePerte(legacy: Inconnu, faits: Faits): readonly string[] {
  const pertes: string[] = [];
  const missionsBrutes = tableau(legacy['m']);
  const clientsBruts = tableau(legacy['cl']);

  if (faits.clients.length !== clientsBruts.length) {
    pertes.push(`Clients : ${clientsBruts.length} en entrée, ${faits.clients.length} en sortie.`);
  }
  if (faits.missions.length !== missionsBrutes.length) {
    pertes.push(`Missions : ${missionsBrutes.length} en entrée, ${faits.missions.length} en sortie.`);
  }

  const facturesAttendues = missionsBrutes.reduce<number>(
    (n, m) => n + tableau(objet(m)['factures']).length, 0
  );
  if (faits.recettes.length !== facturesAttendues) {
    pertes.push(`Recettes : ${facturesAttendues} factures en entrée, ${faits.recettes.length} en sortie.`);
  }

  const totalEntree = missionsBrutes.reduce<number>(
    (somme, m) => somme + tableau(objet(m)['factures']).reduce<number>(
      // Même champ que la conversion — `ht`. Lire ici un nom différent
      // ferait comparer zéro à zéro, et ce contrôle conclurait « aucune
      // perte » sur une migration qui n'a rien repris. C'est exactement ce
      // qui s'est produit.
      (s, f) => s + nombre(
        objet(f)['ht'] ?? objet(f)['montantHT'] ?? objet(f)['montant'] ?? objet(f)['total']
      ), 0
    ), 0
  );
  const totalSortie = faits.recettes.reduce<number>((s, r) => s + r.montant, 0);
  if (Math.abs(totalEntree - totalSortie) > 0.01) {
    pertes.push(`Montant total des recettes : ${totalEntree} en entrée, ${totalSortie} en sortie.`);
  }

  // Les charges de l'ancienne trésorerie se répartissent entre DEUX
  // destinations : les fiscales et sociales deviennent des échéances payées,
  // les autres des dépenses. Le contrôle porte donc sur la somme des deux —
  // ne compter que les dépenses ferait crier à la perte à chaque cotisation
  // correctement triée.
  //
  // Il porte sur le NOMBRE et pas sur le montant : le TTC reconstitué diffère
  // légitimement du HT stocké côté legacy.
  const chargesBrutes = tableau(objet(legacy['t'])['mouvements'])
    .filter((mv) => texte(objet(mv)['type']) === 'Charge');
  const reprises = faits.depenses.length + faits.echeances.length;
  if (reprises !== chargesBrutes.length) {
    pertes.push(
      `Charges : ${chargesBrutes.length} en entrée, ${reprises} en sortie `
      + `(${faits.depenses.length} dépense(s), ${faits.echeances.length} échéance(s)).`
    );
  }

  pertes.push(...journeesPerdues(missionsBrutes, faits));
  return pertes;
}

/**
 * Les journées d'hier et d'aujourd'hui, mission par mission et mois par mois.
 *
 * Les comptes ci-dessus ne voyaient pas les journées : une mission à deux
 * clients pouvait en gagner une demie par semaine, ou les compter toutes deux
 * fois, et le contrôle concluait « aucune perte ». Le total d'hier se lit sur
 * la mission — son rythme et ses corrections, fériés et congés déduits —,
 * celui d'aujourd'hui sur la somme de ses clients opérationnels.
 */
function journeesPerdues(missionsBrutes: readonly unknown[], faits: Faits): string[] {
  const pertes: string[] = [];
  const conges = Object.fromEntries(faits.conges.map((c) => [c.date, c.quotite]));
  missionsBrutes.forEach((mBrut, i) => {
    const m = objet(mBrut);
    const migree = faits.missions.find((x) => x.id === (texte(m['id']) || `mis-${i}`));
    if (migree === undefined) return;
    const ancien = { rythmes: rythmesDeLaMission(m), ajustements: ajustementsDeLaMission(m) };
    const bornes = [ancien, ...migree.entites]
      .flatMap((f) => [...f.rythmes.flatMap((r) => [r.du, r.au]), ...Object.keys(f.ajustements)])
      .sort() as DateISO[];
    if (bornes.length === 0) return;
    const dates = datesDe(bornes[0] as DateISO, bornes[bornes.length - 1] as DateISO);
    const feries = feriesDe(dates);
    const parMois = new Map<string, [number, number]>();
    const compter = (f: Pick<ClientOperationnel, 'rythmes' | 'ajustements'>, cote: 0 | 1) => {
      for (const j of planifier(dates, { ...f, feries, conges })) {
        const mois = j.date.slice(0, 7);
        const acc = parMois.get(mois) ?? [0, 0];
        acc[cote] += j.retenu;
        parMois.set(mois, acc);
      }
    };
    compter(ancien, 0);
    for (const e of migree.entites) compter(e, 1);
    for (const [mois, [avant, apres]] of parMois) {
      if (Math.abs(avant - apres) > 0.001) {
        pertes.push(`Journées de la mission « ${migree.description || migree.clientNom} », ${mois} : `
          + `${avant} en entrée, ${apres} en sortie.`);
      }
    }
  });
  return pertes;
}

/**
 * Reprend les données de l'ancienne application, instantané compris.
 *
 * Appelée seulement après que `migrer()` a rendu `reprise-requise`, donc
 * seulement quand le stockage de la nouvelle version est absent.
 */
export function reprendreLegacy(stockage: Stockage): ResultatMigration {
  const rapport = analyser(stockage);
  const bloquantes = rapport.anomalies.filter((a) => a.gravite === 'bloquante');
  if (bloquantes.length > 0) {
    return { statut: 'echec', motif: bloquantes.map((a) => a.message).join(' ') };
  }
  if (!rapport.aDesDonneesLegacy) {
    return { statut: 'echec', motif: 'Données de l\'ancienne application devenues illisibles.' };
  }

  const legacy = lireLegacy(stockage);
  if (legacy === null) {
    return { statut: 'echec', motif: 'Données de l\'ancienne application devenues illisibles.' };
  }

  // L'instantané est écrit AVANT les faits migrés, et cet ordre n'est pas
  // négociable.
  const echecArchive = archiverAvantReprise(stockage);
  if (echecArchive !== null) return { statut: 'echec', motif: echecArchive };

  const faits = convertir(legacy, [], []);
  try {
    stockage.setItem(CLE_STOCKAGE, JSON.stringify(faits));
  } catch {
    return {
      statut: 'echec',
      motif: 'Impossible d\'écrire les données migrées (stockage plein ?). L\'état '
        + 'd\'origine est intact et archivé.'
    };
  }

  return { statut: 'migre', faits, rapport };
}
