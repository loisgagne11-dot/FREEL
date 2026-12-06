import type { DateISO, Mois } from '../../domain/types';
import type { DecompositionDeJournee, TauxLegal } from '../../state/selecteurs.analyse.besoin';
import type { Periode } from '../../state/selecteurs.periode';
import { eur } from '../format';
import { MOIS_LONGS, jourEtMoisLong, rangDuMois } from './Activite.missions.titre';

/**
 * Ce que l'Analyse DIT — nombres, mois, pourcentages —, sans React. Les
 * nombres viennent des sélecteurs ; ici, seulement leur mise en mots, partagée
 * par les cartes et les volets pour qu'un même nombre ne s'écrive pas de deux
 * façons sur le même écran.
 */

export { jourEtMoisLong };

const ENTIER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const UNE_DECIMALE = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** « 18 077 » — le chiffre héros, son « € » posé à part, plus petit. */
export const entier = (v: number): string => ENTIER.format(v);

/** « 5,6 » — des jours au dixième : 5,58 jours se lisent 5,6, jamais 6. */
export const dixieme = (v: number): string => UNE_DECIMALE.format(Math.round(v * 10) / 10);

/**
 * « 15,2 % » — une décimale, comme la maquette. `pct` du format commun en
 * donne deux (« 5,24 % ») : sur une répartition qui se lit d'un coup d'œil, la
 * seconde ne sert qu'à faire hésiter.
 */
export const pourcent = (r: number): string => `${UNE_DECIMALE.format(Math.round(r * 1000) / 10)} %`;

/** « juin » */
export const moisSeul = (m: Mois | DateISO): string => MOIS_LONGS[rangDuMois(m)] ?? '';

/** « de janvier à juin », « en juin », « d'octobre à décembre » */
export function deMoisAMois(du: Mois, au: Mois): string {
  if (du === au) return `en ${moisSeul(du)}`;
  // Sur deux années (« Depuis la création »), « d'octobre à juin » ne dirait pas lesquelles.
  const deuxAnnees = du.slice(0, 4) !== au.slice(0, 4);
  const premier = deuxAnnees ? `${moisSeul(du)} ${du.slice(0, 4)}` : moisSeul(du);
  const dernier = deuxAnnees ? `${moisSeul(au)} ${au.slice(0, 4)}` : moisSeul(au);
  const de = /^[aeiouy]/u.test(premier) ? 'd’' : 'de ';
  return `${de}${premier} à ${dernier}`;
}

/** La période dans la commande : « 2026 », « T2 2026 », « juin 2026 », « Depuis la création ». */
export function libellePeriode(p: Periode): string {
  const annee = p.debut.slice(0, 4);
  switch (p.pas) {
    case 'exercice': return annee;
    case 'trimestre': return `T${Math.floor((Number(p.debut.slice(5, 7)) - 1) / 3) + 1} ${annee}`;
    case 'mois': return `${moisSeul(p.debut)} ${annee}`;
    case 'creation': return 'Depuis la création';
  }
}

/** L'étiquette de portée d'une carte qui suit la période (planche du tour 2) : « Période : juin 2026 ». */
export function etiquettePeriode(p: Periode): string {
  return p.pas === 'creation' ? 'Période : depuis la création'
    : p.pas === 'exercice' ? `Période : exercice ${p.debut.slice(0, 4)}` : `Période : ${libellePeriode(p)}`;
}

/** Le dernier jour d'un mois : « 30 septembre ». */
export function finDuMois(m: Mois, aujourdhui: DateISO): string {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10) as DateISO;
  return jourEtMoisLong(d, aujourdhui);
}

/** « 12,8 % » d'un taux du barème : jusqu'à deux décimales, il en a parfois (24,6 %). */
export function taux(r: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(Math.round(r * 10000) / 100)} %`;
}

/** « ≈ 33 900 € » : une projection se lit à la centaine, sinon elle passe pour un relevé. */
export const centaine = (v: number): number => Math.round(v / 100) * 100;

/** « cotisations 12,8 % avec l'ACRE, formation 0,2 %, impôt 2,2 % (versement libératoire) » */
export function lireLeTaux(t: TauxLegal): string {
  const impot = t.impot === null ? 'avant impôt'
    : `impôt ${taux(t.impot)} (${t.versementLiberatoire ? 'versement libératoire' : 'au barème, taux moyen de l’année'})`;
  return `cotisations ${taux(t.cotisations)}${t.acre ? ' avec l’ACRE' : ''}, formation ${taux(t.formation)}, ${impot}`;
}

/**
 * « Sur 520 € : 67 € de cotisations, 1 € de formation, 11 € d'impôt, 11 € de
 * dépenses. » — la carte et le volet l'écrivent pareil.
 */
export function surUneJournee(d: DecompositionDeJournee): string {
  const morceaux = [
    `${eur(d.cotisations)} de cotisations`, `${eur(d.formation)} de formation`,
    ...(d.impot === null ? [] : [`${eur(d.impot)} d’impôt`]),
    ...(d.cfe > 0 ? [`${eur(d.cfe)} de CFE`] : []),
    `${eur(d.depenses)} de dépenses`
  ];
  return `Sur ${eur(d.tjm)} : ${morceaux.join(', ')}.`;
}
