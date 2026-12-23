import type { DestinataireCra } from '../domain/calculs/suiviCra';
import type { Faits, Mission } from './schema';

/**
 * Les comptes rendus suivent les noms de la mission.
 *
 * Leur clé est faite de deux noms. Corriger une faute de frappe dans celui de
 * l'agence aurait redemandé d'envoyer tous ses comptes rendus déjà signés, et
 * perdu ce qu'on y avait écrit : la même écriture porte donc les deux.
 *
 * Un nom qu'une autre mission porte encore ne bouge pas : ses comptes rendus
 * sont toujours les siens.
 */
export function suivreLesNoms(faits: Faits, missions: readonly Mission[]): Pick<Faits, 'notesCra' | 'suiviCra' | 'envoisCra'> {
  const cle = (d: DestinataireCra): string => `${d.clientFacture}\u0000${d.destinataire}`;
  const destinataires = (m: Mission): readonly (readonly [string, DestinataireCra])[] => [
    ['', { clientFacture: m.clientNom, destinataire: '' }],
    ...m.entites.map((e) => [e.id, {
      clientFacture: m.clientNom, destinataire: e.nom !== '' ? e.nom : m.clientNom
    }] as const)
  ];
  const restent = new Set(missions.flatMap((m) => destinataires(m).map(([, d]) => cle(d))));
  const vers = new Map<string, DestinataireCra>();
  for (const avant of faits.missions) {
    const apres = missions.find((m) => m.id === avant.id);
    if (apres === undefined) continue;
    const nouveaux = new Map(destinataires(apres));
    for (const [id, d] of destinataires(avant)) {
      const nouveau = nouveaux.get(id);
      if (nouveau !== undefined && nouveau.clientFacture !== '' && !restent.has(cle(d))) vers.set(cle(d), nouveau);
    }
  }
  const suivre = <T extends DestinataireCra>(liste: readonly T[]): readonly T[] =>
    (vers.size === 0 ? liste : liste.map((e) => ({ ...e, ...vers.get(cle(e)) })));
  return { notesCra: suivre(faits.notesCra), suiviCra: suivre(faits.suiviCra), envoisCra: suivre(faits.envoisCra) };
}
