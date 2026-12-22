import type { DateISO, Mois } from '../../domain/types';
import { decaler } from '../../domain/calculs/calendrier';
import {
  type Etape, type EtatEtape, type Obligation, dateDeLEtape, etapePrincipale,
  finDuMois, obligationsATraiter
} from '../../domain/calculs/obligations';
import { joursEntre } from '../../domain/dates';
import type { EtatDePiece, PieceAFournir } from '../../domain/calculs/pieces';
import type { TonStatut } from '../components/Statut';

/**
 * Ce que l'écran Obligations lit des obligations : le signe d'une ligne de
 * frise, la pastille d'une ligne de liste, le titre, les années, le dossier
 * ouvert par défaut. Des fonctions pures, à part du rendu : chacune porte une
 * règle que la maquette ne dit pas, et une règle se teste sans monter un écran.
 *
 * Elles ne CALCULENT aucun état : l'état d'une étape vient de `etatEtape`, la
 * seule règle du cycle. Ici, on le met en mots et en signes.
 */

/* ─────────────────────────────────────────────────────────────────────────
   Le signe d'une obligation
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Les quatre signes de la maquette, et deux qui n'entrent dans la légende
 * que quand la frise les porte : `en_cours`, une déclaration faite dont le
 * prélèvement est attendu ; `non_suivi`, une limite passée avant que
 * l'application sache noter l'étape — ni faite, ni en retard, on ne sait pas.
 */
export type Signe = 'fait' | 'a_faire' | 'en_cours' | 'a_venir' | 'en_retard' | 'non_suivi';

/**
 * Du plus pressant au moins pressant : deux obligations du même mois prennent
 * le premier. « En cours » passe après ce qui demande un geste et avant ce
 * qui vient : la démarche est faite, mais l'argent n'est pas encore parti.
 */
export const RANG_SIGNE: Readonly<Record<Signe, number>> = {
  en_retard: 0, a_faire: 1, en_cours: 2, a_venir: 3, non_suivi: 4, fait: 5
};

/**
 * Le signe que prend chaque état d'étape. Une table plutôt qu'une suite de
 * tests : un état ajouté au domaine ne compile pas tant qu'il n'a pas son
 * signe, là où un `if` de plus l'aurait laissé tomber dans « à venir ».
 *
 * Un prélèvement passé sans paiement noté est à pointer — « à faire », jamais
 * « en retard » : c'est l'administration qui le fait.
 */
const SIGNE_D_ETAPE: Readonly<Record<EtatEtape, Signe>> = {
  en_retard: 'en_retard', a_faire: 'a_faire', a_pointer: 'a_faire', en_cours: 'en_cours',
  a_venir: 'a_venir', non_suivi: 'non_suivi', fait: 'fait'
};

const etapesDe = (o: Obligation): readonly Etape[] =>
  [o.declaration, o.paiement, o.formalite].filter((e): e is Etape => e !== undefined);

/**
 * Le signe d'une obligation entière : le plus pressant de ses étapes. Une
 * période déclarée dont le prélèvement est attendu est donc « en cours » —
 * sa déclaration est faite, son paiement en cours. Elle était « à faire »
 * jusqu'au 29/11 : le losange ambre la rangeait avec ce qui attend un geste,
 * alors qu'il ne reste qu'à voir l'argent partir.
 */
export function signeDe(o: Obligation): Signe {
  return etapesDe(o)
    .map((e) => SIGNE_D_ETAPE[e.etat])
    .reduce<Signe>((plus, s) => (RANG_SIGNE[s] < RANG_SIGNE[plus] ? s : plus), 'fait');
}

/** La date où placer une obligation : celle de son étape principale. */
export const dateDe = (o: Obligation): DateISO => dateDeLEtape(etapePrincipale(o));

/**
 * L'étape qui attend encore, dans l'ordre du cycle ; `null` quand tout est
 * fait. Elle s'appelait `etapeEnCours` : à côté de l'état `en_cours`, le nom
 * aurait laissé croire qu'elle ne rendait que celles-là.
 */
export function etapeQuiAttend(o: Obligation): Etape | null {
  return etapesDe(o).find((e) => e.etat !== 'fait') ?? null;
}

/* ─────────────────────────────────────────────────────────────────────────
   Les mots
   ───────────────────────────────────────────────────────────────────────── */

const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août',
  'sept.', 'oct.', 'nov.', 'déc.'];

const jourDe = (d: string): string => (Number(d.slice(8, 10)) === 1 ? '1ᵉʳ' : String(Number(d.slice(8, 10))));

/** « 31 juillet », « 1ᵉʳ juin ». */
export const jourMois = (d: string): string => `${jourDe(d)} ${MOIS_LONGS[Number(d.slice(5, 7)) - 1] ?? ''}`;
/** « 31 juil. », « 1ᵉʳ juin ». */
export const jourMoisCourt = (d: string): string => `${jourDe(d)} ${MOIS_COURTS[Number(d.slice(5, 7)) - 1] ?? ''}`;
/** « juil. » : le mois sous le jour du bloc date. */
export const moisCourt = (d: string): string => MOIS_COURTS[Number(d.slice(5, 7)) - 1] ?? '';
/** « juillet ». */
export const moisLongDe = (d: string): string => MOIS_LONGS[Number(d.slice(5, 7)) - 1] ?? '';

/**
 * « deux jours avant la limite », « le jour même », « trois jours après » —
 * l'avance que la maquette écrit sous une déclaration faite. `null` quand le
 * jour de la déclaration n'est pas connu : un écart à une date inconnue n'est
 * pas un écart nul.
 */
export function avanceLisible(avance: number | null): string | null {
  if (avance === null) return null;
  if (avance === 0) return 'le jour de la limite';
  const n = Math.abs(avance);
  const jours = `${n <= 10 ? NOMBRES[n - 1]?.toLowerCase() ?? String(n) : String(n)} jour${n > 1 ? 's' : ''}`;
  return avance > 0 ? `${jours} avant la limite` : `${jours} après la limite`;
}

const NOMBRES = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'];
/** « Une chose », « Deux choses », « 12 choses » : « chose » est féminin. */
const choses = (n: number): string =>
  `${n === 1 ? 'Une' : n <= 10 ? NOMBRES[n - 1] ?? String(n) : String(n)} chose${n > 1 ? 's' : ''}`;
const enLettres = (n: number): string => (n === 1 ? 'une' : n <= 10 ? (NOMBRES[n - 1] ?? '').toLowerCase() : String(n));

/* ─────────────────────────────────────────────────────────────────────────
   La pastille d'une ligne
   ───────────────────────────────────────────────────────────────────────── */

export interface Pastille {
  readonly libelle: string;
  readonly ton: TonStatut;
  /** Le signe, quand l'état en a un plus juste que celui de son ton (voir `SIGNE_EN_COURS`). */
  readonly signe?: string;
}

/**
 * Le signe d'« en cours », le même dans la pastille, sur la frise et dans sa
 * légende : un rond à moitié plein, la moitié faite et la moitié attendue.
 * Il s'écrit ◐ ici — c'est son nom —, et se DESSINE à l'écran
 * (`Obligations.signe`) : le caractère dépend de la police, le dessin non.
 *
 * Pas « → », le signe d'une facture envoyée : posé sur l'axe de la frise, la
 * flèche se confondait avec le trait de sa ligne, et une pastille « → » à
 * côté d'un signe « ◐ » dans la légende aurait fait deux signes pour un état.
 * Pas l'ambre non plus : il dit « à surveiller », et il n'y a plus rien à
 * surveiller de ce côté-ci — le ton est neutre, comme « à venir », et le
 * signe les distingue.
 */
export const SIGNE_EN_COURS = '◐';

/** Au-delà d'un mois, « Dès le … » cède à la limite : l'ouverture n'appelle encore rien. */
const ANNONCE_OUVERTURE_JOURS = 31;

/**
 * Où en est une ligne, en un signe et un mot : l'étape qui attend, et ce
 * qu'elle attend. Le `switch` n'a pas de cas par défaut : un état ajouté au
 * domaine ne compile pas tant que sa pastille n'est pas dite.
 */
export function pastilleDe(o: Obligation, aujourdhui: DateISO): Pastille {
  const p = (libelle: string, ton: TonStatut): Pastille => ({ libelle, ton });
  const e = etapeQuiAttend(o);
  if (e === null) return p('Fait', 'ok');
  const limite = e.limite.statut === 'refuse' ? null : e.limite.valeur;
  switch (e.etat) {
    case 'en_retard': {
      const n = limite === null ? 0 : joursEntre(limite, aujourdhui);
      return p(n > 0 ? `En retard de ${n} jour${n > 1 ? 's' : ''}` : 'En retard', 'retard');
    }
    case 'a_pointer':
      return p('À pointer', 'attente');
    case 'non_suivi':
      return { ...p('Pas noté', 'neutre'), signe: '?' };
    case 'a_faire':
      return p(limite === aujourdhui ? 'Limite aujourd’hui' : 'À faire', 'attente');
    case 'en_cours':
      return { ...p('Paiement attendu', 'neutre'), signe: SIGNE_EN_COURS };
    case 'a_venir':
      // Le premier jour où l'on peut agir, quand il est proche ; sinon la limite.
      if (e === o.declaration && e.ouverture > aujourdhui && e.ouverture <= decaler(aujourdhui, ANNONCE_OUVERTURE_JOURS)) {
        return p(`Dès le ${jourSitue(e.ouverture, aujourdhui)}`, 'neutre');
      }
      return p(limite === null || o.dossier === 'piece' || o.nature === 'impot' ? 'À venir'
        : `Limite le ${jourSitue(limite, aujourdhui)}`, 'neutre');
    case 'fait':
      // `etapeQuiAttend` ne rend jamais une étape faite ; le cas est là pour
      // que le compilateur tienne la liste complète.
      return p('Fait', 'ok');
    default: {
      const jamais: never = e.etat;
      return jamais;
    }
  }
}

/**
 * Ce qu'une ligne déclarée dit de son prélèvement : « Déclarée le 15 juillet,
 * prélèvement attendu le 31 juillet ». La pastille dit « En cours » ; sans la
 * date à côté, rien ne disait QUAND l'argent part, et c'est la seule question
 * qui reste. Passé ce jour, sans paiement noté, « prévu le » : la pastille
 * dit alors « À pointer ». `null` hors de ces deux cas.
 */
export function phraseDuPrelevement(o: Obligation): string | null {
  const prelevement = prelevementDe(o);
  const d = o.declaration;
  if (prelevement === null || d === undefined) return null;
  return `${o.dossier === 'des' ? 'Déposée' : 'Déclarée'}${d.faiteLe === null ? '' : ` le ${jourMois(d.faiteLe)}`}, ${prelevement}`;
}

/**
 * « prélèvement attendu le 31 juillet », « prélèvement prévu le 31 juillet »
 * (passé, à pointer) : la moitié de `phraseDuPrelevement`, que le dossier
 * pose après l'avance de la déclaration. `null` quand rien n'est attendu.
 */
export function prelevementDe(o: Obligation): string | null {
  const e = o.paiement;
  if (o.declaration?.etat !== 'fait' || e === undefined) return null;
  if (e.etat !== 'en_cours' && e.etat !== 'a_pointer') return null;
  // Le jour qui manque (une CA3 sans nom) ne s'invente pas : le mois suffit.
  const quand = e.limite.statut === 'refuse' ? `en ${moisLongDe(dateDeLEtape(e))}` : `le ${jourMois(e.limite.valeur)}`;
  return `prélèvement ${e.etat === 'en_cours' ? 'attendu' : 'prévu'} ${quand}`;
}

/* ─────────────────────────────────────────────────────────────────────────
   Le titre de l'écran
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Le titre d'Obligations : « Deux choses à faire d'ici fin juillet. »
 *
 * `nombre` vient de `nombreAFaire` — la fonction qui fait la pastille du
 * rail, et aucune autre : un titre qui compte de son côté aurait dit « une
 * chose » au-dessus d'une pastille « 4 » dès quatre périodes à déclarer.
 * Les obligations ne servent qu'à dater : la limite la plus lointaine de ce
 * qui est à faire (« d'ici »), ou la prochaine de ce qui vient (« rien
 * avant »). Un retard prend la place de la date : « d'ici fin juillet »
 * au-dessus d'une déclaration en retard depuis mars promettrait du temps
 * qui n'existe plus.
 */
export function titreObligations(
  nombre: number,
  obligations: readonly Obligation[],
  aujourdhui: DateISO
): string {
  const annee = aujourdhui.slice(0, 4);
  const quand = (d: DateISO): string => {
    const an = d.slice(0, 4) === annee ? '' : ` ${d.slice(0, 4)}`;
    return d === finDuMois(d.slice(0, 7) as Mois) ? `fin ${moisLongDe(d)}${an}` : `le ${jourMois(d)}${an}`;
  };

  if (nombre === 0) {
    // Le jour où quelque chose DEVIENT à faire — l'ouverture, pas la limite.
    // « Rien à faire avant le 31 juillet » le 30 juin, puis « Une chose à
    // faire d'ici fin juillet » le 1ᵉʳ : le titre se contredisait d'un jour à
    // l'autre, quand le dossier d'à côté disait « Déclarable le 1ᵉʳ juillet ».
    // Une ouverture déjà passée sans que rien soit à faire se date à la limite.
    const prochaine = prochaineAVenir(obligations, aujourdhui)?.le;
    // « avant le 1ᵉʳ juillet », jamais « avant début juillet » : c'est un
    // jour, et c'est ce jour-là que quelque chose s'ouvre.
    if (prochaine === undefined) return 'Rien à faire, et rien de prévu.';
    return `Rien à faire avant le ${jourSitue(prochaine, aujourdhui)}.`;
  }

  const aFaire = obligationsATraiter(obligations, aujourdhui);
  const retards = aFaire.filter((o) => signeDe(o) === 'en_retard').length;
  if (retards > 0) {
    return retards >= nombre
      ? `${choses(nombre)} en retard.`
      : `${choses(nombre)} à faire, dont ${enLettres(retards)} en retard.`;
  }
  const horizon = aFaire
    .map((o) => etapeQuiAttend(o))
    .filter((e): e is Etape => e !== null && e.limite.statut !== 'refuse')
    .map((e) => dateDeLEtape(e))
    .sort()
    .at(-1);
  return horizon === undefined ? `${choses(nombre)} à faire.` : `${choses(nombre)} à faire d’ici ${quand(horizon)}.`;
}

/* ─────────────────────────────────────────────────────────────────────────
   Les années, et ce qui est à faire
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Les années du segment : celles qui portent une obligation jusqu'à
 * l'année courante, l'année courante, l'année de la prochaine obligation à
 * venir — en décembre, l'URSSAF du quatrième trimestre tombe en janvier —, et
 * l'année affichée, d'où qu'elle vienne : le mois partagé avec les autres
 * écrans peut la mener ailleurs, et un segment sans l'année montrée ne
 * dirait plus ce qu'on regarde.
 */
export function anneesDuSegment(
  obligations: readonly Obligation[],
  aujourdhui: DateISO,
  affichee: number
): readonly number[] {
  const courante = Number(aujourdhui.slice(0, 4));
  const annees = new Set<number>([courante, affichee]);
  for (const o of obligations) {
    const a = Number(dateDe(o).slice(0, 4));
    if (a <= courante) annees.add(a);
  }
  // La prochaine qui VIENT, pas la prochaine à faire : le 15 décembre, la
  // CFE du jour cachait l'URSSAF de janvier, et l'année qui la porte.
  const prochaine = obligations.filter((o) => signeDe(o) === 'a_venir').map(dateDe).filter((d) => d >= aujourdhui).sort()[0];
  if (prochaine !== undefined) annees.add(Number(prochaine.slice(0, 4)));
  return [...annees].sort((a, b) => a - b);
}

const parDate = (a: Obligation, b: Obligation): number =>
  dateDe(a).localeCompare(dateDe(b)) || a.id.localeCompare(b.id);

/**
 * L'ordre d'urgence, celui du Pilote : un retard, puis ce qui a une date à
 * tenir, puis ce que rien ne sanctionne à date (une formalité, une pièce). Rangé
 * par date seule, « Plateforme agréée », due depuis septembre et sans sanction en
 * 2026, passait devant l'URSSAF du trimestre en retard.
 */
const urgence = (o: Obligation): number =>
  (signeDe(o) === 'en_retard' ? 0 : o.formalite === undefined ? 1 : 2);

/** La prochaine obligation qui VIENT, et le jour où elle devient faisable. */
export function prochaineAVenir(
  obligations: readonly Obligation[], aujourdhui: DateISO
): { readonly obligation: Obligation; readonly le: DateISO } | null {
  return obligations
    .filter((o) => signeDe(o) === 'a_venir')
    .flatMap((obligation) => {
      const e = etapeQuiAttend(obligation);
      if (e === null || e.limite.statut === 'refuse') return [];
      const le = e.ouverture > aujourdhui ? e.ouverture : dateDeLEtape(e);
      return le >= aujourdhui ? [{ obligation, le }] : [];
    })
    .sort((a, b) => a.le.localeCompare(b.le) || parDate(a.obligation, b.obligation))[0] ?? null;
}

/**
 * « À faire », toutes années confondues : ce qui demande un geste — la liste que
 * le titre compte —, puis ce qui se suit sans rien faire (un paiement attendu ou
 * à pointer), et la prochaine qui vient. Le reste est au calendrier.
 */
export function listeAFaire(obligations: readonly Obligation[], aujourdhui: DateISO): {
  readonly aFaire: readonly Obligation[];
  readonly aSuivre: readonly Obligation[];
  readonly ensuite: Obligation | null;
} {
  const aFaire = [...obligationsATraiter(obligations, aujourdhui)]
    .sort((a, b) => urgence(a) - urgence(b) || parDate(a, b));
  const deja = new Set(aFaire);
  return {
    aFaire,
    aSuivre: obligations.filter((o) => {
      const e = etapeQuiAttend(o);
      return !deja.has(o) && e !== null && (e.etat === 'en_cours' || e.etat === 'a_pointer');
    }).sort(parDate),
    ensuite: prochaineAVenir(obligations, aujourdhui)?.obligation ?? null
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   Le calendrier : un mois par colonne
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Le jour où ranger une démarche au calendrier : celui où elle a été faite, sinon
 * sa limite. Un T3 déclaré le 15 décembre est arrivé en décembre ; laissé en
 * octobre, le calendrier aurait dit une année tenue à l'heure.
 */
export function dateAuCalendrier(o: Obligation): DateISO {
  if (signeDe(o) !== 'fait') return dateDe(o);
  return o.paiement?.faiteLe ?? o.declaration?.faiteLe ?? o.formalite?.faiteLe ?? dateDe(o);
}

/** Les démarches d'une année, mois par mois, dans l'ordre du temps. */
export function moisDuCalendrier(obligations: readonly Obligation[], annee: number): readonly (readonly Obligation[])[] {
  const parMois: Obligation[][] = Array.from({ length: 12 }, () => []);
  for (const o of obligations) {
    const d = dateAuCalendrier(o);
    if (d.startsWith(String(annee))) parMois[Number(d.slice(5, 7)) - 1]?.push(o);
  }
  return parMois.map((m) => m.sort((a, b) => dateAuCalendrier(a).localeCompare(dateAuCalendrier(b)) || a.id.localeCompare(b.id)));
}

/* ─────────────────────────────────────────────────────────────────────────
   Les noms courts : ceux du Pilote (`aTraiter.enBref`)
   ───────────────────────────────────────────────────────────────────────── */

/** « T3 » cette année, « T4 2025 » une autre. */
const sansAnnee = (texte: string, aujourdhui: DateISO): string => texte.replace(` ${aujourdhui.slice(0, 4)}`, '');

/**
 * Le nom d'une obligation, le même dans la liste, le dossier et au Pilote. Tant
 * qu'elle attend un geste, il commence par le verbe : « Déclarer l'URSSAF T3 ».
 */
export function nomCourt(o: Obligation, aujourdhui: DateISO): string {
  const aDeclarer = o.declaration !== undefined && o.declaration.etat !== 'fait' && o.declaration.etat !== 'non_suivi';
  if (/^urssaf-/u.test(o.id)) {
    const periode = o.libelle.replace(/^URSSAF, /u, '');
    return aDeclarer ? `Déclarer l’URSSAF ${sansAnnee(periode, aujourdhui)}` : `URSSAF ${periode}`;
  }
  if (o.id.startsWith('ca12-')) return aDeclarer ? `Déclarer la TVA ${o.periode}` : `TVA ${o.periode}`;
  if (o.id.startsWith('ca3-') && o.libelle.startsWith('Déclaration de TVA, ')) {
    const periode = o.libelle.replace(/^Déclaration de TVA, /u, '').replace(/ \(CA3\)$/u, '');
    return aDeclarer ? `Déclarer la TVA, ${sansAnnee(periode, aujourdhui)}` : `TVA, ${periode}`;
  }
  if (o.dossier === 'revenus') return aDeclarer ? `Déclarer tes revenus ${Number(o.periode) - 1}` : `Revenus ${Number(o.periode) - 1}`;
  if (o.id === 'facturation-electronique-reception') return 'Plateforme agréée';
  if (o.id === 'facturation-electronique-emission') return 'Émettre tes factures par ta plateforme';
  // Saisi sans dire « solde », un prélèvement d'impôt est un acompte (`Echeance.exercice`).
  return o.libelle === 'Impôt sur le revenu' ? 'Impôt, acompte' : o.libelle.replace(/^Impôt sur le revenu, /u, 'Impôt, ');
}

/** Le nom d'une case du calendrier : un mot ou deux, une colonne fait 80 px. */
export function nomDeCase(o: Obligation): string {
  if (o.dossier === 'urssaf') return 'URSSAF';
  if (o.dossier === 'des') return 'Europe';
  if (o.dossier === 'revenus') return 'Revenus';
  if (o.dossier === 'cfe') return 'CFE';
  if (o.id === 'facturation-electronique-reception') return 'Plateforme';
  if (o.id === 'facturation-electronique-emission') return 'Factures';
  if (o.dossier === 'piece') return /vigilance/iu.test(o.libelle) ? 'Vigilance' : 'Pièce';
  if (o.id.startsWith('ca12-')) return `TVA ${o.periode}`;
  const trimestre = /-(T\d)$/u.exec(o.periode)?.[1];
  if (o.dossier === 'tva') return trimestre === undefined ? 'TVA' : `TVA ${trimestre}`;
  const solde = /solde (\d{4})/u.exec(o.libelle)?.[1];
  return solde === undefined ? 'Impôt' : `Impôt ${solde}`;
}

/** Une date, avec son année quand elle ne va pas de soi : passée d'une autre année, ou à plus de six mois. */
export function jourSitue(d: DateISO, aujourdhui: DateISO): string {
  const evidente = d.slice(0, 4) === aujourdhui.slice(0, 4) || (d > aujourdhui && d <= decaler(aujourdhui, 183));
  return evidente ? jourMois(d) : `${jourMois(d)} ${d.slice(0, 4)}`;
}

/** L'état d'une ligne, en deux ou trois mots, et la date qui va avec. */
export function etatDeLigne(o: Obligation, aujourdhui: DateISO): { readonly etat: string | null; readonly quand: string } {
  const e = etapeQuiAttend(o);
  if (e === null) {
    const derniere = o.paiement ?? o.declaration ?? o.formalite;
    const le = derniere?.faiteLe ?? null;
    const verbe = o.nature === 'impot' && o.paiement !== undefined ? 'prélevé'
      : o.paiement !== undefined ? 'payée' : o.declaration !== undefined ? 'déclarée' : 'faite';
    return { etat: 'fait', quand: le === null ? `${verbe}, date non notée` : `${verbe} le ${jourSitue(le, aujourdhui)}` };
  }
  const limite = e.limite.statut === 'refuse' ? null : e.limite.valeur;
  const jour = limite === null ? `${enMois(e.mois)}, jour à confirmer`
    : limite === aujourdhui ? 'limite aujourd’hui' : `limite le ${jourSitue(limite, aujourdhui)}`;
  switch (e.etat) {
    case 'en_retard': return { etat: 'en retard', quand: jour };
    case 'non_suivi': return { etat: 'pas noté', quand: jour };
    case 'en_cours': return {
      etat: 'paiement attendu',
      quand: o.declaration?.faiteLe == null ? 'déclarée' : `déclarée le ${jourSitue(o.declaration.faiteLe, aujourdhui)}`
    };
    case 'a_pointer': return { etat: 'à pointer', quand: limite === null ? enMois(e.mois) : `prévu le ${jourSitue(limite, aujourdhui)}` };
    case 'a_faire':
      if (o.formalite !== undefined && limite !== null) {
        return { etat: 'à faire', quand: o.dossier === 'piece' ? `à renouveler avant le ${jourSitue(limite, aujourdhui)}`
          : limite <= aujourdhui ? `obligatoire depuis le ${jourSitue(limite, aujourdhui)}` : `obligatoire le ${jourSitue(limite, aujourdhui)}` };
      }
      return { etat: 'à faire', quand: jour };
    default:
      if (o.nature === 'impot' && o.declaration === undefined && limite !== null) return { etat: null, quand: `prélevé le ${jourSitue(limite, aujourdhui)}` };
      if (o.dossier === 'piece' && limite !== null) return { etat: null, quand: `à renouveler avant le ${jourSitue(limite, aujourdhui)}` };
      if (o.formalite !== undefined && limite !== null) return { etat: null, quand: `obligatoire le ${jourSitue(limite, aujourdhui)}` };
      // La fenêtre se dit quand elle est courte : un mois pour l'URSSAF. Celle
      // d'une CA12, de janvier à mai, noierait la date qui compte.
      if (e === o.declaration && limite !== null && e.ouverture > aujourdhui && limite <= decaler(e.ouverture, 45)) {
        return { etat: null, quand: `du ${jourMois(e.ouverture)} au ${jourSitue(limite, aujourdhui)}` };
      }
      return { etat: null, quand: jour };
  }
}

/** « en avril 2027 ». */
const enMois = (m: string): string => `en ${moisLongDe(`${m}-01`)} ${m.slice(0, 4)}`;

/* ─────────────────────────────────────────────────────────────────────────
   L'adresse d'un dossier
   ───────────────────────────────────────────────────────────────────────── */

/**
 * L'obligation que désigne une adresse `#/obligations/<clé>` : son
 * identifiant, ou `saisie-<id>` pour une échéance saisie — la Trésorerie et
 * le flux du Pilote ne connaissent que l'échéance, pas l'obligation qui la
 * porte (une période URSSAF, une CFE réunie à son avis).
 */
export function obligationDeLaCle(obligations: readonly Obligation[], cle: string): Obligation | undefined {
  return obligations.find((o) => o.id === cle)
    ?? obligations.find((o) => o.saisies.some((e) => `saisie-${e.id}` === cle));
}

/** Les montants d'une ligne : « ≈ » pour une estimation ; « — » quand il n'y a rien à dire. */
export function montantLisible(o: Obligation, formater: (n: number) => string): string {
  const m = o.montant;
  // « ◇ » : un montant dû qu'on ne sait pas chiffrer (la légende de
  // l'application) ; « — » : rien à dire. Un acompte de TVA en abstention se
  // lisait « — », comme s'il n'y avait rien à payer (lot 67).
  if (m === null) return '—';
  if (m.statut === 'refuse') return '◇';
  return m.statut === 'hypothese' ? `≈ ${formater(m.valeur)}` : formater(m.valeur);
}

/**
 * Ce que la porte des pièces dit sans l'ouvrir : « 1 à jour, 2 à ajouter ».
 * L'avis SIRENE n'a pas de validité : téléchargé, il ne manque plus, sans être
 * dit « à jour » pour autant.
 */
export function resumeDesPieces(
  etats: readonly { readonly piece: PieceAFournir; readonly etat: EtatDePiece }[]
): string {
  const recues = etats.filter((x) => x.piece.obtenueLe !== null);
  const n = (etat: EtatDePiece['etat']): number => recues.filter((x) => x.etat.etat === etat).length;
  const manquent = (['vigilance', 'rc_pro', 'sirene'] as const).filter((s) => !recues.some((x) => x.piece.sorte === s)).length
    // Une pièce qu'un client a demandée et qu'on n'a pas encore : la liste la montre, le compte aussi.
    + etats.filter((x) => x.piece.sorte === 'autre' && x.piece.obtenueLe === null).length;
  return ([[n('a_jour'), 'à jour'], [n('expiree'), n('expiree') > 1 ? 'expirées' : 'expirée'], [n('a_renouveler'), 'à renouveler'], [manquent, 'à ajouter']] as const)
    .filter(([k]) => k > 0).map(([k, mot]) => `${k} ${mot}`).join(', ') || 'toutes enregistrées';
}
