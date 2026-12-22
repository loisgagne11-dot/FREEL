import { useMemo } from 'react';
import type { Faits } from '../../state/schema';
import { seuilsDeLAnnee } from '../../state/selecteurs.tresorerie';
import { jourMoisAnnee, moisEtAnnee } from './Tresorerie.lecture';
import g from './Obligations.gestes.module.css';

/**
 * Depuis quand tu dois la TVA, et pourquoi (lot 90). La phrase vivait dans la
 * Trésorerie, sous les seuils : c'est une règle à déclarer, pas de l'argent sur
 * le compte. Elle se lit au moment où on dépose la déclaration.
 */
export function Redevabilite({ faits }: { readonly faits: Faits }) {
  const a = useMemo(() => seuilsDeLAnnee(faits).seuils.assujettissementTva, [faits]);
  if (a.statut === 'refuse' || a.valeur.cas === 'sous_franchise') return null;
  const etat = a.valeur;
  if (etat.cas === 'perte_franchise') {
    return (
      <p className={g.aide}>
        <strong>◇ Franchise perdue à compter du 1ᵉʳ {moisEtAnnee(etat.depuis)}</strong> — l’encaissé de l’année a
        dépassé la franchise simple, sans atteindre le seuil majoré.
      </p>
    );
  }
  return (
    <p className={g.aide}>
      <strong>Redevable de la TVA depuis le {jourMoisAnnee(etat.depuisLe)}</strong> —{' '}
      {etat.motif === 'annee_precedente'
        ? 'l’encaissé de l’an dernier avait déjà dépassé la franchise : cette année n’en a jamais eu.'
        : 'l’encaissement de ce jour a fait franchir le seuil majoré. Depuis 2025, la franchise cesse '
          + 'à la date du dépassement, plus au premier du mois (CGI 293 B, III) ; tes prestations '
          + 'de ce mois-là la portent, celles d’avant non.'}
    </p>
  );
}
