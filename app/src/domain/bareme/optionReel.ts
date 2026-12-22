import { type DateISO, type Resolution, dateISO } from '../types';

/**
 * Le dernier jour pour opter pour la déclaration contrôlée, par exercice.
 *
 * L'option pour l'année N s'exerce « dans le délai de dépôt de la déclaration
 * n° 2035 » de cette année N, au printemps N+1. Ce jour change chaque année et
 * l'administration le publie : on ne le déduit pas du précédent.
 */
const LIMITES: Readonly<Record<number, { readonly date: DateISO; readonly source: string; readonly verifieLe: DateISO }>> = {
  2026: {
    date: dateISO('2027-05-20'),
    source: 'impots.gouv.fr, « Les régimes réservés aux petites entreprises », dépliant 2026 : « l’option au régime '
      + 'de la déclaration contrôlée au titre de l’année 2026 peut être exercée jusqu’au 20 mai 2027 » — '
      + 'https://www.impots.gouv.fr/sites/default/files/media/3_Documentation/depliants/pro_fiche_regimes_reserves_aux_petites_entreprises_2026.pdf',
    verifieLe: dateISO('2026-12-21')
  }
};

export function limiteOptionReel(annee: number): Resolution<DateISO> {
  const l = LIMITES[annee];
  return l === undefined
    ? { statut: 'refuse', motif: `La date limite de l’option pour ${annee} n’est pas publiée.` }
    : { statut: 'publie', valeur: l.date, source: l.source, verifieLe: l.verifieLe };
}
