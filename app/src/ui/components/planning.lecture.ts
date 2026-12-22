import type { DateISO } from '../../domain/types';
import type { Creneau, Lieu } from '../../domain/calculs/planning';
import type { Faits } from '../../state/schema';
import type { JourDeLaSemaine } from '../../state/selecteurs.activite';
import { cleAffectation, lieuxParDefaut } from '../../state/selecteurs.planning';

/**
 * Ce que les deux vues du planning et le panneau des jours choisis lisent d'une
 * journée — une seule fois.
 *
 * Trois lectures auraient fini par ne pas ranger la même demi-journée de congé
 * du même côté : la grille la dessinerait l'après-midi, le panneau l'appellerait
 * « matin », et le geste porterait sur l'autre moitié.
 */

export interface Occupant {
  readonly cle: string;
  readonly nom: string;
  readonly description: string;
  readonly lieu: Lieu | null;
}

/** Une moitié de journée : qui l'occupe, ou le congé qui la prend. */
export interface Moitie {
  readonly creneau: Creneau;
  readonly occupants: readonly Occupant[];
  readonly conge: boolean;
}

/** Une teinte de barre : pleine pour ce qui est fait, claire pour ce qui vient. */
export interface Teinte {
  /** Fond et texte d'une journée faite. */
  readonly plein: { readonly background: string; readonly color: string };
  /** Hachures d'une journée à venir. */
  readonly prevu: { readonly background: string; readonly boxShadow: string };
  /** Fond uni et texte, pour écrire par-dessus les hachures. */
  readonly clair: { readonly background: string; readonly color: string };
  /** La pastille de légende. */
  readonly pastille: string;
}

export interface Lecture {
  readonly lieux: ReadonlyMap<string, Lieu>;
  readonly teintes: ReadonlyMap<string, Teinte>;
}

/** Sans couleur choisie, une teinte du thème par client, dans l'ordre des missions. */
const REPLIS = ['var(--green)', 'var(--blue)', 'var(--c-impot)', 'var(--c-cfe)'] as const;

/**
 * La couleur d'un client est CHOISIE par l'utilisateur, et quatre thèmes la
 * portent : on ne peut pas savoir d'avance si du blanc s'y lit. Mêlée au texte
 * du thème — foncé au jour, clair la nuit —, elle s'éloigne toujours du fond de
 * la carte, et c'est ce fond qui écrit par-dessus. Un jaune vif sous du blanc,
 * sans ce mélange, donnait 1,6 de contraste.
 */
function teinteDe(couleur: string, rang: number): Teinte {
  const base = couleur !== '' ? couleur : REPLIS[rang % REPLIS.length] as string;
  const meler = (part: number, avec: string): string => `color-mix(in srgb, ${base} ${part}%, var(--${avec}))`;
  return {
    plein: couleur === '' && rang % REPLIS.length === 0
      ? { background: 'var(--green)', color: 'var(--on-accent)' }
      : { background: meler(55, 'text'), color: 'var(--panel)' },
    prevu: {
      background: `repeating-linear-gradient(135deg, ${meler(45, 'panel')} 0 4px, ${meler(16, 'panel')} 4px 8px)`,
      boxShadow: `inset 0 0 0 1px ${meler(55, 'panel')}`
    },
    clair: { background: meler(16, 'panel'), color: meler(25, 'text') },
    pastille: base
  };
}

export const TEINTE_NEUTRE: Teinte = teinteDe('', 0);

export function lireLePlanning(faits: Faits): Lecture {
  const teintes = new Map<string, Teinte>();
  let rang = 0;
  for (const m of faits.missions) {
    for (const e of m.entites) {
      teintes.set(cleAffectation(m.id, e.id), teinteDe(e.couleur, rang));
      if (e.couleur === '') rang += 1;
    }
  }
  return { lieux: lieuxParDefaut(faits), teintes };
}

/**
 * Les deux moitiés d'une journée.
 *
 * Le congé est une quotité, sans côté : une demi-journée posée prend la moitié
 * que le travail laisse, et l'après-midi quand les deux sont libres.
 */
export function moities(jour: JourDeLaSemaine, lecture: Lecture): readonly [Moitie, Moitie] {
  const occupants = (c: Creneau): readonly Occupant[] =>
    (jour.creneaux.find((x) => x.creneau === c)?.occupants ?? []).map((o) => {
      const cle = cleAffectation(o.missionId, o.entiteId);
      return { cle, nom: o.nom, description: o.description, lieu: o.lieu ?? lecture.lieux.get(cle) ?? null };
    });
  const matin = occupants('matin');
  const apresMidi = occupants('apresMidi');
  let reste = Math.round(jour.conge * 2);
  const congeApresMidi = apresMidi.length === 0 && reste > 0;
  if (congeApresMidi) reste -= 1;
  return [
    { creneau: 'matin', occupants: matin, conge: matin.length === 0 && reste > 0 },
    { creneau: 'apresMidi', occupants: apresMidi, conge: congeApresMidi }
  ];
}

/** Les deux moitiés disent-elles la même chose ? La journée se lit alors d'un bloc. */
export function memesMoities([a, b]: readonly [Moitie, Moitie]): boolean {
  return a.conge === b.conge && a.occupants.length === b.occupants.length
    && a.occupants.every((o, i) => o.cle === b.occupants[i]?.cle && o.lieu === b.occupants[i]?.lieu);
}

export const NOM_LIEU: Readonly<Record<Lieu, string>> = { teletravail: 'télétravail', sur_site: 'sur site' };

const JOUR_LONG = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** « mardi 15 décembre », et « 1ᵉʳ » plutôt que « 1 ». */
export const jourEnToutesLettres = (d: DateISO): string =>
  JOUR_LONG.format(new Date(`${d}T00:00:00Z`)).replace(/ 1 /u, ' 1ᵉʳ ');

/** Ce que porte une journée, en mots, pour le nom accessible de sa case. */
export function etatDuJour(
  jour: JourDeLaSemaine, lecture: Lecture, aujourdhui: DateISO, seule: Creneau | null = null
): string {
  const deux = moities(jour, lecture);
  const dire = (m: Moitie): string => {
    if (m.occupants.length > 0) {
      return m.occupants.map((o) => `${o.nom}${o.lieu !== null ? `, ${NOM_LIEU[o.lieu]}`
        : jour.date <= aujourdhui ? ', lieu à préciser' : ', prévu'}`).join(' et ');
    }
    if (m.conge) return 'congé';
    return jour.ferie ? '' : jour.weekEnd ? 'week-end' : 'libre';
  };
  const ferie = jour.ferie ? `jour férié${jour.nomDuFerie === null ? '' : ` : ${jour.nomDuFerie.nom}`}` : '';
  const corps = seule !== null ? dire(deux[seule === 'matin' ? 0 : 1])
    : memesMoities(deux) ? dire(deux[0])
      : `matin ${dire(deux[0])}, après-midi ${dire(deux[1])}`;
  return [corps, ferie, jour.retenu > 1.01 ? 'plus d’une journée posée' : ''].filter((x) => x !== '').join(', ');
}
