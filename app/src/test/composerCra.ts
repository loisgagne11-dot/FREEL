import { type JourTravaille, pourDestinataire, syntheseHebdomadaire } from '../domain/calculs/cra';
import type { Mois } from '../domain/types';
import type { Entreprise } from '../state/schema';
import { type ModeleCra, modeleDuCra } from '../ui/documents/modeleCra';

/**
 * Le modèle d'un compte rendu à partir de journées nues, sans mission ni
 * planning : pour les tests du DOCUMENT. `destinataire` nul réunit tous les
 * clients ; sinon le document ne porte que lui.
 */
export function composerCra(
  mois: Mois, jours: readonly JourTravaille[], entreprise: Entreprise, destinataire: string | null,
  taches: Readonly<Record<string, string>>
): ModeleCra {
  const tout = syntheseHebdomadaire(mois, jours);
  const clients = destinataire === null ? [...new Set(jours.map((j) => j.client))] : [destinataire];
  const parties = clients
    .map((client) => ({ cle: client, client, synthese: pourDestinataire(tout, client), taches }))
    .sort((a, b) => b.synthese.total - a.synthese.total);
  return modeleDuCra({ mois, destinataire, nommerLesClients: destinataire === null, parties }, entreprise);
}
