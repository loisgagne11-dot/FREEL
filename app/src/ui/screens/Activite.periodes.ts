import { plageActive } from '../../domain/calculs/clientsOperationnels.lecture';
import type { Rythme } from '../../domain/calculs/planning';
import type { DateISO } from '../../domain/types';
import type { ClientOperationnel } from '../../state/schema';
import { lendemain } from './Activite.clientsMission.lecture';

/**
 * Les périodes de rythme d'une mission, sans React : poser leurs bornes, les
 * rendre à la mission, les découper au mois, dire ce qui leur manque.
 */

/**
 * Borne provisoire d'un rythme tout juste déclaré.
 *
 * Le rythme se saisit avant que les dates de mission soient forcément
 * connues. Plutôt qu'inventer une plage, on pose une borne reconnaissable que
 * `poserLesBornes` remplace par les dates réelles à l'enregistrement. Une plage
 * inventée produirait des journées à des dates que personne n'a choisies.
 */
export const BORNE_A_POSER = '0000-00-00' as DateISO;

export const PERIODE_VIDE: Rythme = {
  du: BORNE_A_POSER, au: BORNE_A_POSER, parJour: {}, tjm: null
};

/**
 * Découpe une période unique en un rythme par mois de la mission.
 *
 * Chaque mois hérite du rythme et du TJM en cours : un changement part presque
 * toujours d'un rythme connu qu'on amende — passer de cinq jours à trois, ce
 * n'est pas repartir de zéro. Seules les lignes qui changent sont ensuite
 * touchées.
 *
 * Les bornes sont celles du calendrier, ramenées à celles de la mission au
 * premier et au dernier mois : le rythme ne doit pas déborder de la mission, ce
 * qui remplirait le planning de journées hors contrat.
 *
 * Au-delà de trente-six mois, on s'arrête : une mission de trois ans se pilote
 * autrement qu'en modifiant trente-six lignes, et un formulaire qui en génère
 * cent cinquante n'est plus utilisable.
 */
const MOIS_MAXIMUM_DECOUPES = 36;

export function parMois(modele: Rythme, debutMission: DateISO, finMission: DateISO): readonly Rythme[] {
  // La plage garde ses propres bornes quand elle en a. Celle d'un client
  // arrêté le 13 mars, découpée sur la mission entière, le remettait au
  // travail jusqu'à la fin — l'arrêt défait d'un clic, sans un mot ; celle
  // d'un client arrivé le 14 recouvrait le client qu'il remplace.
  const debut = modele.du !== BORNE_A_POSER && modele.du > debutMission ? modele.du : debutMission;
  const fin = modele.au !== BORNE_A_POSER && modele.au < finMission ? modele.au : finMission;
  const mois: Rythme[] = [];
  let curseur = premierDuMois(debut);

  while (curseur <= fin && mois.length < MOIS_MAXIMUM_DECOUPES) {
    const finDuMois = dernierDuMois(curseur);
    mois.push({
      du: curseur < debut ? debut : curseur,
      au: finDuMois > fin ? fin : finDuMois,
      parJour: modele.parJour,
      tjm: modele.tjm,
      // Découper au mois ne change pas qui paie : oublier le payeur ici
      // renverrait en silence chaque mois au payeur de la mission.
      ...(modele.facturerA !== undefined ? { facturerA: modele.facturerA } : {})
    });
    curseur = lendemain(finDuMois);
  }
  return mois.length === 0 ? [modele] : mois;
}

const premierDuMois = (d: DateISO): DateISO => `${d.slice(0, 7)}-01` as DateISO;

function dernierDuMois(d: DateISO): DateISO {
  const date = new Date(`${d.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(0);
  return date.toISOString().slice(0, 10) as DateISO;
}

/**
 * Remplace les bornes provisoires par des dates réelles.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES BORNES SE POSENT DE PROCHE EN PROCHE, PAS TOUTES SUR LA MISSION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Tant qu'il n'y avait qu'un rythme, « début manquant = début de mission, fin
 * manquante = fin de mission » suffisait. Avec plusieurs périodes, cette règle
 * les ferait toutes courir sur la mission entière : elles se recouvriraient
 * intégralement, et comme `rythmePour` retient la dernière déclarée, toutes les
 * précédentes deviendraient mortes — silencieusement, en laissant croire à un
 * changement de rythme enregistré.
 *
 * La règle est donc la chaîne : une période commence au lendemain de celle qui
 * la précède, et finit la veille de celle qui la suit. Seules les deux bornes
 * extrêmes retombent sur la mission — et restent à poser quand elle n'en a pas :
 * `manqueDesPeriodes` les réclame alors. Sans date de fin, un rythme gardait ses
 * deux bornes à l'an zéro et ne posait aucun jour, sans un mot.
 */
export function poserLesBornes(
  entites: readonly ClientOperationnel[], debut: DateISO | null, fin: DateISO | null
): readonly ClientOperationnel[] {
  return entites.map((e) => ({
    ...e,
    rythmes: e.rythmes.map((r, i, tous) => {
      const precedente = i === 0 ? undefined : tous[i - 1];
      const suivante = tous[i + 1];
      const du = r.du !== BORNE_A_POSER ? r.du
        : precedente === undefined || precedente.au === BORNE_A_POSER
          ? debut ?? BORNE_A_POSER
          : lendemain(precedente.au);
      const au = r.au !== BORNE_A_POSER ? r.au
        : suivante === undefined || suivante.du === BORNE_A_POSER
          ? fin ?? BORNE_A_POSER
          : veilleDe(suivante.du);
      return { ...r, du, au };
    })
  }));
}

/** Le jour précédant une date ISO, en UTC comme `lendemain`. */
function veilleDe(date: DateISO): DateISO {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10) as DateISO;
}

/**
 * L'inverse, à l'ouverture du formulaire : une borne qui est celle de la mission
 * redevient « celle de la mission », et la suit si on la change.
 *
 * Contre-exemple : repousser la fin de juin à septembre laissait le rythme
 * s'arrêter en juin. La mission était prolongée, son planning non, et rien à
 * l'écran ne le montrait.
 */
export function rendreLesBornes(
  entites: readonly ClientOperationnel[], debut: DateISO | null, fin: DateISO | null
): readonly ClientOperationnel[] {
  return entites.map((e) => ({
    ...e,
    rythmes: e.rythmes.map((r, i, tous) => ({
      ...r,
      du: i === 0 && debut !== null && r.du === debut ? BORNE_A_POSER : r.du,
      au: i === tous.length - 1 && fin !== null && r.au === fin ? BORNE_A_POSER : r.au
    }))
  }));
}

/**
 * La borne à montrer d'une période : la sienne, celle dont elle hérite, ou rien
 * quand elle reste à dire. Le début d'une période ajoutée après une autre sans
 * fin ne se devine pas : l'afficher au début de la mission ferait croire que
 * les deux couvrent tout.
 */
export function bornesMontrees(
  rythmes: readonly Rythme[], poses: readonly Rythme[], i: number
): { readonly du: DateISO | ''; readonly au: DateISO | '' } {
  const brut = rythmes[i];
  const pose = poses[i];
  if (brut === undefined || pose === undefined) return { du: '', au: '' };
  const montrer = (d: DateISO): DateISO | '' => (d === BORNE_A_POSER ? '' : d);
  return { du: debutIndecis(rythmes, i) ? '' : montrer(pose.du), au: finIndecise(rythmes, i) ? '' : montrer(pose.au) };
}

const debutIndecis = (rythmes: readonly Rythme[], i: number): boolean =>
  i > 0 && rythmes[i]?.du === BORNE_A_POSER && rythmes[i - 1]?.au === BORNE_A_POSER;
const finIndecise = (rythmes: readonly Rythme[], i: number): boolean =>
  i < rythmes.length - 1 && rythmes[i]?.au === BORNE_A_POSER && rythmes[i + 1]?.du === BORNE_A_POSER;

/**
 * Ce qui empêche une période de poser ses jours, en une phrase ; `null` si rien.
 *
 * Seule une mission en cours l'exige : on note un prospect ou une mission
 * ancienne sans connaître toutes ses dates.
 */
export function manqueDesPeriodes(
  entites: readonly ClientOperationnel[], debut: DateISO | null, fin: DateISO | null, enCours: boolean
): string | null {
  const poses = poserLesBornes(entites, debut, fin);
  for (const [k, e] of entites.entries()) {
    for (const [i, r] of e.rythmes.entries()) {
      const pose = poses[k]?.rythmes[i] as Rythme;
      const laquelle = e.rythmes.length > 1 ? `la période ${i + 1}` : 'ce rythme';
      const chez = entites.length > 1 && e.nom.trim() !== '' ? ` chez ${e.nom.trim()}` : '';
      if (debutIndecis(e.rythmes, i)) return `Dis quand commence ${laquelle}${chez}.`;
      if (pose.du !== BORNE_A_POSER && pose.au !== BORNE_A_POSER && pose.au < pose.du) {
        return `${majuscule(laquelle)}${chez} finit avant d’avoir commencé.`;
      }
      if (!enCours || !plageActive(r)) continue;
      if (pose.du === BORNE_A_POSER) return `Dis quand commence ${laquelle}${chez} : la mission n’a pas de date de début.`;
      if (pose.au === BORNE_A_POSER) return `Dis jusqu’à quand court ${laquelle}${chez} : la mission n’a pas de date de fin.`;
    }
  }
  return null;
}

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Une période de plus, au lendemain de la précédente et au même rythme : on
 * amende ce qu'on connaît, on ne repart pas de zéro. Sa fin reste celle de la
 * mission, ou à dire.
 */
export function periodeSuivante(rythmes: readonly Rythme[], fin: DateISO | null): Rythme {
  const derniere = rythmes.at(-1) ?? PERIODE_VIDE;
  const libre = derniere.au !== BORNE_A_POSER && (fin === null || derniere.au < fin);
  return { ...derniere, du: libre ? lendemain(derniere.au) : BORNE_A_POSER, au: BORNE_A_POSER };
}

/** Un champ de date vidé redevient une borne à poser, jamais une date vide. */
export const dateOuBorne = (v: string): DateISO =>
  (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v as DateISO : BORNE_A_POSER);
