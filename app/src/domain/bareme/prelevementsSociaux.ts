import { type DateISO, type Mois, type Ratio, type Resolution, ratio } from '../types';

/**
 * Le taux des prélèvements sociaux sur les revenus de la case 5HY.
 *
 * Elle vise les bénéfices « qui ne sont pas soumis aux cotisations et
 * contributions sociales par les organismes de sécurité sociale (URSSAF…) » :
 * un micro-entrepreneur la laisse vide. Le taux ne sert qu'à RECONNAÎTRE
 * l'erreur sur un avis ; il n'entre dans aucune provision.
 *
 *  · revenus 2025 et suivants : 10,6 + 0,5 + 7,5 = 18,6 % ;
 *  · avant : 9,2 + 0,5 + 7,5 = 17,2 %.
 *
 * Au-delà de 2025, une hypothèse : un taux se vote chaque automne.
 */
const VERIFIE_LE = '2026-12-23' as DateISO;
const SOURCE = 'impots.gouv.fr, brochure pratique 2026, revenus à imposer aux contributions sociales';

export function tauxPrelevementsSociaux(annee: number): Resolution<Ratio> {
  if (annee < 2018) return { statut: 'refuse', motif: `Taux des prélèvements sociaux de ${annee} non relevé.` };
  const valeur = ratio(annee < 2025 ? 0.172 : 0.186);
  return annee <= 2025 ? { statut: 'publie', valeur, source: SOURCE, verifieLe: VERIFIE_LE }
    : { statut: 'hypothese', valeur, source: SOURCE, verifieLe: VERIFIE_LE, depuis: `${annee}-01` as Mois };
}
