import type { DateISO, Mois } from '../../domain/types';
import { decaler } from '../../domain/calculs/calendrier';
import {
  type Etape, type EtatEtape, type NatureObligation, type Obligation, NOM_NATURE, dateDeLEtape, etapePrincipale,
  finDuMois, obligationsATraiter
} from '../../domain/calculs/obligations';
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
   Les lignes de la frise
   ───────────────────────────────────────────────────────────────────────── */

/** Cinq lignes, dans l'ordre de la maquette. */
export type LigneFrise = 'urssaf' | 'tva' | 'impot' | 'cfe' | 'formalite';
export const LIGNES_FRISE: readonly LigneFrise[] = ['urssaf', 'tva', 'impot', 'cfe', 'formalite'];

/**
 * La DES se déclare aux douanes, mais elle vit sur la ligne TVA : c'est une
 * déclaration de TVA intracommunautaire, et une sixième ligne pour un
 * franchisé qui n'en a qu'une par an aurait fait une frise à moitié vide.
 * La CFP est déjà rangée sous l'URSSAF par la source ; la 1447-C sous la CFE.
 */
export const LIGNE_DE_NATURE: Readonly<Record<NatureObligation, LigneFrise>> = {
  urssaf: 'urssaf', tva: 'tva', des: 'tva', impot: 'impot', cfe: 'cfe', formalite: 'formalite'
};

/** Le nom d'une ligne : celui de la nature, dit une fois au domaine. */
export const nomDeLigne = (l: LigneFrise): string => NOM_NATURE[l];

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

/** Une ligne qui n'attend plus rien : elle se replie sous « Voir les N faites ». */
export const estTerminee = (o: Obligation): boolean => {
  const s = signeDe(o);
  return s === 'fait' || s === 'non_suivi';
};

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
  /** La forme courte, au téléphone (« Le 1ᵉʳ juil. » pour « Déclarable le 1ᵉʳ juillet »). */
  readonly court: string;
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

/** Au-delà d'un mois, « Déclarable le … » cède à « À venir » : la date n'appelle encore rien. */
const ANNONCE_OUVERTURE_JOURS = 31;

/**
 * Où en est une ligne, en un signe et un mot : l'étape qui attend, et ce
 * qu'elle attend. Le `switch` n'a pas de cas par défaut : un état ajouté au
 * domaine ne compile pas tant que sa pastille n'est pas dite.
 */
export function pastilleDe(o: Obligation, aujourdhui: DateISO): Pastille {
  const p = (libelle: string, ton: TonStatut, court = libelle): Pastille => ({ libelle, court, ton });
  const e = etapeQuiAttend(o);
  if (e === null) {
    const derniere = o.paiement ?? o.declaration ?? o.formalite;
    const le = derniere?.faiteLe ?? null;
    const verbe = o.paiement !== undefined ? 'Payée' : o.declaration !== undefined
      ? (o.dossier === 'des' ? 'Déposée' : 'Déclarée') : 'Faite';
    return le === null ? p(verbe, 'ok') : p(`${verbe} le ${jourMoisCourt(le)}`, 'ok');
  }
  const piece = o.dossier === 'piece';
  const declaration = e === o.declaration;
  switch (e.etat) {
    case 'en_retard':
      return p(declaration || o.declaration === undefined ? 'En retard' : 'Paiement en retard', 'retard');
    case 'a_pointer':
      return p('À pointer', 'attente');
    case 'non_suivi':
      return p('Non suivie', 'neutre');
    case 'a_faire':
      return declaration ? p(o.dossier === 'des' ? 'À déposer' : 'À déclarer', 'attente')
        : e === o.paiement ? p('À payer', 'attente')
          : p(piece ? 'À renouveler' : 'À faire', 'attente');
    case 'en_cours':
      return { ...p('En cours', 'neutre'), signe: SIGNE_EN_COURS };
    case 'a_venir':
      if (piece) return p('À renouveler', 'neutre');
      if (declaration && e.ouverture > aujourdhui && e.ouverture <= decaler(aujourdhui, ANNONCE_OUVERTURE_JOURS)) {
        return p(`Déclarable le ${jourMois(e.ouverture)}`, 'neutre', `Le ${jourMoisCourt(e.ouverture)}`);
      }
      return p('À venir', 'neutre');
    case 'fait':
      // `etapeQuiAttend` ne rend jamais une étape faite ; le cas est là pour
      // que le compilateur tienne la liste complète.
      return p('Faite', 'ok');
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
 * La même chose, sous l'intitulé d'une ligne de liste — le prélèvement
 * D'ABORD : « Prélèvement attendu le 31 juillet · déclarée le 15 juillet ».
 * Le dossier suit l'ordre des faits ; la ligne, elle, se coupe à deux lignes,
 * et au téléphone l'ordre du dossier tronquait « prélèvement attendu l… » —
 * la date qu'on venait chercher.
 */
export function precisionDuPrelevement(o: Obligation): string | null {
  const prelevement = prelevementDe(o);
  const d = o.declaration;
  if (prelevement === null || d === undefined) return null;
  const enTete = `P${prelevement.slice(1)}`;
  return d.faiteLe === null ? enTete : `${enTete} · déclarée le ${jourMois(d.faiteLe)}`;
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
    const prochaine = obligations
      .filter((o) => signeDe(o) === 'a_venir')
      .map((o) => etapeQuiAttend(o))
      .filter((e): e is Etape => e !== null && e.limite.statut !== 'refuse')
      .map((e) => (e.ouverture > aujourdhui ? e.ouverture : dateDeLEtape(e)))
      .filter((d) => d >= aujourdhui)
      .sort()[0];
    // « avant le 1ᵉʳ juillet », jamais « avant début juillet » : c'est un
    // jour, et c'est ce jour-là que quelque chose s'ouvre.
    if (prochaine === undefined) return 'Rien à faire, et rien de prévu.';
    const an = prochaine.slice(0, 4) === annee ? '' : ` ${prochaine.slice(0, 4)}`;
    return `Rien à faire avant le ${jourMois(prochaine)}${an}.`;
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
   Les années, la liste, le dossier par défaut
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
 * Les trois paliers de « À faire et à venir » : ce qui demande un geste
 * (en retard, à faire, à pointer), puis ce qui est en cours, puis ce qui
 * vient. Rangée à sa seule date, une période déclarée dont on attend le
 * prélèvement s'intercalait entre deux choses à faire : la liste se lisait
 * « fais, attends, fais », et ce qui demande un geste ne se lisait plus d'un
 * bloc (demande du 29/11). Dans un palier, l'ordre reste celui des dates.
 */
const PALIER: Readonly<Record<Signe, number>> = {
  en_retard: 0, a_faire: 0, en_cours: 1, a_venir: 2, non_suivi: 2, fait: 2
};

const parPalierPuisDate = (a: Obligation, b: Obligation): number =>
  PALIER[signeDe(a)] - PALIER[signeDe(b)] || parDate(a, b);

/**
 * La liste d'une année : ce qui reste, par palier, et ce qui est fait.
 *
 * L'année courante reprend aussi ce qui est à traiter d'AILLEURS : une
 * déclaration de 2025 en retard, une attestation qui expire en janvier et
 * se renouvelle en décembre. Sans elles, le titre en comptait une de plus
 * que la liste n'en montrait.
 */
export function listeDeLAnnee(
  obligations: readonly Obligation[],
  annee: number,
  aujourdhui: DateISO
): { readonly aFaire: readonly Obligation[]; readonly faites: readonly Obligation[] } {
  const dans = obligations.filter((o) => dateDe(o).startsWith(String(annee)));
  const aFaire = new Set(dans.filter((o) => !estTerminee(o)));
  if (annee === Number(aujourdhui.slice(0, 4))) {
    for (const o of obligationsATraiter(obligations, aujourdhui)) aFaire.add(o);
  }
  return {
    aFaire: [...aFaire].sort(parPalierPuisDate),
    faites: dans.filter(estTerminee).sort(parDate)
  };
}

/**
 * Le dossier ouvert quand rien n'est choisi : la prochaine chose à faire de
 * la liste, sinon ce qui est en cours (le palier suivant), sinon la prochaine
 * qui vient, sinon la dernière faite — une colonne vide à droite de la liste
 * ne dirait rien.
 */
export function dossierParDefaut(
  liste: { readonly aFaire: readonly Obligation[]; readonly faites: readonly Obligation[] }
): Obligation | null {
  const urgentes = liste.aFaire.filter((o) => {
    const s = signeDe(o);
    return s === 'en_retard' || s === 'a_faire';
  });
  return urgentes[0] ?? liste.aFaire[0] ?? liste.faites.at(-1) ?? null;
}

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
 * « À déclarer, à payer », la case du Pilote (`pilote-telephone.html`) : les
 * prochaines obligations qui attendent quelque chose, LES MÊMES que la liste
 * d'Obligations — une ligne par période, avec sa pastille et son montant.
 *
 * Elle lisait la ventilation du dû par nature (`LigneDuDu`) : « URSSAF et
 * formation 1 684,80 € » le 10 juin, sans « ≈ » alors que le trimestre
 * n'était pas fini, et sans dire qu'il restait à déclarer. Le dû par nature
 * n'a pas d'état de déclaration ; l'obligation, si — et son montant est le
 * même calcul (1 684,80 + 285,12 d'impôt prélevé avec = 1 969,92, test nommé).
 *
 * Écartées : les pièces et les formalités, qui ne se déclarent ni ne se
 * paient (le titre de la case les démentirait), et ce que l'application ne
 * suit pas — une ligne « Non suivie » ne demande rien qu'elle sache dire.
 * Un montant inconnu reste : une obligation sans taux est due quand même, et
 * la masquer parce qu'on ne sait pas la chiffrer serait taire une échéance.
 */
export function aDeclarerAPayer(obligations: readonly Obligation[], nombre = 3): readonly Obligation[] {
  return obligations
    .filter((o) => o.declaration !== undefined || o.paiement !== undefined)
    .filter((o) => o.dossier !== 'piece' && o.dossier !== 'formalite')
    .filter((o) => {
      const e = etapeQuiAttend(o);
      return e !== null && e.etat !== 'non_suivi';
    })
    .slice()
    .sort((a, b) => dateDe(a).localeCompare(dateDe(b)))
    .slice(0, nombre);
}
