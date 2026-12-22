import { type DateISO, dateISO } from '../../domain/types';
import { reporterAuJourOuvre } from '../../domain/calculs/calendrier.ouvres';
import type { Obligation } from '../../domain/calculs/obligations';
import { joursEntre } from '../../domain/dates';
import { eur } from '../format';
import {
  type Signe, dateAuCalendrier, etapeQuiAttend, etatDeLigne, jourMoisCourt, moisCourt, montantLisible, signeDe
} from './Obligations.lecture';

/**
 * La roadmap d'Obligations : où tombe chaque démarche sur la ligne du temps.
 *
 * Tout se mesure en MOIS depuis l'an zéro (`posDe`) : « 15 décembre 2026 » vaut
 * 24 323,45. L'écran multiplie par la largeur d'un mois, la même règle au
 * bureau (douze mois) et au téléphone (cinq). Rien n'est calculé ici d'un état
 * ni d'un montant : ils viennent de l'obligation.
 */

export type Organisme = 'URSSAF' | 'Impôt' | 'TVA' | 'CFE' | 'Autres';
/** L'ordre des lignes : du plus fréquent au plus rare. */
const ORGANISMES: readonly Organisme[] = ['URSSAF', 'Impôt', 'TVA', 'CFE', 'Autres'];

/** `plein` : fait ; `fenetre` : la période pour déclarer d'un retard ; `prevu`, `flou` : en tirets, en pointillé. */
export type SorteDeTrace = 'plein' | 'fenetre' | 'retard' | 'faire' | 'prevu' | 'flou';
export interface Trace { readonly de: number; readonly a: number; readonly sorte: SorteDeTrace }

export interface Jalon {
  readonly cle: string;
  readonly pos: number;
  readonly signe: Signe;
  /** Ce qu'il ouvre ; `null` pour un acompte prolongé, que personne n'a encore saisi. */
  readonly obligation: Obligation | null;
  readonly le: DateISO;
}

export interface Element {
  readonly cle: string;
  readonly de: number;
  readonly a: number;
  readonly traces: readonly Trace[];
  readonly jalons: readonly Jalon[];
  /** Le montant, ou le nom quand il n'y a pas de montant à dire. */
  readonly titre: string;
  readonly estMontant: boolean;
  /** Deux mots sous le titre : « T3, le 31 ». */
  readonly sous: string;
  /** L'obligation entière quand l'élément n'en porte qu'une : il s'ouvre d'un clic. */
  readonly seule: Obligation | null;
}

export interface Pose extends Element {
  readonly rang: number;
  /** Où commence l'étiquette : ramenée dans la vue quand elle en sortirait à droite. */
  readonly etiquette: number;
}

export interface Rangee { readonly organisme: Organisme; readonly rangs: number; readonly elements: readonly Pose[] }

/** La position d'une date, en mois. */
export function posDe(d: string): number {
  const [a, m, j] = [Number(d.slice(0, 4)), Number(d.slice(5, 7)), Number(d.slice(8, 10) || '1')];
  return a * 12 + m - 1 + (j - 1) / new Date(Date.UTC(a, m, 0)).getUTCDate();
}
/** Le premier jour du mois qui porte cette position : « 24323 » donne décembre 2026. */
export const moisDePos = (p: number): string =>
  `${Math.floor(p / 12)}-${String((Math.floor(p) % 12) + 1).padStart(2, '0')}-01`;

const organismeDe = (o: Obligation): Organisme => {
  switch (o.dossier) {
    case 'urssaf': return 'URSSAF';
    case 'impot': case 'revenus': return 'Impôt';
    case 'tva': return 'TVA';
    case 'cfe': return 'CFE';
    default: return 'Autres';
  }
};

/** Une fenêtre plus longue (une CA12 s'ouvre en janvier pour mai) noierait la date qui compte. */
const FENETRE_MAX_JOURS = 45;

const SORTE: Readonly<Record<Signe, SorteDeTrace>> = {
  fait: 'plein', a_faire: 'faire', en_retard: 'retard', en_cours: 'prevu', a_venir: 'prevu', non_suivi: 'flou'
};

const jour = (d: string): string => jourMoisCourt(d).split(' ')[0] ?? '';

/** La période, courte : « T3 », « sept. », « 2026 » ; `null` quand le nom suffit. */
function periodeCourte(o: Obligation): string | null {
  if (o.dossier !== 'urssaf' && o.dossier !== 'tva' && o.dossier !== 'des') return null;
  if (o.id.startsWith('tva-acompte-')) return 'acompte';
  const t = /-(T\d)$/u.exec(o.periode)?.[1];
  if (t !== undefined) return t;
  if (/^\d{4}$/u.test(o.periode)) return o.periode;
  // Une échéance saisie que rien de prévu ne porte n'a pas de période à dire : sa date suffit.
  if (!/^(urssaf-\d|ca3-|des-)/u.test(o.id) || !/^\d{4}-\d{2}$/u.test(o.periode)) return null;
  return moisCourt(`${o.periode}-01`);
}

/** Le nom d'une démarche sans montant ; `null` quand sa ligne et sa date suffisent. */
function nomSeul(o: Obligation): string | null {
  if (o.dossier === 'revenus') return `Revenus ${Number(o.periode) - 1}`;
  if (o.dossier === 'des') return 'Services Europe';
  if (o.id === 'facturation-electronique-reception') return 'Plateforme agréée';
  if (o.id === 'facturation-electronique-emission') return 'Facture électronique';
  // Le libellé d'une assurance porte aussi son assureur : la moitié de l'année en largeur.
  if (o.dossier === 'piece') return /vigilance/iu.test(o.libelle) ? 'Vigilance' : /responsabilité civile/iu.test(o.libelle) ? 'RC pro' : o.libelle;
  if (o.dossier === 'cfe' && o.declaration !== undefined) return '1ʳᵉ déclaration';
  return null;
}

const montantDe = (o: Obligation): string | null => {
  const m = montantLisible(o, eur);
  return m === '—' || m === '◇' ? null : m.replace('≈ ', '≈');
};

/** Une démarche seule : une barre pour sa période, une forme à sa date. */
function elementSeul(o: Obligation, aujourdhui: DateISO): Element {
  const signe = signeDe(o);
  const attend = etapeQuiAttend(o);
  const auj = posDe(aujourdhui);
  const le = dateAuCalendrier(o);
  const jourInconnu = attend !== null && attend.limite.statut === 'refuse';
  const montant = montantDe(o);
  const nom = nomSeul(o);
  const periode = periodeCourte(o);

  let de = posDe(le);
  let a = de;
  let pos = de;
  let traces: Trace[] = [];
  let quand: string;

  if (jourInconnu) {
    /* Le jour n'est pas publié : la barre couvre le mois, la forme est au
       milieu. Posée au 31, elle aurait inventé une date. */
    de = Math.floor(posDe(`${attend.mois}-01`));
    a = de + 1;
    pos = de + 0.5;
    traces = [{ de, a, sorte: SORTE[signe] }];
    quand = signe === 'non_suivi' ? 'pas noté' : 'jour à venir';
  } else {
    const d = o.declaration;
    if (d !== undefined && d.limite.statut !== 'refuse' && joursEntre(d.ouverture, d.limite.valeur) <= FENETRE_MAX_JOURS) {
      de = Math.min(de, posDe(d.ouverture));
    }
    if (signe === 'en_retard') {
      a = Math.max(auj, pos);
      traces = [{ de, a: pos, sorte: 'fenetre' }, { de: pos, a, sorte: 'retard' }];
    } else if (signe === 'en_cours') {
      // Déclarée, l'argent pas encore parti : la forme est au jour du prélèvement.
      const p = o.paiement;
      a = Math.max(auj, p !== undefined && p.limite.statut !== 'refuse' ? posDe(p.limite.valeur) : pos);
      pos = a;
      traces = [{ de, a: auj, sorte: 'plein' }, { de: auj, a, sorte: 'prevu' }];
    } else if (o.formalite !== undefined && signe === 'a_faire' && pos < auj) {
      a = auj;
      traces = [{ de, a, sorte: 'faire' }];
    } else {
      traces = [{ de, a, sorte: SORTE[signe] }];
    }
    quand = Math.floor(de) === Math.floor(pos) ? `le ${jour(le)}` : `le ${jourMoisCourt(le)}`;
    if (signe === 'non_suivi') quand = 'pas noté';
    if (o.formalite !== undefined && o.dossier !== 'piece') quand = `${pos <= auj ? 'depuis' : 'dès'} le ${jourMoisCourt(le)}`;
    if (o.dossier === 'piece') quand = `à renouveler le ${jour(le)}`;
    if (signe === 'en_retard') {
      const n = joursEntre(le, aujourdhui);
      quand += `, ${n} jour${n > 1 ? 's' : ''} de retard`;
    }
  }
  traces = traces.filter((t) => t.a > t.de);

  const titre = montant ?? nom ?? periode;
  const avant = montant !== null ? nom ?? periode : nom !== null ? periode : null;
  return {
    cle: o.id, de, a, traces, seule: o, estMontant: montant !== null,
    titre: titre ?? quand,
    sous: titre === null ? '' : avant === null ? quand : `${avant}, ${quand}`,
    jalons: [{ cle: o.id, pos, signe, obligation: o, le }]
  };
}

/** Deux acomptes à plus de 45 jours ne se suivent pas mois par mois. */
const MENSUEL_MAX_JOURS = 45;

/**
 * Les prélèvements d'impôt, réunis : « 150 € par mois », « solde 2025, 4 fois
 * 160 € ». Un par mois, chacun avec son montant, ils disaient douze fois la
 * même chose. Chaque forme garde son dossier : c'est là qu'on la pointe.
 */
function chainesDImpot(impots: readonly Obligation[], aujourdhui: DateISO): readonly Element[] {
  const tries = [...impots].sort((x, y) => dateAuCalendrier(x).localeCompare(dateAuCalendrier(y)));
  const chaines: { readonly solde: string | null; readonly montant: string | null; readonly liste: Obligation[] }[] = [];
  for (const o of tries) {
    const solde = /solde (\d{4})/u.exec(o.libelle)?.[1] ?? null;
    const montant = montantDe(o);
    const suite = solde !== null
      ? chaines.find((c) => c.solde === solde)
      : chaines.filter((c) => c.solde === null).at(-1);
    const derniere = suite?.liste.at(-1);
    const continue_ = suite !== undefined && (solde !== null
      || (suite.montant === montant && derniere !== undefined
        && joursEntre(dateAuCalendrier(derniere), dateAuCalendrier(o)) <= MENSUEL_MAX_JOURS));
    if (continue_) suite.liste.push(o);
    else chaines.push({ solde, montant, liste: [o] });
  }

  const auj = posDe(aujourdhui);
  const dernierAcompte = chaines.filter((c) => c.solde === null).at(-1);
  return chaines.map(({ solde, montant, liste }, i): Element => {
    const jalons: Jalon[] = liste.map((o) => {
      const le = dateAuCalendrier(o);
      return { cle: o.id, pos: posDe(le), signe: signeDe(o), obligation: o, le };
    });
    const mensuel = solde === null && liste.length > 1;
    if (mensuel && chaines[i] === dernierAcompte) jalons.push(...prolonges(jalons.at(-1)?.le as DateISO, aujourdhui));
    const [premier, dernier] = [jalons[0] as Jalon, jalons.at(-1) as Jalon];
    const identiques = liste.every((o) => montantDe(o) === montant);
    const total = liste.reduce((t, o) => t + (o.montant === null || o.montant.statut === 'refuse' ? 0 : o.montant.valeur), 0);
    const estime = liste.some((o) => o.montant?.statut === 'hypothese') ? '≈' : '';
    const quand = `le ${jour(premier.le)}`;
    return {
      cle: solde === null ? `acomptes-${premier.cle}` : `solde-${solde}`,
      de: premier.pos, a: dernier.pos, jalons,
      seule: jalons.length === 1 ? liste[0] ?? null : null,
      estMontant: montant !== null,
      titre: montant === null ? quand
        : mensuel ? `${montant} par mois`
          : liste.length === 1 ? montant
            : identiques ? `${liste.length} fois ${montant}` : `${estime}${eur(total)}`,
      sous: mensuel ? 'acomptes'
        : solde === null ? `acompte, ${quand}`
          : liste.length === 1 ? `solde ${solde}, ${quand}`
            : identiques ? `solde ${solde}` : `solde ${solde}, en ${liste.length} fois`,
      traces: [
        { de: premier.pos, a: Math.min(dernier.pos, auj), sorte: 'plein' as const },
        { de: Math.max(premier.pos, auj), a: dernier.pos, sorte: 'prevu' as const }
      ].filter((t) => t.a > t.de)
    };
  });
}

/**
 * Les acomptes qui viennent après le dernier saisi, jusqu'en août : leur
 * montant est refixé chaque année en septembre (impots.gouv.fr, prélèvement à
 * la source), d'ici là il ne bouge pas. Sans eux, la ligne s'arrêtait en
 * décembre, comme si l'impôt cessait. Ils se montrent et ne s'ouvrent pas :
 * personne ne les a saisis, et aucun calcul ne les lit.
 */
function prolonges(dernier: DateISO, aujourdhui: DateISO): readonly Jalon[] {
  // Une série arrêtée depuis plus d'un mois ne se prolonge pas : on ne sait pas pourquoi elle s'arrête.
  if (joursEntre(dernier, aujourdhui) > MENSUEL_MAX_JOURS) return [];
  const suite: Jalon[] = [];
  for (let m = Math.floor(posDe(dernier)) + 1; m % 12 !== 8 && suite.length < 11; m += 1) {
    const le = reporterAuJourOuvre(dateISO(`${moisDePos(m).slice(0, 7)}-15`));
    suite.push({ cle: `acompte-${le}`, pos: posDe(le), signe: 'a_venir', obligation: null, le });
  }
  // La série finit déjà en août : rien à prolonger.
  return Math.floor(posDe(dernier)) % 12 === 7 ? [] : suite;
}

/** La largeur d'une étiquette, estimée en pixels : deux tailles, celles de la feuille de style. */
const largeur = (e: Element): number => Math.max(e.titre.length * (e.estMontant ? 7.4 : 7), e.sous.length * 5.9) + 8;

/**
 * Les lignes d'une vue : `debut` et `nombre` en mois, `pixelsParMois` pour ne
 * pas poser deux étiquettes l'une sur l'autre — la seconde descend d'un rang.
 */
export function roadmap(obligations: readonly Obligation[], aujourdhui: DateISO, vue: {
  readonly debut: number; readonly nombre: number; readonly pixelsParMois: number;
}): readonly Rangee[] {
  const fin = vue.debut + vue.nombre;
  const auj = posDe(aujourdhui);
  return ORGANISMES.flatMap((organisme): readonly Rangee[] => {
    const miennes = obligations.filter((o) => organismeDe(o) === organisme);
    const impots = miennes.filter((o) => o.dossier === 'impot');
    const elements = [
      ...miennes.filter((o) => o.dossier !== 'impot').map((o) => elementSeul(o, aujourdhui)),
      ...chainesDImpot(impots, aujourdhui)
    ].filter((e) => e.a >= vue.debut && e.de < fin)
      .map((e): Element => ({
        ...e,
        de: Math.max(e.de, vue.debut),
        a: Math.min(e.a, fin),
        traces: e.traces.map((t) => ({ ...t, de: Math.max(t.de, vue.debut), a: Math.min(t.a, fin) })).filter((t) => t.a > t.de),
        jalons: e.jalons.filter((j) => j.pos >= vue.debut && j.pos < fin)
      }))
      .sort((x, y) => x.de - y.de || x.cle.localeCompare(y.cle));
    const libres: number[] = [];
    const poses = elements.map((e): Pose => {
      const l = largeur(e) / vue.pixelsParMois;
      const auBord = Math.max(vue.debut, Math.min(e.de, fin - l));
      /* Le trait d'aujourd'hui barrait « ≈14 € » : l'étiquette d'une démarche
         encore à venir passe de l'autre côté. */
      const barree = auBord < auj && auBord + l > auj && (e.jalons.at(-1)?.pos ?? 0) > auj && auj + l <= fin;
      const etiquette = barree ? auj : auBord;
      const debut = Math.min(e.de, etiquette);
      let rang = libres.findIndex((x) => x <= debut);
      if (rang === -1) rang = libres.length;
      libres[rang] = Math.max(e.a + 0.05, etiquette + l);
      return { ...e, rang, etiquette };
    });
    return poses.length === 0 ? [] : [{ organisme, rangs: libres.length, elements: poses }];
  });
}

/** Ce qu'un lecteur d'écran entend d'une forme : l'état, sa date et le montant. */
export function phraseDe(o: Obligation, nom: string, aujourdhui: DateISO): string {
  const { etat, quand } = etatDeLigne(o, aujourdhui);
  return [nom, etat, quand, montantDe(o)].filter((x) => x !== null && x !== '').join(', ');
}
