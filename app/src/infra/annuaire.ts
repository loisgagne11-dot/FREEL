import { type Resultat, appeler, configEffective, lireSession, reprendreSession } from './supabase';
import type { StockageLocal } from './session';

/** Ce que l'annuaire public dit d'une entreprise : voir `supabase/functions/entreprise/fiche.ts`. */
export interface FicheEntreprise {
  readonly siret: string;
  readonly nom: string;
  readonly prenom: string;
  readonly nomExploitant: string;
  readonly forme: string;
  readonly adresse: string;
  readonly codePostal: string;
  readonly ville: string;
  readonly creeeLe: string;
  readonly ape: string;
  readonly active: boolean;
}

const TEXTES = ['siret', 'nom', 'prenom', 'nomExploitant', 'forme', 'adresse', 'codePostal', 'ville', 'creeeLe', 'ape'] as const;
const LONGUEUR_MAX = 250;

/** Ce qui vient du réseau est hostile : un champ d'une autre forme, et la fiche entière est refusée. */
export function ficheLue(brut: unknown, siret: string): FicheEntreprise | null {
  if (typeof brut !== 'object' || brut === null) return null;
  const o = brut as Record<string, unknown>;
  if (!TEXTES.every((c) => typeof o[c] === 'string' && (o[c] as string).length <= LONGUEUR_MAX)) return null;
  if (typeof o['active'] !== 'boolean' || o['siret'] !== siret) return null;
  if (o['creeeLe'] !== '' && !/^\d{4}-\d{2}-\d{2}$/u.test(o['creeeLe'] as string)) return null;
  return Object.fromEntries([...TEXTES, 'active'].map((c) => [c, o[c]])) as unknown as FicheEntreprise;
}

/** La recherche demande une session : sans elle, on remplit à la main, sans promettre une recherche qui échouerait. */
export const annuaireJoignable = (stockage: StockageLocal): boolean =>
  configEffective(stockage) !== null && lireSession(stockage) !== null;

/** La fiche d'un SIRET ; `null` : inconnu de l'annuaire, ou non publié. */
export async function chercherEntreprise(siret: string, stockage: StockageLocal): Promise<Resultat<FicheEntreprise | null>> {
  const echec = { statut: 'erreur', motif: 'La recherche ne répond pas : remplis à la main, tu pourras corriger ensuite.' } as const;
  const config = configEffective(stockage);
  const session = config === null ? null : await reprendreSession(config, stockage);
  if (config === null || session === null) return echec;
  const r = await appeler(config, '/functions/v1/entreprise', {
    method: 'POST', jeton: session.jeton, body: JSON.stringify({ siret })
  });
  // Les messages de `appeler` parlent de la base et de la session : ici, une seule chose à faire.
  if (r.statut === 'erreur') return echec;
  const fiche = (r.valeur as { fiche?: unknown } | null)?.fiche;
  if (fiche === null) return { statut: 'ok', valeur: null };
  const lue = ficheLue(fiche, siret);
  return lue === null ? echec : { statut: 'ok', valeur: lue };
}
