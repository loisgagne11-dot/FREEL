import { type PeriodeADeclarer, periodesADeclarer } from '../domain/calculs/declarations';
import type { MouvementBancaire } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import type { DateISO, Euros, Mois } from '../domain/types';
import type { ARenseigner, Faits, Recette } from './schema';

/**
 * Ce que le démarrage guidé lit : ce qui reste à renseigner, l'année à
 * reprendre, les périodes que l'on a pu déclarer avant FREEL.
 */

/** Dans l'ordre des étapes, puis ce qui se remplit ailleurs. */
export const TOUT_A_RENSEIGNER: readonly ARenseigner[] = ['entreprise', 'regime', 'vl', 'mission', 'annee', 'foyer', 'iban'];

/**
 * Ce qui manque encore. Les faits d'abord : une mission ajoutée dans Activité,
 * un IBAN écrit dans Réglages répondent à la question sans repasser par le
 * démarrage, et la ligne du Pilote l'aurait redemandée pour toujours.
 */
export function resteARenseigner(f: Faits): readonly ARenseigner[] {
  const e = f.entreprise;
  const repondu: Readonly<Record<ARenseigner, boolean>> = {
    entreprise: e.debutActivite !== null && e.nom.trim() !== '',
    regime: false,
    // Seul le « oui » se reconnaît : « non » est aussi ce que vaut le champ sans réponse.
    vl: e.versementLiberatoire,
    mission: f.missions.length > 0,
    annee: f.recettes.some((r) => r.encaisseeLe !== null),
    foyer: e.versementLiberatoire || (f.partsFiscales !== null && f.impositionCommune !== null),
    iban: e.iban.trim() !== ''
  };
  const reste = f.aRenseigner ?? [];
  return TOUT_A_RENSEIGNER.filter((c) => reste.includes(c) && !repondu[c]
    // L'étape entière est à faire : elle pose déjà la question.
    && !(c === 'vl' && reste.includes('regime')));
}

/**
 * « S'affiche dès que tu as rempli ce que tu as encaissé » : sans l'année ni
 * solde, le compte s'écrivait 0 €, et 0 € se lit comme une réponse.
 */
export const compteEnAttente = (f: Faits): boolean =>
  f.soldeInitialAu === null && f.mouvementsBancaires.length === 0 && resteARenseigner(f).includes('annee');

/** Les mois d'une année jusqu'à aujourd'hui, depuis le début d'activité. */
export function moisAReprendre(annee: number, debut: DateISO | null, aujourdhui: DateISO): readonly Mois[] {
  const premier = debut === null ? '' : debut.slice(0, 7);
  return Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}` as Mois)
    .filter((m) => m >= premier && m <= aujourdhui.slice(0, 7));
}

export const idDeReprise = (m: Mois): string => `reprise-${m}`;
export const repriseDuMois = (f: Faits, m: Mois): Recette | undefined => f.recettes.find((r) => r.id === idDeReprise(m));

/** Ce qui est déjà au livre pour ce mois, hors total repris : il ne se saisit pas une seconde fois. */
export function dejaEncaisse(f: Faits, m: Mois): Euros {
  return f.recettes.filter((r) => r.reprise !== true && r.encaisseeLe?.slice(0, 7) === m)
    .reduce((t, r) => t + r.montant, 0) as Euros;
}

/** Ce que le relevé a reçu dans le mois, et que rien n'explique encore. */
export const creditsLibres = (f: Faits, m: Mois): readonly MouvementBancaire[] =>
  f.mouvementsBancaires.filter((x) => x.montant > 0 && estATraiter(x) && x.date.slice(0, 7) === m);

/** Les périodes closes depuis le début d'activité, la plus récente d'abord. Sans début connu, celles de l'année. */
export function periodesCloses(f: Faits, aujourdhui: DateISO): readonly PeriodeADeclarer[] {
  const debut = (f.entreprise.debutActivite ?? `${aujourdhui.slice(0, 4)}-01-01`).slice(0, 7) as Mois;
  return periodesADeclarer([], f.entreprise.urssafPeriodicite, [], aujourdhui, debut).filter((p) => p.close);
}
