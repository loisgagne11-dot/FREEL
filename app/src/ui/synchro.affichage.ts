import { useState, useSyncExternalStore } from 'react';
import { type StockageLocal, lireSession } from '../infra/session';
import { lireBase } from '../infra/synchro.appareil';
import { type EtatSynchroAppareil, abonnerEtatSynchro, etatSynchro } from '../infra/synchro.etat';

/**
 * Ce que la pastille du haut et l'écran Compte partagent pour dire où en est
 * la synchronisation automatique (lot 42) : l'état publié par le moteur, et
 * l'heure à la française.
 *
 * À part de `format.ts`, qui vit dans le paquet d'entrée : la pastille et
 * l'écran Compte sont tous deux différés, et ce module voyage avec eux.
 */
export function useEtatSynchro(): EtatSynchroAppareil {
  return useSyncExternalStore(abonnerEtatSynchro, etatSynchro, etatSynchro);
}

/**
 * Les faits d'ici sont-ils ceux du compte ? Ce qui s'écrit sans qu'on le demande
 * attend cette réponse. Le téléphone ouvert sur le relevé, avant d'avoir relu le
 * compte, rapprochait ses lignes d'hier pendant que l'ordinateur avait les
 * siennes : les deux avaient changé, et FREEL demandait lequel garder.
 */
export function useAccordeAuCompte(): boolean {
  const { phase } = useEtatSynchro();
  const [relie] = useState(() => {
    try {
      const local: StockageLocal = globalThis.localStorage;
      const session = lireSession(local);
      return session !== null && lireBase(local, session.utilisateurId) !== null;
    } catch {
      return false; // Stockage interdit : aucun compte ne se relie ici.
    }
  });
  return phase === 'a-jour' || phase === 'envoi' || phase === 'demonstration' || (phase === 'inactif' && !relie);
}

/**
 * L'heure d'une synchronisation, dans le fuseau de l'appareil.
 *
 * `court` tient dans la barre du haut — « à 9 h 41 », « hier », « le 20/11 » ;
 * `long` dit tout — « hier à 18 h 05 ». Une heure seule, la veille, se lirait
 * « ce matin » : c'est exactement le retard que la pastille doit montrer.
 */
export function quandSynchro(iso: string, maintenant: Date = new Date()): { readonly court: string; readonly long: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { court: '', long: '' };
  // Insécables, comme la maquette (« 9&nbsp;h&nbsp;41 ») : à 390 px, l'heure
  // se coupait en « 9 h » et « 41 » sur deux lignes.
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  const veille = new Date(maintenant);
  veille.setDate(veille.getDate() - 1);
  if (d.toDateString() === maintenant.toDateString()) return { court: `à ${heure}`, long: `à ${heure}` };
  if (d.toDateString() === veille.toDateString()) return { court: 'hier', long: `hier à ${heure}` };
  const jour = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return { court: `le ${jour}`, long: `le ${jour} à ${heure}` };
}

/**
 * Les états de la synchronisation, réunis par ce qu'ils DEMANDENT (planche
 * validée le 22/12) : rien, attendre, un geste, une décision.
 *
 * Le moteur en publie onze, et l'écran leur donnait dix pastilles : « envoi… »,
 * « mise à jour en attente », « en échec »… se lisaient comme autant de pannes
 * quand quatre d'entre elles se règlent seules. La cause exacte reste écrite
 * dans la phrase ; les règles du moteur (`state/synchro.regle`) ne changent pas.
 */
export type FamilleSynchro = 'a-jour' | 'en-attente' | 'a-faire' | 'a-choisir' | 'demonstration';

export const FAMILLES: Readonly<Record<FamilleSynchro, {
  readonly titre: string; readonly pastille: string; readonly ton: 'ok' | 'attente' | 'neutre';
}>> = {
  'a-jour': { titre: 'Sauvegardé', pastille: 'à jour', ton: 'ok' },
  'en-attente': { titre: 'Sauvegardé', pastille: 'en attente', ton: 'attente' },
  'a-faire': { titre: 'Compte relié', pastille: 'à faire', ton: 'attente' },
  'a-choisir': { titre: 'Sauvegardé', pastille: 'à choisir', ton: 'attente' },
  demonstration: { titre: 'Compte relié', pastille: 'démonstration', ton: 'neutre' }
};

export function familleSynchro(phase: EtatSynchroAppareil['phase']): FamilleSynchro {
  switch (phase) {
    case 'inactif': case 'a-jour': return 'a-jour';
    case 'envoi': case 'hors-ligne': case 'erreur': case 'attente-saisie': return 'en-attente';
    case 'reconnecter': case 'mettre-a-jour': return 'a-faire';
    case 'a-choisir': case 'anomalie': return 'a-choisir';
    case 'demonstration': return 'demonstration';
  }
}
