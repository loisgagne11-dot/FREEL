/**
 * Le contrôle de ce qui vient d'AILLEURS (lot 59, constat S8) : à part de
 * `schema.ts`, parce qu'il n'a rien à faire dans le paquet de premier rendu.
 *
 * Il ne sert qu'au moment d'adopter un bloc venu d'un fichier, du compte ou
 * de l'ancienne version — jamais au démarrage, qui relit le dossier local
 * (voir pourquoi ci-dessous). Rangé dans `schema.ts`, il faisait passer
 * l'entrée de 80 Ko ; le magasin le charge à la demande, comme les migrations.
 */
import { type ProjetImmobilier, PROJET_MONTANT_MAX, PROJET_MOTS_MAX } from '../domain/calculs/financement';
import { estCategorieDepense } from '../domain/calculs/depenses.categories';
import { regleLisible } from '../domain/calculs/banque.regles';
import { regroupementLisible } from '../domain/calculs/banque.regroupements';
import { recurrenteLisible } from '../domain/calculs/depenses.prevues';
import { partImpotTient } from '../domain/calculs/banque.virement';
import { type DateISO, euros } from '../domain/types';
import { MONTANT_MAX } from '../infra/bornes';
import type { NatureDeclaration } from '../domain/calculs/declarations.declarees';
import type { PieceAFournir } from '../domain/calculs/pieces';
import { LIEUX } from '../domain/calculs/planning';
import { NATURES_MOUVEMENT_COMPTE } from '../domain/calculs/mouvementsCompte';
import { lirePieceEnLigne } from '../domain/calculs/lienPiece';
import { LIBELLE_COMPTE_MAX } from '../domain/calculs/comptes';
import { type ARenseigner, VERSION_SCHEMA, motifRefusFaits } from './schema';
import { estTvaNonDue } from '../domain/calculs/tvaNonDue';

/** Le dossier le plus profond (mission › entité › rythme › champ) en a six. */
const PROFONDEUR_MAX = 16;
/** Aucune version n'a écrit ces clés ; un `Object.assign` en ferait un prototype. */
const CLES_INTERDITES: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Le contrôle de ce qui vient d'AILLEURS : un fichier, le compte, l'ancienne
 * version (lot 59, constat S8). La forme d'abord (`motifRefusFaits`), puis
 * chaque valeur, à n'importe quelle profondeur.
 *
 * Le contrôle de forme ne descend pas dans chaque champ ; un fichier fabriqué
 * pouvait donc entrer avec `"montant": 1e309` — que `JSON.parse` lit comme
 * l'infini : chaque total devenait « ∞ € » ou `NaN`, enregistré, et rouvert
 * tel quel à chaque démarrage. Une clé `__proto__` n'a pas d'effet tant que
 * rien ne la recopie par affectation ; on ne parie pas sur ce « tant que ».
 *
 * PAS au chargement local : un montant démesuré saisi par erreur ferait
 * refuser tout le dossier au démarrage suivant, et l'application s'ouvrirait
 * vide sur des données intactes. Ce qui vient d'ailleurs, en revanche, ne
 * remplace rien tant qu'il n'est pas accepté — et le refus dit quel champ.
 */
export function motifRefusExterieur(brut: unknown): string | null {
  return motifRefusFaits(brut) ?? motifRefusChampsDuSchema25(brut) ?? motifRefusChampsDuSchema26(brut)
    ?? motifRefusChampsDuSchema27(brut) ?? motifRefusChampsDuSchema28(brut) ?? motifRefusChampsDuSchema29(brut)
    ?? motifRefusMouvementsDuCompte(brut) ?? motifRefusChampsDuSchema31(brut) ?? motifRefusChampsDuSchema32(brut) ?? motifRefusPartImpot(brut) ?? motifRefusChampsDuSchema46(brut)
    ?? motifRefusRegles(brut) ?? motifRefusChampsDuSchema47(brut) ?? motifRefusProjet(brut) ?? motifRefusCommuneCfe(brut) ?? motifRefusAvisImpot(brut) ?? motifRefusEcartsNormaux(brut) ?? motifRefusSoldeConstate(brut) ?? motifRefusFoyers(brut) ?? motifRefusDemarrage(brut)
    ?? motifRefusLiensDuSchema33(brut) ?? motifRefusTvaEnDedans(brut) ?? motifRefusTvaNonDue(brut) ?? motifRefusCorrections(brut) ?? motifRefusZoneFeries(brut)
    ?? motifRefusValeurs(brut);
}

/**
 * Le projet immobilier (schéma 44). Il s'imprime dans un dossier tendu à une
 * banque : un nombre écrit en texte s'y additionnerait en « 27000010000 », une
 * durée nulle y diviserait par zéro. Un champ inconnu refuse aussi.
 */
const montantLisible = (v: unknown): boolean => typeof v === 'number' && v >= 0 && v <= PROJET_MONTANT_MAX;
const pourcentLisible = (v: unknown): boolean => typeof v === 'number' && v >= 0 && v <= 100;
const motsLisibles = (v: unknown): boolean => typeof v === 'string' && v.length <= PROJET_MOTS_MAX;
const FORMES_DU_PROJET: Readonly<Record<keyof ProjetImmobilier, (v: unknown) => boolean>> = {
  prix: (v) => v === null || montantLisible(v), epargne: (v) => v === null || montantLisible(v),
  travaux: montantLisible, garantie: montantLisible, apport: montantLisible, autreRevenu: montantLisible,
  creditsEnCours: montantLisible, loyer: montantLisible,
  notairePourcent: pourcentLisible, tauxPourcent: pourcentLisible,
  dureeAnnees: (v) => typeof v === 'number' && v >= 1 && v <= 30,
  aDeux: (v) => typeof v === 'boolean', lecture: (v) => v === 'depuis_le_debut' || v === 'avis',
  coEmprunteur: motsLisibles, experience: motsLisibles, preavis: motsLisibles
};

function motifRefusProjet(brut: unknown): string | null {
  const projet = estObjet(brut) ? brut['projetImmobilier'] : undefined;
  if (projet === undefined) return null;
  const formes: Readonly<Record<string, (v: unknown) => boolean>> = FORMES_DU_PROJET;
  const lisible = estObjet(projet)
    && Object.entries(projet).every(([k, v]) => Object.hasOwn(formes, k) && formes[k]?.(v) === true);
  return lisible ? null : 'Le projet immobilier est illisible : rien n’a été chargé.';
}

/** La commune du siège (schéma 48) : un taux en texte, ou cent fois trop grand, provisionnerait une CFE absurde. */
function motifRefusCommuneCfe(brut: unknown): string | null {
  const siege = estObjet(brut) ? brut['communeCfe'] : undefined;
  if (siege === undefined) return null;
  const c = estObjet(siege) ? siege['commune'] : undefined;
  const annee = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 2000 && v < 2100;
  const grille = estObjet(c) ? c['grille'] : undefined;
  const lisible = estObjet(siege) && estObjet(c) && [siege['codePostal'], siege['ville'], c['nom']].every(motsLisibles)
    && pourcentLisible(c['taux']) && annee(c['anneeTaux']) && annee(c['anneeBases'])
    && (grille === null || (Array.isArray(grille) && grille.length === 6 && grille.every(montantLisible)));
  return lisible ? null : 'Le taux de CFE de ta commune est illisible : rien n’a été chargé.';
}

/** Le solde lu sur la banque (schéma 53) : il décide d'un « égal à ta banque », et peut être négatif. */
function motifRefusSoldeConstate(brut: unknown): string | null {
  const c = estObjet(brut) ? brut['soldeConstate'] : undefined;
  if (c === undefined || c === null) return null;
  return estObjet(c) && typeof c['le'] === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(c['le']) && typeof c['montant'] === 'number' && montantLisible(Math.abs(c['montant']))
    ? null : 'Le solde lu sur ta banque est illisible : rien n’a été chargé.';
}

/** Les écarts dits normaux (schéma 52) : illisible, la liste éteindrait une alerte au hasard. */
function motifRefusEcartsNormaux(brut: unknown): string | null {
  const ecarts = estObjet(brut) ? brut['ecartsNormaux'] : undefined;
  if (ecarts === undefined) return null;
  return Array.isArray(ecarts) && ecarts.every((e) => estObjet(e) && typeof e['cle'] === 'string' && e['cle'] !== '' && montantLisible(e['montant']))
    && new Set(ecarts.map((e: { cle: string }) => e.cle)).size === ecarts.length
    ? null : 'La liste des écarts de paiement acceptés est illisible : rien n’a été chargé.';
}

/** Les avis d'impôt (schéma 49) : deux avis pour une même année, et l'écran comparerait au hasard. */
function motifRefusAvisImpot(brut: unknown): string | null {
  const avis = estObjet(brut) ? brut['avisImpot'] : undefined;
  if (avis === undefined) return null;
  const annees = new Set<unknown>();
  const lisible = Array.isArray(avis) && avis.every((a) => {
    if (!estObjet(a) || annees.has(a['annee'])) return false;
    annees.add(a['annee']);
    return typeof a['annee'] === 'number' && Number.isInteger(a['annee']) && a['annee'] >= 2000 && a['annee'] < 2100
      && montantLisible(a['impot']) && montantLisible(a['prelevementsSociaux']);
  });
  return lisible ? null : 'Un avis d’impôt est illisible : rien n’a été chargé.';
}

/** Un foyer par année (schéma 50) : deux pour la même, et l'impôt se calculerait sur l'un ou l'autre. */
function motifRefusFoyers(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  const { foyerAnnee, foyersParAnnee: liste, impotRetenu } = brut;
  const annee = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 2000 && v < 2100;
  const nombre = (v: unknown): boolean => v === null || montantLisible(v);
  const vues = new Set<unknown>([foyerAnnee]);
  const lisible = (foyerAnnee === undefined || annee(foyerAnnee)) && (impotRetenu === undefined || nombre(impotRetenu))
    && (liste === undefined || (Array.isArray(liste) && liste.every((f) => {
      if (!estObjet(f) || !annee(f['annee']) || vues.has(f['annee'])) return false;
      vues.add(f['annee']);
      return (f['impositionCommune'] === null || typeof f['impositionCommune'] === 'boolean')
        && ['partsFiscales', 'autresRevenusFoyer', 'impotRetenu', 'versementPerDeductible', 'pensionsAlimentaires', 'reductionsImpot', 'creditsImpot']
          .every((c) => nombre(f[c]));
    })));
  if (!lisible) return 'Le foyer fiscal d’une année est illisible : rien n’a été chargé.';
  const pers = brut['plafondsPer'];
  const anneesPer = new Set<unknown>();
  const perLisible = pers === undefined || (Array.isArray(pers) && pers.every((p) => {
    if (!estObjet(p) || !annee(p['annee']) || anneesPer.has(p['annee']) || !Array.isArray(p['nonUtilises'])) return false;
    anneesPer.add(p['annee']);
    return nombre(p['deLAnnee']) && p['nonUtilises'].every((n) => estObjet(n) && annee(n['annee']) && montantLisible(n['montant']));
  }));
  const ecartees = brut['pasDesDoublons'];
  if (ecartees !== undefined && (!Array.isArray(ecartees) || ecartees.some((c) => typeof c !== 'string'))) return 'Tes réponses sur les doublons sont illisibles : rien n’a été chargé.';
  return perLisible ? null : 'Le plafond de ton PER est illisible : rien n’a été chargé.';
}

/** Ce qui reste à renseigner (schéma 51) : une clé inconnue afficherait sur le Pilote une ligne qui ne mène nulle part. */
const A_RENSEIGNER: Readonly<Record<ARenseigner, true>> = {
  entreprise: true, regime: true, mission: true, annee: true, foyer: true, vl: true, iban: true
};
function motifRefusDemarrage(brut: unknown): string | null {
  const reste = estObjet(brut) ? brut['aRenseigner'] : undefined;
  if (reste === undefined) return null;
  return Array.isArray(reste) && new Set(reste).size === reste.length
    && reste.every((c) => typeof c === 'string' && Object.hasOwn(A_RENSEIGNER, c))
    ? null : 'La liste de ce qui reste à renseigner est illisible : rien n’a été chargé.';
}

/** La zone des jours fériés (schéma 37) : une valeur inconnue ferait lire un calendrier qui n'existe pas. */
function motifRefusZoneFeries(brut: unknown): string | null {
  const entreprise = estObjet(brut) ? brut['entreprise'] : undefined;
  const zone = estObjet(entreprise) ? entreprise['zoneFeries'] : undefined;
  if (zone === undefined || zone === 'general' || zone === 'alsace_moselle') return null;
  return 'Le champ « entreprise.zoneFeries » devrait être « general » ou « alsace_moselle ».';
}

/** Ce que chaque champ d'une trace de correction peut valoir (schéma 37). */
const FORMES_CORRIGEES: Readonly<Record<string, (v: unknown) => boolean>> = {
  numero: (v) => typeof v === 'string',
  clientNom: (v) => typeof v === 'string',
  emiseLe: (v) => v === null || (typeof v === 'string' && FORME_DATE.test(v)),
  echeanceLe: (v) => v === null || (typeof v === 'string' && FORME_DATE.test(v)),
  moisFacture: (v) => v === null || (typeof v === 'string' && FORME_MOIS.test(v)),
  montant: (v) => v === null || typeof v === 'number',
  tvaCollectee: (v) => v === null || typeof v === 'number'
};

/**
 * La trace des corrections d'une facture (schéma 37). Une trace fabriquée
 * s'afficherait « était : … » sous la facture — un ancien numéro ou un
 * ancien client qu'aucune saisie n'a jamais porté. Un champ inconnu ou une
 * forme illisible refuse le dossier ; les montants passent ensuite par la
 * borne commune (`motifRefusValeurs`).
 */
function motifRefusCorrections(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  for (const [i, r] of elements(brut['recettes']).entries()) {
    const liste = estObjet(r) ? r['corrections'] : undefined;
    if (liste === undefined) continue;
    const lisible = Array.isArray(liste) && liste.every((c) => estObjet(c)
      && typeof c['le'] === 'string' && FORME_DATE.test(c['le']) && estObjet(c['avant'])
      && Object.entries(c['avant']).every(([k, v]) => FORMES_CORRIGEES[k]?.(v) === true));
    if (!lisible) return `La recette n° ${i + 1} porte une trace de corrections illisible : rien n’a été chargé.`;
  }
  return null;
}

/**
 * La TVA à ta charge (lot 69 bis), contrôlée quelle que soit la version : un
 * taux hors de (0, 1) ferait d'un reçu une TVA négative ou supérieure au prix,
 * reportée telle quelle dans la CA12 ; un jour illisible ne s'afficherait pas.
 */
function motifRefusTvaEnDedans(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  for (const [i, r] of elements(brut['recettes']).entries()) {
    const d = estObjet(r) ? r['tvaEnDedans'] : undefined;
    if (d === undefined || d === null) continue;
    if (!estObjet(d) || typeof d['taux'] !== 'number' || !(d['taux'] > 0 && d['taux'] < 1)
      || typeof d['le'] !== 'string' || !FORME_DATE.test(d['le'])) {
      return `La recette n° ${i + 1} porte une TVA à ta charge illisible : rien n’a été chargé.`;
    }
  }
  return null;
}

/**
 * « TVA non due » (schéma 45) : une date impossible ou une raison inconnue
 * ferait taire l'alerte et baisser la provision sans rien à montrer.
 */
function motifRefusTvaNonDue(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  const i = elements(brut['recettes']).findIndex((r) => estObjet(r) && r['tvaNonDue'] != null && !estTvaNonDue(r['tvaNonDue']));
  return i === -1 ? null : `La recette n° ${i + 1} porte une raison « TVA non due » illisible : rien n’a été chargé.`;
}

/**
 * Les mouvements du compte (schéma 30), contrôlés quelle que soit la version
 * annoncée. Une nature inconnue ne s'afficherait sous aucun libellé ; une date
 * illisible ne serait retenue ni écartée par la date du solde ; un montant qui
 * n'est pas un nombre ferait de `NaN` le solde, enregistré puis rouvert tel quel.
 * (Les valeurs extrêmes, elles, sont arrêtées par `motifRefusValeurs`.)
 */
function motifRefusMouvementsDuCompte(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  for (const [i, m] of elements(brut['mouvementsDuCompte']).entries()) {
    if (!estObjet(m) || typeof m['id'] !== 'string' || typeof m['libelle'] !== 'string'
      || typeof m['date'] !== 'string' || !FORME_DATE.test(m['date'])
      || typeof m['montant'] !== 'number' || !Number.isFinite(m['montant'])
      || typeof m['nature'] !== 'string'
      || !(NATURES_MOUVEMENT_COMPTE as readonly string[]).includes(m['nature'])) {
      return `Le mouvement du compte n° ${i + 1} est illisible : rien n’a été chargé.`;
    }
  }
  return null;
}

/**
 * Les comptes (schéma 32) et le compte porté par chaque opération et chaque
 * dépense, contrôlés quelle que soit la version annoncée.
 *
 * Un `compteId` qui ne désigne aucun compte ne se lirait nulle part : la ligne
 * sortirait de chaque filtre par compte — y compris de celui qu'elle devrait
 * alimenter — sans que rien ne dise pourquoi. Deux comptes de même identifiant
 * se confondraient. Le contrôle est ici, à l'entrée, parce qu'un fichier fabriqué
 * (ou un autre appareil) est le seul endroit d'où ce désaccord peut venir : la
 * saisie, elle, n'offre que les comptes qui existent.
 */
function motifRefusChampsDuSchema32(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  const ids = new Set<string>();
  for (const [i, c] of elements(brut['comptes']).entries()) {
    if (!estObjet(c) || typeof c['id'] !== 'string' || c['id'] === ''
      || typeof c['libelle'] !== 'string' || c['libelle'].trim() === '' || ids.has(c['id'])
      // La saisie borne le nom à LIBELLE_COMPTE_MAX et le nettoie (`libelleCompteValide`) ;
      // un fichier passait outre : un nom de 100 000 caractères ou porteur de
      // caractères de contrôle entrait tel quel dans chaque liste de comptes.
      || c['libelle'].length > LIBELLE_COMPTE_MAX || /[\u0000-\u001f\u007f]/u.test(c['libelle'])) {
      return `Le compte n° ${i + 1} est illisible ou en double : rien n’a été chargé.`;
    }
    ids.add(c['id']);
  }
  const designeUnCompte = (v: unknown): boolean => v == null || (typeof v === 'string' && ids.has(v));
  for (const [cle, nom] of [['mouvementsBancaires', 'L’opération'], ['depenses', 'La dépense']] as const) {
    for (const [i, e] of elements(brut[cle]).entries()) {
      if (estObjet(e) && !designeUnCompte(e['compteId'])) {
        return `${nom} n° ${i + 1} désigne un compte qui n’existe pas : rien n’a été chargé.`;
      }
    }
  }
  // Une catégorie hors liste ne se lirait sous aucun libellé du registre.
  for (const [i, d] of elements(brut['depenses']).entries()) {
    if (estObjet(d) && d['categorie'] != null && !estCategorieDepense(d['categorie'])) {
      return `La catégorie de la dépense n° ${i + 1} est illisible : rien n’a été chargé.`;
    }
  }
  return null;
}

/**
 * La part d'impôt d'un virement (schéma 39), contrôlée quelle que soit la
 * version annoncée. Une part plus grande que le virement ferait un versement à
 * soi négatif, et baisserait le dû d'un argent qui n'est jamais parti.
 */
function motifRefusPartImpot(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  for (const [i, m] of elements(brut['mouvementsBancaires']).entries()) {
    if (!estObjet(m) || m['impot'] == null) continue;
    const part = m['impot'];
    if (m['sansContrepartie'] !== 'remuneration' || !estObjet(part)
      || typeof m['montant'] !== 'number' || typeof m['date'] !== 'string'
      || !partImpotTient({ montant: euros(m['montant']), date: m['date'] as DateISO }, { montant: part['montant'], exercice: part['exercice'] })) {
      return `La part d’impôt de l’opération n° ${i + 1} est illisible : rien n’a été chargé.`;
    }
  }
  return null;
}

/**
 * Les règles de classement (schéma 40). Une règle fabriquée rangerait seule des
 * lignes à venir : c'est la seule donnée du dossier qui AGIT plus tard.
 */
function motifRefusRegles(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  const i = elements(brut['reglesClassement']).findIndex((r) => !regleLisible(r));
  if (i !== -1) return `La règle de classement n° ${i + 1} est illisible : rien n’a été chargé.`;
  const j = elements(brut['mouvementsBancaires']).findIndex((m) => estObjet(m)
    && m['classement'] != null && !['seule', 'seule_payee', 'seule_notee', 'annulee'].includes(m['classement'] as string));
  return j === -1 ? null : `Le classement de l’opération n° ${j + 1} est illisible : rien n’a été chargé.`;
}

/**
 * Les regroupements et les dépenses qui reviennent (schéma 47), contrôlés quelle
 * que soit la version annoncée. Deux regroupements de même identifiant se
 * partageraient les mêmes lignes ; une dépense « chaque semaine » n'aurait
 * aucune date. Un regroupement qui cite une écriture disparue, lui, se lit : il
 * ne porte aucun montant, elle compte pour rien.
 */
function motifRefusChampsDuSchema47(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  const doublon = (l: readonly unknown[], i: number): boolean =>
    l.slice(0, i).some((x) => estObjet(x) && estObjet(l[i]) && x['id'] === (l[i] as Record<string, unknown>)['id']);
  const g = elements(brut['regroupements']);
  const i = g.findIndex((x, n) => !regroupementLisible(x) || doublon(g, n));
  if (i !== -1) return `Le regroupement du relevé n° ${i + 1} est illisible : rien n’a été chargé.`;
  const r = elements(brut['depensesRecurrentes']);
  const j = r.findIndex((x, n) => !recurrenteLisible(x) || doublon(r, n));
  if (j !== -1) return `La dépense qui revient n° ${j + 1} est illisible : rien n’a été chargé.`;
  const k = elements(brut['depenses']).findIndex((d) => estObjet(d)
    && ((d['recurrenteId'] != null && typeof d['recurrenteId'] !== 'string')
      || (d['tauxSuppose'] != null && typeof d['tauxSuppose'] !== 'boolean')
      || (d['occurrenceLe'] != null && !(typeof d['occurrenceLe'] === 'string' && FORME_DATE.test(d['occurrenceLe'])))));
  return k === -1 ? null : `La dépense n° ${k + 1} est illisible : rien n’a été chargé.`;
}

/**
 * Le lien d'une facture rangée ailleurs (schéma 33), contrôlé quelle que soit
 * la version annoncée. Il est rendu en lien cliquable : un fichier fabriqué qui
 * y glisserait `javascript:` exécuterait du code au clic. Absent ou `null`, il
 * est légitime.
 */
function motifRefusLiensDuSchema33(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  for (const [cle, nom] of [['recettes', 'La facture'], ['depenses', 'La dépense']] as const) {
    for (const [i, e] of elements(brut[cle]).entries()) {
      const lien = estObjet(e) ? e['lienPiece'] : null;
      if (lien != null && (typeof lien !== 'string' || lirePieceEnLigne(lien).statut !== 'ok')) {
        return `Le lien vers la pièce de ${nom.toLowerCase()} n° ${i + 1} est illisible : rien n’a été chargé.`;
      }
    }
  }
  return null;
}

/**
 * Les champs apparus au schéma 31, contrôlés quelle que soit la version
 * annoncée. Un lieu hors de la liste ne se ventilerait ni en télétravail ni
 * sur site : la journée retomberait dans « sans lieu » sans un mot ; une date
 * illisible ferait afficher « Validé le Invalid Date » sur un document signé.
 */
function motifRefusChampsDuSchema31(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  for (const [i, c] of elements(brut['clients']).entries()) {
    const lieu = estObjet(c) ? c['lieuParDefaut'] : null;
    if (lieu != null && !(LIEUX as readonly unknown[]).includes(lieu)) {
      return `Le lieu par défaut du client n° ${i + 1} est illisible : rien n’a été chargé.`;
    }
  }
  for (const [i, s] of elements(brut['suiviCra']).entries()) {
    if (!estObjet(s) || typeof s['mois'] !== 'string' || !FORME_MOIS.test(s['mois'])
      || typeof s['destinataire'] !== 'string'
      || !dateOuNul(s['envoyeLe']) || !dateOuNul(s['valideLe']) || !dateOuNul(s['archiveLe'])) {
      return `Le suivi du compte rendu n° ${i + 1} est illisible : rien n’a été chargé.`;
    }
  }
  return null;
}

/**
 * Les destinataires des comptes rendus (schéma 46). Un nom qui n'en est pas un
 * ferait tomber l'écran au tri ; un choix d'envoi écrit « non » en toutes
 * lettres se lirait « oui ». Avant le 46, le client facturé manque : la
 * migration le retrouve.
 */
function motifRefusChampsDuSchema46(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  const courant = typeof brut['version'] === 'number' && brut['version'] >= 46;
  const nomLisible = (v: unknown): boolean => typeof v === 'string' || (!courant && v === undefined);
  for (const [cle, quoi] of [['notesCra', 'La note'], ['suiviCra', 'Le suivi'], ['envoisCra', 'Le choix d’envoi']] as const) {
    const i = elements(brut[cle]).findIndex((e) => !estObjet(e)
      || typeof e['destinataire'] !== 'string' || !nomLisible(e['clientFacture'])
      || (cle === 'envoisCra' && typeof e['chaqueMois'] !== 'boolean'));
    if (i !== -1) return `${quoi} de compte rendu n° ${i + 1} est illisible : rien n’a été chargé.`;
  }
  return null;
}

/**
 * Les champs apparus au schéma 29, contrôlés quelle que soit la version
 * annoncée, comme ceux du 25 au 28.
 *
 * Un mode inconnu se lirait « FREEL » sans un mot : l'écran proposerait de
 * rédiger des factures qui s'émettent ailleurs, sous une seconde numérotation.
 * Une provenance inconnue ferait « revoir » une facture de Tiime comme un
 * document de FREEL. Un mois illisible ne serait retrouvé par aucun mois du
 * planning : la facture ne couvrirait rien, et le mois resterait « à
 * enregistrer » pour toujours. Absents, ils sont légitimes : la migration les
 * comble. Les missions d'une facture (schéma 43) se lisent dans le même
 * passage : une liste qui n'en est pas une ferait tomber l'écran Factures.
 */
function motifRefusChampsDuSchema29(brut: unknown): string | null {
  if (!estObjet(brut)) return null;
  const entreprise = brut['entreprise'];
  const mode = estObjet(entreprise) ? entreprise['emissionFactures'] : undefined;
  if (mode !== undefined && mode !== 'freel' && mode !== 'externe') {
    return 'Le champ « entreprise.emissionFactures » devrait être « freel » ou « externe ».';
  }
  for (const [i, r] of elements(brut['recettes']).entries()) {
    if (!estObjet(r)) continue;
    const missions = r['missionIds'];
    if (missions != null && (!Array.isArray(missions) || missions.some((m) => typeof m !== 'string'))) {
      return `Les missions de la recette n° ${i + 1} sont illisibles : rien n’a été chargé.`;
    }
    const par = r['emisePar'];
    const mois = r['moisFacture'];
    if ((par !== undefined && par !== 'freel' && par !== 'externe')
      || (mois != null && (typeof mois !== 'string' || !FORME_MOIS.test(mois)))) {
      return `La recette n° ${i + 1} porte une provenance ou un mois facturé illisibles : rien n’a été chargé.`;
    }
  }
  return null;
}

/**
 * Le champ apparu au schéma 28 : la part gardée d'avant, en pourcentage, que
 * la Trésorerie dit une fois (décision 24). Une valeur hors de 1 à 100 ne
 * vient d'aucune migration — « Tu gardais 4 000 % de chaque versement » se
 * lirait comme une panne de l'application, pas comme un fichier abîmé.
 */
function motifRefusChampsDuSchema28(brut: unknown): string | null {
  const entreprise = estObjet(brut) ? brut['entreprise'] : undefined;
  const part = estObjet(entreprise) ? entreprise['partGardeeRetiree'] : undefined;
  if (part == null || (typeof part === 'number' && Number.isInteger(part) && part >= 1 && part <= 100)) return null;
  return 'Le champ « entreprise.partGardeeRetiree » devrait être un pourcentage entier, de 1 à 100, ou être nul.';
}

/**
 * Les bornes du carnet de commandes (schéma 27). Au-delà, aucune saisie ne
 * produit la valeur : dix ans de jours ouvrés, un préavis de plus d'un an,
 * une reconduction par périodes de plus de dix ans.
 */
const JOURS_COMMANDES_MAX = 2500;
const PREAVIS_MAX = 366;
const RECONDUCTION_MAX_MOIS = 120;

/**
 * Les quatre champs du carnet, dans chaque mission, contrôlés quelle que soit
 * la version annoncée — comme ceux du 25 et du 26.
 *
 * Chacun commande un nombre affiché ou une alerte : un volume négatif ferait
 * un carnet signé qui DIMINUE quand on signe, un « 0,3 jour » une commande
 * qu'aucune demi-journée ne solde ; un préavis négatif n'annoncerait jamais la
 * fin ; une reconduction sans durée lisible ferait tourner le calcul de
 * l'échéance sans fin ; une probabilité de 250 % se lirait comme une
 * certitude. Absents ou nuls, ils sont légitimes : la migration les comble.
 */
function motifRefusChampsDuSchema27(brut: unknown): string | null {
  const entier = (v: unknown, min: number, max: number): boolean =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
  for (const [i, m] of elements(estObjet(brut) ? brut['missions'] : undefined).entries()) {
    if (!estObjet(m)) continue;
    const jours = m['joursCommandes'];
    const preavis = m['preavisFinJours'];
    const reconduction = m['reconduction'];
    const probabilite = m['probabilite'];
    const lisible = (jours == null
        || (typeof jours === 'number' && jours > 0 && jours <= JOURS_COMMANDES_MAX && Number.isInteger(jours * 2)))
      && (preavis == null || entier(preavis, 0, PREAVIS_MAX))
      && (reconduction == null
        || (estObjet(reconduction) && entier(reconduction['dureeMois'], 1, RECONDUCTION_MAX_MOIS)))
      && (probabilite == null || entier(probabilite, 0, 100));
    if (!lisible) {
      return `La mission n° ${i + 1} porte un volume commandé, un préavis, une reconduction ou une `
        + 'probabilité hors de leurs bornes : rien n’a été chargé.';
    }
  }
  return null;
}

/*
 * Les listes exhaustives tirées des types : le compilateur refuse une nature
 * ou une sorte oubliée ici, et une nature retirée du type ne peut pas y
 * survivre. Ce n'est pas une seconde source, c'est la première, relue.
 */
const NATURES_DECLARATION: Readonly<Record<NatureDeclaration, RegExp>> = {
  urssaf: /^\d{4}-\d{2}$/u,
  des: /^\d{4}-\d{2}$/u,
  ca3: /^\d{4}-(\d{2}|T[1-4])$/u,
  ca12: /^\d{4}$/u,
  revenus: /^\d{4}$/u,
  cfe_1447c: /^\d{4}$/u
};
const SORTES_PIECE: Readonly<Record<PieceAFournir['sorte'], true>> = {
  vigilance: true, rc_pro: true, sirene: true, autre: true
};
const FORME_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const FORME_PERIODE_URSSAF = /^\d{4}-(\d{2}|T[1-4])$/u;
/** Le lien d'un paiement de TVA à son obligation : une grammaire fermée, le fichier est hostile. */
const FORME_OBLIGATION = /^(urssaf-regularisation|ca12-\d{4}|tva-acompte-\d{4}-(07|12)|ca3-\d{4}-(\d{2}|T[1-4]))$/u;
const FORME_MOIS = /^\d{4}-(0[1-9]|1[0-2])$/u;

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const dateOuNul = (v: unknown): boolean => v === null || (typeof v === 'string' && FORME_DATE.test(v));
const elements = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);

/**
 * La valeur des champs apparus au schéma 25, quand un bloc vient d'ailleurs.
 *
 * Chacun commande une date ou un montant affiché : une période déclarée d'une
 * nature inconnue, ou d'une forme qu'aucun mois n'a, ne serait jamais
 * retrouvée — la DES déposée resterait en retard, la période URSSAF
 * redeviendrait due ; un appel lié à `42` ne réglerait aucune période, et son
 * « payée le » disparaîtrait ; une pièce sans date lisible ferait lever
 * l'écran qui la compare à aujourd'hui.
 *
 * Absents, ces champs sont légitimes avant le schéma 25 : la migration les
 * comble. Présents, ils sont contrôlés QUELLE QUE SOIT la version annoncée —
 * un fichier fabriqué peut se dire au schéma 24 et les porter quand même, et
 * la fusion de surface les recopierait. Seules les périodes déclarées
 * dépendent de la version : avant le schéma 25, elles ont une autre forme, et
 * c'est la migration qui écarte une nature inconnue.
 */
function motifRefusChampsDuSchema25(brut: unknown): string | null {
  if (!estObjet(brut)) return null;

  const declarees = brut['version'] === VERSION_SCHEMA ? elements(brut['periodesDeclarees']) : [];
  for (const [i, p] of declarees.entries()) {
    const forme = estObjet(p) && typeof p['nature'] === 'string'
      && Object.hasOwn(NATURES_DECLARATION, p['nature'])
      ? NATURES_DECLARATION[p['nature'] as NatureDeclaration]
      : null;
    if (forme === null || !estObjet(p) || typeof p['periode'] !== 'string'
      || !forme.test(p['periode']) || !dateOuNul(p['declareeLe'])) {
      return `La période déclarée n° ${i + 1} n’a pas une nature, une période et une date `
        + 'lisibles : rien n’a été chargé.';
    }
  }

  for (const [i, e] of elements(brut['echeances']).entries()) {
    const periode = estObjet(e) ? e['periode'] : undefined;
    if (periode !== undefined && periode !== null
      && (typeof periode !== 'string' || !FORME_PERIODE_URSSAF.test(periode))) {
      return `L’échéance n° ${i + 1} est rattachée à une période illisible : rien n’a été chargé.`;
    }
    const obligation = estObjet(e) ? e['obligation'] : undefined;
    if (obligation !== undefined && (typeof obligation !== 'string' || !FORME_OBLIGATION.test(obligation))) {
      return `L’échéance n° ${i + 1} est rattachée à une obligation illisible : rien n’a été chargé.`;
    }
  }

  for (const [i, p] of elements(brut['pieces']).entries()) {
    if (!estObjet(p) || typeof p['id'] !== 'string' || typeof p['libelle'] !== 'string'
      || typeof p['sorte'] !== 'string' || !Object.hasOwn(SORTES_PIECE, p['sorte'])
      || !dateOuNul(p['obtenueLe']) || !dateOuNul(p['valableJusquau'])
      || typeof p['provisoire'] !== 'boolean') {
      return `La pièce à fournir n° ${i + 1} est illisible : rien n’a été chargé.`;
    }
  }

  const entreprise = brut['entreprise'];
  if (estObjet(entreprise)) {
    const regime = entreprise['regimeTva'];
    if (regime !== undefined && regime !== 'simplifie' && regime !== 'reel_normal') {
      return 'Le champ « entreprise.regimeTva » devrait être « simplifie » ou « reel_normal ».';
    }
    const mensuelle = entreprise['ca3Mensuelle'];
    if (mensuelle !== undefined && typeof mensuelle !== 'boolean') {
      return 'Le champ « entreprise.ca3Mensuelle » devrait être vrai ou faux.';
    }
    const nom = entreprise['nomExploitant'];
    if (nom !== undefined && typeof nom !== 'string') {
      return 'Le champ « entreprise.nomExploitant » devrait être un texte.';
    }
  }
  return null;
}

/**
 * Les champs apparus au schéma 26, contrôlés comme ceux du 25 : quelle que
 * soit la version annoncée. Une caisse inconnue se lirait « SSI » sans un
 * mot — un affilié Cipav cotiserait au mauvais taux sans l'avoir choisi.
 *
 * L'histoire de l'option se lit par une recherche de la première période qui
 * couvre un mois : une liste qui n'en est pas une ferait lever chaque écran qui
 * calcule un impôt, une période sans mois lisible couvrirait des mois au
 * hasard, et deux périodes dans le désordre laisseraient la première masquer
 * la seconde — une année passée sous versement libératoire redeviendrait
 * imposée au barème.
 */
function motifRefusChampsDuSchema26(brut: unknown): string | null {
  const entreprise = estObjet(brut) ? brut['entreprise'] : undefined;
  if (!estObjet(entreprise)) return null;
  const caisse = entreprise['caisseRetraite'];
  if (caisse !== undefined && caisse !== 'ssi' && caisse !== 'cipav') {
    return 'Le champ « entreprise.caisseRetraite » devrait être « ssi » ou « cipav ».';
  }
  const historique = entreprise['historiqueVl'];
  if (historique === undefined) return null;
  const lisible = Array.isArray(historique) && historique.every((p, i) =>
    estObjet(p) && typeof p['jusquA'] === 'string' && FORME_MOIS.test(p['jusquA'])
    && typeof p['actif'] === 'boolean'
    && (i === 0 || String((historique[i - 1] as Record<string, unknown>)['jusquA']) < p['jusquA']));
  return lisible ? null
    : 'Le champ « entreprise.historiqueVl » devrait être une liste de périodes datées, dans l’ordre : '
      + 'rien n’a été chargé.';
}

/**
 * Le parcours est itératif et borné en profondeur : récursif, un fichier de
 * cent mille crochets imbriqués aurait épuisé la pile au lieu d'être refusé.
 */
function motifRefusValeurs(racine: unknown): string | null {
  const pile: (readonly [unknown, string, number])[] = [[racine, '', 0]];
  const sous = (chemin: string, pas: string): string => (chemin === '' ? pas : `${chemin} › ${pas}`);
  while (pile.length > 0) {
    const [v, chemin, profondeur] = pile.pop()!;
    if (typeof v === 'number') {
      if (!Number.isFinite(v) || Math.abs(v) > MONTANT_MAX) {
        return `Le champ « ${chemin} » porte un nombre hors de portée (infini ou démesuré), `
          + 'qu’aucune saisie ne produit : rien n’a été chargé.';
      }
      continue;
    }
    if (typeof v !== 'object' || v === null) continue;
    if (profondeur >= PROFONDEUR_MAX) {
      return 'Ce bloc est imbriqué bien plus profondément qu’un dossier : rien n’a été chargé.';
    }
    if (Array.isArray(v)) {
      v.forEach((e, i) => { pile.push([e, sous(chemin, `n° ${i + 1}`), profondeur + 1]); });
      continue;
    }
    for (const cle of Object.keys(v)) {
      if (CLES_INTERDITES.has(cle)) {
        return `Ce bloc contient une clé « ${cle} »${chemin === '' ? '' : ` (dans « ${chemin} »)`}, `
          + 'qu’aucune version de l’application n’écrit : il a été fabriqué ou abîmé. Rien n’a été chargé.';
      }
      pile.push([(v as Record<string, unknown>)[cle], sous(chemin, cle), profondeur + 1]);
    }
  }
  return null;
}
