import type { DateISO, Euros, Mois, Resolution, TypeActivite } from '../types';
import { estUtilisable, euros, mois } from '../types';
import {
  baremeIR, situationDecote, surcroitDImpot, tauxCfp, tauxVersementLiberatoire
} from '../bareme/impot';
import { revenuApresAbattement } from '../bareme/abattement';
import { baremeDeLaCaisse, tauxCotisations, type CaisseRetraite } from '../bareme/urssaf';
import { depasseLePlafond } from '../bareme/plafonds';
import { limiteOptionReel } from '../bareme/optionReel';
import { baremeTns, cotisationsTns, type CotisationsTns } from '../bareme/tns';
import type { FoyerFiscal } from './comparateurVl';

/**
 * Micro-BNC ou déclaration contrôlée ? (lot 43)
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « LE RÉEL GAGNE AU-DELÀ DE 34 % DE FRAIS » EST FAUX
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'heuristique courante compare les frais à l'abattement de 34 %. Elle
 * oublie que l'option change AUSSI les cotisations : on quitte le
 * micro-social (un taux sur les recettes) pour le barème des indépendants sur
 * le revenu (`bareme/tns`), et le bénéfice imposable au réel se diminue des
 * cotisations, de la CSG déductible et de la CFE. Le point d'équilibre n'est
 * donc pas à 34 % : il se calcule, et `fraisDEquilibre` le cherche.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI SE COMPARE : CE QUI RESTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les frais sont payés dans les deux régimes : seule leur déduction change.
 * On compare donc ce qui reste des recettes une fois payés les frais, les
 * cotisations, la CFE et ce que l'activité ajoute à l'impôt du foyer — le
 * surcroît, une seule source avec la provision et le comparateur du
 * versement libératoire (`surcroitDImpot`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX SIMPLIFICATIONS, DITES À L'ÉCRAN
 * ─────────────────────────────────────────────────────────────────────────
 *
 *   · Régime établi : les cotisations de l'année sont celles calculées sur
 *     son revenu (les définitives). En vrai, l'année paie des provisions sur
 *     N−2 et la régularisation de N−1 ; l'écart se rattrape, il ne disparaît
 *     pas.
 *   · Un déficit ne fait pas baisser l'impôt du foyer : le surcroît est
 *     borné à zéro (`surcroitDImpot`). Cela ne joue que si les frais
 *     dépassent les recettes, et seulement contre le réel.
 *
 * Ni la tenue de la comptabilité (un comptable, la 2035) ni l'éventuelle
 * réduction d'impôt pour frais de comptabilité ne sont comptées : l'écran le
 * dit, l'utilisateur les ajoute à ses frais s'il le souhaite.
 */

export interface EntreesComparateurReel {
  readonly annee: number;
  /** Recettes encaissées de l'année. */
  readonly recettes: Euros;
  /** Frais déductibles : TTC moins la TVA récupérée. */
  readonly frais: Euros;
  /** CFE de l'année, payée dans les deux régimes, déduite au seul réel. */
  readonly cfe: Euros;
  readonly type: TypeActivite;
  readonly caisse: CaisseRetraite;
  readonly sousAcre: boolean;
  readonly debutActivite: DateISO | null;
  /** L'impôt en micro se paie-t-il en versement libératoire cette année ? */
  readonly versementLiberatoire: boolean;
  readonly foyer: FoyerFiscal;
  /**
   * Les champs du foyer qui manquent (`champsDuFoyerManquants`). Non vide, on
   * s'abstient : la colonne du réel est toujours au barème, même pour qui paie
   * en versement libératoire — décision du propriétaire du 6/12, la même que
   * pour « Tu peux te verser ».
   */
  readonly foyerManquant: readonly string[];
  /** Recettes encaissées des deux années précédentes, `null` si l'activité n'existait pas. */
  readonly recettesN1: Euros | null;
  readonly recettesN2: Euros | null;
}

export interface ColonneMicro {
  readonly cotisations: Euros;
  readonly formation: Euros;
  readonly impot: Euros;
  readonly cfe: Euros;
  readonly prelevements: Euros;
  readonly reste: Euros;
}

export interface ColonneReel {
  readonly detail: CotisationsTns;
  /** Recettes − frais − CFE : le revenu professionnel. */
  readonly revenuProfessionnel: Euros;
  /** Le bénéfice imposable, après cotisations et CSG déductible. */
  readonly beneficeImposable: Euros;
  readonly impot: Euros;
  readonly cfe: Euros;
  readonly prelevements: Euros;
  readonly reste: Euros;
}

export interface ComparaisonReel {
  readonly micro: ColonneMicro;
  readonly reel: ColonneReel;
  /** Positif quand le réel laisse PLUS : le signe de la question « le réel me rapporte-t-il ? ». */
  readonly ecart: Euros;
  /**
   * Les frais à partir desquels le réel laisse au moins autant que le micro,
   * à recettes égales. `0` : il gagne déjà sans frais ; `null` : jamais, même
   * avec des frais égaux aux recettes.
   */
  readonly fraisDEquilibre: Euros | null;
  /**
   * Les recettes de l'année passent le plafond du micro. Une année seule ne
   * fait pas sortir du micro (deux années consécutives, `plafonds.ts`) : c'est
   * un avertissement, pas un verdict.
   */
  readonly depasseLePlafond: boolean;
}

const centimes = (n: number): Euros => euros(Math.round(n * 100) / 100);

/** Le taux d'une année, en moyenne de ses douze mois : un taux qui change au 1er juillet compte pour moitié. */
function tauxAnnuel(annee: number, lire: (m: Mois) => Resolution<number>): Resolution<number> {
  const lus = Array.from({ length: 12 }, (_, i) => lire(mois(`${annee}-${String(i + 1).padStart(2, '0')}`)));
  const refus = lus.find((r) => r.statut === 'refuse');
  if (refus !== undefined) return refus;
  const utilisables = lus.filter(estUtilisable);
  const valeur = utilisables.reduce((s, r) => s + r.valeur, 0) / 12;
  const hyp = utilisables.find((r) => r.statut === 'hypothese');
  const premier = utilisables[0];
  if (premier === undefined) return { statut: 'refuse', motif: 'Aucun taux.' };
  return hyp !== undefined && hyp.statut === 'hypothese'
    ? { ...hyp, valeur }
    : { statut: 'publie', valeur, source: premier.source, verifieLe: premier.verifieLe };
}

/** Les paramètres de l'année, résolus une fois : le calcul pur peut alors être rejoué pour chercher l'équilibre. */
interface Parametres {
  readonly tauxMicro: number;
  readonly tauxFormation: number;
  readonly tauxVl: number | null;
  readonly irMicro: (recettes: number) => Euros | null;
  readonly irReel: (benefice: number) => Euros;
  readonly cotisationsReel: (revenu: number) => CotisationsTns;
}

function calculer(e: EntreesComparateurReel, frais: number, p: Parametres): Omit<ComparaisonReel, 'fraisDEquilibre' | 'depasseLePlafond'> | null {
  const { recettes, cfe } = e;
  const impotMicro = p.tauxVl !== null ? euros(recettes * p.tauxVl) : p.irMicro(recettes);
  if (impotMicro === null) return null;
  const cotMicro = centimes(recettes * p.tauxMicro);
  const formation = centimes(recettes * p.tauxFormation);
  const prelevementsMicro = centimes(cotMicro + formation + impotMicro + cfe);

  const revenu = recettes - frais - cfe;
  const detail = p.cotisationsReel(revenu);
  const benefice = revenu - detail.cotisations - detail.csgDeductible;
  const impotReel = p.irReel(benefice);
  const prelevementsReel = centimes(detail.total + impotReel + cfe);

  const resteMicro = centimes(recettes - frais - prelevementsMicro);
  const resteReel = centimes(recettes - frais - prelevementsReel);
  return {
    micro: { cotisations: cotMicro, formation, impot: centimes(impotMicro), cfe, prelevements: prelevementsMicro, reste: resteMicro },
    reel: {
      detail, revenuProfessionnel: centimes(revenu), beneficeImposable: centimes(benefice),
      impot: impotReel, cfe, prelevements: prelevementsReel, reste: resteReel
    },
    ecart: centimes(resteReel - resteMicro)
  };
}

/**
 * Le réel laisse-t-il plus que le micro ? Croissant avec les frais : en micro,
 * chaque euro de frais coûte un euro ; au réel, il en coûte moins, puisqu'il
 * allège cotisations et impôt. On cherche donc le premier euro où l'écart
 * devient positif, par dichotomie.
 */
function chercherEquilibre(e: EntreesComparateurReel, p: Parametres): Euros | null {
  const ecart = (f: number): number => calculer(e, f, p)?.ecart ?? Number.NEGATIVE_INFINITY;
  if (ecart(0) >= 0) return euros(0);
  let haut: number = e.recettes;
  if (ecart(haut) < 0) return null;
  let bas = 0;
  while (haut - bas > 1) {
    const milieu = (bas + haut) / 2;
    if (ecart(milieu) >= 0) haut = milieu; else bas = milieu;
  }
  return euros(Math.ceil(haut));
}

/**
 * Compare les deux régimes sur une année.
 *
 * REFUSE plutôt que d'avancer un chiffre : une activité BIC (son réel n'est
 * pas celui-ci), l'ACRE (son exonération au réel obéit à d'autres règles, non
 * calculées), un barème absent. Le statut le plus faible des barèmes lus
 * passe au résultat : la plupart des lignes des cotisations au réel sont en
 * hypothèse (voir `bareme/tns`).
 */
export function comparerMicroEtReel(e: EntreesComparateurReel): Resolution<ComparaisonReel> {
  if (e.type !== 'BNC') {
    return { statut: 'refuse', motif: 'Le comparateur porte sur le micro-BNC : le réel d’une activité commerciale suit d’autres règles.' };
  }
  if (e.sousAcre) {
    return { statut: 'refuse', motif: 'Sous l’ACRE, l’exonération au réel suit d’autres règles, qui ne sont pas calculées ici.' };
  }
  if (e.foyerManquant.length > 0) {
    return { statut: 'refuse', motif: `À compléter : ${e.foyerManquant.join(', ')}.` };
  }
  const tns = baremeTns(e.annee, e.caisse);
  if (tns.statut === 'refuse') return tns;

  /* Le micro reste ouvert en N si N−1 OU N−2 est sous le plafond (`plafonds.ts`) ;
     deux années au-dessus, le réel s'applique d'office et il n'y a rien à
     comparer. Une année inconnue (l'activité n'existait pas) compte comme
     « sous le plafond » : on ne sort pas du micro sur une année qu'on n'a pas eue. */
  const audessus = (recettes: Euros | null, annee: number, regimeEn: number): boolean => {
    if (recettes === null) return false;
    const r = depasseLePlafond(recettes, mois(`${annee}-12`), e.type, e.debutActivite, regimeEn);
    return estUtilisable(r) && r.valeur;
  };
  if (audessus(e.recettesN1, e.annee - 1, e.annee) && audessus(e.recettesN2, e.annee - 2, e.annee)) {
    return {
      statut: 'refuse',
      motif: `Tes recettes de ${e.annee - 2} et de ${e.annee - 1} dépassent le plafond du micro : `
        + `en ${e.annee}, la déclaration contrôlée s'applique d'office.`
    };
  }

  const decembre = mois(`${e.annee}-12`);
  const periodes = baremeDeLaCaisse(e.caisse, e.type);
  const tauxMicroR = tauxAnnuel(e.annee, (m) => tauxCotisations(m, e.type, false, periodes, e.debutActivite));
  const formationR = tauxAnnuel(e.annee, (m) => tauxCfp(m, e.type));
  const irR = baremeIR(decembre);
  const vlR = e.versementLiberatoire ? tauxVersementLiberatoire(decembre, e.type) : null;
  const abattementR = revenuApresAbattement(e.recettes, decembre, e.type);
  const lus: readonly Resolution<unknown>[] = [tns, tauxMicroR, formationR, irR, abattementR, ...(vlR === null ? [] : [vlR])];
  const refus = lus.find((r) => r.statut === 'refuse');
  if (refus !== undefined && refus.statut === 'refuse') return refus;
  if (tauxMicroR.statut === 'refuse' || formationR.statut === 'refuse' || irR.statut === 'refuse'
    || (vlR !== null && vlR.statut === 'refuse')) return { statut: 'refuse', motif: 'Barème manquant.' };

  const { tranches, decote, plafondDemiPart } = irR.valeur;
  const parts = Math.max(1, e.foyer.parts);
  const decoteFoyer = { parametres: decote, situation: situationDecote(parts, e.foyer.impositionCommune ?? null) };
  const allegements = { plafondDemiPart, reductions: e.foyer.reductions ?? 0, credits: e.foyer.credits ?? 0 };
  const surcroit = (revenu: number): Euros => surcroitDImpot(
    revenu, e.foyer.autresRevenus, e.foyer.deductions ?? 0, parts, tranches, decoteFoyer, allegements
  );

  const p: Parametres = {
    tauxMicro: tauxMicroR.valeur,
    tauxFormation: formationR.valeur,
    tauxVl: vlR === null ? null : vlR.valeur,
    irMicro: (recettes) => {
      const r = revenuApresAbattement(euros(recettes), decembre, e.type);
      return estUtilisable(r) ? surcroit(r.valeur) : null;
    },
    irReel: surcroit,
    cotisationsReel: (revenu) => cotisationsTns(revenu, tns.valeur)
  };
  const base = calculer(e, e.frais, p);
  if (base === null) return { statut: 'refuse', motif: 'Abattement du micro introuvable.' };
  const valeur: ComparaisonReel = {
    ...base, fraisDEquilibre: chercherEquilibre(e, p), depasseLePlafond: audessus(e.recettes, e.annee, e.annee + 1)
  };

  const hypothese = lus.find((r) => r.statut === 'hypothese');
  if (hypothese !== undefined && hypothese.statut === 'hypothese') {
    return { statut: 'hypothese', valeur, source: hypothese.source, verifieLe: hypothese.verifieLe, depuis: hypothese.depuis };
  }
  return { statut: 'publie', valeur, source: tns.source, verifieLe: tns.verifieLe };
}

/**
 * Les exercices dont l'option pour la déclaration contrôlée est encore
 * ouverte au jour dit, celui qui périme d'abord.
 *
 * L'option pour l'année N se prend jusqu'au dépôt de la déclaration 2035 de
 * N, début mai N+1 (BOI-BNC-DECLA-10-10, § 130-140). De janvier à mai, deux
 * exercices sont donc ouverts ; de juin à décembre, un seul. Contre-exemple :
 * proposer 2025 en décembre 2026 ferait comparer une option qu'on ne peut
 * plus prendre. La date exacte de dépôt change chaque année : publiée
 * (`bareme/optionReel`), elle décide au jour près ; sinon mai entier est
 * compté ouvert, et l'écran renvoie au dépôt plutôt qu'à un jour.
 *
 * L'année passée vient EN PREMIER de janvier à mai : c'est elle qui périme
 * (« ce qui périme se met devant », `Outils.tsx`), et l'année qui commence
 * n'a que quelques mois de recettes — et pas encore de barème au réel.
 */
export function anneesOuvertesAuReel(aujourdhui: DateISO): readonly number[] {
  const annee = Number(aujourdhui.slice(0, 4));
  const limite = limiteOptionReel(annee - 1);
  const encoreOuverte = limite.statut === 'refuse'
    ? Number(aujourdhui.slice(5, 7)) <= 5
    : aujourdhui <= limite.valeur;
  return encoreOuverte ? [annee - 1, annee] : [annee];
}
