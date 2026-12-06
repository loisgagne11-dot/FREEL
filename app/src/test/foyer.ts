import { euros } from '../domain/types';

/**
 * Le reste d'un foyer fiscal complet (lot fiscal) : seul, ni PER, ni pension, ni
 * réduction, ni crédit — zéro est une réponse. Au barème, un foyer incomplet
 * fait refuser la provision : les tests qui posent des parts sans ces champs
 * mesuraient un impôt que l'application ne calcule plus.
 */
export const FOYER_SANS_ALLEGEMENT = {
  impositionCommune: false,
  versementPerDeductible: euros(0),
  pensionsAlimentaires: euros(0),
  reductionsImpot: euros(0),
  creditsImpot: euros(0)
} as const;
