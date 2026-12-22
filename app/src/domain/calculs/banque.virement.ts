import { type Euros, euros } from '../types';
import type { MouvementBancaire, PartImpot } from './banque';

/* À part de `banque.ts` pour le paquet d'entrée, comme `banque.solde` : la
   provision d'impôt du premier rendu lit cette part. */

const RIEN = { pourToi: euros(0), impot: euros(0) } as const;

/**
 * Ce qu'un virement vers le compte personnel te laisse, et ce qu'il met de côté
 * pour l'impôt. Leur somme est toujours le montant du virement.
 *
 * TOUS les lecteurs passent ici : « ce que je me suis versé » et « déjà mis de
 * côté pour l'impôt » se partagent la même ligne, et deux découpes écrites à
 * part finiraient par compter les mêmes 600 € des deux côtés.
 */
export function partsDuVirement(m: MouvementBancaire): { readonly pourToi: Euros; readonly impot: Euros } {
  if (m.sansContrepartie !== 'remuneration' || m.ignoree) return RIEN;
  const vire = Math.abs(m.montant);
  const impot = m.impot?.montant ?? 0;
  return { pourToi: euros(Math.round((vire - impot) * 100) / 100), impot: euros(impot) };
}

/** Les années de revenus qu'un virement peut régler : la sienne, ou la précédente dont le solde se paie l'année d'après. */
export function exercicesPossibles(date: string): readonly [number, number] {
  const annee = Number(date.slice(0, 4));
  return [annee, annee - 1];
}

/** Cette part tient-elle sur ce virement ? La même règle à la saisie et à l'entrée d'un fichier. */
export function partImpotTient(
  m: Pick<MouvementBancaire, 'montant' | 'date'>, part: { readonly montant: unknown; readonly exercice: unknown }
): part is PartImpot {
  return m.montant < 0
    && typeof part.montant === 'number' && part.montant > 0 && part.montant <= -m.montant
    && (exercicesPossibles(m.date) as readonly unknown[]).includes(part.exercice);
}
