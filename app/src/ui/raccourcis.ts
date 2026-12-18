import { ECRANS, type IdEcran } from './navigation';
import type { ActionRaccourci } from './raccourcis.evenement';

/**
 * Les raccourcis clavier de l'application (lot 45) — une table, une seule.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UNE TABLE PURE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne version écrivait ses raccourcis en `if` dans un écouteur, et son
 * aide à la main dans un autre fichier : l'une disait « S : salaire » quand
 * l'autre n'ouvrait plus rien. Ici l'écouteur du Shell et l'aide lisent la
 * même table ; une touche qui n'y est pas n'existe nulle part.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AZERTY D'ABORD
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Sans Maj, la rangée du haut d'un clavier français donne `&é"'(` : un
 * raccourci « 1 à 8 » lu sur `e.key` ne marcherait pour personne ici. Les
 * destinations sont donc des lettres, après `g` (« go »). Et `/` comme `?`
 * s'obtiennent AVEC Maj (Maj + : et Maj + ,) : l'ancienne version testait
 * `shiftKey` pour distinguer l'aide de la recherche, si bien qu'en AZERTY
 * `/` ouvrait les deux à la fois. On ne regarde jamais Maj pour une touche de
 * ponctuation. AltGr, lui, arrive sous Windows comme Ctrl + Alt : toute
 * touche accompagnée de Ctrl, Alt ou ⌘ est ignorée.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DÉSACTIVABLES (WCAG 2.1.4)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un raccourci d'un seul caractère se déclenche par erreur chez qui dicte ou
 * pilote au clavier par des commandes vocales : « n » dans un mot dicté hors
 * d'un champ ouvrirait un menu. Le critère 2.1.4 (niveau A) exige qu'on
 * puisse les couper ; la préférence vit à côté de celle du thème, hors des
 * faits — c'est un réglage de l'appareil, pas une donnée de l'activité.
 */

/**
 * Les écrans où l'on « va » : ceux du rail. La rédaction d'une facture n'en
 * est pas un ; la Synthèse non plus — elle s'ouvre du Pilote, et « s » est
 * déjà aux Simulateurs.
 */
type EcranDuRail = Exclude<IdEcran, 'facture' | 'synthese'>;

/**
 * La lettre de chaque écran, après `g`. Un `Record` sur les écrans du rail :
 * un écran ajouté à `navigation.ts` sans lettre ne compile pas.
 *
 * « c » pour Achats : « a » est pris par Activité, et « c » était déjà, dans
 * l'ancienne version, la touche des charges — c'est-à-dire des dépenses.
 */
export const LETTRE_DE_L_ECRAN: Readonly<Record<EcranDuRail, string>> = {
  pilote: 'p',
  activite: 'a',
  factures: 'f',
  tresorerie: 't',
  obligations: 'o',
  achats: 'c',
  simulateurs: 's',
  reglages: 'r'
};

export interface LigneDAide {
  readonly libelle: string;
  /** Les combinaisons qui font la même chose : « Ctrl K » ou « / ». Chacune se tape dans l'ordre. */
  readonly touches: readonly (readonly string[])[];
  /** Ce qui suit la frappe, dit à part du libellé : « puis l'initiale ». */
  readonly suite?: string;
}

export interface GroupeDAide {
  readonly titre: string;
  readonly lignes: readonly LigneDAide[];
}

/**
 * Ce que l'aide affiche, dans l'ordre de la planche : ce qui marche partout,
 * puis les destinations. Dérivé de la même table que l'écouteur — un écran
 * ajouté au rail apparaît ici sans qu'on y touche.
 *
 * Une ligne par geste, pas par touche : « Rechercher » sur deux lignes (une
 * pour Ctrl K, une pour /) faisait croire à deux recherches différentes.
 */
export function lignesDAide(surMac: boolean): readonly GroupeDAide[] {
  return [
    {
      titre: 'Partout',
      lignes: [
        { libelle: 'Rechercher', touches: [[surMac ? '⌘' : 'Ctrl', 'K'], ['/']] },
        { libelle: 'Nouveau : facture, encaissement, dépense…', touches: [['n']], suite: 'puis l’initiale' },
        { libelle: 'Afficher cette aide', touches: [['?']] }
      ]
    },
    {
      titre: 'Aller à',
      lignes: ECRANS.flatMap((e) =>
        e.id === 'facture' || e.id === 'synthese' ? [] : [{ libelle: e.libelle, touches: [['g', LETTRE_DE_L_ECRAN[e.id]]] }]
      )
    }
  ];
}

/** Ce que l'écouteur lit d'un événement : de quoi tester sans navigateur. */
export interface Frappe {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly isComposing: boolean;
  readonly repeat: boolean;
  readonly defaultPrevented: boolean;
  readonly target: EventTarget | null;
}

/**
 * Une cible où taper une lettre, c'est écrire : « n » dans le libellé d'une
 * dépense ne doit pas ouvrir le menu Nouveau.
 */
export function cibleEditable(cible: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(cible instanceof Element)) return false;
  if (cible.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]') !== null) return true;
  return false;
}

/**
 * Un composant qui gère ses propres touches : la palette de recherche (un
 * dialogue), le menu Nouveau (initiale des entrées), une fenêtre ouverte.
 * Contre-exemple : « g » puis « f » tapés dans le menu Nouveau auraient
 * quitté l'écran au lieu de chercher l'entrée « F… ».
 */
function cibleAutonome(cible: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(cible instanceof Element)) return false;
  return cible.closest('[role="dialog"], [role="menu"], [role="listbox"], [role="grid"], [aria-modal="true"]') !== null;
}

export interface Lecture {
  readonly action: ActionRaccourci | null;
  /** Vrai quand `g` vient d'être tapé : la prochaine lettre est une destination. */
  readonly attendDestination: boolean;
}

const RIEN: Lecture = { action: null, attendDestination: false };

/**
 * Lit une frappe. `attendDestination` porte l'état du préfixe `g` d'une
 * frappe à la suivante ; c'est à l'appelant de l'oublier après un délai.
 */
export function lireFrappe(f: Frappe, attendDestination: boolean, dialogueOuvert: boolean): Lecture {
  if (f.isComposing || f.repeat || f.defaultPrevented) return RIEN;
  if (f.ctrlKey || f.metaKey || f.altKey) return RIEN;
  if (dialogueOuvert || cibleEditable(f.target) || cibleAutonome(f.target)) return RIEN;

  const k = f.key.length === 1 ? f.key.toLowerCase() : f.key;
  if (attendDestination) {
    const ecran = (Object.keys(LETTRE_DE_L_ECRAN) as EcranDuRail[]).find((id) => LETTRE_DE_L_ECRAN[id] === k);
    return { action: ecran === undefined ? null : { type: 'aller', ecran }, attendDestination: false };
  }
  switch (k) {
    case '/': return { action: { type: 'chercher' }, attendDestination: false };
    case '?': return { action: { type: 'aide' }, attendDestination: false };
    case 'n': return { action: { type: 'nouveau' }, attendDestination: false };
    case 'g': return { action: null, attendDestination: true };
    default: return RIEN;
  }
}

export const CLE_STOCKAGE_RACCOURCIS = 'freel-v111-raccourcis';

/** Ne lève jamais : un stockage refusé (navigation privée) laisse les raccourcis actifs. */
export function raccourcisActifs(): boolean {
  try {
    return localStorage.getItem(CLE_STOCKAGE_RACCOURCIS) !== 'coupes';
  } catch {
    return true;
  }
}

export function reglerRaccourcis(actifs: boolean): void {
  try {
    if (actifs) localStorage.removeItem(CLE_STOCKAGE_RACCOURCIS);
    else localStorage.setItem(CLE_STOCKAGE_RACCOURCIS, 'coupes');
  } catch {
    // Stockage refusé : la préférence ne survit pas, les raccourcis restent actifs.
  }
}
