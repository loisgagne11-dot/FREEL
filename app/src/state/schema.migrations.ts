/**
 * Conversion des blocs de faits d'un schéma ANTÉRIEUR vers `VERSION_SCHEMA`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE MODULE EST SÉPARÉ DE `schema.ts`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Chaque fonction ici ne sert qu'UNE FOIS dans la vie d'un compte — au
 * premier chargement qui suit une mise à jour du schéma — et jamais à qui a
 * déjà le schéma courant, c'est-à-dire la majorité des ouvertures. Elles
 * embarquaient pourtant dans le paquet de PREMIER RENDU, aux côtés des types
 * et des valeurs par défaut que `schema.ts` garde et que tout le monde lit à
 * chaque démarrage.
 *
 * Le motif est le même que pour `infra/migration.legacy.ts`, dont l'en-tête
 * l'explique pour la reprise de l'ancienne application : ce module-ci est
 * chargé À LA DEMANDE. `infra/migration.ts` (`migrer`) ne fait que CONSTATER
 * qu'une conversion est nécessaire — il rend `migration-requise` sans jamais
 * l'importer — et c'est `state/store.ts` (`initialiser`, `adopterFaitsDistants`)
 * qui le charge alors, sur le même modèle que la reprise de l'ancienne
 * application : l'écran reste en phase « initial » le temps du chargement,
 * plutôt que d'afficher un état vide qu'on remplacerait une seconde plus tard.
 *
 * Un compte DÉJÀ au schéma courant passe par `completerFaitsCourants`, dans
 * `schema.ts` : une fusion de surface synchrone qui ne descend dans aucune
 * liste, parce qu'un compte courant n'a par construction plus de congé écrit
 * en chaîne nue ni d'ajustement en nombre — ces formes n'existent qu'à des
 * schémas que `VERSION_SCHEMA` a dépassés depuis longtemps.
 */

/* Le contrôle de ce qui vient d'ailleurs voyage avec les migrations : le
   magasin les charge au même moment, et un second chargement à la demande
   coûtait au paquet d'entrée ce qui le faisait dépasser (lot 59). */
export { motifRefusExterieur } from './schema.exterieur';
import { estCategorieDepense } from '../domain/calculs/depenses.categories';
import { type DateISO, type Euros, euros } from '../domain/types';
import type { MotifSansContrepartie, MouvementBancaire, PartImpot } from '../domain/calculs/banque';
import type { Compte } from '../domain/calculs/comptes';
import type { Depense } from '../domain/calculs/depenses';
import type { NatureDeclaration, PeriodeDeclaree } from '../domain/calculs/declarations.declarees';
import { ordreDesDeclarees, periodeSelonLeMoisDeLAppel } from '../domain/calculs/declarations';
import { LIEUX, type AjustementJour, type Ajustements, type Lieu, type Rythme } from '../domain/calculs/planning';
import type { Echeance } from '../domain/calculs/provisions';
import type { DestinataireCra, SuiviCra } from '../domain/calculs/suiviCra';
import {
  FORMULE_PAR_DEFAUT, echeanceDe, formuleDepuisJours, formuleOuNull
} from '../domain/calculs/delaiPaiement';
import {
  type Client, type ClientOperationnel, type Conge, type Entreprise, type Faits, type FoyerDeLAnnee,
  type Mission, type NoteCra, type Recette, VERSION_SCHEMA,
  entrepriseVide, faitsVides
} from './schema';
import { entiteVide } from './schema.entite';

/**
 * Convertit les congés du schéma 1 vers le schéma 2.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CAS QUI CASSE TOUT SI ON L'OUBLIE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le schéma 1 portait `conges: ['2026-08-10', …]` — de simples chaînes. Le
 * schéma 2 porte `{ date, quotite }`, pour tenir la demi-journée que
 * l'ancienne application gère depuis toujours.
 *
 * Tout bloc déjà enregistré — sur le poste comme sur le compte distant — est
 * au format 1. Le laisser passer tel quel donnerait des congés dont `date`
 * vaut `undefined` : le calendrier n'afficherait plus rien, le décompte
 * tomberait à zéro, et rien ne le signalerait. Une migration de schéma qu'on
 * oublie ne lève pas d'erreur, elle vide les données en silence.
 */
function congesDuSchema1(brut: unknown): readonly Conge[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((c): Conge[] => {
    if (typeof c === 'string') return [{ date: c as DateISO, quotite: 1 }];
    if (typeof c === 'object' && c !== null) {
      const o = c as Record<string, unknown>;
      if (typeof o['date'] !== 'string') return [];
      const q = typeof o['quotite'] === 'number' && Number.isFinite(o['quotite'])
        ? o['quotite'] : 1;
      return [{ date: o['date'] as DateISO, quotite: q }];
    }
    return [];
  });
}

/**
 * Complète les missions du schéma 1.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * COMBLER LA RACINE NE SUFFIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `completerFaits` fusionnait les défauts au premier niveau seulement : une
 * liste `missions` présente écrasait le défaut en bloc, y compris pour les
 * champs ajoutés au schéma 2 À L'INTÉRIEUR de chaque mission.
 *
 * Résultat constaté dans un vrai navigateur : `rythmes` valait `undefined`,
 * le planning lisait sa longueur, et l'écran Activité tombait entièrement —
 * pour tout compte enregistré avant le schéma 2, c'est-à-dire tous.
 *
 * La leçon est la même que pour les congés, un niveau plus bas : une
 * migration de schéma doit descendre jusqu'où les champs ont bougé.
 */
function missionsDuSchema1(brut: unknown): readonly Mission[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((m): Mission[] => {
    if (typeof m !== 'object' || m === null) return [];
    const o = m as Record<string, unknown>;
    const { rythmes: _r, ajustements: _a, ...reste } = o;
    return [{
      ...(reste as unknown as Mission),
      /* v23 → v24 : comblé à `commune`, ce que toute mission d'avant faisait.
         Une valeur qui n'est pas `par_client` ne vient d'aucun écran : la
         prendre pour un choix ferait éclater une facture d'agence. */
      facturation: o['facturation'] === 'par_client' ? 'par_client' : 'commune',
      ...carnetDuSchema26(o),
      entites: entitesDuSchema3(o)
    }];
  });
}

/**
 * v26 → v27 : le carnet de commandes, quatre champs DANS chaque mission.
 *
 * La fusion de surface ne les atteint pas — c'est l'invariant n° 5, une
 * septième fois. Comblés à `null` : aucune mission d'avant n'avait de volume
 * commandé, de préavis choisi, de reconduction ni de probabilité, et un zéro
 * dirait autre chose — « zéro jour commandé » ferait de chaque mission un
 * contrat déjà soldé, « préavis zéro » n'annoncerait jamais une fin.
 *
 * Une valeur hors de sa forme vient d'un fichier abîmé (le contrôle de ce qui
 * vient d'ailleurs l'a déjà refusée) : elle redevient l'absence, jamais une
 * valeur devinée.
 */
function carnetDuSchema26(o: Record<string, unknown>): Pick<
  Mission, 'joursCommandes' | 'preavisFinJours' | 'reconduction' | 'probabilite'
> {
  const nombre = (v: unknown): number | null =>
    (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const reconduction = o['reconduction'];
  const duree = typeof reconduction === 'object' && reconduction !== null
    ? nombre((reconduction as Record<string, unknown>)['dureeMois'])
    : null;
  return {
    joursCommandes: nombre(o['joursCommandes']),
    preavisFinJours: nombre(o['preavisFinJours']),
    reconduction: duree === null || duree < 1 ? null : { dureeMois: duree },
    probabilite: nombre(o['probabilite'])
  };
}

/**
 * Le rythme quitte la mission pour son client opérationnel (schéma 3 → 4).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CAS À UNE ENTRÉE N'EST PAS UNE EXCEPTION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Jusqu'au schéma 3, `rythmes` et `ajustements` étaient portés par la mission
 * elle-même. Une mission d'alors devient donc une mission à UN client
 * opérationnel, qui reprend son nom de client et son rythme tel quel. Rien
 * n'est perdu, rien n'est inventé, et le planning d'hier redonne exactement
 * les mêmes journées.
 *
 * Sans cette conversion, `entites` serait absent, le planning n'aurait plus
 * aucun rythme à lire et les calendriers se videraient — en silence, comme
 * les congés du schéma 1 avant eux.
 */
function entitesDuSchema3(o: Record<string, unknown>): readonly ClientOperationnel[] {
  const dejaConverti = Array.isArray(o['entites']) && o['entites'].length > 0;
  if (dejaConverti) {
    return (o['entites'] as unknown[]).flatMap((e): ClientOperationnel[] => {
      if (typeof e !== 'object' || e === null) return [];
      const c = e as Record<string, unknown>;
      return [{
        ...entiteVide(),
        ...(c as unknown as ClientOperationnel),
        /* APRÈS l'étalement, et jamais avant.
           `...c` recopie `ajustements` tel quel : sur un bloc d'avant le
           schéma 14, ce sont des NOMBRES. La fusion de surface ne les
           convertit pas — c'est exactement le piège de l'invariant n°5, déjà
           rencontré sur `partsFiscales` : le champ existe, donc il passe, et
           il passe faux. */
        ajustements: ajustementsDuSchema13(c['ajustements']),
        rythmes: rythmesDuSchema23(c['rythmes'])
      }];
    });
  }

  return [{
    ...entiteVide(),
    id: `${typeof o['id'] === 'string' ? o['id'] : 'mission'}-co1`,
    nom: typeof o['clientNom'] === 'string' ? o['clientNom'] : '',
    rythmes: rythmesDuSchema23(o['rythmes']),
    ajustements: ajustementsDuSchema13(o['ajustements'])
  }];
}

/**
 * v23 → v24 : la plage de rythme porte son payeur, `facturerA`.
 *
 * Un champ apparu DANS une plage, elle-même dans un client opérationnel,
 * lui-même dans une mission : trois listes sous la surface, que la fusion de
 * `completerFaits` n'atteint pas. Comblé à `null` — le payeur de la mission,
 * qui recevait jusqu'ici toutes les journées. Laissé `undefined`, il se
 * lirait de même par chance, jusqu'au jour où quelqu'un écrirait
 * `facturerA === null` pour reconnaître une plage sans payeur propre.
 */
function rythmesDuSchema23(brut: unknown): readonly Rythme[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((r): Rythme[] => {
    if (typeof r !== 'object' || r === null) return [];
    const o = r as Record<string, unknown>;
    return [{
      ...(o as unknown as Rythme),
      facturerA: typeof o['facturerA'] === 'string' ? o['facturerA'] : null
    }];
  });
}

/**
 * L'ajustement passe du nombre nu au fait de journée (schéma 13 → 14).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI SE PERDRAIT SANS ELLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `ajustements` valait `Record<date, number>`. Il vaut désormais
 * `Record<date, { quotite, creneaux?, lieu? }>`. Sans conversion, `planifier`
 * lirait `pose.quotite` sur un nombre — `undefined` — et TOUTES les journées
 * ajustées retomberaient sur le prévu du rythme. Le CRA d'un mois entier
 * changerait sans que rien ne le signale : ni erreur, ni écran vide, juste des
 * journées qui redeviennent celles du rythme théorique.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * NI CRÉNEAU NI LIEU : ON NE LES INVENTE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une journée d'avant ce schéma ne dit pas si elle a été travaillée le matin,
 * et rien ne permet de le déduire — pas même une quotité de 0,5. Les deux
 * champs restent donc absents, et l'écran affiche « 0,5 j » sans position.
 * Poser « matin » par défaut remplirait le plan de charge de demi-journées que
 * personne n'a saisies, et elles seraient indiscernables des vraies.
 */
function ajustementsDuSchema13(brut: unknown): Ajustements {
  if (typeof brut !== 'object' || brut === null) return {};
  const converti: Record<string, AjustementJour> = {};

  for (const [date, valeur] of Object.entries(brut as Record<string, unknown>)) {
    if (typeof valeur === 'number' && Number.isFinite(valeur)) {
      converti[date] = { quotite: valeur };
      continue;
    }
    // Déjà au schéma 14 : on garde, en vérifiant tout de même la quotité. Un
    // bloc distant mal formé ne doit pas faire tomber le planning.
    if (typeof valeur === 'object' && valeur !== null) {
      const o = valeur as Record<string, unknown>;
      const q = o['quotite'];
      if (typeof q === 'number' && Number.isFinite(q)) {
        converti[date] = valeur as AjustementJour;
      }
    }
  }
  return converti;
}

/**
 * `sansContrepartie` passe du booléen au motif (schéma 4 → 5).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE PIÈGE DU FAUX QUI DEVIENT VRAI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le champ valait `true` ou `false` ; il vaut désormais `'remuneration'`,
 * `'autre'` ou `null`. Sans conversion, un `false` enregistré hier serait lu
 * comme « différent de null », donc comme un mouvement DÉJÀ classé : tous les
 * mouvements à traiter disparaîtraient de la file, sans que rien ne le
 * signale.
 *
 * C'est le troisième champ imbriqué à migrer, après les congés et les rythmes.
 * La règle est acquise : une migration descend jusqu'où les champs ont bougé.
 */
function mouvementsDuSchema4(brut: unknown): readonly MouvementBancaire[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((mv): MouvementBancaire[] => {
    if (typeof mv !== 'object' || mv === null) return [];
    const o = mv as Record<string, unknown>;
    const ancien = o['sansContrepartie'];
    const motif: MotifSansContrepartie | null =
      ancien === 'remuneration' || ancien === 'autre' ? ancien
        // Schéma 39 : « mis de côté pour l'impôt » devient un virement dont la
        // part d'impôt est tout le montant, pour l'année de sa date — ce que
        // l'ancienne règle lisait. Aucun total ne bouge.
        : ancien === 'impot' ? (Number(o['montant']) < 0 ? 'remuneration' : 'autre')
        // Un `true` d'hier ne disait pas pourquoi : il devient « autre ».
        // Le requalifier en rémunération inventerait une information.
        : ancien === true ? 'autre'
          : null;
    /* v20 → v21 : `ignoree`, apparu dans un élément de liste. Comblé à
       `false` — personne n'a pu écarter une ligne avant que le geste existe.
       Laissé `undefined`, il se lirait « pas ignorée » par chance, jusqu'au
       jour où quelqu'un écrirait `ignoree === false`. */
    return [{
      ...(o as unknown as MouvementBancaire),
      sansContrepartie: motif,
      impot: motif !== 'remuneration' ? null
        : ancien === 'impot'
          ? { montant: euros(-Number(o['montant'])), exercice: Number(String(o['date']).slice(0, 4)) }
          : (o['impot'] as PartImpot | null | undefined) ?? null,
      ignoree: o['ignoree'] === true,
      // Schéma 32 : le compte d'une opération. Comblé à `null` — « non
      // précisé » — et jamais à un compte deviné : avant ce schéma, personne
      // n'a pu dire d'où venait une ligne, et la rattacher au premier compte
      // déclaré inventerait une information.
      compteId: compteIdOuNul(o['compteId'])
    }];
  });
}

/**
 * Un identifiant de compte lisible, ou `null`. Une valeur qui n'est pas une
 * chaîne non vide ne désigne aucun compte : elle devient « non précisé » plutôt
 * que de faire lever un lecteur qui attend une chaîne.
 */
function compteIdOuNul(brut: unknown): string | null {
  return typeof brut === 'string' && brut !== '' ? brut : null;
}

/**
 * Les dépenses du schéma 32 : chacune gagne `compteId`, comblé à `null`.
 *
 * Le champ vit dans un ÉLÉMENT de liste, que ni la fusion de surface ni
 * `completerFaitsCourants` ne descendent (invariant 5) : sans ce parcours, une
 * dépense d'avant porterait `undefined`, et le premier `=== null` écrit par un
 * lecteur la lirait « avec un compte ».
 */
function depensesDuSchema31(brut: unknown): readonly Depense[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((d): Depense[] => {
    if (typeof d !== 'object' || d === null) return [];
    const o = d as Record<string, unknown>;
    return [{
      ...(o as unknown as Depense),
      compteId: compteIdOuNul(o['compteId']),
      // Une catégorie inconnue devient « non classée » : la deviner serait inventer.
      categorie: estCategorieDepense(o['categorie']) ? o['categorie'] : null
    }];
  });
}

/**
 * La liste des comptes. Un élément sans identifiant ou sans libellé n'est pas
 * un compte et sort ; un identifiant en double garde le premier — deux comptes
 * de même identifiant se confondraient dans chaque filtre.
 */
function comptesDuSchema31(brut: unknown): readonly Compte[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>();
  return brut.flatMap((c): Compte[] => {
    if (typeof c !== 'object' || c === null) return [];
    const { id, libelle } = c as Record<string, unknown>;
    if (typeof id !== 'string' || id === '' || typeof libelle !== 'string' || libelle.trim() === '' || vus.has(id)) return [];
    vus.add(id);
    return [{ id, libelle }];
  });
}

/**
 * `payee` devient une DATE de paiement (schéma 5 → 6).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CONVERTIR SANS INVENTER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un `payee: true` d'hier dit qu'une échéance a été réglée, sans dire quand.
 * On retient sa date d'échéance : ce n'est pas une invention pour les seules
 * données qui existent aujourd'hui. Elles viennent toutes de la reprise des
 * mouvements « Charge » du legacy, où la date d'échéance A ÉTÉ POSÉE À PARTIR
 * de la date du mouvement — c'est-à-dire du paiement. La conversion redonne
 * donc exactement la bonne date.
 *
 * `payee: false` devient `null` : pas de paiement, pas de date.
 *
 * Quatrième champ imbriqué à migrer, après les congés, les rythmes et le motif
 * des mouvements. La règle est acquise et se vérifie à chaque fois : une
 * migration descend jusqu'où les champs ont bougé.
 */
function echeancesDuSchema5(
  brut: unknown, periodicite: 'mensuel' | 'trimestriel'
): readonly Echeance[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((e): Echeance[] => {
    if (typeof e !== 'object' || e === null) return [];
    const o = e as Record<string, unknown>;
    const dejaConverti = 'payeeLe' in o;
    const echeanceLe = typeof o['echeanceLe'] === 'string' ? o['echeanceLe'] as DateISO : null;

    const payeeLe = dejaConverti
      ? (typeof o['payeeLe'] === 'string' ? o['payeeLe'] as DateISO : null)
      : (o['payee'] === true ? echeanceLe : null);

    return [{
      ...(o as unknown as Echeance),
      payeeLe,
      montantPaye: typeof o['montantPaye'] === 'number' && Number.isFinite(o['montantPaye'])
        ? o['montantPaye'] as Euros
        : null,
      ...periodeDuSchema24(o, echeanceLe, periodicite)
    }];
  });
}

/**
 * v24 → v25 : l'appel URSSAF porte la période qu'il règle.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POSER LE LIEN QUE L'ANCIENNE RÈGLE FAISAIT À LA LECTURE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Jusqu'ici, la période d'un appel se devinait à chaque lecture : celle dont
 * la limite tombait dans le mois de l'appel. La migration applique UNE fois
 * cette même règle et l'écrit (`periodeSelonLeMoisDeLAppel`) : chaque « payée
 * le … » affiché hier l'est encore demain, au même endroit. Ensuite, plus rien
 * ne se rapproche par le mois — la limite reportée au jour ouvré en change, et
 * deux périodes se disputaient les mêmes appels.
 *
 * Seul un appel URSSAF SANS le champ est rattaché. Un `null` est un choix
 * (appel saisi à la main, qui ne règle aucune période) : le relire ne doit pas
 * le rattacher. Une autre nature ne règle aucune période URSSAF ; le champ
 * reste absent. Une valeur qui n'est pas une chaîne vient d'un fichier abîmé :
 * `null`, plutôt qu'un lien qui ne mènerait nulle part.
 */
function periodeDuSchema24(
  o: Record<string, unknown>, echeanceLe: DateISO | null, periodicite: 'mensuel' | 'trimestriel'
): Pick<Echeance, 'periode'> {
  if (o['nature'] !== 'urssaf') return {};
  if ('periode' in o) return { periode: typeof o['periode'] === 'string' ? o['periode'] : null };
  return { periode: echeanceLe === null ? null : periodeSelonLeMoisDeLAppel(echeanceLe, periodicite) };
}

/**
 * v11 → v12 : le foyer fiscal sort de `configImpotBrute`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * REPRENDRE PLUTÔT QUE REDEMANDER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application tenait ces trois valeurs dans un objet indexé PAR
 * ANNÉE : `{ '2025': { parts, autresRevenus, perAnnuel }, '2026': {…} }`. La
 * reprise l'a conservé tel quel, sans jamais l'interpréter — d'où
 * `configImpotBrute`. Les redemander à la saisie alors qu'ils sont là
 * ferait retaper une information déjà donnée, et la provision d'impôt
 * refuserait de se calculer jusqu'à ce que ce soit fait.
 *
 * L'ANNÉE LA PLUS RÉCENTE l'emporte : c'est la seule qui décrit la situation
 * actuelle du foyer. La dimension annuelle est perdue, et c'est assumé — un
 * historique des parts ne sert à rien tant qu'aucun écran ne recalcule une
 * année passée, et le porter demanderait une table que personne ne tiendrait
 * à jour. Le jour où un tel écran existe, la donnée brute est toujours là.
 *
 * Un zéro de l'ancienne application reste un zéro : il a été saisi. Seule une
 * clé absente devient `null`, qui veut dire « pas renseigné ».
 *
 * Ces lectures vivaient dans `schema.ts`, donc dans le paquet d'entrée, alors
 * que leurs deux seuls lecteurs — ce module et la reprise de l'ancienne
 * application — sont chargés à la demande (lot 31, entrée à 79,59 / 80 Ko).
 */
export interface FoyerFiscal {
  readonly partsFiscales: number | null;
  readonly autresRevenusFoyer: Euros | null;
  readonly versementPerDeductible: Euros | null;
}

const nombreOuNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/**
 * Extrait le foyer fiscal de l'ancienne configuration d'IR.
 *
 * Exporté pour que la reprise du legacy et la migration de schéma lisent la
 * MÊME règle : deux lectures de la même structure finiraient par diverger, et
 * l'application dirait alors deux nombres de parts selon l'origine du compte.
 */
export function foyerFiscalDepuisConfigImpot(brute: unknown): FoyerFiscal {
  const parAnnee = (typeof brute === 'object' && brute !== null && !Array.isArray(brute))
    ? brute as Record<string, unknown>
    : {};
  const derniereAnnee = Object.keys(parAnnee)
    .filter((cle) => /^\d{4}$/.test(cle))
    .sort()
    .pop();
  const ancien = derniereAnnee !== undefined
    && typeof parAnnee[derniereAnnee] === 'object' && parAnnee[derniereAnnee] !== null
    ? parAnnee[derniereAnnee] as Record<string, unknown>
    : {};

  return {
    partsFiscales: nombreOuNull(ancien['parts']),
    autresRevenusFoyer: nombreOuNull(ancien['autresRevenus']) as Euros | null,
    versementPerDeductible: nombreOuNull(ancien['perAnnuel']) as Euros | null
  };
}

/**
 * La même lecture, au moment de la migration de schéma.
 *
 * La règle d'extraction elle-même vit dans `foyerFiscalDepuisConfigImpot`
 * (ci-dessus), partagée avec la reprise de l'ancienne application : deux
 * lectures de la même structure finiraient par diverger, et l'application
 * dirait alors deux nombres de parts selon l'origine du compte. Cette
 * fonction-ci ne fait que l'appliquer ici, en laissant la priorité à ce qui
 * est déjà saisi dans le nouveau schéma — la reprise ne sert qu'à combler une
 * absence, jamais à écraser une valeur corrigée depuis l'écran Config.
 */
function foyerFiscalDuSchema11(o: Record<string, unknown>): FoyerFiscal {
  const repris = foyerFiscalDepuisConfigImpot(o['configImpotBrute']);
  return {
    partsFiscales: nombreOuNull(o['partsFiscales']) ?? repris.partsFiscales,
    autresRevenusFoyer:
      (nombreOuNull(o['autresRevenusFoyer']) as Euros | null) ?? repris.autresRevenusFoyer,
    versementPerDeductible:
      (nombreOuNull(o['versementPerDeductible']) as Euros | null) ?? repris.versementPerDeductible
  };
}

/**
 * v49 → v50 : le foyer prend une année.
 *
 * Les réponses de l'écran deviennent celles de 2026 : il les demandait « pour
 * l'année 2026 » depuis le premier schéma qui les porte. Les années que
 * l'ancienne application tenait séparément, gardées dans `configImpotBrute` et
 * jamais relues, retrouvent leur place ; ce qu'elle ne demandait pas reste `null`.
 */
const ANNEE_DU_FOYER_SANS_ANNEE = 2026;

function foyersDuSchema49(o: Record<string, unknown>): Partial<Pick<Faits, 'foyerAnnee' | 'foyersParAnnee'>> {
  if (typeof o['version'] === 'number' && o['version'] >= 50) return {};
  const brute = o['configImpotBrute'];
  const parAnnee = typeof brute === 'object' && brute !== null && !Array.isArray(brute) ? brute as Record<string, unknown> : {};
  const annees = Object.keys(parAnnee).filter((a) => /^20\d{2}$/.test(a)).sort();
  const repris2026 = foyerFiscalDuSchema11(o);
  if (Object.values(repris2026).every((v) => v === null) && typeof o['impositionCommune'] !== 'boolean') return {};
  const autres = annees.filter((a) => Number(a) !== ANNEE_DU_FOYER_SANS_ANNEE).map((a): FoyerDeLAnnee => ({
    annee: Number(a), ...foyerFiscalDepuisConfigImpot({ [a]: parAnnee[a] }),
    impositionCommune: null, impotRetenu: null, pensionsAlimentaires: null, reductionsImpot: null, creditsImpot: null
  })).filter((f) => f.partsFiscales !== null || f.autresRevenusFoyer !== null || f.versementPerDeductible !== null);
  return { foyerAnnee: ANNEE_DU_FOYER_SANS_ANNEE, ...(autres.length === 0 ? {} : { foyersParAnnee: autres }) };
}

/**
 * v6 → v7 : les recettes portent leurs dates de relance.
 * v7 → v8 : elles portent aussi leur date d'envoi.
 * v8 → v9 : et la TVA que le document porte.
 *
 * Le champ est nouveau et facultatif ; une recette d'avant le schéma 7 n'a
 * simplement jamais été relancée dans l'application. On pose donc une liste
 * vide plutôt que de laisser `undefined` circuler : le reste du code compte des
 * relances, et `undefined.length` n'est pas une absence, c'est une panne.
 *
 * La règle du projet s'applique une fois de plus : une migration descend
 * jusqu'où les champs ont bougé. Ici ils n'ont pas bougé, ils sont apparus —
 * mais le comblement doit quand même descendre au niveau de chaque recette,
 * ce que la fusion de surface de `completerFaits` ne fait pas.
 */
function recettesDuSchema6(brut: unknown): readonly Recette[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((r): Recette[] => {
    if (typeof r !== 'object' || r === null) return [];
    const o = r as Record<string, unknown>;
    const relances = Array.isArray(o['relancesLe'])
      ? o['relancesLe'].filter((d): d is DateISO => typeof d === 'string')
      : [];
    // v8 : la date d'envoi. `undefined` deviendrait « pas encore envoyée »
    // par accident ; on pose `null` explicitement, qui dit la même chose mais
    // le dit — et une facture d'avant le schéma 8 n'a effectivement aucune
    // date d'envoi enregistrée, quoi qu'il se soit passé dans la vraie vie.
    const envoyeeLe = typeof o['envoyeeLe'] === 'string' ? o['envoyeeLe'] as DateISO : null;
    // v9 : `null` reste `null` et ne devient PAS zéro. Une facture d'avant le
    // schéma 9 portait peut-être de la TVA ; la compter pour zéro sous-évaluerait
    // une déclaration, ce qui est le sens dangereux de l'erreur.
    const tvaCollectee = typeof o['tvaCollectee'] === 'number' && Number.isFinite(o['tvaCollectee'])
      ? o['tvaCollectee'] as Euros
      : null;
    return [{ ...(o as unknown as Recette), relancesLe: relances, envoyeeLe, tvaCollectee }];
  });
}


/* ─────────────────────────────────────────────────────────────────────────
   v12 → v13 : les conditions de paiement, et l'échéance qui devient un fait
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Le client porte une FORMULE, plus un nombre de jours.
 *
 * L'ancien `delaiPaiementJours` se traduit vers une formule « nets », jamais
 * vers « fin de mois ». C'est exactement ce que le code calculait — `emiseLe +
 * N jours` —, et traduire un ancien `30` par « 30 jours fin de mois » aurait
 * décalé de plusieurs semaines l'échéance de factures déjà émises, sous
 * couvert de les corriger.
 */
function clientsDuSchema12(brut: unknown): readonly Client[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((c): Client[] => {
    if (typeof c !== 'object' || c === null) return [];
    const o = c as Record<string, unknown>;
    const deja = formuleOuNull(o['delaiPaiement']);
    const jours = typeof o['delaiPaiementJours'] === 'number' ? o['delaiPaiementJours'] : null;
    return [{
      ...(o as unknown as Client),
      delaiPaiement: deja ?? (jours === null ? FORMULE_PAR_DEFAUT : formuleDepuisJours(jours)),
      // Schéma 31 : le champ vit dans un ÉLÉMENT de liste, que ni la fusion de
      // surface ni `completerFaitsCourants` ne descendent. Un lieu illisible
      // devient `null` (« pas de défaut »), jamais un lieu deviné.
      lieuParDefaut: (LIEUX as readonly unknown[]).includes(o['lieuParDefaut'])
        ? o['lieuParDefaut'] as Lieu : null
    }];
  });
}

/**
 * L'échéance se fige sur chaque facture déjà émise.
 *
 * Elle se calcule UNE FOIS depuis les conditions du client telles qu'elles
 * sont aujourd'hui — c'est la seule information disponible — puis ne bouge
 * plus. C'est moins juste qu'une échéance relevée sur le document d'origine,
 * et strictement plus juste que le comportement précédent, où elle changeait à
 * chaque modification des conditions du client.
 *
 * Une recette sans date d'émission n'a pas d'échéance : `null`, et non une
 * date inventée. Rien n'est encore dû sur un brouillon.
 */
function recettesDuSchema12(
  recettes: readonly Recette[], clientsBruts: unknown
): readonly Recette[] {
  const parClient = new Map(
    clientsDuSchema12(clientsBruts).map((c) => [c.nom, c.delaiPaiement])
  );
  return recettes.map((r) => {
    if (r.echeanceLe != null) return r;
    /* La FORME de la date est vérifiée avant de calculer. Un bloc venu d'un
       compte distant peut porter n'importe quoi : `new Date('n importe
       quoi')` donne une date invalide, dont `toISOString()` LÈVE. La migration
       s'exécute au chargement, donc l'exception ne tombait pas dans un coin —
       elle emportait l'écran entier, et la seule trace était un « Invalid time
       value » sans rapport apparent avec une facture. */
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.emiseLe ?? ''))) {
      return { ...r, echeanceLe: null };
    }
    const formule = parClient.get(r.clientNom) ?? FORMULE_PAR_DEFAUT;
    return { ...r, echeanceLe: echeanceDe(r.emiseLe as DateISO, formule) };
  });
}

/**
 * v15 → v16 : la recette porte l'identifiant de sa pièce jointe.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * `undefined` N'EST PAS `null`, ET C'EST TOUT L'ENJEU ICI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le champ est nouveau, donc absent de toute recette enregistrée avant ce
 * schéma. Mais contrairement à `relancesLe` ou `envoyeeLe`, il se lit par
 * comparaison STRICTE à `null` — exactement comme `Depense.justificatifId` —
 * pour décider si une pièce est conservée. Laisser `undefined` circuler
 * romprait ce test : `undefined === null` vaut `false`, et l'écran
 * afficherait « pièce conservée » pour un document qui n'en a strictement
 * aucune. La règle du projet s'applique une fois de plus : une migration
 * descend jusqu'où les champs ont bougé, ce que la fusion de surface de
 * `completerFaits` ne fait pas pour un champ apparu dans un élément de liste.
 */
function recettesDuSchema15(recettes: readonly Recette[]): readonly Recette[] {
  return recettes.map((r) => (
    r.justificatifId === undefined ? { ...r, justificatifId: null } : r
  ));
}

/**
 * v19 → v20 : les lignes d'une facture, `Recette.lignes`.
 *
 * Un champ apparu dans un ÉLÉMENT de liste : la fusion de surface ne l'atteint
 * pas, d'où cette fonction. Il est comblé à `null` — « détail non conservé »,
 * ce qui est exactement vrai d'une facture émise avant ce schéma. Jamais à une
 * ligne fabriquée depuis le total : ce serait inventer le document que le
 * client a reçu, et la réédition refuserait ensuite d'avouer qu'elle ne le
 * connaît pas.
 */
function recettesDuSchema19(recettes: readonly Recette[]): readonly Recette[] {
  return recettes.map((r) => (r.lignes === undefined ? { ...r, lignes: null } : r));
}

/**
 * v20 → v21 : la période déclarée porte sa date.
 * v24 → v25 : et sa nature — la DES, la TVA, la déclaration de revenus
 * se déclarent aussi.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA LISTE EST LÀ, DONC LA FUSION DE SURFACE LA LAISSE PASSER — FAUSSE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `periodesDeclarees` valait `['2026-04', …]`, puis `[{ mois, declareeLe }]` ;
 * elle vaut désormais `[{ nature, periode, declareeLe }]`. Sans conversion,
 * `p.nature` vaudrait `undefined` sur chaque élément : plus aucune période ne
 * serait reconnue déclarée, le Pilote les réclamerait toutes à nouveau et les
 * provisions remonteraient de toute la dette déjà déclarée — donc déjà
 * appelée, donc comptée deux fois. Tout ce qui précède le schéma 25 était une
 * déclaration URSSAF, au mois : c'est ce qu'elle devient.
 *
 * La date est `null`, jamais devinée : ni la date limite (ce serait affirmer
 * que tout a été déclaré à l'heure), ni le jour de la migration. Une période
 * en double n'est gardée qu'une fois, et celle qui porte une date l'emporte.
 * Une nature inconnue — un fichier fabriqué — est écartée : elle ne serait
 * jamais relue, et ne ferait que voyager.
 */
const NATURES_CONNUES: ReadonlySet<string> = new Set<NatureDeclaration>(
  ['urssaf', 'des', 'ca3', 'ca12', 'revenus', 'cfe_1447c']
);

function periodesDeclareesDuSchema24(brut: unknown): readonly PeriodeDeclaree[] {
  if (!Array.isArray(brut)) return [];
  const parCle = new Map<string, PeriodeDeclaree>();
  for (const p of brut) {
    let periode: PeriodeDeclaree | null = null;
    if (typeof p === 'string') periode = { nature: 'urssaf', periode: p, declareeLe: null };
    else if (typeof p === 'object' && p !== null) {
      const o = p as Record<string, unknown>;
      const declareeLe = typeof o['declareeLe'] === 'string' ? o['declareeLe'] as DateISO : null;
      if (typeof o['nature'] === 'string' && typeof o['periode'] === 'string') {
        if (NATURES_CONNUES.has(o['nature'])) {
          periode = { nature: o['nature'] as NatureDeclaration, periode: o['periode'], declareeLe };
        }
      } else if (typeof o['mois'] === 'string') {
        periode = { nature: 'urssaf', periode: o['mois'], declareeLe };
      }
    }
    if (periode === null) continue;
    const cle = `${periode.nature} ${periode.periode}`;
    const deja = parCle.get(cle);
    if (deja === undefined || deja.declareeLe === null) parCle.set(cle, periode);
  }
  return [...parCle.values()].sort(ordreDesDeclarees);
}

/**
 * v27 → v28 : la part gardée au versement quitte le dossier (décision 24).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * RETIRÉE, PAS CONVERTIE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un pourcentage du versable n'a pas d'équivalent en euros de réserve : 10 %
 * valaient 750 € sur un compte à 7 527 € à te verser, 30 € le mois où il n'en
 * restait que 300. Toute conversion choisirait un jour au hasard et le
 * figerait. Le champ part donc ; ce qu'il valait reste, en pourcentage, pour
 * que la Trésorerie le DISE une fois — sans quoi « à te verser » monterait de
 * 10 % au premier chargement, sans un mot, chez quelqu'un qui croyait garder
 * une marge.
 *
 * Zéro, absent ou illisible : rien n'était gardé, rien n'est à dire — `null`.
 * Une part au-delà de 1 n'a jamais été écrite par un écran (le curseur
 * s'arrêtait à 80 %) : elle vient d'un fichier abîmé, et ne se raconte pas.
 * Un bloc déjà au 28 qui repasse par ici garde ce qui reste à dire.
 */
function partGardeeDuSchema27(part: unknown, dejaRetiree: unknown): number | null {
  if (typeof part === 'number' && Number.isFinite(part) && part > 0 && part <= 1) {
    return Math.round(part * 100);
  }
  return typeof dejaRetiree === 'number' && Number.isInteger(dejaRetiree) && dejaRetiree > 0 && dejaRetiree <= 100
    ? dejaRetiree
    : null;
}

/**
 * v28 → v29 : la provenance de chaque facture, et le mois qu'elle couvre.
 *
 * Deux champs d'un ÉLÉMENT de liste : la fusion de surface ne les atteint pas,
 * d'où cette fonction. Toute facture d'avant a été produite par FREEL — c'est
 * la seule chose que l'application savait faire —, et le mois qu'elle couvre
 * n'a jamais été dit : `null`, jamais le mois de son émission recopié, qui
 * ferait passer une supposition (la facture d'août émise le 2 septembre
 * couvrirait septembre) pour un fait que la saisie n'a pas donné. Le repli
 * sur la date d'émission se fait à la lecture, où il se dit repli
 * (`moisFactureDe`).
 *
 * Une valeur illisible — un fichier fabriqué — redevient le défaut plutôt que
 * de voyager : `schema.exterieur` l'aurait refusée à l'entrée, et un dossier
 * local ne contient que ce que l'application a écrit.
 */
function recettesDuSchema28(recettes: readonly Recette[]): readonly Recette[] {
  return recettes.map((r) => ({
    ...r,
    emisePar: r.emisePar === 'externe' ? 'externe' : 'freel',
    moisFacture: typeof r.moisFacture === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/u.test(r.moisFacture)
      ? r.moisFacture
      : null
  }));
}

/**
 * v44 → v45 : le client facturé entre dans la clé des notes et des suivis.
 *
 * L'ancien document ne portait que le client final. Quand deux clients facturés
 * mènent au même, il réunissait les deux : la phrase et la date d'envoi valent
 * donc pour CHACUN, et l'élément se recopie. N'en garder qu'un redemanderait
 * d'envoyer un compte rendu déjà signé.
 *
 * Aucune mission ne porte plus ce nom : il se rattache à lui-même, comme en
 * direct. Rien ne s'efface, et il réapparaît si la mission revient.
 */
function destinatairesDuSchema45<T extends DestinataireCra>(brut: unknown, missions: readonly Mission[]): readonly T[] {
  if (!Array.isArray(brut)) return [];
  return (brut as T[]).flatMap((e): T[] => {
    if (typeof e.clientFacture === 'string') return [e];
    if (e.destinataire === '') return [{ ...e, clientFacture: '' }];
    const factures = new Set(missions.flatMap((m) => m.entites
      .filter((x) => (x.nom !== '' ? x.nom : m.clientNom) === e.destinataire)
      .flatMap((x) => [
        m.clientNom,
        ...(m.facturation === 'par_client' ? x.rythmes.map((r) => r.facturerA?.trim() ?? '').filter((n) => n !== '') : [])
      ])));
    return [...(factures.size === 0 ? [e.destinataire] : factures)].map((clientFacture) => ({ ...e, clientFacture }));
  });
}

/**
 * Complète un bloc validé avec les valeurs par défaut des champs absents, et
 * CONVERTIT les formats des schémas antérieurs.
 *
 * Un schéma ANTÉRIEUR est légitime : il lui manque les champs ajoutés depuis.
 * Les combler ici évite que chaque écran ait à se demander si la liste qu'il
 * lit existe — question à laquelle un jour l'un d'eux répondrait mal.
 *
 * À n'appeler qu'après `motifRefusFaits`, qui seul autorise l'entrée.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * QUAND CETTE FONCTION S'EXÉCUTE, ET QUAND ELLE NE S'EXÉCUTE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un compte déjà au schéma courant passe par `completerFaitsCourants`
 * (`schema.ts`), synchrone, qui ne charge pas ce module. Celle-ci ne
 * s'exécute que pour un compte dont la version stockée est ANTÉRIEURE à
 * `VERSION_SCHEMA` — voir `infra/migration.ts` (`migrer`) et
 * `state/store.ts` (`initialiser`, `adopterFaitsDistants`).
 *
 * v9 → v10 : l'objectif de chiffre d'affaires annuel.
 *
 * Aucune fonction de migration dédiée, et c'est vérifié plutôt que supposé :
 * le champ est de PREMIER NIVEAU, donc la fusion de surface ci-dessous le
 * comble depuis `faitsVides()`. La règle du projet — « une migration descend
 * jusqu'où les champs ont bougé » — est respectée précisément parce qu'ici
 * rien n'a bougé sous la surface. Les quatre migrations imbriquées existantes
 * sont là parce que leurs champs, eux, vivaient dans des éléments de liste.
 *
 * La valeur comblée est `null` et non zéro : voir `objectifCaAnnuel`.
 *
 * v10 → v11 : la part gardée au versement — retirée au schéma 28, voir
 * plus bas.
 *
 * v11 → v12 : les trois faits du foyer fiscal. Ceux-là, la fusion de surface
 * ne suffit PAS à combler — non parce qu'ils vivent dans une liste, mais parce
 * que leur valeur dort ailleurs, dans `configImpotBrute`. Voir
 * `foyerFiscalDuSchema11`.
 *
 * v14 → v15 : la date du solde de départ, `soldeInitialAu`. Champ de PREMIER
 * NIVEAU comme les deux premiers ci-dessus : la fusion de surface le comble
 * depuis `faitsVides()`. La valeur comblée est `null`, JAMAIS une date
 * devinée — ni celle du jour de la migration, ni `debutActivite`, aucune des
 * deux ne serait la date à laquelle `soldeInitial` était vrai. C'est
 * exactement le cas que ce champ existe pour distinguer : un compte migré
 * reste dans l'état d'ABSTENTION (`ProvenanceSolde['sansDate']`) jusqu'à ce
 * que quelqu'un date son solde depuis Config.
 *
 * v15 → v16 : `Recette.justificatifId`. Champ apparu dans un élément de
 * liste comme les cinq migrations imbriquées ci-dessus, et lu par égalité
 * STRICTE à `null` — la fusion de surface ne suffit donc pas. Voir
 * `recettesDuSchema15`.
 *
 * v16 → v17 : `notesCra`, les phrases de tâches accomplies du CRA. Champ de
 * PREMIER NIVEAU et LISTE : la fusion de surface le comble depuis
 * `faitsVides()` dès qu'un bloc de schéma 16 ne porte pas la clé, et la valeur
 * comblée est la liste vide — un compte migré n'a jamais eu de générateur de
 * CRA, donc aucune note à retrouver. Ici encore, la vérification n'est pas une
 * lecture du code mais un test nommé : « un compte de schéma 16 reçoit une
 * liste de notes vide, et non `undefined` ». Sans lui, `faits.notesCra.filter`
 * lèverait au premier chargement d'un compte existant — la migration de
 * surface a l'air de suffire jusqu'au jour où quelqu'un déplace le champ dans
 * un élément de liste.
 *
 * v17 → v18 : `impositionCommune`, la situation du foyer pour la décote.
 * Champ de PREMIER NIVEAU : la fusion de surface le comble depuis
 * `faitsVides()`, à `null` — jamais `false`, qui dirait « seul » d'un foyer
 * dont on ne sait rien. Test nommé : « un compte de schéma 17 reçoit une
 * imposition commune nulle, et non `undefined` ».
 *
 * v18 → v19 : `entreprise.prenom`, pour la salutation du Pilote. Champ d'un
 * SOUS-OBJET, pas d'une liste : `{ ...entrepriseVide(), ...entreprise }`
 * ci-dessous le comble à la chaîne vide. Test nommé : « un compte de schéma
 * 18 reçoit un prénom vide, et non `undefined` ».
 *
 * v20 → v21 : deux champs qui bougent DANS des listes — la période déclarée
 * devient un enregistrement repris2026 (`periodesDeclareesDuSchema24`), l'opération
 * du relevé gagne `ignoree` (`mouvementsDuSchema4`, qui parcourt déjà chaque
 * mouvement).
 *
 * v23 → v24 : la facturation par client. `Mission.facturation` vit dans un
 * élément de liste (`missionsDuSchema1` le comble à `commune`), et
 * `Rythme.facturerA` trois listes plus bas — mission, client opérationnel,
 * plage (`rythmesDuSchema23`, appelé par `entitesDuSchema3`, le comble à
 * `null`). La migration descend jusqu'à la plage, parce que c'est là que le
 * champ a bougé.
 *
 * v24 → v25 : trois choses dans des listes, deux au profil. La période
 * déclarée gagne sa nature (`periodesDeclareesDuSchema24`) ; l'appel URSSAF,
 * la période qu'il règle (`periodeDuSchema24`, depuis `echeancesDuSchema5`,
 * qui parcourt déjà chaque échéance) ; `pieces` est une liste de PREMIER
 * niveau, comblée vide par la fusion de surface — aucun compte d'avant n'en
 * portait. `regimeTva`, `ca3Mensuelle` et `nomExploitant` sont des champs du
 * profil, comblés par `entrepriseVide()` : régime simplifié, pas d'option,
 * nom vide — à demander, jamais deviné.
 *
 * v26 → v27 : le volume commandé, le préavis de fin, la reconduction tacite et
 * la probabilité d'un prospect — quatre champs d'un élément de liste, comblés
 * à `null` par `carnetDuSchema26`, depuis `missionsDuSchema1` qui parcourt
 * déjà chaque mission.
 *
 * v27 → v28 : la part gardée se fond dans la réserve (décision 24) — voir
 * `partGardeeDuSchema27`.
 *
 * v28 → v29 : les factures émises ailleurs. `emissionFactures` est un champ du
 * profil, comblé à `freel` — ce que faisait tout dossier d'avant, et rien
 * d'autre qu'un des deux modes ne passe. `emisePar` et `moisFacture` vivent
 * dans chaque recette : voir `recettesDuSchema28`.
 */
export function completerFaits(brut: unknown): Faits {
  const { partGardeeAuVersement: partGardee, ...o } = brut as Record<string, unknown>;
  const missions = missionsDuSchema1(o['missions']);
  const defauts = faitsVides();
  const entreprise = (typeof o['entreprise'] === 'object' && o['entreprise'] !== null)
    ? o['entreprise'] as Partial<Entreprise>
    : {};

  return {
    ...defauts,
    ...o,
    ...foyerFiscalDuSchema11(o),
    ...foyersDuSchema49(o),
    // Le numéro de schéma devient celui de CE code : les champs manquants
    // viennent d'être comblés, le bloc n'est plus à l'ancien format.
    version: VERSION_SCHEMA,
    entreprise: {
      ...entrepriseVide(),
      ...entreprise,
      partGardeeRetiree: partGardeeDuSchema27(partGardee, entreprise.partGardeeRetiree),
      emissionFactures: entreprise.emissionFactures === 'externe' ? 'externe' : 'freel'
    },
    conges: congesDuSchema1(o['conges']),
    clients: clientsDuSchema12(o['clients']),
    /* Pas de normalisation du délai de mission ici : le champ est FACULTATIF,
       une mission d'avant le schéma 13 n'en porte pas, et le seul lecteur —
       la projection — le lit déjà par `formuleOuNull`. Le faire aussi au
       chargement aurait coûté un parcours de la liste à tous les utilisateurs
       pour une valeur qu'aucun d'eux n'a encore saisie. */
    missions,
    notesCra: destinatairesDuSchema45<NoteCra>(o['notesCra'], missions),
    suiviCra: destinatairesDuSchema45<SuiviCra>(o['suiviCra'], missions),
    mouvementsBancaires: mouvementsDuSchema4(o['mouvementsBancaires']),
    // Schéma 33 : `lienPiece` n'est PAS comblé dans les listes. Champ facultatif,
    // lu partout par `lienDe` (`?? null`) : « absent » et « aucun lien » sont la
    // même chose. Même précédent que le délai de mission (schéma 13) — le combler
    // coûterait un parcours de chaque liste pour une valeur que personne n'a saisie.
    depenses: depensesDuSchema31(o['depenses']),
    comptes: comptesDuSchema31(o['comptes']),
    echeances: echeancesDuSchema5(
      o['echeances'],
      (entreprise as { urssafPeriodicite?: unknown }).urssafPeriodicite === 'trimestriel' ? 'trimestriel' : 'mensuel'
    ),
    periodesDeclarees: periodesDeclareesDuSchema24(o['periodesDeclarees']),
    recettes: recettesDuSchema28(recettesDuSchema19(recettesDuSchema15(
      recettesDuSchema12(recettesDuSchema6(o['recettes']), o['clients'])
    )))
  } as Faits;
}
