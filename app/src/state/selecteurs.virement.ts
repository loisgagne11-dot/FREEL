import { type PartImpot, echeanceDuDebit } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { exerciceDe } from '../domain/calculs/provisions';
import { type Euros, euros } from '../domain/types';
import type { Faits } from './schema';
import { etatPilote } from './selecteurs.pilote';
import { ecrituresRapprochables } from './selecteurs.rapprochement';

/**
 * De combien le dû baisse si ce virement comprend cette part d'impôt.
 *
 * « Ton dû baisse d'autant », disait la planche. Faux dès que des acomptes sont
 * payés : l'argent viré est celui qui les règle, et le dû les avait déjà
 * retranchés. Au jeu d'essai, 600 € virés ne changent rien et 1 000 € le baissent
 * de 400. Calculé, donc : le dû sans la part, moins le dû avec elle.
 */
export function baisseDuDu(faits: Faits, mouvementId: string, part: PartImpot, maintenant: Date = new Date()): Euros {
  const avec = (impot: PartImpot | null): number => etatPilote({
    ...faits,
    mouvementsBancaires: faits.mouvementsBancaires.map((m) =>
      (m.id === mouvementId ? { ...m, sansContrepartie: 'remuneration' as const, impot, rapprocheAvec: null, ignoree: false } : m))
  }, undefined, maintenant).tresorerie.provisions;
  return euros(Math.round((avec(null) - avec(part)) * 100) / 100);
}

/**
 * Les prélèvements d'impôt de cette année qui attendent au relevé du compte pro.
 *
 * Une part d'impôt dit « cet impôt se règle depuis mon compte personnel » : ses
 * acomptes sortent alors du compte pro, sauf ceux qu'une ligne du relevé porte.
 * Une ligne pas encore rattachée ne prouve rien, et 150 € partis reviennent au
 * solde jusqu'au rattachement. Le solde seul ne le dit pas — il monte aussi, à
 * raison, quand les acomptes partent vraiment du compte personnel : c'est la
 * ligne en attente qu'on cherche.
 */
export function acomptesARattacher(faits: Faits, exercice: number): Euros {
  const ecritures = ecrituresRapprochables(faits);
  const impots = new Set(faits.echeances
    .filter((e) => e.nature === 'impot' && e.payeeLe !== null && exerciceDe(e) === exercice)
    .map((e) => e.id));
  return euros(faits.mouvementsBancaires.filter(estATraiter).reduce((t, m) => {
    const e = echeanceDuDebit(m, ecritures);
    return e !== null && impots.has(e.id) ? t + e.montant : t;
  }, 0));
}
